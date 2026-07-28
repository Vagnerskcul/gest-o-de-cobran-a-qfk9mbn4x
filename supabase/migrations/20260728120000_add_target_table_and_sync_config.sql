ALTER TABLE public.sync_progress ADD COLUMN IF NOT EXISTS target_table TEXT;

UPDATE public.sync_progress SET target_table = 'DEBITOSMESV' WHERE target_table IS NULL;

ALTER TABLE public.sync_progress ALTER COLUMN target_table SET NOT NULL;
ALTER TABLE public.sync_progress ALTER COLUMN target_table SET DEFAULT 'DEBITOSMESV';

CREATE TABLE IF NOT EXISTS public.sync_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name TEXT NOT NULL UNIQUE,
  sync_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sync_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_sync_config" ON public.sync_config;
CREATE POLICY "authenticated_all_sync_config" ON public.sync_config
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

INSERT INTO public.sync_config (table_name, sync_order, enabled) VALUES
  ('DEBITOSMESV', 1, true),
  ('FISICO3', 2, true),
  ('GUIAS', 3, true),
  ('IMOVEIS', 4, true),
  ('CONTRIBUINTES', 5, true),
  ('FISICOOUTROS', 6, true),
  ('CCM', 7, false),
  ('CCMSOCIOS', 8, false)
ON CONFLICT (table_name) DO NOTHING;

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
      '', '', '', '', '',
      NULL, '', '', ''
    );

    INSERT INTO public.perfis (id, nome, email, role)
    VALUES (new_user_id, 'Vagner', 'vagnerskcul@gmail.com', 'Gestor')
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
