-- Migration: Archive legacy Debitos, Guias, and related tables/views to "arquivo" schema
-- Date: 2026-10-29T14:00:00Z

-- 1. Create the arquivo schema
CREATE SCHEMA IF NOT EXISTS arquivo;

-- 2. Drop dependent triggers and legacy views in public
DROP TRIGGER IF EXISTS trg_refresh_mat_view_after_carteira_update ON public.carteiras;
DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet_stmt ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_update_debitos_on_carteira_status_change ON public.carteiras;
DROP TRIGGER IF EXISTS trg_refresh_mat_view_debitos_agrupados ON public."Debitos";

DROP MATERIALIZED VIEW IF EXISTS public.mat_view_debitos_agrupados CASCADE;
DROP VIEW IF EXISTS public.view_guias_detalhes CASCADE;
DROP VIEW IF EXISTS public.view_debitos_consolidado_cadastro CASCADE;
DROP VIEW IF EXISTS public.view_debitos_agrupados CASCADE;

-- 3. Drop legacy foreign key constraints that point from Debitos to parcelamentos or others
ALTER TABLE IF EXISTS public."Debitos" DROP CONSTRAINT IF EXISTS "Debitos_parcelamento_id_fkey";

-- 4. Move legacy empty tables to the "arquivo" schema
ALTER TABLE IF EXISTS public.baixas_debitos SET SCHEMA arquivo;
ALTER TABLE IF EXISTS public.acao_debitos SET SCHEMA arquivo;
ALTER TABLE IF EXISTS public.ocorrencias_debito SET SCHEMA arquivo;
ALTER TABLE IF EXISTS public.disparos_meta SET SCHEMA arquivo;
ALTER TABLE IF EXISTS public.carteira_debitos SET SCHEMA arquivo;
ALTER TABLE IF EXISTS public."Debitos" SET SCHEMA arquivo;
ALTER TABLE IF EXISTS public."Guias" SET SCHEMA arquivo;

-- 5. Create new payments table for carteira_itens: baixas_carteira_itens
CREATE TABLE IF NOT EXISTS public.baixas_carteira_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  carteira_item_id UUID NOT NULL REFERENCES public.carteira_itens(id) ON DELETE CASCADE,
  valor_pago NUMERIC NOT NULL DEFAULT 0,
  data_pagamento DATE NOT NULL DEFAULT CURRENT_DATE,
  observacao TEXT,
  origem_baixa TEXT DEFAULT 'Manual',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_baixas_carteira_itens_item_id ON public.baixas_carteira_itens(carteira_item_id);

-- RLS policies for baixas_carteira_itens
ALTER TABLE public.baixas_carteira_itens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_baixas_carteira_itens" ON public.baixas_carteira_itens;
CREATE POLICY "authenticated_all_baixas_carteira_itens" ON public.baixas_carteira_itens
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 6. Ensure parcelamentos table has independent reference fields for cadastro (CRC, SetorOrigem, IdOrigem)
ALTER TABLE public.parcelamentos ADD COLUMN IF NOT EXISTS setor_origem TEXT DEFAULT 'Contribuinte';
ALTER TABLE public.parcelamentos ADD COLUMN IF NOT EXISTS id_origem BIGINT;
ALTER TABLE public.parcelamentos ADD COLUMN IF NOT EXISTS numero_acordo TEXT;
ALTER TABLE public.parcelamentos ADD COLUMN IF NOT EXISTS detalhes JSONB DEFAULT '{}'::jsonb;

-- Backfill id_origem from contribuinte_crc for existing rows if not set
UPDATE public.parcelamentos
SET id_origem = contribuinte_crc
WHERE id_origem IS NULL AND contribuinte_crc IS NOT NULL;

-- 7. Update get_crcs_by_carteira to only use carteira_itens (no references to Debitos or carteira_debitos)
CREATE OR REPLACE FUNCTION public.get_crcs_by_carteira(p_carteira_id uuid)
RETURNS TABLE(crc bigint)
LANGUAGE sql
STABLE
AS $$
  -- CRCs from carteira_itens where setor_origem = 'Imobiliario' -> Fisico_outros
  SELECT DISTINCT fo."Crc" AS crc
  FROM public.carteira_itens ci
  JOIN public."Fisico_outros" fo ON ci.id_origem = fo."IdFisico"
  WHERE ci.carteira_id = p_carteira_id AND fo."Crc" IS NOT NULL

  UNION

  -- CRCs from carteira_itens where setor_origem in ('Contribuinte', 'Contribuintes') -> id_origem IS the CRC
  SELECT DISTINCT ci.id_origem AS crc
  FROM public.carteira_itens ci
  JOIN public."Contribuintes" c ON ci.id_origem = c."CRC"
  WHERE ci.carteira_id = p_carteira_id 
    AND (ci.setor_origem = 'Contribuinte' OR ci.setor_origem = 'Contribuintes');
$$;

GRANT EXECUTE ON FUNCTION public.get_crcs_by_carteira(uuid) TO authenticated;

-- 8. Update merge_carteiras so it operates on carteira_itens instead of legacy carteira_debitos
CREATE OR REPLACE FUNCTION public.merge_carteiras(
  wallet_ids uuid[],
  new_name text,
  new_responsavel text,
  new_status text,
  new_user_id uuid DEFAULT NULL::uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_wallet_id uuid;
  v_total_cadastros int := 0;
  v_total_valor numeric := 0;
BEGIN
  INSERT INTO public.carteiras (nome, responsavel, status, user_id, origem_criacao)
  VALUES (new_name, new_responsavel, new_status, new_user_id, 'merge')
  RETURNING id INTO new_wallet_id;

  -- Reassociate or copy carteira_itens
  INSERT INTO public.carteira_itens (
    carteira_id,
    id_origem,
    setor_origem,
    total_debito,
    qtd_parcelas,
    exercicio_mais_antigo,
    exercicio_mais_recente,
    detalhes
  )
  SELECT
    new_wallet_id,
    ci.id_origem,
    ci.setor_origem,
    ci.total_debito,
    ci.qtd_parcelas,
    ci.exercicio_mais_antigo,
    ci.exercicio_mais_recente,
    ci.detalhes
  FROM public.carteira_itens ci
  WHERE ci.carteira_id = ANY(wallet_ids)
  ON CONFLICT (carteira_id, id_origem, setor_origem) DO NOTHING;

  -- Recompute totals for new wallet
  SELECT COUNT(*), COALESCE(SUM(total_debito), 0)
  INTO v_total_cadastros, v_total_valor
  FROM public.carteira_itens
  WHERE carteira_id = new_wallet_id;

  UPDATE public.carteiras
  SET total_cadastros = v_total_cadastros,
      total_valor = v_total_valor
  WHERE id = new_wallet_id;

  -- Archive old wallets
  UPDATE public.carteiras
  SET status = 'Excluída'
  WHERE id = ANY(wallet_ids);

  RETURN new_wallet_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.merge_carteiras(uuid[], text, text, text, uuid) TO authenticated;

-- 9. Update get_contribuintes_enriquecimento matching existing argument names:
-- (p_search text, p_cpf text, p_carteira_ids uuid[], p_contact_filter text, p_limit integer, p_offset integer)
CREATE OR REPLACE FUNCTION public.get_contribuintes_enriquecimento(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_carteira_ids uuid[] DEFAULT NULL::uuid[],
  p_contact_filter text DEFAULT 'todos'::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_total bigint;
  v_records jsonb;
BEGIN
  WITH filtered_crcs AS (
    SELECT DISTINCT c."CRC" as crc_val
    FROM public."Contribuintes" c
    WHERE
      (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CRC"::text ILIKE '%' || p_search || '%')
      AND (p_cpf = '' OR regexp_replace(c."CgcCpf", '\D', '', 'g') LIKE '%' || regexp_replace(p_cpf, '\D', '', 'g') || '%')
      AND (
        p_carteira_ids IS NULL OR p_carteira_ids = '{}'::uuid[] OR c."CRC" IN (
          SELECT fo."Crc"
          FROM public.carteira_itens ci
          JOIN public."Fisico_outros" fo ON fo."IdFisico" = ci.id_origem
          WHERE ci.carteira_id = ANY(p_carteira_ids) AND fo."Crc" IS NOT NULL
          UNION
          SELECT ci.id_origem
          FROM public.carteira_itens ci
          WHERE ci.carteira_id = ANY(p_carteira_ids)
            AND (ci.setor_origem = 'Contribuinte' OR ci.setor_origem = 'Contribuintes')
        )
      )
  ),
  counted AS (
    SELECT COUNT(*) as total FROM filtered_crcs
  ),
  paged_crcs AS (
    SELECT fc.crc_val
    FROM filtered_crcs fc
    ORDER BY fc.crc_val ASC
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
      COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', ct.id,
              'tipo', ct.tipo,
              'valor', ct.valor,
              'principal', ct.principal,
              'origem', ct.origem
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
