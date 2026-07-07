-- Ensure RLS policies allow service-role/edge-function access to disparos_meta and ocorrencias_debito

-- disparos_meta: allow authenticated full access (edge function uses service role which bypasses RLS,
-- but ensure policies exist for client-side access too)
DROP POLICY IF EXISTS "authenticated_all_disparos_meta" ON public.disparos_meta;
CREATE POLICY "authenticated_all_disparos_meta" ON public.disparos_meta
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ocorrencias_debito: allow authenticated full access
DROP POLICY IF EXISTS "authenticated_all_ocorrencias_debito" ON public.ocorrencias_debito;
CREATE POLICY "authenticated_all_ocorrencias_debito" ON public.ocorrencias_debito
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
