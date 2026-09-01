-- Migration: Add header_type and header_media_url to whatsapp_templates
-- Timestamp: 20260901195500

ALTER TABLE public.whatsapp_templates 
ADD COLUMN IF NOT EXISTS header_type TEXT DEFAULT 'NONE',
ADD COLUMN IF NOT EXISTS header_media_url TEXT;

-- Update refis_2026_prazofinal to have header_type = 'IMAGE' and default image URL
UPDATE public.whatsapp_templates
SET 
  header_type = 'IMAGE',
  header_media_url = COALESCE(
    header_media_url, 
    'https://img.usecurling.com/p/800/400?q=tax%20discount%20notice'
  )
WHERE nome_meta = 'refis_2026_prazofinal';
