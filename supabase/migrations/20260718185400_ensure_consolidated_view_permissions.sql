-- Ensure SELECT permissions on consolidated views for all roles
-- Required for the Edge Function (service role) to query taxpayer-level
-- consolidated debt totals from mat_view_debitos_agrupados

GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;
GRANT SELECT ON public.mat_view_debitos_agrupados TO service_role;

GRANT SELECT ON public.view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.view_debitos_agrupados TO anon;
GRANT SELECT ON public.view_debitos_agrupados TO service_role;

ANALYZE public.mat_view_debitos_agrupados;
