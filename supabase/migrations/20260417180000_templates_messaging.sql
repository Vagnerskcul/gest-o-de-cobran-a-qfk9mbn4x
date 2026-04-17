CREATE TABLE IF NOT EXISTS public.email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  assunto TEXT NOT NULL,
  corpo TEXT NOT NULL,
  cabecalho_url TEXT,
  rodape_assinatura TEXT,
  tem_anexo BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tipos_mensagem (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome_meta TEXT NOT NULL,
  variaveis JSONB DEFAULT '[]'::jsonb,
  tipo_id UUID REFERENCES public.tipos_mensagem(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_email_templates" ON public.email_templates;
CREATE POLICY "authenticated_all_email_templates" ON public.email_templates FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.tipos_mensagem ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_tipos_mensagem" ON public.tipos_mensagem;
CREATE POLICY "authenticated_all_tipos_mensagem" ON public.tipos_mensagem FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_whatsapp_templates" ON public.whatsapp_templates;
CREATE POLICY "authenticated_all_whatsapp_templates" ON public.whatsapp_templates FOR ALL TO authenticated USING (true) WITH CHECK (true);
