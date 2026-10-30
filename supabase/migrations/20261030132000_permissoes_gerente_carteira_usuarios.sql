-- Migration: Adicionar role Gerente, tabela carteira_usuarios e regras de permissões
-- 1. Atualizar funções create_user_by_admin e update_user_by_admin para suportar Gerente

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
SET search_path TO 'public', 'auth', 'extensions'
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

  IF v_normalized_role NOT IN ('Administrador', 'Gerente', 'Operador', 'Visualizador') THEN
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

CREATE OR REPLACE FUNCTION public.update_user_by_admin(
  p_user_id uuid,
  p_nome text,
  p_role text,
  p_ativo boolean DEFAULT true
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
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

  IF NOT public.is_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Acesso negado: apenas Administradores podem editar usuários.';
  END IF;

  IF p_role = 'Gestor' THEN
    v_normalized_role := 'Administrador';
  ELSE
    v_normalized_role := p_role;
  END IF;

  IF v_normalized_role NOT IN ('Administrador', 'Gerente', 'Operador', 'Visualizador') THEN
    RAISE EXCEPTION 'Perfil inválido. Deve ser Administrador, Gerente, Operador ou Visualizador.';
  END IF;

  UPDATE public.perfis
  SET
    nome = COALESCE(NULLIF(TRIM(p_nome), ''), nome),
    role = v_normalized_role,
    ativo = COALESCE(p_ativo, true)
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Usuário não encontrado.';
  END IF;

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

-- 2. Atualizar Fabio, Valdirene e Alex para Gerente
UPDATE public.perfis
SET role = 'Gerente'
WHERE lower(nome) LIKE '%fabio%'
   OR lower(nome) LIKE '%valdirene%'
   OR lower(nome) LIKE '%alex%';

-- 3. Criar tabela carteira_usuarios para permitir múltiplos usuários por carteira
CREATE TABLE IF NOT EXISTS public.carteira_usuarios (
  carteira_id uuid NOT NULL REFERENCES public.carteiras(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (carteira_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_carteira_usuarios_user ON public.carteira_usuarios(user_id);
CREATE INDEX IF NOT EXISTS idx_carteira_usuarios_carteira ON public.carteira_usuarios(carteira_id);

ALTER TABLE public.carteira_usuarios ENABLE ROW LEVEL SECURITY;

-- 4. Função helper para verificar permissões de carteira
CREATE OR REPLACE FUNCTION public.can_manage_carteiras(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_role text;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_admin(p_user_id) THEN
    RETURN true;
  END IF;

  SELECT role INTO v_role
  FROM public.perfis
  WHERE id = p_user_id;

  IF lower(trim(coalesce(v_role, ''))) IN ('gerente', 'gestor') THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_user_on_carteira(p_carteira_id uuid, p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
BEGIN
  IF p_user_id IS NULL OR p_carteira_id IS NULL THEN
    RETURN false;
  END IF;

  IF public.can_manage_carteiras(p_user_id) THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.carteira_usuarios cu
    WHERE cu.carteira_id = p_carteira_id AND cu.user_id = p_user_id
  ) OR EXISTS (
    SELECT 1 FROM public.carteiras c
    WHERE c.id = p_carteira_id AND c.user_id = p_user_id
  );
END;
$$;

-- 5. Migrar responsáveis atuais de carteiras para carteira_usuarios
-- A) A partir de c.user_id
INSERT INTO public.carteira_usuarios (carteira_id, user_id)
SELECT c.id, c.user_id
FROM public.carteiras c
WHERE c.user_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- B) A partir de c.responsavel correspondente ao nome do perfil
INSERT INTO public.carteira_usuarios (carteira_id, user_id)
SELECT c.id, p.id
FROM public.carteiras c
JOIN public.perfis p ON lower(trim(c.responsavel)) = lower(trim(p.nome))
ON CONFLICT DO NOTHING;

-- 6. Configurar RLS em carteira_usuarios
DROP POLICY IF EXISTS "authenticated_select_carteira_usuarios" ON public.carteira_usuarios;
CREATE POLICY "authenticated_select_carteira_usuarios" ON public.carteira_usuarios
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_manage_carteira_usuarios" ON public.carteira_usuarios;
CREATE POLICY "authenticated_manage_carteira_usuarios" ON public.carteira_usuarios
  FOR ALL TO authenticated
  USING (
    public.can_manage_carteiras(auth.uid())
    OR user_id = auth.uid()
  )
  WITH CHECK (
    public.can_manage_carteiras(auth.uid())
    OR user_id = auth.uid()
  );

-- 7. Configurar RLS em carteiras
-- Operador pode SELECT todas (para visualizar métricas na listagem)
-- Mas só Administrador e Gerente podem criar carteira (INSERT)
-- Operador só pode UPDATE se for da sua carteira
DROP POLICY IF EXISTS "gestor_all_carteiras" ON public.carteiras;
DROP POLICY IF EXISTS "authenticated_all_carteiras" ON public.carteiras;
DROP POLICY IF EXISTS "carteiras_select_all" ON public.carteiras;
DROP POLICY IF EXISTS "carteiras_insert_manager" ON public.carteiras;
DROP POLICY IF EXISTS "carteiras_update_responsible" ON public.carteiras;
DROP POLICY IF EXISTS "carteiras_delete_manager" ON public.carteiras;

CREATE POLICY "carteiras_select_all" ON public.carteiras
  FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "carteiras_insert_manager" ON public.carteiras
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_carteiras(auth.uid()));

CREATE POLICY "carteiras_update_responsible" ON public.carteiras
  FOR UPDATE TO authenticated
  USING (public.is_user_on_carteira(id, auth.uid()))
  WITH CHECK (public.is_user_on_carteira(id, auth.uid()));

CREATE POLICY "carteiras_delete_manager" ON public.carteiras
  FOR DELETE TO authenticated
  USING (public.can_manage_carteiras(auth.uid()));

-- 8. Configurar RLS em carteira_itens
-- Operador só consegue acessar itens de carteiras nas quais é responsável
-- Administrador e Gerente acessam qualquer carteira
DROP POLICY IF EXISTS "authenticated_all_carteira_itens" ON public.carteira_itens;
DROP POLICY IF EXISTS "carteira_itens_select" ON public.carteira_itens;
DROP POLICY IF EXISTS "carteira_itens_modify" ON public.carteira_itens;

CREATE POLICY "carteira_itens_select" ON public.carteira_itens
  FOR SELECT TO authenticated
  USING (public.is_user_on_carteira(carteira_id, auth.uid()));

CREATE POLICY "carteira_itens_modify" ON public.carteira_itens
  FOR ALL TO authenticated
  USING (public.is_user_on_carteira(carteira_id, auth.uid()))
  WITH CHECK (public.is_user_on_carteira(carteira_id, auth.uid()));
