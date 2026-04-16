CREATE TABLE IF NOT EXISTS public.processos_enriquecimento (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  carteira_id UUID REFERENCES public.carteiras(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'Aguardando Importação',
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.processos_enriquecimento ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_processos_enriquecimento" ON public.processos_enriquecimento;
CREATE POLICY "authenticated_all_processos_enriquecimento" ON public.processos_enriquecimento FOR ALL TO authenticated USING (true) WITH CHECK (true);
