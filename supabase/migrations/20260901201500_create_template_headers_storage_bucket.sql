-- Migration: Create public bucket for template header images and set RLS storage policies

-- 1. Create storage bucket 'template-headers' (and keep message-attachments as fallback/public if needed)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'template-headers',
  'template-headers',
  true,
  5242880, -- 5MB limit
  ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

-- 2. Drop existing policies if any to ensure idempotency
DROP POLICY IF EXISTS "Public template-headers bucket read access" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload to template-headers" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated update to template-headers" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated delete from template-headers" ON storage.objects;

-- Also allow anon read if public access is needed by Meta (Meta fetches via HTTP GET directly)
DROP POLICY IF EXISTS "Allow public select for template-headers" ON storage.objects;
CREATE POLICY "Allow public select for template-headers"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'template-headers');

-- Allow authenticated (and anon for dev/app access if required) to upload template headers
DROP POLICY IF EXISTS "Allow authenticated insert for template-headers" ON storage.objects;
CREATE POLICY "Allow authenticated insert for template-headers"
ON storage.objects FOR INSERT
TO public
WITH CHECK (bucket_id = 'template-headers');

DROP POLICY IF EXISTS "Allow authenticated update for template-headers" ON storage.objects;
CREATE POLICY "Allow authenticated update for template-headers"
ON storage.objects FOR UPDATE
TO public
USING (bucket_id = 'template-headers');

DROP POLICY IF EXISTS "Allow authenticated delete for template-headers" ON storage.objects;
CREATE POLICY "Allow authenticated delete for template-headers"
ON storage.objects FOR DELETE
TO public
USING (bucket_id = 'template-headers');
