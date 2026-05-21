DO $$
BEGIN
  ALTER TABLE public."Debitos" ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Aberto';
END $$;
