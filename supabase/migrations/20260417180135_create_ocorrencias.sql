CREATE TABLE IF NOT EXISTS public.ocorrencias_debito (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    debito_id BIGINT NOT NULL REFERENCES public."Debitos_imoveis"("IdGuia") ON DELETE CASCADE,
    carteira_id UUID REFERENCES public.carteiras(id) ON DELETE CASCADE,
    etapa TEXT NOT NULL,
    descricao TEXT NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.ocorrencias_debito ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_ocorrencias_debito" ON public.ocorrencias_debito;
CREATE POLICY "authenticated_all_ocorrencias_debito" ON public.ocorrencias_debito
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
