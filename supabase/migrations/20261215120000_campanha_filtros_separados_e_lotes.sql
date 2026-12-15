-- Migration: Filtros separados de telefone e e-mail + fila de disparo em lotes
-- 1) RPCs get_contribuintes_campanha / get_campanha_all_crcs ganham p_phone_filter e
--    p_email_filter independentes ('todos' | 'com' | 'sem'), combináveis entre si e com
--    o filtro antigo p_contact_filter (mantido para compatibilidade).
-- 2) Tabela campanhas ganha colunas de fila de lotes (quantidade por lote, intervalo,
--    lote atual, total de lotes, próxima execução e flag de cancelamento).

ALTER TABLE public.campanhas
  ADD COLUMN IF NOT EXISTS lote_tamanho integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lote_intervalo_minutos integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS lote_atual integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_lotes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS proxima_execucao timestamptz,
  ADD COLUMN IF NOT EXISTS cancelar_solicitado boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_campanhas_fila_lotes
  ON public.campanhas (proxima_execucao)
  WHERE status = 'Processando' AND proxima_execucao IS NOT NULL;

CREATE OR REPLACE FUNCTION public.get_contribuintes_campanha(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_crcs bigint[] DEFAULT NULL,
  p_phone_filter text DEFAULT 'todos'::text,
  p_email_filter text DEFAULT 'todos'::text
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH base AS (
    SELECT
      c."CRC", c."Nome", c."CgcCpf", c."Email", c."Telefones", c."TpPessoa",
      (
        (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
            AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
            AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      ) AS tem_telefone,
      (
        (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
            AND ct.tipo = 'email'
            AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      ) AS tem_email
    FROM public."Contribuintes" c
    WHERE
      (p_crcs IS NULL OR c."CRC" = ANY(p_crcs))
      AND (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
      AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
  ),
  filtered AS (
    SELECT b.* FROM base b
    WHERE
      CASE p_contact_filter
        WHEN 'com_telefone' THEN b.tem_telefone
        WHEN 'com_email' THEN b.tem_email
        WHEN 'com_ambos' THEN b.tem_telefone AND b.tem_email
        WHEN 'sem_telefone' THEN NOT b.tem_telefone
        WHEN 'sem_email' THEN NOT b.tem_email
        ELSE true
      END
      AND (
        (p_phone_filter = 'com' AND b.tem_telefone)
        OR (p_phone_filter = 'sem' AND NOT b.tem_telefone)
        OR (p_phone_filter IS DISTINCT FROM 'com' AND p_phone_filter IS DISTINCT FROM 'sem')
      )
      AND (
        (p_email_filter = 'com' AND b.tem_email)
        OR (p_email_filter = 'sem' AND NOT b.tem_email)
        OR (p_email_filter IS DISTINCT FROM 'com' AND p_email_filter IS DISTINCT FROM 'sem')
      )
  ),
  total AS (SELECT COUNT(*)::bigint AS n FROM filtered),
  page AS (
    SELECT f.* FROM filtered f
    ORDER BY f."Nome" NULLS LAST
    LIMIT p_limit OFFSET p_offset
  ),
  contatos_agg AS (
    SELECT ct.contribuinte_crc,
      jsonb_agg(jsonb_build_object('id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal)) AS contatos_json
    FROM public.contatos ct
    WHERE ct.contribuinte_crc IN (SELECT "CRC" FROM page)
    GROUP BY ct.contribuinte_crc
  )
  SELECT jsonb_build_object(
    'total', (SELECT n FROM total),
    'data', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'CRC', p."CRC", 'Nome', p."Nome", 'CgcCpf', p."CgcCpf",
          'Email', p."Email", 'Telefones', p."Telefones", 'TpPessoa', p."TpPessoa",
          'contatos', COALESCE(ca.contatos_json, '[]'::jsonb)
        ) ORDER BY p."Nome" NULLS LAST
      )
      FROM page p
      LEFT JOIN contatos_agg ca ON ca.contribuinte_crc = p."CRC"
    ), '[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.get_campanha_all_crcs(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_crcs bigint[] DEFAULT NULL,
  p_phone_filter text DEFAULT 'todos'::text,
  p_email_filter text DEFAULT 'todos'::text
)
RETURNS TABLE(crc bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH base AS (
    SELECT
      c."CRC", c."Nome",
      (
        (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
            AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
            AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      ) AS tem_telefone,
      (
        (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
            AND ct.tipo = 'email'
            AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      ) AS tem_email
    FROM public."Contribuintes" c
    WHERE
      (p_crcs IS NULL OR c."CRC" = ANY(p_crcs))
      AND (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
      AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
  ),
  filtered AS (
    SELECT b.* FROM base b
    WHERE
      CASE p_contact_filter
        WHEN 'com_telefone' THEN b.tem_telefone
        WHEN 'com_email' THEN b.tem_email
        WHEN 'com_ambos' THEN b.tem_telefone AND b.tem_email
        WHEN 'sem_telefone' THEN NOT b.tem_telefone
        WHEN 'sem_email' THEN NOT b.tem_email
        ELSE true
      END
      AND (
        (p_phone_filter = 'com' AND b.tem_telefone)
        OR (p_phone_filter = 'sem' AND NOT b.tem_telefone)
        OR (p_phone_filter IS DISTINCT FROM 'com' AND p_phone_filter IS DISTINCT FROM 'sem')
      )
      AND (
        (p_email_filter = 'com' AND b.tem_email)
        OR (p_email_filter = 'sem' AND NOT b.tem_email)
        OR (p_email_filter IS DISTINCT FROM 'com' AND p_email_filter IS DISTINCT FROM 'sem')
      )
  )
  SELECT f."CRC" FROM filtered f ORDER BY f."Nome" NULLS LAST;
$$;

GRANT EXECUTE ON FUNCTION public.get_contribuintes_campanha(text, text, text, integer, integer, bigint[], text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_campanha_all_crcs(text, text, text, bigint[], text, text) TO authenticated;
