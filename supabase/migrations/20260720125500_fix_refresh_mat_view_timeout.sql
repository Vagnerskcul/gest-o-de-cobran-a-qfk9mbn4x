-- =====================================================
-- Fix statement timeout (57014) in refresh_mat_view_debitos
-- Increase local timeout to 300s and attempt CONCURRENTLY refresh
-- =====================================================

-- Ensure unique index exists for CONCURRENTLY refresh support
CREATE UNIQUE INDEX IF NOT EXISTS idx_mat_view_debitos_unique
  ON public.mat_view_debitos_agrupados ("IdGuia", "CodTributo", "ExercicioLancto", "IdOrigem", "IdDevedor");

-- Update refresh function: 300s timeout, attempt CONCURRENTLY with fallback to regular refresh
CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos()
RETURNS void AS $$
BEGIN
  SET LOCAL statement_timeout = '300s';
  BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mat_view_debitos_agrupados;
  EXCEPTION WHEN OTHERS THEN
    REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos() TO authenticated;

-- Update trigger function: 300s timeout with graceful error handling
CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos_agrupados()
RETURNS trigger AS $$
BEGIN
  SET LOCAL statement_timeout = '300s';
  REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Failed to refresh mat_view_debitos_agrupados: %', SQLERRM;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos_agrupados() TO authenticated;

-- Ensure triggers exist (idempotent)
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;
CREATE TRIGGER trg_refresh_mat_view_on_carteira_debitos
  AFTER INSERT OR DELETE ON public.carteira_debitos
  FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;
CREATE TRIGGER trg_refresh_mat_view_on_carteiras_update
  AFTER UPDATE OF status ON public.carteiras
  FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

-- Ensure SELECT permissions on the materialized view
GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;

-- Update planner statistics
ANALYZE public.mat_view_debitos_agrupados;
