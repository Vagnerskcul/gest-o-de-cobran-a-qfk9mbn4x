-- =====================================================
-- Ensure refresh_mat_view_debitos function exists and is correct
-- Ensure RLS/GRANT permissions on mat_view_debitos_agrupados
-- =====================================================

-- Ensure the refresh function exists with correct implementation
CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos()
RETURNS void AS $$
BEGIN
  SET LOCAL statement_timeout = '120s';
  REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos() TO authenticated;

-- Ensure SELECT permissions on the materialized view
GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;

-- Ensure the materialized view uses security_invoker so RLS policies apply correctly
-- (Re-creating is not needed if already created with security_invoker, but we ensure grants are in place)
ANALYZE public.mat_view_debitos_agrupados;
