DO $$
BEGIN
  ALTER TABLE public.acoes_carteira ADD COLUMN IF NOT EXISTS template_id uuid;
END $$;
