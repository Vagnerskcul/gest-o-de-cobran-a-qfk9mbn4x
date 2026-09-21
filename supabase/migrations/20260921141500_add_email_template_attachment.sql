-- Migration: Add attachment columns to email_templates and update template-headers bucket allowed mime types to include PDF and images

-- 1. Add attachment columns to public.email_templates
ALTER TABLE public.email_templates
  ADD COLUMN IF NOT EXISTS attachment_url TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS attachment_type TEXT;

-- 2. Update allowed mime types on storage.buckets for 'template-headers' to allow PDF as well as images
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf']
WHERE id = 'template-headers';
