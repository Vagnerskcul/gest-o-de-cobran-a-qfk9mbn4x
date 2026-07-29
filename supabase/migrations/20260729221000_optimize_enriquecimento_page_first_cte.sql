-- =====================================================
-- Optimize get_contribuintes_enriquecimento to avoid statement timeout
-- when fetching initial list (page 1, no filters).
--
-- Root cause: The previous version used correlated subqueries for
-- contatos and carteiras that executed PER ROW for all matching
-- contribuintes, even though only 50 rows were needed.
--
-- Strategy: "page-first" CTE approach:
--   1. Identify the 50 contribuinte CRCs for the current page (with LIMIT/OFFSET)
--   2. Pre-aggregate contatos ONLY for those 50 CRCs
--   3. Pre-aggregate carteiras ONLY for those 50 CRCs
--   4. LEFT JOIN the page rows against the pre-aggregated CTEs
--
-- This reduces the expensive Debitos/carteira_debitos joins from
-- O(all_contribuintes) to O(50).
--
-- Also adds a missing index on Fisico_outros("Crc") to support
-- the carteiras lookup by CRC.
-- =====================================================

-- 1. Add index on Fisico_outros("Crc") for carteiras lookup by CRC
CREATE INDEX IF NOT EXISTS idx_fisico_outros_crc
  ON public."Fisico_outros" ("Crc");

-- 2. Ensure index on Debitos("IdDevedor") exists (may already exist)
CREATE INDEX IF NOT EXISTS idx_debitos_iddevedor
  ON public."Debitos" ("IdDevedor");

-- 3. Rewrite get_contribuintes_enriquecimento with page-first CTE approach
CREATE OR REPLACE FUNCTION public.get_contribuintes_enriquecimento(
  p_search text DEFAULT '',
  p_cpf text DEFAULT '',
  p_carteira_ids uuid[] DEFAULT NULL,
  p_contact_filter text DEFAULT 'todos',
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0
) RETURNS jsonb AS $$
DECLARE
  v_total bigint;
  v_data jsonb;
BEGIN
  IF p_carteira_ids IS NULL OR p_carteira_ids = '{}'::uuid[] THEN
    SELECT COUNT(*) INTO v_total
    FROM public."Contribuintes" c
    WHERE
      (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
      AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
      AND CASE p_contact_filter
        WHEN 'sem_telefone' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
        ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '')
        WHEN 'sem_email' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
        ) AND (c."Email" IS NULL OR TRIM(c."Email") = '')
        WHEN 'sem_email_telefone' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%' OR ct.tipo = 'email')
        ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '') AND (c."Email" IS NULL OR TRIM(c."Email") = '')
        ELSE true
      END;

    WITH page_contribuintes AS (
      SELECT c."CRC", c."Nome", c."CgcCpf", c."Email", c."Telefones", c."TpPessoa"
      FROM public."Contribuintes" c
      WHERE
        (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
        AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
        AND CASE p_contact_filter
          WHEN 'sem_telefone' THEN NOT EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
          ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '')
          WHEN 'sem_email' THEN NOT EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND ct.tipo = 'email'
          ) AND (c."Email" IS NULL OR TRIM(c."Email") = '')
          WHEN 'sem_email_telefone' THEN NOT EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%' OR ct.tipo = 'email')
          ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '') AND (c."Email" IS NULL OR TRIM(c."Email") = '')
          ELSE true
        END
      ORDER BY c."Nome" NULLS LAST
      LIMIT p_limit OFFSET p_offset
    ),
    contatos_agg AS (
      SELECT ct.contribuinte_crc,
        jsonb_agg(jsonb_build_object('id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal)) AS contatos_json
      FROM public.contatos ct
      WHERE ct.contribuinte_crc IN (SELECT "CRC" FROM page_contribuintes)
      GROUP BY ct.contribuinte_crc
    ),
    carteiras_agg AS (
      SELECT crc_val, jsonb_agg(DISTINCT jsonb_build_object('id', carteira_id, 'nome', carteira_nome)) AS carteiras_json
      FROM (
        SELECT d."IdDevedor" AS crc_val, cart.id AS carteira_id, cart.nome AS carteira_nome
        FROM public.carteiras cart
        JOIN public.carteira_debitos cd ON cd.carteira_id = cart.id
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        WHERE cart.status != 'Excluida'
          AND d."IdDevedor" IN (SELECT "CRC" FROM page_contribuintes)
        UNION
        SELECT fo."Crc" AS crc_val, cart.id AS carteira_id, cart.nome AS carteira_nome
        FROM public.carteiras cart
        JOIN public.carteira_debitos cd ON cd.carteira_id = cart.id
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cart.status != 'Excluida'
          AND fo."Crc" IN (SELECT "CRC" FROM page_contribuintes)
      ) sub
      GROUP BY crc_val
    )
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_data
    FROM (
      SELECT
        pc."CRC" as "CRC", pc."Nome" as "Nome", pc."CgcCpf" as "CgcCpf",
        pc."Email" as "Email", pc."Telefones" as "Telefones", pc."TpPessoa" as "TpPessoa",
        pc."CRC" as crc, pc."Nome" as nome, pc."CgcCpf" as cgccpf,
        pc."Email" as email, pc."Telefones" as telefones, pc."TpPessoa" as tppessoa,
        COALESCE(ca.contatos_json, '[]'::jsonb) as contatos,
        COALESCE(cw.carteiras_json, '[]'::jsonb) as carteiras
      FROM page_contribuintes pc
      LEFT JOIN contatos_agg ca ON ca.contribuinte_crc = pc."CRC"
      LEFT JOIN carteiras_agg cw ON cw.crc_val = pc."CRC"
      ORDER BY pc."Nome" NULLS LAST
    ) t;
  ELSE
    WITH carteira_crcs AS (
      SELECT DISTINCT crc_val FROM (
        SELECT d."IdDevedor" AS crc_val
        FROM public.carteira_debitos cd
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND d."IdDevedor" IS NOT NULL
        UNION
        SELECT fo."Crc" AS crc_val
        FROM public.carteira_debitos cd
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND fo."Crc" IS NOT NULL
      ) u WHERE crc_val IS NOT NULL
    )
    SELECT COUNT(*) INTO v_total
    FROM public."Contribuintes" c
    INNER JOIN carteira_crcs cc ON cc.crc_val = c."CRC"
    WHERE
      (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
      AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
      AND CASE p_contact_filter
        WHEN 'sem_telefone' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
        ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '')
        WHEN 'sem_email' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
        ) AND (c."Email" IS NULL OR TRIM(c."Email") = '')
        WHEN 'sem_email_telefone' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%' OR ct.tipo = 'email')
        ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '') AND (c."Email" IS NULL OR TRIM(c."Email") = '')
        ELSE true
      END;

    WITH carteira_crcs AS (
      SELECT DISTINCT crc_val FROM (
        SELECT d."IdDevedor" AS crc_val
        FROM public.carteira_debitos cd
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND d."IdDevedor" IS NOT NULL
        UNION
        SELECT fo."Crc" AS crc_val
        FROM public.carteira_debitos cd
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND fo."Crc" IS NOT NULL
      ) u WHERE crc_val IS NOT NULL
    ),
    page_contribuintes AS (
      SELECT c."CRC", c."Nome", c."CgcCpf", c."Email", c."Telefones", c."TpPessoa"
      FROM public."Contribuintes" c
      INNER JOIN carteira_crcs cc ON cc.crc_val = c."CRC"
      WHERE
        (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
        AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
        AND CASE p_contact_filter
          WHEN 'sem_telefone' THEN NOT EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
          ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '')
          WHEN 'sem_email' THEN NOT EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND ct.tipo = 'email'
          ) AND (c."Email" IS NULL OR TRIM(c."Email") = '')
          WHEN 'sem_email_telefone' THEN NOT EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%' OR ct.tipo = 'email')
          ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '') AND (c."Email" IS NULL OR TRIM(c."Email") = '')
          ELSE true
        END
      ORDER BY c."Nome" NULLS LAST
      LIMIT p_limit OFFSET p_offset
    ),
    contatos_agg AS (
      SELECT ct.contribuinte_crc,
        jsonb_agg(jsonb_build_object('id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal)) AS contatos_json
      FROM public.contatos ct
      WHERE ct.contribuinte_crc IN (SELECT "CRC" FROM page_contribuintes)
      GROUP BY ct.contribuinte_crc
    ),
    carteiras_agg AS (
      SELECT crc_val, jsonb_agg(DISTINCT jsonb_build_object('id', carteira_id, 'nome', carteira_nome)) AS carteiras_json
      FROM (
        SELECT d."IdDevedor" AS crc_val, cart.id AS carteira_id, cart.nome AS carteira_nome
        FROM public.carteiras cart
        JOIN public.carteira_debitos cd ON cd.carteira_id = cart.id
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        WHERE cart.status != 'Excluida'
          AND d."IdDevedor" IN (SELECT "CRC" FROM page_contribuintes)
        UNION
        SELECT fo."Crc" AS crc_val, cart.id AS carteira_id, cart.nome AS carteira_nome
        FROM public.carteiras cart
        JOIN public.carteira_debitos cd ON cd.carteira_id = cart.id
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cart.status != 'Excluida'
          AND fo."Crc" IN (SELECT "CRC" FROM page_contribuintes)
      ) sub
      GROUP BY crc_val
    )
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_data
    FROM (
      SELECT
        pc."CRC" as "CRC", pc."Nome" as "Nome", pc."CgcCpf" as "CgcCpf",
        pc."Email" as "Email", pc."Telefones" as "Telefones", pc."TpPessoa" as "TpPessoa",
        pc."CRC" as crc, pc."Nome" as nome, pc."CgcCpf" as cgccpf,
        pc."Email" as email, pc."Telefones" as telefones, pc."TpPessoa" as tppessoa,
        COALESCE(ca.contatos_json, '[]'::jsonb) as contatos,
        COALESCE(cw.carteiras_json, '[]'::jsonb) as carteiras
      FROM page_contribuintes pc
      LEFT JOIN contatos_agg ca ON ca.contribuinte_crc = pc."CRC"
      LEFT JOIN carteiras_agg cw ON cw.crc_val = pc."CRC"
      ORDER BY pc."Nome" NULLS LAST
    ) t;
  END IF;

  RETURN jsonb_build_object('data', v_data, 'total', v_total);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Re-grant permissions
GRANT EXECUTE ON FUNCTION public.get_contribuintes_enriquecimento(text, text, uuid[], text, int, int) TO authenticated;

-- 5. Update planner statistics
ANALYZE public."Fisico_outros";
ANALYZE public."Debitos";
ANALYZE public."Contribuintes";
ANALYZE public.contatos;
ANALYZE public.carteira_debitos;
ANALYZE public.carteiras;
