-- Ensure SELECT permissions on both aggregated views for authenticated and anon roles
-- Required so the Edge Function and frontend queries can retrieve consolidated debt data

GRANT SELECT ON public.view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.view_debitos_agrupados TO anon;

GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;

-- Ensure the refresh function is executable by authenticated users
GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos() TO authenticated;

-- Update planner statistics
ANALYZE public.mat_view_debitos_agrupados;
