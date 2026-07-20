DO $$
BEGIN
  -- 1. Deduplicate WhatsApp messages with meta_message_id
  DELETE FROM public.disparos_meta
  WHERE id NOT IN (
    SELECT min(id)
    FROM public.disparos_meta
    WHERE meta_message_id IS NOT NULL
    GROUP BY meta_message_id
  ) AND meta_message_id IS NOT NULL;

  -- 2. Deduplicate SMS/Email messages without meta_message_id
  DELETE FROM public.disparos_meta
  WHERE id NOT IN (
    SELECT min(id)
    FROM public.disparos_meta
    WHERE meta_message_id IS NULL AND telefone_destino IS NOT NULL
    GROUP BY acao_id, telefone_destino
  ) AND meta_message_id IS NULL AND telefone_destino IS NOT NULL;
END $$;
