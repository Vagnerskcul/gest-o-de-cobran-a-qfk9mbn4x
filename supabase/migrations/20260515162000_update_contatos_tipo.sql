DO $$
BEGIN
  ALTER TABLE public.contatos DROP CONSTRAINT IF EXISTS contatos_tipo_check;
END $$;
