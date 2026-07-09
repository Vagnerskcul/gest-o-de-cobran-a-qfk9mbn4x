-- Ensure RLS on Debitos
ALTER TABLE public."Debitos" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_Debitos" ON public."Debitos";
CREATE POLICY "authenticated_all_Debitos" ON public."Debitos"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Ensure RLS on Tributos
ALTER TABLE public."Tributos" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_Tributos" ON public."Tributos";
CREATE POLICY "authenticated_all_Tributos" ON public."Tributos"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Ensure RLS on Fisicos
ALTER TABLE public."Fisicos" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_Fisicos" ON public."Fisicos";
CREATE POLICY "authenticated_all_Fisicos" ON public."Fisicos"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Ensure RLS on Guias
ALTER TABLE public."Guias" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_Guias" ON public."Guias";
CREATE POLICY "authenticated_all_Guias" ON public."Guias"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Ensure reset_debt_data function exists
CREATE OR REPLACE FUNCTION public.reset_debt_data()
RETURNS void AS $$
BEGIN
  TRUNCATE TABLE public.disparos_meta CASCADE;
  TRUNCATE TABLE public.acao_debitos CASCADE;
  TRUNCATE TABLE public.acoes_carteira CASCADE;
  TRUNCATE TABLE public.baixas_debitos CASCADE;
  TRUNCATE TABLE public.ocorrencias_debito CASCADE;
  TRUNCATE TABLE public.processos_enriquecimento CASCADE;
  TRUNCATE TABLE public.carteira_debitos CASCADE;
  TRUNCATE TABLE public.carteiras CASCADE;
  TRUNCATE TABLE public."Debitos" CASCADE;
  TRUNCATE TABLE public."Guias" CASCADE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

REVOKE ALL ON FUNCTION public.reset_debt_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_debt_data() TO authenticated;

-- Ensure admin user exists (idempotent)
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
