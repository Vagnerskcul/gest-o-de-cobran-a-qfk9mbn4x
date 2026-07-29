-- =====================================================
-- Optimize get_contribuintes_enriquecimento to avoid statement timeout
-- when filtering by p_carteira_ids.
-- Strategy:
--   1. Add missing indexes on carteira_debitos join columns
--   2. Rewrite the function to pre-compute the matching CRC set
--      from carteira_ids using a CTE, avoiding repeated expensive
--      UNION subqueries in both WHERE and SELECT.
--   3. Pre-aggregate carteiras per CRC in a single pass.
-- =====================================================

-- 1. Ensure indexes exist for the carteira_debitos join path
CREATE INDEX IF NOT EXISTS idx_carteira_debitos_carteira_id
  ON public.carteira_debitos (carteira_id);

CREATE INDEX IF NOT EXISTS idx_carteira_debitos_guia_id
  ON public.carteira_debitos (guia_id);

-- Index to support the Fisico_outros join from Debitos.IdOrigem
CREATE INDEX IF NOT EXISTS idx_fisico_outros_idfisico
  ON public."Fisico_outros" ("IdFisico");

-- Index on contatos for the contact filter EXISTS checks (already exists, ensure)
CREATE INDEX IF NOT EXISTS idx_contatos_crc
  ON public.contatos (contribuinte_crc);

-- 2. Rewrite get_contribuintes_enriquecimento with optimized query plan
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
  -- Early exit: no carteira filter — simpler query path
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

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_data
    FROM (
      SELECT
        c."CRC" as "CRC",
        c."Nome" as "Nome",
        c."CgcCpf" as "CgcCpf",
        c."Email" as "Email",
        c."Telefones" as "Telefones",
        c."TpPessoa" as "TpPessoa",
        c."CRC" as crc,
        c."Nome" as nome,
        c."CgcCpf" as cgccpf,
        c."Email" as email,
        c."Telefones" as telefones,
        c."TpPessoa" as tppessoa,
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal
          ))
          FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC"
        ), '[]'::jsonb) as contatos,
        COALESCE((
          SELECT jsonb_agg(DISTINCT jsonb_build_object('id', cart.id, 'nome', cart.nome))
          FROM public.carteiras cart
          JOIN public.carteira_debitos cd ON cd.carteira_id = cart.id
          JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
          LEFT JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
          WHERE (d."IdDevedor" = c."CRC" OR fo."Crc" = c."CRC")
          AND cart.status != 'Excluida'
        ), '[]'::jsonb) as carteiras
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
    ) t;

    RETURN jsonb_build_object('data', v_data, 'total', v_total);
  END IF;

  -- With carteira filter: pre-compute matching CRCs in a CTE to avoid
  -- running the expensive UNION subquery per-row.
  -- The CTE materializes the CRC set once, then we JOIN against it.
  
  -- Count using the pre-computed CRC set
  WITH carteira_crcs AS (
    SELECT DISTINCT crc_val FROM (
      SELECT DISTINCT d."IdDevedor" AS crc_val
      FROM public.carteira_debitos cd
      JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
      WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND d."IdDevedor" IS NOT NULL
      UNION
      SELECT DISTINCT fo."Crc" AS crc_val
      FROM public.carteira_debitos cd
      JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
      JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
      WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND fo."Crc" IS NOT NULL
    ) unioned WHERE crc_val IS NOT NULL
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

  -- Data query: join against the pre-computed CRC set
  WITH carteira_crcs AS (
    SELECT DISTINCT crc_val FROM (
      SELECT DISTINCT d."IdDevedor" AS crc_val
      FROM public.carteira_debitos cd
      JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
      WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND d."IdDevedor" IS NOT NULL
      UNION
      SELECT DISTINCT fo."Crc" AS crc_val
      FROM public.carteira_debitos cd
      JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
      JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
      WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND fo."Crc" IS NOT NULL
    ) unioned WHERE crc_val IS NOT NULL
  ),
  -- Pre-aggregate carteiras per CRC to avoid correlated subquery per row
  contribuinte_carteiras AS (
    SELECT DISTINCT
      COALESCE(d."IdDevedor", fo."Crc") AS crc_val,
      cart.id AS carteira_id,
      cart.nome AS carteira_nome
    FROM public.carteiras cart
    JOIN public.carteira_debitos cd ON cd.carteira_id = cart.id
    JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
    LEFT JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
    WHERE cart.status != 'Excluida'
      AND (d."IdDevedor" IS NOT NULL OR fo."Crc" IS NOT NULL)
  ),
  carteiras_agg AS (
    SELECT
      cc2.crc_val,
      jsonb_agg(DISTINCT jsonb_build_object('id', cc2.carteira_id, 'nome', cc2.carteira_nome)) AS carteiras_json
    FROM contribuinte_carteiras cc2
    GROUP BY cc2.crc_val
  )
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_data
  FROM (
    SELECT
      c."CRC" as "CRC",
      c."Nome" as "Nome",
      c."CgcCpf" as "CgcCpf",
      c."Email" as "Email",
      c."Telefones" as "Telefones",
      c."TpPessoa" as "TpPessoa",
      c."CRC" as crc,
      c."Nome" as nome,
      c."CgcCpf" as cgccpf,
      c."Email" as email,
      c."Telefones" as telefones,
      c."TpPessoa" as tppessoa,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal
        ))
        FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC"
      ), '[]'::jsonb) as contatos,
      COALESCE(ca.carteiras_json, '[]'::jsonb) as carteiras
    FROM public."Contribuintes" c
    INNER JOIN carteira_crcs cc ON cc.crc_val = c."CRC"
    LEFT JOIN carteiras_agg ca ON ca.crc_val = c."CRC"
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
  ) t;

  RETURN jsonb_build_object('data', v_data, 'total', v_total);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Also optimize get_enriquecimento_all_crcs to use the same JOIN approach
CREATE OR REPLACE FUNCTION public.get_enriquecimento_all_crcs(
  p_search text DEFAULT '',
  p_cpf text DEFAULT '',
  p_carteira_ids uuid[] DEFAULT NULL,
  p_contact_filter text DEFAULT 'todos'
) RETURNS TABLE (crc bigint) AS $$
BEGIN
  IF p_carteira_ids IS NULL OR p_carteira_ids = '{}'::uuid[] THEN
    RETURN QUERY
    SELECT c."CRC"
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
  ELSE
    RETURN QUERY
    WITH carteira_crcs AS (
      SELECT DISTINCT crc_val FROM (
        SELECT DISTINCT d."IdDevedor" AS crc_val
        FROM public.carteira_debitos cd
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND d."IdDevedor" IS NOT NULL
        UNION
        SELECT DISTINCT fo."Crc" AS crc_val
        FROM public.carteira_debitos cd
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND fo."Crc" IS NOT NULL
      ) unioned WHERE crc_val IS NOT NULL
    )
    SELECT c."CRC"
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
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Also optimize get_enriquecimento_export
CREATE OR REPLACE FUNCTION public.get_enriquecimento_export(
  p_search text DEFAULT '',
  p_cpf text DEFAULT '',
  p_carteira_ids uuid[] DEFAULT NULL,
  p_contact_filter text DEFAULT 'todos'
) RETURNS TABLE (crc bigint, cgccpf text) AS $$
BEGIN
  IF p_carteira_ids IS NULL OR p_carteira_ids = '{}'::uuid[] THEN
    RETURN QUERY
    SELECT c."CRC", c."CgcCpf"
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
    ORDER BY c."Nome";
  ELSE
    RETURN QUERY
    WITH carteira_crcs AS (
      SELECT DISTINCT crc_val FROM (
        SELECT DISTINCT d."IdDevedor" AS crc_val
        FROM public.carteira_debitos cd
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND d."IdDevedor" IS NOT NULL
        UNION
        SELECT DISTINCT fo."Crc" AS crc_val
        FROM public.carteira_debitos cd
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND fo."Crc" IS NOT NULL
      ) unioned WHERE crc_val IS NOT NULL
    )
    SELECT c."CRC", c."CgcCpf"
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
    ORDER BY c."Nome";
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Re-grant permissions
GRANT EXECUTE ON FUNCTION public.get_contribuintes_enriquecimento(text, text, uuid[], text, int, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_enriquecimento_all_crcs(text, text, uuid[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_enriquecimento_export(text, text, uuid[], text) TO authenticated;

-- 6. Update planner statistics
ANALYZE public.carteira_debitos;
ANALYZE public."Debitos";
ANALYZE public."Contribuintes";
ANALYZE public."Fisico_outros";
ANALYZE public.contatos;
