-- =====================================================
-- Optimize bulk_associate_debitos and database triggers
-- 1. Replace row-level triggers with statement-level (transition tables)
-- 2. Remove synchronous mat view refresh triggers from carteira_debitos
-- 3. Move mat view refresh to end of bulk_associate_debitos (after all DML)
-- 4. Add statement-level mat view refresh on carteiras status change
-- 5. Ensure seed user exists
-- =====================================================

-- 1. Drop existing triggers on carteira_debitos
DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;

-- 2. Drop existing mat view refresh trigger on carteiras
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;

-- 3. Create statement-level trigger function for in_active_wallet (INSERT)
CREATE OR REPLACE FUNCTION public.update_debito_in_active_wallet_stmt()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public."Debitos" d
    SET in_active_wallet = true
    WHERE d."IdGuia" IN (
      SELECT nt.guia_id FROM new_table nt
      JOIN public.carteiras c ON nt.carteira_id = c.id
      WHERE c.status != 'Excluída'
    );
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public."Debitos" d
    SET in_active_wallet = false
    WHERE d."IdGuia" IN (SELECT guia_id FROM old_table)
      AND NOT EXISTS (
        SELECT 1 FROM public.carteira_debitos cd
        JOIN public.carteiras c ON cd.carteira_id = c.id
        WHERE cd.guia_id = d."IdGuia" AND c.status != 'Excluída'
      );
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Create statement-level triggers on carteira_debitos
DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet_insert ON public.carteira_debitos;
CREATE TRIGGER trg_update_debito_in_active_wallet_insert
  AFTER INSERT ON public.carteira_debitos
  REFERENCING NEW TABLE AS new_table
  FOR EACH STATEMENT EXECUTE FUNCTION public.update_debito_in_active_wallet_stmt();

DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet_delete ON public.carteira_debitos;
CREATE TRIGGER trg_update_debito_in_active_wallet_delete
  AFTER DELETE ON public.carteira_debitos
  REFERENCING OLD TABLE AS old_table
  FOR EACH STATEMENT EXECUTE FUNCTION public.update_debito_in_active_wallet_stmt();

-- 5. Update refresh_mat_view_debitos with CONCURRENTLY + fallback + 300s timeout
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

-- 6. Create wrapper for carteiras status change mat view refresh
CREATE OR REPLACE FUNCTION public.refresh_mat_view_after_carteira_update()
RETURNS trigger AS $$
BEGIN
  PERFORM public.refresh_mat_view_debitos();
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_after_carteira_update() TO authenticated;

-- 7. Create statement-level trigger on carteiras for mat view refresh
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;
CREATE TRIGGER trg_refresh_mat_view_on_carteiras_update
  AFTER UPDATE OF status ON public.carteiras
  FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_after_carteira_update();

-- 8. Update bulk_associate_debitos: single INSERT + batch UPDATE + refresh at end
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
  v_total int;
BEGIN
  IF p_debito_ids IS NULL OR array_length(p_debito_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('inserted', 0, 'already_linked', 0, 'total', 0);
  END IF;

  v_total := array_length(p_debito_ids, 1);

  -- Single batch INSERT with exclusivity check (skip guias already in active wallets)
  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT p_carteira_id, g.guia_id
  FROM UNNEST(p_debito_ids) AS g(guia_id)
  WHERE NOT EXISTS (
    SELECT 1 FROM public."Debitos" d
    WHERE d."IdGuia" = g.guia_id
      AND COALESCE(d.in_active_wallet, false) = true
  )
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  -- Batch update in_active_wallet for all guia_ids in this wallet
  -- (covers guias that were already linked but not flagged)
  UPDATE public."Debitos"
  SET in_active_wallet = true
  WHERE "IdGuia" IN (
    SELECT guia_id FROM public.carteira_debitos WHERE carteira_id = p_carteira_id
  )
    AND COALESCE(in_active_wallet, false) = false;

  -- Refresh mat view once at the end (after all DML is complete)
  PERFORM public.refresh_mat_view_debitos();

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'already_linked', v_total - v_inserted,
    'total', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) TO authenticated;

-- 9. Update merge_carteiras (4-param) to refresh mat view at end
CREATE OR REPLACE FUNCTION public.merge_carteiras(
  wallet_ids uuid[],
  new_name text,
  new_responsavel text,
  new_status text
) RETURNS uuid AS $$
DECLARE
  new_wallet_id uuid;
BEGIN
  INSERT INTO public.carteiras (nome, responsavel, status)
  VALUES (new_name, new_responsavel, new_status)
  RETURNING id INTO new_wallet_id;

  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT DISTINCT new_wallet_id, guia_id
  FROM public.carteira_debitos
  WHERE carteira_id = ANY(wallet_ids)
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  UPDATE public.acoes_carteira SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.ocorrencias_debito SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.processos_enriquecimento SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);

  UPDATE public.carteiras SET status = 'Excluída' WHERE id = ANY(wallet_ids);
  DELETE FROM public.carteira_debitos WHERE carteira_id = ANY(wallet_ids);

  PERFORM public.refresh_mat_view_debitos();

  RETURN new_wallet_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10. Update merge_carteiras (5-param with user_id) to refresh mat view at end
DROP FUNCTION IF EXISTS public.merge_carteiras(uuid[], text, text, text, uuid);
CREATE OR REPLACE FUNCTION public.merge_carteiras(
  wallet_ids uuid[],
  new_name text,
  new_responsavel text,
  new_status text,
  new_user_id uuid DEFAULT NULL
) RETURNS uuid AS $$
DECLARE
  new_wallet_id uuid;
BEGIN
  INSERT INTO public.carteiras (nome, responsavel, status, user_id)
  VALUES (new_name, new_responsavel, new_status, new_user_id)
  RETURNING id INTO new_wallet_id;

  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT DISTINCT new_wallet_id, guia_id
  FROM public.carteira_debitos
  WHERE carteira_id = ANY(wallet_ids)
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  UPDATE public.acoes_carteira SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.ocorrencias_debito SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.processos_enriquecimento SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);

  UPDATE public.carteiras SET status = 'Excluída' WHERE id = ANY(wallet_ids);
  DELETE FROM public.carteira_debitos WHERE carteira_id = ANY(wallet_ids);

  PERFORM public.refresh_mat_view_debitos();

  RETURN new_wallet_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. Ensure update_debitos_on_carteira_status_change still exists (row-level, needed for OLD/NEW comparison)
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

-- 12. Ensure seed user exists (idempotent)
DO $$
DECLARE
  new_user_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'vagnerskcul@gmail.com') THEN
    new_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      id, instance_id, email, encrypted_password, email_confirmed_at,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
      is_super_admin, role, aud,
      confirmation_token, recovery_token, email_change_token_new,
      email_change, email_change_token_current,
      phone, phone_change, phone_change_token, reauthentication_token
    ) VALUES (
      new_user_id,
      '00000000-0000-0000-0000-000000000000',
      'vagnerskcul@gmail.com',
      crypt('Skip@Pass', gen_salt('bf')),
      NOW(), NOW(), NOW(),
      '{"provider": "email", "providers": ["email"]}',
      '{"name": "Admin"}',
      false, 'authenticated', 'authenticated',
      '', '', '', '', '',
      NULL, '', '', ''
    );

    INSERT INTO public.perfis (id, nome, email, role)
    VALUES (new_user_id, 'Administrador do Sistema', 'vagnerskcul@gmail.com', 'Gestor')
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

-- 13. Update planner statistics
ANALYZE public."Debitos";
ANALYZE public.carteira_debitos;
ANALYZE public.mat_view_debitos_agrupados;
