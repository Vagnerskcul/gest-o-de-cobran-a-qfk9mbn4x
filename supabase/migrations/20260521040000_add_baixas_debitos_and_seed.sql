DO $$
BEGIN
  CREATE TABLE IF NOT EXISTS public.baixas_debitos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    debito_id BIGINT NOT NULL,
    valor_pago REAL NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_baixas_debitos_debito FOREIGN KEY (debito_id) REFERENCES public."Debitos"("IdGuia") ON DELETE CASCADE
  );
  
  ALTER TABLE public.baixas_debitos ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "authenticated_all_baixas_debitos" ON public.baixas_debitos;
  CREATE POLICY "authenticated_all_baixas_debitos" ON public.baixas_debitos
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
END $$;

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
      '', '', '', '', '', NULL, '', '', ''
    );
  END IF;
END $$;
