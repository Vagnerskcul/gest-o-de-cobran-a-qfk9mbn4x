DO $$
BEGIN
  -- Create Ações Carteira
  CREATE TABLE IF NOT EXISTS public.acoes_carteira (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      carteira_id UUID REFERENCES public.carteiras(id) ON DELETE CASCADE,
      tipo_acao TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Agendada',
      data_agendada TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- Create Ação Débitos relation
  CREATE TABLE IF NOT EXISTS public.acao_debitos (
      acao_id UUID REFERENCES public.acoes_carteira(id) ON DELETE CASCADE,
      debito_id BIGINT REFERENCES public."Debitos_imoveis"("IdGuia") ON DELETE CASCADE,
      PRIMARY KEY (acao_id, debito_id)
  );

  -- Enable RLS
  ALTER TABLE public.acoes_carteira ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.acao_debitos ENABLE ROW LEVEL SECURITY;

  -- Setup Policies
  DROP POLICY IF EXISTS "authenticated_all_acoes_carteira" ON public.acoes_carteira;
  CREATE POLICY "authenticated_all_acoes_carteira" ON public.acoes_carteira FOR ALL TO authenticated USING (true) WITH CHECK (true);

  DROP POLICY IF EXISTS "authenticated_all_acao_debitos" ON public.acao_debitos;
  CREATE POLICY "authenticated_all_acao_debitos" ON public.acao_debitos FOR ALL TO authenticated USING (true) WITH CHECK (true);
END $$;
