ALTER TABLE public.processos_enriquecimento ADD COLUMN IF NOT EXISTS crcs jsonb DEFAULT NULL;
