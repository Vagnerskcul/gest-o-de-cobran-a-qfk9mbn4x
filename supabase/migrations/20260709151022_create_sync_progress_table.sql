CREATE TABLE IF NOT EXISTS public.sync_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status TEXT NOT NULL DEFAULT 'processing',
  total_records INTEGER DEFAULT 0,
  processed_records INTEGER DEFAULT 0,
  last_offset INTEGER DEFAULT 0,
  batch_size INTEGER DEFAULT 50,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sync_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_sync_progress" ON public.sync_progress;
CREATE POLICY "authenticated_select_sync_progress" ON public.sync_progress
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_insert_sync_progress" ON public.sync_progress;
CREATE POLICY "authenticated_insert_sync_progress" ON public.sync_progress
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_update_sync_progress" ON public.sync_progress;
CREATE POLICY "authenticated_update_sync_progress" ON public.sync_progress
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_delete_sync_progress" ON public.sync_progress;
CREATE POLICY "authenticated_delete_sync_progress" ON public.sync_progress
  FOR DELETE TO authenticated USING (true);
