-- =====================================================
-- Drop synchronous mat_view refresh triggers to prevent
-- statement timeouts (HTTP 500 / code 57014) during
-- bulk_associate_debitos RPC calls.
-- The mat view is now refreshed asynchronously via the
-- refresh_mat_view_debitos() RPC called fire-and-forget
-- from the frontend after association succeeds.
-- =====================================================

-- 1. Drop mat view refresh trigger on carteira_debitos (main culprit)
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;

-- 2. Drop mat view refresh trigger on carteiras status update
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;

-- 3. Recreate bulk_associate_debitos — strictly INSERT-only, no side effects
CREATE OR REPLACE FUNCTION public.bulk_associate_debitos(
  p_carteira_id uuid,
  p_guia_ids bigint[]
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_inserted int;
  v_total int;
BEGIN
  IF p_guia_ids IS NULL OR array_length(p_guia_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('inserted', 0, 'already_linked', 0, 'total', 0);
  END IF;

  v_total := array_length(p_guia_ids, 1);

  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT p_carteira_id, UNNEST(p_guia_ids)
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'already_linked', v_total - v_inserted,
    'total', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) TO authenticated;

-- 4. Ensure refresh_mat_view_debitos exists for async invocation
--    (already created in prior migration, recreate to be safe)
CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos()
RETURNS void AS $$
BEGIN
  SET LOCAL statement_timeout = '120s';
  REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos() TO authenticated;
