-- Add carteira_id column to disparos_meta for better tracking of which wallet
-- a consolidated dispatch belongs to. This supports the whatsapp-webhook's
-- lookup of carteira_id when recording ocorrencias_debito from user interactions.

ALTER TABLE public.disparos_meta
  ADD COLUMN IF NOT EXISTS carteira_id UUID REFERENCES public.carteiras(id) ON DELETE SET NULL;

-- Create an index to optimize status updates by meta_message_id
-- (multiple records can now share the same meta_message_id for consolidated dispatches)
CREATE INDEX IF NOT EXISTS idx_disparos_meta_carteira_id ON public.disparos_meta(carteira_id);
