-- =====================================================
-- Optimize bulk_associate_debitos and decouple mat view refresh
-- 1. Drop synchronous mat view refresh triggers (cause statement timeouts)
-- 2. Ensure bulk_associate_debitos is pure INSERT + UPDATE (no mat view refresh)
-- 3. Keep lightweight row-level triggers for in_active_wallet sync
-- 4. Ensure refresh_mat_view_debitos exists for async/fire-and-forget invocation
-- 5. Ensure seed user
-- =====================================================

-- 1. Drop synchronous mat view refresh triggers that cause statement timeouts
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;

-- 2. Ensure bulk_associate_debitos is a pure INSERT + UPDATE (no mat view refresh inside)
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

  SELECT COUNT(DISTINCT d."IdGuia") INTO v_already_active
  FROM public."Debitos" d
  WHERE d."IdGuia" = ANY(p_debito_ids)
    AND COALESCE(d.in_active_wallet, false) = true;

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

-- 3. Ensure refresh_mat_view_debitos function exists for async invocation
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

-- 4. Keep lightweight row-level trigger: update_debito_in_active_wallet
-- This is a fast boolean UPDATE, no mat view refresh — safe for row-level
CREATE OR REPLACE FUNCTION public.update_debito_in_active_wallet()
RETURNS trigger AS $$
BEGIN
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

DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet ON public.carteira_debitos;
CREATE TRIGGER trg_update_debito_in_active_wallet
AFTER INSERT OR DELETE ON public.carteira_debitos
FOR EACH ROW EXECUTE FUNCTION public.update_debito_in_active_wallet();

-- 5. Keep lightweight row-level trigger: update_debitos_on_carteira_status_change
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

-- 6. Ensure seed user (idempotent)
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
  END IF;
END $$;
