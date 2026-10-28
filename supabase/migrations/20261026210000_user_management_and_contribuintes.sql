-- Migration: Update user profile and password reset
-- Permite que administradores editem usuários (nome, role, ativo/inativo) e alterem senhas

-- Adicionar coluna 'ativo' na tabela perfis caso não exista
ALTER TABLE public.perfis 
ADD COLUMN IF NOT EXISTS ativo boolean DEFAULT true;

-- Atualizar perfis existentes para ativo = true caso null
UPDATE public.perfis SET ativo = true WHERE ativo IS NULL;

-- 1. Função RPC para editar dados do usuário (nome, role, ativo)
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
  v_caller_role text;
  v_updated json;
BEGIN
  -- Verificar se o chamador é Administrador
  SELECT role INTO v_caller_role
  FROM public.perfis
  WHERE id = auth.uid();

  IF v_caller_role IS DISTINCT FROM 'Administrador' THEN
    RAISE EXCEPTION 'Acesso negado: apenas Administradores podem editar usuários.';
  END IF;

  -- Validar role
  IF p_role NOT IN ('Administrador', 'Operador', 'Visualizador') THEN
    RAISE EXCEPTION 'Perfil inválido. Deve ser Administrador, Operador ou Visualizador.';
  END IF;

  -- Atualizar perfil na tabela public.perfis
  UPDATE public.perfis
  SET
    nome = COALESCE(NULLIF(TRIM(p_nome), ''), nome),
    role = p_role,
    ativo = COALESCE(p_ativo, true)
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário não encontrado.';
  END IF;

  -- Se p_ativo for false, podemos suspender o login até o ano 2099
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

-- 2. Função RPC para reset de senha de usuário pelo administrador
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
  v_caller_role text;
  v_encrypted_pw text;
BEGIN
  -- Verificar se o chamador é Administrador
  SELECT role INTO v_caller_role
  FROM public.perfis
  WHERE id = auth.uid();

  IF v_caller_role IS DISTINCT FROM 'Administrador' THEN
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

-- 3. Função RPC para sincronizar ou upsertar contatos enriquecidos/higienizados
CREATE OR REPLACE FUNCTION public.sync_contribuinte_tributario(
  p_crc bigint,
  p_nome text,
  p_cgccpf text,
  p_tppessoa text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_telefones text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public."Contribuintes" ("CRC", "Nome", "CgcCpf", "TpPessoa", "Email", "Telefones", created_at)
  VALUES (
    p_crc,
    NULLIF(TRIM(p_nome), ''),
    NULLIF(TRIM(p_cgccpf), ''),
    NULLIF(TRIM(p_tppessoa), ''),
    NULLIF(TRIM(p_email), ''),
    NULLIF(TRIM(p_telefones), ''),
    now()
  )
  ON CONFLICT ("CRC") DO UPDATE
  SET
    "Nome" = COALESCE(NULLIF(TRIM(EXCLUDED."Nome"), ''), public."Contribuintes"."Nome"),
    "CgcCpf" = COALESCE(NULLIF(TRIM(EXCLUDED."CgcCpf"), ''), public."Contribuintes"."CgcCpf"),
    "TpPessoa" = COALESCE(NULLIF(TRIM(EXCLUDED."TpPessoa"), ''), public."Contribuintes"."TpPessoa"),
    "Email" = COALESCE(NULLIF(TRIM(EXCLUDED."Email"), ''), public."Contribuintes"."Email"),
    "Telefones" = COALESCE(NULLIF(TRIM(EXCLUDED."Telefones"), ''), public."Contribuintes"."Telefones");

  RETURN json_build_object('sucesso', true, 'crc', p_crc);
END;
$$;

-- Permissões de execução para usuários autenticados
GRANT EXECUTE ON FUNCTION public.update_user_by_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_user_password_by_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_contribuinte_tributario TO authenticated;
