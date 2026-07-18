-- Fix bulk_associate_debitos: use correct column name 'guia_id' (not 'debito_id')
-- The carteira_debitos table has column 'guia_id', not 'debito_id'

DROP FUNCTION IF EXISTS public.bulk_associate_debitos(uuid, bigint[]);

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

  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT p_carteira_id, UNNEST(p_debito_ids)
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'already_linked', v_total - v_inserted,
    'total', v_total
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) TO authenticated;

-- Ensure the initial admin user has role 'admin' in perfis
UPDATE public.perfis
SET role = 'admin'
WHERE email = 'vagnerskcul@gmail.com' AND role != 'admin';
