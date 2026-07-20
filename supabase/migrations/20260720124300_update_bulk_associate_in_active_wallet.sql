-- =====================================================
-- Update bulk_associate_debitos to:
-- 1. Set in_active_wallet = true on Debitos for associated guias
-- 2. Prevent re-association of guias already in an active wallet
-- 3. Support 5000+ IDs in a single call without timeout
-- =====================================================

DROP FUNCTION IF EXISTS public.bulk_associate_debitos(uuid, bigint[]);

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

  -- Count guias already in an active wallet (these will be skipped)
  SELECT COUNT(DISTINCT d."IdGuia") INTO v_already_active
  FROM public."Debitos" d
  WHERE d."IdGuia" = ANY(p_debito_ids)
    AND COALESCE(d.in_active_wallet, false) = true;

  -- Insert into carteira_debitos only guias NOT already in an active wallet
  -- ON CONFLICT handles guias already linked to THIS wallet
  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT p_carteira_id, g.guia_id
  FROM UNNEST(p_debito_ids) AS g(guia_id)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public."Debitos" d
    WHERE d."IdGuia" = g.guia_id
      AND COALESCE(d.in_active_wallet, false) = true
  )
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  -- Mark all associated debitos as in_active_wallet = true
  -- Only update rows that are not already active (idempotent)
  UPDATE public."Debitos"
  SET in_active_wallet = true
  WHERE "IdGuia" = ANY(p_debito_ids)
    AND COALESCE(in_active_wallet, false) = false;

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
