DO $$
DECLARE
  v_user_id uuid;
BEGIN
  -- Ensure that the vagnerskcul@gmail.com user maintains administrator/Gestor privileges
  SELECT id INTO v_user_id FROM auth.users WHERE email = 'vagnerskcul@gmail.com';
  
  IF v_user_id IS NOT NULL THEN
    UPDATE public.perfis 
    SET role = 'Gestor'
    WHERE id = v_user_id AND role != 'Gestor';
  END IF;
END $$;
