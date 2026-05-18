-- Add FULL permissions policies for Contribuintes and related core tables to allow manual corrections and higienizacao
DROP POLICY IF EXISTS "authenticated_all_contribuintes" ON public."Contribuintes";
CREATE POLICY "authenticated_all_contribuintes" ON public."Contribuintes"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_fisicos" ON public."Fisicos";
CREATE POLICY "authenticated_all_fisicos" ON public."Fisicos"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_fisico_outros" ON public."Fisico_outros";
CREATE POLICY "authenticated_all_fisico_outros" ON public."Fisico_outros"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_debitos_imoveis" ON public."Debitos_imoveis";
CREATE POLICY "authenticated_all_debitos_imoveis" ON public."Debitos_imoveis"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
