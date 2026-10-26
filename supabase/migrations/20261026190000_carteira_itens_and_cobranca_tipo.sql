-- Migration: Add support for carteira itens from API consulta and separate campanhas vs cobranca_carteira
-- File: supabase/migrations/20261026190000_carteira_itens_and_cobranca_tipo.sql

-- 1. Create table carteira_itens to store consolidated items coming from /carteira-debitos or grouped queries
CREATE TABLE IF NOT EXISTS public.carteira_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  carteira_id UUID NOT NULL REFERENCES public.carteiras(id) ON DELETE CASCADE,
  id_origem BIGINT NOT NULL,
  setor_origem TEXT NOT NULL,
  total_debito NUMERIC(15, 2) NOT NULL DEFAULT 0,
  qtd_parcelas INTEGER NOT NULL DEFAULT 0,
  exercicio_mais_antigo INTEGER,
  exercicio_mais_recente INTEGER,
  detalhes JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_carteira_item_origem UNIQUE (carteira_id, id_origem, setor_origem)
);

CREATE INDEX IF NOT EXISTS idx_carteira_itens_carteira_id ON public.carteira_itens(carteira_id);
CREATE INDEX IF NOT EXISTS idx_carteira_itens_id_origem ON public.carteira_itens(id_origem);

-- Enable RLS and policies on carteira_itens
ALTER TABLE public.carteira_itens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_carteira_itens" ON public.carteira_itens;
CREATE POLICY "authenticated_all_carteira_itens" ON public.carteira_itens
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 2. Add metadata columns to carteiras if not exists
ALTER TABLE public.carteiras ADD COLUMN IF NOT EXISTS origem_criacao TEXT DEFAULT 'manual';
ALTER TABLE public.carteiras ADD COLUMN IF NOT EXISTS filtros_origem JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.carteiras ADD COLUMN IF NOT EXISTS total_cadastros INTEGER DEFAULT 0;
ALTER TABLE public.carteiras ADD COLUMN IF NOT EXISTS total_valor NUMERIC(15, 2) DEFAULT 0;

-- 3. Add tipo_remessa and carteira_id to campanhas to separate public campaign from debt collection
ALTER TABLE public.campanhas ADD COLUMN IF NOT EXISTS tipo_remessa TEXT DEFAULT 'Campanha';
ALTER TABLE public.campanhas ADD COLUMN IF NOT EXISTS carteira_id UUID REFERENCES public.carteiras(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_campanhas_tipo_remessa ON public.campanhas(tipo_remessa);
CREATE INDEX IF NOT EXISTS idx_campanhas_carteira_id ON public.campanhas(carteira_id);

-- 4. Add origem to contatos to track enriched data from Assertiva / CSV / Manual
ALTER TABLE public.contatos ADD COLUMN IF NOT EXISTS origem TEXT DEFAULT 'Manual';
ALTER TABLE public.contatos ADD COLUMN IF NOT EXISTS atualizado_em TIMESTAMPTZ DEFAULT NOW();

-- 5. Update or extend get_crcs_by_carteira to also return CRCs from carteira_itens (when IdOrigem corresponds to Fisicos)
CREATE OR REPLACE FUNCTION public.get_crcs_by_carteira(p_carteira_id uuid)
RETURNS TABLE(crc bigint)
LANGUAGE sql
STABLE
AS $$
  -- CRCs from traditional carteira_debitos -> Debitos -> Fisico_outros
  SELECT DISTINCT fo."Crc" AS crc
  FROM public.carteira_debitos cd
  JOIN public."Debitos" d ON cd.guia_id = d."IdGuia"
  JOIN public."Fisico_outros" fo ON d."IdOrigem" = fo."IdFisico"
  WHERE cd.carteira_id = p_carteira_id AND fo."Crc" IS NOT NULL

  UNION

  -- CRCs from carteira_itens where setor_origem = 'Imobiliario' -> Fisico_outros
  SELECT DISTINCT fo."Crc" AS crc
  FROM public.carteira_itens ci
  JOIN public."Fisico_outros" fo ON ci.id_origem = fo."IdFisico"
  WHERE ci.carteira_id = p_carteira_id AND fo."Crc" IS NOT NULL

  UNION

  -- CRCs from carteira_itens where setor_origem = 'Contribuintes' -> id_origem IS the CRC
  SELECT DISTINCT ci.id_origem AS crc
  FROM public.carteira_itens ci
  JOIN public."Contribuintes" c ON ci.id_origem = c."CRC"
  WHERE ci.carteira_id = p_carteira_id AND ci.setor_origem = 'Contribuintes'

  UNION

  -- CRCs from Debitos where IdOrigem matches carteira_itens (direct link)
  SELECT DISTINCT d."IdDevedor" AS crc
  FROM public.carteira_itens ci
  JOIN public."Debitos" d ON ci.id_origem = d."IdOrigem"
  WHERE ci.carteira_id = p_carteira_id AND d."IdDevedor" IS NOT NULL;
$$;
