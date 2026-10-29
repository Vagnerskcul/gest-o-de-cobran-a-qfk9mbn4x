-- Migration: Restore public.disparos_meta and ensure RLS policies
-- Date: 2026-10-29T20:00:00Z

-- 1. Restore disparos_meta from arquivo back to public if it is in arquivo
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'arquivo' AND table_name = 'disparos_meta'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'disparos_meta'
  ) THEN
    ALTER TABLE arquivo.disparos_meta SET SCHEMA public;
  END IF;
END $$;

-- 2. Drop any legacy foreign keys on Debitos that might prevent insertions
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT constraint_name 
    FROM information_schema.table_constraints 
    WHERE table_schema = 'public' 
      AND table_name = 'disparos_meta' 
      AND constraint_type = 'FOREIGN KEY'
      AND constraint_name ILIKE '%debito%'
  ) LOOP
    EXECUTE 'ALTER TABLE public.disparos_meta DROP CONSTRAINT IF EXISTS ' || quote_ident(r.constraint_name);
  END LOOP;
END $$;

-- 3. Ensure public.disparos_meta exists with required columns if table was created fresh
CREATE TABLE IF NOT EXISTS public.disparos_meta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  acao_id UUID REFERENCES public.acoes_carteira(id) ON DELETE CASCADE,
  debito_id BIGINT,
  contribuinte_crc BIGINT,
  telefone_destino TEXT,
  status TEXT DEFAULT 'Processando',
  payload_enviado JSONB,
  mensagem_erro TEXT,
  meta_message_id TEXT,
  carteira_id UUID REFERENCES public.carteiras(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Enable RLS and setup permissive policies for authenticated and service_role
ALTER TABLE public.disparos_meta ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_disparos_meta" ON public.disparos_meta;
CREATE POLICY "authenticated_all_disparos_meta" ON public.disparos_meta
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_disparos_meta" ON public.disparos_meta;
CREATE POLICY "service_role_all_disparos_meta" ON public.disparos_meta
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_select_disparos_meta" ON public.disparos_meta;
CREATE POLICY "anon_select_disparos_meta" ON public.disparos_meta
  FOR SELECT TO anon USING (true);

-- 5. Ensure parameter_format column in whatsapp_templates
ALTER TABLE public.whatsapp_templates 
ADD COLUMN IF NOT EXISTS parameter_format TEXT DEFAULT 'auto';

-- 6. Ensure refis_2026_cadastro has parameter_format = 'named'
UPDATE public.whatsapp_templates
SET parameter_format = 'named'
WHERE nome_meta = 'refis_2026_cadastro';

-- 7. Ensure prorrogacao_contrato has parameter_format = 'positional'
UPDATE public.whatsapp_templates
SET parameter_format = 'positional'
WHERE nome_meta = 'prorrogacao_contrato';
