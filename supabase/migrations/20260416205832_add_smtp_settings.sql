-- Create SMTP Configuration table
CREATE TABLE IF NOT EXISTS public.configuracoes_smtp (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host TEXT NOT NULL DEFAULT '',
  port INTEGER NOT NULL DEFAULT 587,
  secure BOOLEAN NOT NULL DEFAULT true,
  user_email TEXT NOT NULL DEFAULT '',
  password TEXT NOT NULL DEFAULT '',
  from_name TEXT NOT NULL DEFAULT '',
  from_email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure only one row exists
CREATE UNIQUE INDEX IF NOT EXISTS single_smtp_config ON public.configuracoes_smtp ((1));

-- Enable RLS
ALTER TABLE public.configuracoes_smtp ENABLE ROW LEVEL SECURITY;

-- Create policy for authenticated users
DROP POLICY IF EXISTS "authenticated_all_configuracoes_smtp" ON public.configuracoes_smtp;
CREATE POLICY "authenticated_all_configuracoes_smtp" ON public.configuracoes_smtp
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
