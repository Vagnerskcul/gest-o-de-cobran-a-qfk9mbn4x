ALTER TABLE public.disparos_meta ADD COLUMN IF NOT EXISTS meta_message_id TEXT;

CREATE INDEX IF NOT EXISTS idx_disparos_meta_message_id ON public.disparos_meta(meta_message_id);
