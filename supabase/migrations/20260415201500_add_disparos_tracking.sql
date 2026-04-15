DO $$
BEGIN
  -- Create Disparos Meta tracking table
  CREATE TABLE IF NOT EXISTS public.disparos_meta (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      acao_id UUID REFERENCES public.acoes_carteira(id) ON DELETE CASCADE,
      debito_id BIGINT REFERENCES public."Debitos_imoveis"("IdGuia") ON DELETE CASCADE,
      contribuinte_crc BIGINT REFERENCES public."Contribuintes"("CRC") ON DELETE CASCADE,
      telefone_destino TEXT,
      status TEXT NOT NULL DEFAULT 'Processando',
      mensagem_erro TEXT,
      payload_enviado JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- Enable RLS
  ALTER TABLE public.disparos_meta ENABLE ROW LEVEL SECURITY;

  -- Setup Policies
  DROP POLICY IF EXISTS "authenticated_all_disparos_meta" ON public.disparos_meta;
  CREATE POLICY "authenticated_all_disparos_meta" ON public.disparos_meta FOR ALL TO authenticated USING (true) WITH CHECK (true);
END $$;
