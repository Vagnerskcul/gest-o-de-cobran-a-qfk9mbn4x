-- Migration: Add parameter_format to whatsapp_templates and configure refis_2026_cadastro
-- Date: 2026-10-29T19:15:00Z

-- 1. Add parameter_format column to whatsapp_templates
ALTER TABLE public.whatsapp_templates 
ADD COLUMN IF NOT EXISTS parameter_format TEXT DEFAULT 'auto';

-- 2. Configure refis_2026_cadastro as named parameters
UPDATE public.whatsapp_templates
SET parameter_format = 'named'
WHERE nome_meta = 'refis_2026_cadastro';

-- 3. Configure prorrogacao_contrato as positional (or empty)
UPDATE public.whatsapp_templates
SET parameter_format = 'positional'
WHERE nome_meta = 'prorrogacao_contrato';
