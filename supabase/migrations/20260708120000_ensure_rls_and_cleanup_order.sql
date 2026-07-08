CREATE TABLE IF NOT EXISTS public."Guias" (
  "IdGuia" BIGINT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public."Guias" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_Guias" ON public."Guias";
CREATE POLICY "authenticated_all_Guias" ON public."Guias"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_Debitos" ON public."Debitos";
CREATE POLICY "authenticated_all_Debitos" ON public."Debitos"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.reset_debt_data()
RETURNS void AS $$
BEGIN
  TRUNCATE TABLE public.disparos_meta CASCADE;
  TRUNCATE TABLE public.acao_debitos CASCADE;
  TRUNCATE TABLE public.acoes_carteira CASCADE;
  TRUNCATE TABLE public.baixas_debitos CASCADE;
  TRUNCATE TABLE public.ocorrencias_debito CASCADE;
  TRUNCATE TABLE public.processos_enriquecimento CASCADE;
  TRUNCATE TABLE public.carteira_debitos CASCADE;
  TRUNCATE TABLE public.carteiras CASCADE;
  TRUNCATE TABLE public."Debitos" CASCADE;
  TRUNCATE TABLE public."Guias" CASCADE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

REVOKE ALL ON FUNCTION public.reset_debt_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_debt_data() TO authenticated;
