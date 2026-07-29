-- Migration to update get_contribuintes_enriquecimento, get_enriquecimento_all_crcs, and get_enriquecimento_export RPCs
-- Ensures correct taxpayer identification (Nome, CgcCpf) mapping, wallet association, and wallet filtering.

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
  SELECT COUNT(*) INTO v_total
  FROM public."Contribuintes" c
  WHERE
    (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
    AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
    AND (
      p_carteira_ids IS NULL
      OR p_carteira_ids = '{}'::uuid[]
      OR c."CRC" IN (
        SELECT DISTINCT d."IdDevedor"
        FROM public."Debitos" d
        JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND d."IdDevedor" IS NOT NULL
        UNION
        SELECT DISTINCT fo."Crc"
        FROM public."Debitos" d
        JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND fo."Crc" IS NOT NULL
      )
    )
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
      AND (
        p_carteira_ids IS NULL
        OR p_carteira_ids = '{}'::uuid[]
        OR c."CRC" IN (
          SELECT DISTINCT d."IdDevedor"
          FROM public."Debitos" d
          JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
          WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND d."IdDevedor" IS NOT NULL
          UNION
          SELECT DISTINCT fo."Crc"
          FROM public."Debitos" d
          JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
          JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
          WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND fo."Crc" IS NOT NULL
        )
      )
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

CREATE OR REPLACE FUNCTION public.get_enriquecimento_all_crcs(
  p_search text DEFAULT '',
  p_cpf text DEFAULT '',
  p_carteira_ids uuid[] DEFAULT NULL,
  p_contact_filter text DEFAULT 'todos'
) RETURNS TABLE (crc bigint) AS $$
BEGIN
  RETURN QUERY
  SELECT c."CRC"
  FROM public."Contribuintes" c
  WHERE
    (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
    AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
    AND (
      p_carteira_ids IS NULL
      OR p_carteira_ids = '{}'::uuid[]
      OR c."CRC" IN (
        SELECT DISTINCT d."IdDevedor"
        FROM public."Debitos" d
        JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND d."IdDevedor" IS NOT NULL
        UNION
        SELECT DISTINCT fo."Crc"
        FROM public."Debitos" d
        JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND fo."Crc" IS NOT NULL
      )
    )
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
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_enriquecimento_export(
  p_search text DEFAULT '',
  p_cpf text DEFAULT '',
  p_carteira_ids uuid[] DEFAULT NULL,
  p_contact_filter text DEFAULT 'todos'
) RETURNS TABLE (crc bigint, cgccpf text) AS $$
BEGIN
  RETURN QUERY
  SELECT c."CRC", c."CgcCpf"
  FROM public."Contribuintes" c
  WHERE
    (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
    AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
    AND (
      p_carteira_ids IS NULL
      OR p_carteira_ids = '{}'::uuid[]
      OR c."CRC" IN (
        SELECT DISTINCT d."IdDevedor"
        FROM public."Debitos" d
        JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND d."IdDevedor" IS NOT NULL
        UNION
        SELECT DISTINCT fo."Crc"
        FROM public."Debitos" d
        JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
        JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND fo."Crc" IS NOT NULL
      )
    )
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
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_contribuintes_enriquecimento(text, text, uuid[], text, int, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_enriquecimento_all_crcs(text, text, uuid[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_enriquecimento_export(text, text, uuid[], text) TO authenticated;
