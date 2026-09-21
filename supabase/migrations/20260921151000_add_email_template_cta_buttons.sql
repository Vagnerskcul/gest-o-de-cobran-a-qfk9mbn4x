-- Migration: Add cta_buttons column to email_templates
-- Permite configurar um ou mais botões de ação (CTA) por template de e-mail com label e link.

ALTER TABLE public.email_templates
ADD COLUMN IF NOT EXISTS cta_buttons JSONB DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.email_templates.cta_buttons IS 'Lista de botões CTA do e-mail: [{ label: string, url: string }]';
