-- Migration: Update RPCs for Campanhas to support filtering by list of CRCs (p_crcs)
-- Enables .txt CRC upload filtering and selection

CREATE OR REPLACE FUNCTION public.get_contribuintes_campanha(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_crcs bigint[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_total BIGINT;
  v_data JSONB;
BEGIN
  SELECT COUNT(*) INTO v_total
  FROM public."Contribuintes" c
  WHERE
    (p_crcs IS NULL OR c."CRC" = ANY(p_crcs))
    AND (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
    AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
    AND CASE p_contact_filter
      WHEN 'com_telefone' THEN (
        (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      )
      WHEN 'com_email' THEN (
        (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      )
      WHEN 'com_ambos' THEN (
        ((c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '') OR EXISTS (
          SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%') AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        ))
        AND
        ((c."Email" IS NOT NULL AND TRIM(c."Email") <> '') OR EXISTS (
          SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND ct.tipo = 'email' AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        ))
      )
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
      ELSE true
    END;

  WITH page_contribuintes AS (
    SELECT c."CRC", c."Nome", c."CgcCpf", c."Email", c."Telefones", c."TpPessoa"
    FROM public."Contribuintes" c
    WHERE
      (p_crcs IS NULL OR c."CRC" = ANY(p_crcs))
      AND (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
      AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
      AND CASE p_contact_filter
        WHEN 'com_telefone' THEN (
          (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
          OR EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
            AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
          )
        )
        WHEN 'com_email' THEN (
          (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
          OR EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND ct.tipo = 'email'
            AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
          )
        )
        WHEN 'com_ambos' THEN (
          ((c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '') OR EXISTS (
            SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%') AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
          ))
          AND
          ((c."Email" IS NOT NULL AND TRIM(c."Email") <> '') OR EXISTS (
            SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND ct.tipo = 'email' AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
          ))
        )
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
  )
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_data
  FROM (
    SELECT
      pc."CRC" as "CRC", pc."Nome" as "Nome", pc."CgcCpf" as "CgcCpf",
      pc."Email" as "Email", pc."Telefones" as "Telefones", pc."TpPessoa" as "TpPessoa",
      COALESCE(ca.contatos_json, '[]'::jsonb) as contatos
    FROM page_contribuintes pc
    LEFT JOIN contatos_agg ca ON ca.contribuinte_crc = pc."CRC"
    ORDER BY pc."Nome" NULLS LAST
  ) t;

  RETURN jsonb_build_object('data', v_data, 'total', v_total);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_campanha_all_crcs(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_crcs bigint[] DEFAULT NULL
)
RETURNS TABLE(crc bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
AS $$
  SELECT c."CRC"
  FROM public."Contribuintes" c
  WHERE
    (p_crcs IS NULL OR c."CRC" = ANY(p_crcs))
    AND (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
    AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
    AND CASE p_contact_filter
      WHEN 'com_telefone' THEN (
        (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      )
      WHEN 'com_email' THEN (
        (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      )
      WHEN 'com_ambos' THEN (
        ((c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '') OR EXISTS (
          SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%') AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        ))
        AND
        ((c."Email" IS NOT NULL AND TRIM(c."Email") <> '') OR EXISTS (
          SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND ct.tipo = 'email' AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        ))
      )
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
      ELSE true
    END
  ORDER BY c."Nome" NULLS LAST;
$$;
