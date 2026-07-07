ALTER TABLE public.email_templates ADD COLUMN IF NOT EXISTS mapeamento_variaveis JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.sms_templates ADD COLUMN IF NOT EXISTS mapeamento_variaveis JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.whatsapp_templates ADD COLUMN IF NOT EXISTS mapeamento_variaveis JSONB DEFAULT '{}'::jsonb;
