-- Migration: Fix admin permissions and reset password
-- Ensure Vagner and administrators are properly identified in public.perfis and auth functions

-- 1. Ensure Vagner has a profile in public.perfis with role 'Administrador'
DO $$
DECLARE
  v_vagner_id uuid;
BEGIN
  -- Get vagnerskcul@gmail.com id from auth.users
  SELECT id INTO v_vagner_id FROM auth.users WHERE lower(email) = 'vagnerskcul@gmail.com';
  
  IF v_vagner_id IS NOT NULL THEN
    INSERT INTO public.perfis (id, email, nome, role, ativo, cpf)
    VALUES (
      v_vagner_id,
      'vagnerskcul@gmail.com',
      'Vagner (Administrador)',
      'Administrador',
      true,
      '000.000.000-00'
    )
    ON CONFLICT (id) DO UPDATE
    SET 
      role = 'Administrador',
      ativo = true,
      nome = CASE 
        WHEN public.perfis.nome IS NULL OR public.perfis.nome = '' THEN 'Vagner (Administrador)'
        ELSE public.perfis.nome 
      END;
  END IF;

  -- Backfill any missing profiles for all existing auth.users
  INSERT INTO public.perfis (id, email, nome, role, ativo)
  SELECT 
    u.id, 
    u.email, 
    COALESCE(u.raw_user_meta_data->>'name', split_part(u.email, '@', 1)), 
    CASE 
      WHEN lower(u.email) = 'vagnerskcul@gmail.com' THEN 'Administrador' 
      ELSE 'Operador' 
    END, 
    true
  FROM auth.users u
  LEFT JOIN public.perfis p ON p.id = u.id
  WHERE p.id IS NULL
  ON CONFLICT (id) DO NOTHING;

  -- Ensure any existing user with 'Gestor' or 'admin' is updated to 'Administrador'
  UPDATE public.perfis
  SET role = 'Administrador'
  WHERE lower(role) IN ('gestor', 'admin');
END $$;

-- 2. Helper function to check if a user is an Administrator
CREATE OR REPLACE FUNCTION public.is_admin(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, auth
AS $$
DECLARE
  v_role text;
  v_email text;
  v_is_super boolean;
  v_meta_role text;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  -- Check in public.perfis
  SELECT role, email INTO v_role, v_email
  FROM public.perfis
  WHERE id = p_user_id;

  IF lower(trim(coalesce(v_role, ''))) IN ('administrador', 'gestor', 'admin') THEN
    RETURN true;
  END IF;

  -- Check in auth.users directly as fallback
  SELECT 
    email, 
    is_super_admin,
    COALESCE(raw_app_meta_data->>'role', raw_user_meta_data->>'role')
  INTO v_email, v_is_super, v_meta_role
  FROM auth.users
  WHERE id = p_user_id;

  IF v_is_super = true THEN
    RETURN true;
  END IF;

  IF lower(trim(coalesce(v_email, ''))) = 'vagnerskcul@gmail.com' THEN
    RETURN true;
  END IF;

  IF lower(trim(coalesce(v_meta_role, ''))) IN ('administrador', 'gestor', 'admin') THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_admin TO authenticated, anon;

-- 3. Trigger to automatically create profile for new auth users
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  INSERT INTO public.perfis (id, email, nome, role, ativo)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    CASE 
      WHEN lower(NEW.email) = 'vagnerskcul@gmail.com' THEN 'Administrador' 
      ELSE 'Operador' 
    END,
    true
  )
  ON CONFLICT (id) DO UPDATE
  SET 
    email = EXCLUDED.email,
    nome = COALESCE(public.perfis.nome, EXCLUDED.nome),
    role = CASE 
      WHEN lower(NEW.email) = 'vagnerskcul@gmail.com' THEN 'Administrador'
      ELSE public.perfis.role
    END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 4. RPC: Reset password by admin
CREATE OR REPLACE FUNCTION public.reset_user_password_by_admin(
  p_user_id uuid,
  p_new_password text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_id uuid;
  v_encrypted_pw text;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  -- Verificar se o chamador é Administrador
  IF NOT public.is_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Acesso negado: apenas Administradores podem redefinir senhas.';
  END IF;

  IF p_new_password IS NULL OR length(trim(p_new_password)) < 6 THEN
    RAISE EXCEPTION 'A senha deve ter no mínimo 6 caracteres.';
  END IF;

  -- Criptografar nova senha usando bcrypt (extensão pgcrypto)
  v_encrypted_pw := extensions.crypt(trim(p_new_password), extensions.gen_salt('bf'));

  UPDATE auth.users
  SET 
    encrypted_password = v_encrypted_pw,
    updated_at = now()
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário não encontrado na base de autenticação.';
  END IF;

  RETURN json_build_object(
    'sucesso', true,
    'mensagem', 'Senha atualizada com sucesso.'
  );
END;
$$;

-- 5. RPC: Update user by admin
CREATE OR REPLACE FUNCTION public.update_user_by_admin(
  p_user_id uuid,
  p_nome text,
  p_role text,
  p_ativo boolean DEFAULT true
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_id uuid;
  v_normalized_role text;
  v_updated json;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  -- Verificar se o chamador é Administrador
  IF NOT public.is_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Acesso negado: apenas Administradores podem editar usuários.';
  END IF;

  -- Normalizar role
  IF p_role = 'Gestor' THEN
    v_normalized_role := 'Administrador';
  ELSE
    v_normalized_role := p_role;
  END IF;

  -- Validar role
  IF v_normalized_role NOT IN ('Administrador', 'Operador', 'Visualizador') THEN
    RAISE EXCEPTION 'Perfil inválido. Deve ser Administrador, Operador ou Visualizador.';
  END IF;

  -- Atualizar perfil na tabela public.perfis
  UPDATE public.perfis
  SET
    nome = COALESCE(NULLIF(TRIM(p_nome), ''), nome),
    role = v_normalized_role,
    ativo = COALESCE(p_ativo, true)
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário não encontrado.';
  END IF;

  -- Se p_ativo for false, suspender o login até o ano 2099
  IF p_ativo = false THEN
    UPDATE auth.users
    SET banned_until = '2099-01-01 00:00:00+00'::timestamptz
    WHERE id = p_user_id;
  ELSE
    UPDATE auth.users
    SET banned_until = NULL
    WHERE id = p_user_id;
  END IF;

  SELECT row_to_json(p.*) INTO v_updated
  FROM public.perfis p
  WHERE p.id = p_user_id;

  RETURN json_build_object(
    'sucesso', true,
    'usuario', v_updated
  );
END;
$$;

-- 6. RPC: Create user by admin
CREATE OR REPLACE FUNCTION public.create_user_by_admin(
  p_email text,
  p_password text,
  p_nome text,
  p_cpf text,
  p_role text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_id uuid;
  new_user_id uuid;
  v_normalized_role text;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NOT NULL AND NOT public.is_admin(v_caller_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Acesso negado: apenas Administradores podem cadastrar novos usuários.');
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = lower(trim(p_email))) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário já existe com este e-mail.');
  END IF;

  IF p_role = 'Gestor' THEN
    v_normalized_role := 'Administrador';
  ELSE
    v_normalized_role := p_role;
  END IF;

  IF v_normalized_role NOT IN ('Administrador', 'Operador', 'Visualizador') THEN
    v_normalized_role := 'Operador';
  END IF;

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
    lower(trim(p_email)),
    extensions.crypt(trim(p_password), extensions.gen_salt('bf')),
    NOW(), NOW(), NOW(),
    '{"provider": "email", "providers": ["email"]}',
    jsonb_build_object('name', p_nome),
    false, 'authenticated', 'authenticated',
    '', '', '', '', '',
    NULL,
    '', '', ''
  );

  INSERT INTO public.perfis (id, nome, email, cpf, role, ativo)
  VALUES (new_user_id, p_nome, lower(trim(p_email)), p_cpf, v_normalized_role, true)
  ON CONFLICT (id) DO UPDATE
  SET 
    nome = EXCLUDED.nome,
    email = EXCLUDED.email,
    cpf = EXCLUDED.cpf,
    role = EXCLUDED.role,
    ativo = EXCLUDED.ativo;

  RETURN jsonb_build_object('success', true, 'id', new_user_id);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- 7. RPC: Delete user by admin
CREATE OR REPLACE FUNCTION public.delete_user_by_admin(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso negado: apenas Administradores podem excluir usuários.';
  END IF;

  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

-- Grant execute permissions to authenticated
GRANT EXECUTE ON FUNCTION public.reset_user_password_by_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_user_by_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_user_by_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user_by_admin TO authenticated;
