-- =====================================================
-- Optimize bulk_associate_debitos: skip row-level trigger during bulk ops
--
-- Root cause: The row-level trigger `trg_update_debito_in_active_wallet`
-- fires for EACH row inserted into carteira_debitos. With thousands of rows,
-- this means thousands of individual SELECT + UPDATE queries against the
-- large Debitos table, causing statement timeout (~8s limit exceeded).
--
-- Fix: Use SET LOCAL to signal the trigger to skip during bulk operations.
-- The bulk function handles the UPDATE itself in a single set-based operation.
--
-- Also adds composite index on Debitos(IdGuia, in_active_wallet) for faster
-- filtering in the bulk UPDATE and NOT EXISTS subquery.
-- =====================================================

-- 1. Create composite index for faster bulk operations
CREATE INDEX IF NOT EXISTS idx_debitos_idguia_in_active_wallet
  ON public."Debitos" ("IdGuia", in_active_wallet);

-- 2. Update the row-level trigger function to skip during bulk operations
CREATE OR REPLACE FUNCTION public.update_debito_in_active_wallet()
RETURNS trigger AS $$
BEGIN
  IF current_setting('app.bulk_associate_in_progress', true) = 'true' THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.carteiras WHERE id = NEW.carteira_id AND status != 'Excluída') THEN
      UPDATE public."Debitos" SET in_active_wallet = true WHERE "IdGuia" = NEW.guia_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.carteira_debitos cd
      JOIN public.carteiras c ON cd.carteira_id = c.id
      WHERE cd.guia_id = OLD.guia_id AND c.status != 'Excluída'
    ) THEN
      UPDATE public."Debitos" SET in_active_wallet = false WHERE "IdGuia" = OLD.guia_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Rewrite bulk_associate_debitos: set-based, skips row-level trigger
CREATE OR REPLACE FUNCTION public.bulk_associate_debitos(
  p_carteira_id uuid,
  p_debito_ids bigint[]
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_inserted int;
  v_already_active int;
  v_total int;
BEGIN
  IF p_debito_ids IS NULL OR array_length(p_debito_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('inserted', 0, 'already_linked', 0, 'already_active', 0, 'total', 0);
  END IF;

  v_total := array_length(p_debito_ids, 1);

  -- Count already-active guia_ids BEFORE modification (single scan, uses composite index)
  SELECT COUNT(DISTINCT d."IdGuia") INTO v_already_active
  FROM public."Debitos" d
  WHERE d."IdGuia" = ANY(p_debito_ids)
    AND d.in_active_wallet = true;

  -- Signal the row-level trigger to skip — we handle the UPDATE ourselves in bulk
  SET LOCAL app.bulk_associate_in_progress = 'true';

  -- Set-based INSERT: only guia_ids not already in an active wallet
  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT p_carteira_id, guia_id
  FROM UNNEST(p_debito_ids) AS g(guia_id)
  WHERE NOT EXISTS (
    SELECT 1 FROM public."Debitos" d
    WHERE d."IdGuia" = g.guia_id
      AND d.in_active_wallet = true
  )
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  -- Single set-based UPDATE: mark all input guia_ids as in_active_wallet
  UPDATE public."Debitos"
  SET in_active_wallet = true
  WHERE "IdGuia" = ANY(p_debito_ids)
    AND COALESCE(in_active_wallet, false) = false;

  SET LOCAL app.bulk_associate_in_progress = 'false';

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'already_linked', GREATEST(v_total - v_inserted - v_already_active, 0),
    'already_active', v_already_active,
    'total', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) TO authenticated;

-- 4. Ensure refresh_mat_view_debitos is async-safe with generous timeout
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

-- 5. Ensure no synchronous mat view refresh triggers exist
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;

-- 6. Recreate row-level trigger with the updated function
DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet ON public.carteira_debitos;
CREATE TRIGGER trg_update_debito_in_active_wallet
AFTER INSERT OR DELETE ON public.carteira_debitos
FOR EACH ROW EXECUTE FUNCTION public.update_debito_in_active_wallet();

-- 7. Recreate carteira status change trigger
CREATE OR REPLACE FUNCTION public.update_debitos_on_carteira_status_change()
RETURNS trigger AS $$
BEGIN
  IF OLD.status != NEW.status THEN
    IF NEW.status = 'Excluída' THEN
      UPDATE public."Debitos" d
      SET in_active_wallet = false
      WHERE d."IdGuia" IN (
        SELECT cd.guia_id FROM public.carteira_debitos cd WHERE cd.carteira_id = NEW.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.carteira_debitos cd2
        JOIN public.carteiras c2 ON cd2.carteira_id = c2.id
        WHERE cd2.guia_id = d."IdGuia" AND c2.status != 'Excluída' AND c2.id != NEW.id
      );
    ELSIF OLD.status = 'Excluída' AND NEW.status != 'Excluída' THEN
      UPDATE public."Debitos" d
      SET in_active_wallet = true
      WHERE d."IdGuia" IN (
        SELECT cd.guia_id FROM public.carteira_debitos cd WHERE cd.carteira_id = NEW.id
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_update_debitos_on_carteira_status_change ON public.carteiras;
CREATE TRIGGER trg_update_debitos_on_carteira_status_change
AFTER UPDATE ON public.carteiras
FOR EACH ROW EXECUTE FUNCTION public.update_debitos_on_carteira_status_change();
