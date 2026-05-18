-- 1. Create RPC for merging wallets
CREATE OR REPLACE FUNCTION public.merge_carteiras(
  wallet_ids uuid[],
  new_name text,
  new_responsavel text,
  new_status text
) RETURNS uuid AS $BODY$
DECLARE
  new_wallet_id uuid;
BEGIN
  -- Insert new wallet
  INSERT INTO public.carteiras (nome, responsavel, status)
  VALUES (new_name, new_responsavel, new_status)
  RETURNING id INTO new_wallet_id;

  -- Move debits (avoid duplicates)
  INSERT INTO public.carteira_debitos (carteira_id, debito_id)
  SELECT DISTINCT new_wallet_id, debito_id
  FROM public.carteira_debitos
  WHERE carteira_id = ANY(wallet_ids)
  ON CONFLICT DO NOTHING;

  -- Move actions and occurrences
  UPDATE public.acoes_carteira SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.ocorrencias_debito SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.processos_enriquecimento SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);

  -- Mark old wallets as deleted and remove their debits so they return to the available pool
  UPDATE public.carteiras SET status = 'Excluída' WHERE id = ANY(wallet_ids);
  DELETE FROM public.carteira_debitos WHERE carteira_id = ANY(wallet_ids);

  RETURN new_wallet_id;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Clean up duplicates in carteira_debitos
DO $BODY$
BEGIN
  WITH Ranked AS (
    SELECT cd.carteira_id, cd.debito_id, c.created_at,
           ROW_NUMBER() OVER(PARTITION BY cd.debito_id ORDER BY c.created_at ASC) as rn
    FROM public.carteira_debitos cd
    JOIN public.carteiras c ON c.id = cd.carteira_id
    WHERE c.status != 'Excluída'
  )
  DELETE FROM public.carteira_debitos
  WHERE (carteira_id, debito_id) IN (
    SELECT carteira_id, debito_id FROM Ranked WHERE rn > 1
  );
END $BODY$;
