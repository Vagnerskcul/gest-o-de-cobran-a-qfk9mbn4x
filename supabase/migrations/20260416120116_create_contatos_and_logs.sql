CREATE TABLE IF NOT EXISTS public.contatos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contribuinte_crc BIGINT NOT NULL REFERENCES public."Contribuintes"("CRC") ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('telefone_fixo', 'telefone_celular', 'email', 'outro')),
  valor TEXT NOT NULL,
  principal BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contatos_crc ON public.contatos(contribuinte_crc);

CREATE TABLE IF NOT EXISTS public.logs_higienizacao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contribuinte_crc BIGINT REFERENCES public."Contribuintes"("CRC") ON DELETE CASCADE,
  acao TEXT NOT NULL,
  detalhes JSONB,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.contatos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_contatos" ON public.contatos;
CREATE POLICY "authenticated_all_contatos" ON public.contatos FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.logs_higienizacao ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_logs_higienizacao" ON public.logs_higienizacao;
CREATE POLICY "authenticated_all_logs_higienizacao" ON public.logs_higienizacao FOR ALL TO authenticated USING (true) WITH CHECK (true);
