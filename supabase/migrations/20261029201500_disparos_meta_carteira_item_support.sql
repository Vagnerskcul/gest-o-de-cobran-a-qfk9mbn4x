-- Migração para suporte a carteira_itens e tipo em disparos_meta
-- YYYYMMDDHHMMSS: 20261029201500_disparos_meta_carteira_item_support.sql

ALTER TABLE public.disparos_meta
  ADD COLUMN IF NOT EXISTS carteira_item_id UUID REFERENCES public.carteira_itens(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tipo TEXT DEFAULT 'Cobrança de Carteira';

-- Criar índice para performance em consultas por carteira_item_id
CREATE INDEX IF NOT EXISTS idx_disparos_meta_carteira_item_id ON public.disparos_meta(carteira_item_id);
CREATE INDEX IF NOT EXISTS idx_disparos_meta_tipo ON public.disparos_meta(tipo);

-- Garantir políticas RLS idempotentes
DROP POLICY IF EXISTS "authenticated_all_disparos_meta" ON public.disparos_meta;
CREATE POLICY "authenticated_all_disparos_meta" ON public.disparos_meta
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "anon_select_disparos_meta" ON public.disparos_meta;
CREATE POLICY "anon_select_disparos_meta" ON public.disparos_meta
  FOR SELECT TO anon
  USING (true);

DROP POLICY IF EXISTS "service_role_all_disparos_meta" ON public.disparos_meta;
CREATE POLICY "service_role_all_disparos_meta" ON public.disparos_meta
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);
