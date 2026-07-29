ALTER TABLE public.processos_enriquecimento ADD COLUMN IF NOT EXISTS quantidade_registros integer DEFAULT 0;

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
  WITH filtered AS (
    SELECT c."CRC", c."Nome", c."CgcCpf", c."Email", c."Telefones", c."TpPessoa"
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
  )
  SELECT COUNT(*) INTO v_total FROM filtered;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_data
  FROM (
    SELECT
      f."CRC" as crc,
      f."Nome" as nome,
      f."CgcCpf" as cgccpf,
      f."Email" as email,
      f."Telefones" as telefones,
      f."TpPessoa" as tppessoa,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal
        ))
        FROM public.contatos ct WHERE ct.contribuinte_crc = f."CRC"
      ), '[]'::jsonb) as contatos,
      COALESCE((
        SELECT jsonb_agg(DISTINCT jsonb_build_object('id', cart.id, 'nome', cart.nome))
        FROM public.carteiras cart
        JOIN public.carteira_debitos cd ON cd.carteira_id = cart.id
        JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
        WHERE d."IdDevedor" = f."CRC" AND cart.status != 'Excluida'
      ), '[]'::jsonb) as carteiras
    FROM filtered f
    ORDER BY f."Nome"
    LIMIT p_limit OFFSET p_offset
  ) t;

  RETURN jsonb_build_object('data', v_data, 'total', v_total);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_enriquecimento_all_crcs(
  p_search text DEFAULT '',
  p_cpf text DEFAULT '',
  p_carteira_ids uuid[] DEFAULT NULL,
  p_contact_filter text DEFAULT 'todos'
) RETURNS TABLE(crc bigint) AS $$
BEGIN
  RETURN QUERY
  SELECT c."CRC"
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
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_enriquecimento_export(
  p_search text DEFAULT '',
  p_cpf text DEFAULT '',
  p_carteira_ids uuid[] DEFAULT NULL,
  p_contact_filter text DEFAULT 'todos'
) RETURNS TABLE(crc bigint, cgccpf text) AS $$
BEGIN
  RETURN QUERY
  SELECT c."CRC", c."CgcCpf"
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
  ORDER BY c."Nome";
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_contribuintes_enriquecimento(text, text, uuid[], text, int, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_enriquecimento_all_crcs(text, text, uuid[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_enriquecimento_export(text, text, uuid[], text) TO authenticated;
