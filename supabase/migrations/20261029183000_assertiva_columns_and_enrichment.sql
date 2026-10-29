-- Adicionar colunas complementares para a integracao Assertiva
-- 1. Tabela contatos:
--    - whatsapp (boolean, default false)
--    - tipo_vinculo (text, 'Titular' | 'Terceiro')
--    - classificacao (text, 'Celular' | 'Fixo' | etc.)
--    - valido (boolean, default true - quando naoPerturbe for true, fica false)
--    - operadora (text)
--    - hotphone (boolean, default false)
--    - ultimo_contato (text)
--    - nao_perturbe (boolean, default false)
--    - raw_detalhes (jsonb)

ALTER TABLE public.contatos
  ADD COLUMN IF NOT EXISTS whatsapp BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS tipo_vinculo TEXT DEFAULT 'Titular',
  ADD COLUMN IF NOT EXISTS classificacao TEXT,
  ADD COLUMN IF NOT EXISTS valido BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS operadora TEXT,
  ADD COLUMN IF NOT EXISTS hotphone BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS ultimo_contato TEXT,
  ADD COLUMN IF NOT EXISTS nao_perturbe BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS raw_detalhes JSONB;

-- 2. Tabela Contribuintes:
--    - situacao_cadastral (text)
--    - data_situacao_cadastral (text)
--    - obito_provavel (boolean, default false)
--    - assertiva_divergencia_nome (text)
--    - assertiva_ultimo_protocolo (text)
--    - assertiva_dados_cadastrais (jsonb)
--    - assertiva_consultado_em (timestamptz)

ALTER TABLE public."Contribuintes"
  ADD COLUMN IF NOT EXISTS situacao_cadastral TEXT,
  ADD COLUMN IF NOT EXISTS data_situacao_cadastral TEXT,
  ADD COLUMN IF NOT EXISTS obito_provavel BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS assertiva_divergencia_nome TEXT,
  ADD COLUMN IF NOT EXISTS assertiva_ultimo_protocolo TEXT,
  ADD COLUMN IF NOT EXISTS assertiva_dados_cadastrais JSONB,
  ADD COLUMN IF NOT EXISTS assertiva_consultado_em TIMESTAMPTZ;

-- 3. Atualizar a RPC get_contribuintes_enriquecimento preservando defaults originais
DROP FUNCTION IF EXISTS public.get_contribuintes_enriquecimento(text, text, uuid[], text, int, int);

CREATE OR REPLACE FUNCTION public.get_contribuintes_enriquecimento(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_carteira_ids uuid[] DEFAULT NULL::uuid[],
  p_contact_filter text DEFAULT 'todos'::text,
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_total int;
  v_records jsonb;
BEGIN
  WITH filtered_crcs AS (
    SELECT DISTINCT c."CRC" as crc_val
    FROM public."Contribuintes" c
    LEFT JOIN public."Fisico_outros" fo ON fo."Crc" = c."CRC"
    LEFT JOIN public.carteira_itens ci ON (
      ci.id_origem = fo."IdFisico"
      OR (ci.id_origem = c."CRC" AND (ci.setor_origem = 'Contribuinte' OR ci.setor_origem = 'Contribuintes'))
    )
    LEFT JOIN public.carteiras cart ON cart.id = ci.carteira_id AND cart.status != 'Excluída'
    WHERE
      (
        p_search IS NULL OR p_search = ''
        OR c."Nome" ILIKE '%' || p_search || '%'
        OR c."CgcCpf" ILIKE '%' || p_search || '%'
      )
      AND (
        p_cpf IS NULL OR p_cpf = ''
        OR regexp_replace(c."CgcCpf", '\D', '', 'g') = regexp_replace(p_cpf, '\D', '', 'g')
      )
      AND (
        p_carteira_ids IS NULL OR array_length(p_carteira_ids, 1) IS NULL
        OR cart.id = ANY(p_carteira_ids)
      )
      AND (
        p_contact_filter IS NULL OR p_contact_filter = 'todos'
        OR (
          p_contact_filter = 'com_contato'
          AND (
            (c."Telefones" IS NOT NULL AND c."Telefones" != '')
            OR (c."Email" IS NOT NULL AND c."Email" != '')
            OR EXISTS (SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC")
          )
        )
        OR (
          p_contact_filter = 'sem_contato'
          AND (c."Telefones" IS NULL OR c."Telefones" = '')
          AND (c."Email" IS NULL OR c."Email" = '')
          AND NOT EXISTS (SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC")
        )
        OR (
          p_contact_filter = 'somente_assertiva'
          AND EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC" AND ct.origem ILIKE '%Assertiva%'
          )
        )
      )
  ),
  counted AS (
    SELECT count(*)::int AS total FROM filtered_crcs
  ),
  paged_crcs AS (
    SELECT crc_val
    FROM filtered_crcs
    ORDER BY crc_val ASC
    LIMIT p_limit OFFSET p_offset
  ),
  contrib_data AS (
    SELECT
      c."CRC",
      c."Nome",
      c."CgcCpf",
      c."Email",
      c."Telefones",
      c.created_at,
      c.situacao_cadastral,
      c.data_situacao_cadastral,
      c.obito_provavel,
      c.assertiva_divergencia_nome,
      c.assertiva_ultimo_protocolo,
      c.assertiva_consultado_em,
      COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', ct.id,
              'tipo', ct.tipo,
              'valor', ct.valor,
              'principal', ct.principal,
              'origem', ct.origem,
              'whatsapp', ct.whatsapp,
              'tipo_vinculo', ct.tipo_vinculo,
              'classificacao', ct.classificacao,
              'valido', ct.valido,
              'operadora', ct.operadora,
              'hotphone', ct.hotphone,
              'ultimo_contato', ct.ultimo_contato,
              'nao_perturbe', ct.nao_perturbe
            )
          )
          FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
        ),
        '[]'::jsonb
      ) AS contatos,
      COALESCE(
        (
          SELECT jsonb_agg(
            DISTINCT jsonb_build_object('id', cart.id, 'nome', cart.nome)
          )
          FROM public.carteiras cart
          JOIN public.carteira_itens ci ON ci.carteira_id = cart.id
          LEFT JOIN public."Fisico_outros" fo ON fo."IdFisico" = ci.id_origem
          WHERE cart.status != 'Excluída'
            AND (
              fo."Crc" = c."CRC"
              OR (ci.id_origem = c."CRC" AND (ci.setor_origem = 'Contribuinte' OR ci.setor_origem = 'Contribuintes'))
            )
        ),
        '[]'::jsonb
      ) AS carteiras
    FROM paged_crcs pc
    JOIN public."Contribuintes" c ON c."CRC" = pc.crc_val
  )
  SELECT
    cnt.total,
    COALESCE(jsonb_agg(to_jsonb(cd)), '[]'::jsonb)
  INTO v_total, v_records
  FROM counted cnt
  CROSS JOIN contrib_data cd
  GROUP BY cnt.total;

  IF v_total IS NULL THEN
    v_total := 0;
    v_records := '[]'::jsonb;
  END IF;

  RETURN jsonb_build_object(
    'total', v_total,
    'offset', p_offset,
    'limit', p_limit,
    'data', v_records
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_contribuintes_enriquecimento(text, text, uuid[], text, int, int) TO authenticated;
