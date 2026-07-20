DO $$
BEGIN
  -- 1. Deduplicate WhatsApp messages with meta_message_id
  DELETE FROM public.disparos_meta
  WHERE id IN (
    SELECT id FROM (
      SELECT id, ROW_NUMBER() OVER(PARTITION BY meta_message_id ORDER BY created_at ASC) as rn
      FROM public.disparos_meta
      WHERE meta_message_id IS NOT NULL
    ) t WHERE t.rn > 1
  );

  -- 2. Deduplicate SMS/Email messages without meta_message_id
  DELETE FROM public.disparos_meta
  WHERE id IN (
    SELECT id FROM (
      SELECT id, ROW_NUMBER() OVER(PARTITION BY acao_id, telefone_destino ORDER BY created_at ASC) as rn
      FROM public.disparos_meta
      WHERE meta_message_id IS NULL AND telefone_destino IS NOT NULL
    ) t WHERE t.rn > 1
  );
END $$;
