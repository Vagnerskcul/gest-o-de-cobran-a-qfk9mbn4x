-- Create a high-performance bulk association function
-- Accepts a wallet ID and an array of debt (parcela) IDs
-- Performs a single INSERT ... ON CONFLICT DO NOTHING for idempotency
-- Runs as SECURITY INVOKER so RLS policies on carteira_debitos apply to the caller

CREATE OR REPLACE FUNCTION public.bulk_associate_debitos(
  p_carteira_id uuid,
  p_debito_ids bigint[]
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $function$
DECLARE
  v_inserted int;
  v_total int;
BEGIN
  IF p_debito_ids IS NULL OR array_length(p_debito_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('inserted', 0, 'already_linked', 0, 'total', 0);
  END IF;

  v_total := array_length(p_debito_ids, 1);

  INSERT INTO public.carteira_debitos (carteira_id, debito_id)
  SELECT p_carteira_id, UNNEST(p_debito_ids)
  ON CONFLICT (carteira_id, debito_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'already_linked', v_total - v_inserted,
    'total', v_total
  );
END;
$function$;

-- Restrict execution to authenticated users only
REVOKE ALL ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) TO authenticated;
