DO $$
BEGIN
  -- configuracoes_sms
  CREATE TABLE IF NOT EXISTS public.configuracoes_sms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provedor text NOT NULL DEFAULT '',
    token text NOT NULL DEFAULT '',
    numero_origem text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  ALTER TABLE public.configuracoes_sms ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "authenticated_all_configuracoes_sms" ON public.configuracoes_sms;
  CREATE POLICY "authenticated_all_configuracoes_sms" ON public.configuracoes_sms FOR ALL TO authenticated USING (true) WITH CHECK (true);

  -- sms_templates
  CREATE TABLE IF NOT EXISTS public.sms_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nome text NOT NULL,
    texto text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  ALTER TABLE public.sms_templates ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "authenticated_all_sms_templates" ON public.sms_templates;
  CREATE POLICY "authenticated_all_sms_templates" ON public.sms_templates FOR ALL TO authenticated USING (true) WITH CHECK (true);

  -- whatsapp_templates changes
  ALTER TABLE public.whatsapp_templates ADD COLUMN IF NOT EXISTS texto_completo text;
END $$;
