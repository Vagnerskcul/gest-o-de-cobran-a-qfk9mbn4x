-- =====================================================
-- Refresh mat_view_debitos_agrupados after the IdDevedor backfill
-- Split into its own migration to avoid HTTP 524 timeouts
-- when combined with the batched UPDATE loop.
-- Idempotent: safe to run multiple times.
-- =====================================================

SET statement_timeout = '120s';

DO $$
BEGIN
  BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mat_view_debitos_agrupados;
  EXCEPTION WHEN OTHERS THEN
    REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
  END;
END $$;

SET statement_timeout = DEFAULT;
