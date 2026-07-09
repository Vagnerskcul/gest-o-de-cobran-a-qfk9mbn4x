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
      '{"name": "Vagner"}',
      false, 'authenticated', 'authenticated',
      '', '', '', '', '', NULL, '', '', ''
    );

    INSERT INTO public.perfis (id, email, nome, role)
    VALUES (new_user_id, 'vagnerskcul@gmail.com', 'Vagner', 'Admin')
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

-- Fix RLS for Debitos
DROP POLICY IF EXISTS "authenticated_all_debitos" ON public."Debitos";
DROP POLICY IF EXISTS "authenticated_all_Debitos" ON public."Debitos";
CREATE POLICY "authenticated_all_debitos" ON public."Debitos" FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Fix RLS for sync_progress
DROP POLICY IF EXISTS "authenticated_all_sync_progress" ON public.sync_progress;
DROP POLICY IF EXISTS "authenticated_select_sync_progress" ON public.sync_progress;
DROP POLICY IF EXISTS "authenticated_insert_sync_progress" ON public.sync_progress;
DROP POLICY IF EXISTS "authenticated_update_sync_progress" ON public.sync_progress;
DROP POLICY IF EXISTS "authenticated_delete_sync_progress" ON public.sync_progress;
CREATE POLICY "authenticated_all_sync_progress" ON public.sync_progress FOR ALL TO authenticated USING (true) WITH CHECK (true);
