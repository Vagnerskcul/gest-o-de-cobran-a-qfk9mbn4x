CREATE OR REPLACE FUNCTION public.get_contribuintes_enriquecimento(
  p_search text DEFAULT '',
  p_cpf text DEFAULT '',
  p_carteira_ids uuid[] DEFAULT NULL,
  p_contact_filter text DEFAULT 'todos',
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0
) RETURNS jsonb AS $$
DECLARE
  v_total bigint;
  v_data jsonb;
BEGIN
  SELECT COUNT(*) INTO v_total
  FROM public."Contribuintes" c
  WHERE
    (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%')
    AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
    AND (
      p_carteira_ids IS NULL
      OR p_carteira_ids = '{}'::uuid[]
      OR c."CRC" IN (
        SELECT DISTINCT d."IdDevedor"
        FROM public."Debitos" d
        JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
        WHERE cd.carteira_id = ANY(p_carteira_ids)
        AND d."IdDevedor" IS NOT NULL
      )
    )
    AND CASE p_contact_filter
      WHEN 'sem_telefone' THEN NOT EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
        AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
      )
      WHEN 'sem_email' THEN NOT EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
        AND ct.tipo = 'email'
      )
      WHEN 'sem_email_telefone' THEN NOT EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
        AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%' OR ct.tipo = 'email')
      )
      ELSE true
    END;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_data
  FROM (
    SELECT
      c."CRC" as crc,
      c."Nome" as nome,
      c."CgcCpf" as cgccpf,
      c."Email" as email,
      c."Telefones" as telefones,
      c."TpPessoa" as tppessoa,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal
        ))
        FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC"
      ), '[]'::jsonb) as contatos,
      COALESCE((
        SELECT jsonb_agg(DISTINCT jsonb_build_object('id', cart.id, 'nome', cart.nome))
        FROM public.carteiras cart
        JOIN public.carteira_debitos cd ON cd.carteira_id = cart.id
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        WHERE d."IdDevedor" = c."CRC" AND cart.status != 'Excluida'
      ), '[]'::jsonb) as carteiras
    FROM public."Contribuintes" c
    WHERE
      (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%')
      AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
      AND (
        p_carteira_ids IS NULL
        OR p_carteira_ids = '{}'::uuid[]
        OR c."CRC" IN (
          SELECT DISTINCT d."IdDevedor"
          FROM public."Debitos" d
          JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
          WHERE cd.carteira_id = ANY(p_carteira_ids)
          AND d."IdDevedor" IS NOT NULL
        )
      )
      AND CASE p_contact_filter
        WHEN 'sem_telefone' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
        )
        WHEN 'sem_email' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
        )
        WHEN 'sem_email_telefone' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%' OR ct.tipo = 'email')
        )
        ELSE true
      END
    ORDER BY c."Nome"
    LIMIT p_limit OFFSET p_offset
  ) t;

  RETURN jsonb_build_object('data', v_data, 'total', v_total);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_contribuintes_enriquecimento(text, text, uuid[], text, int, int) TO authenticated;
