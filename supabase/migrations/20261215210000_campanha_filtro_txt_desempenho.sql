-- Corrige a lentidão (timeout → tela vazia) ao filtrar campanhas por arquivo TXT de CRCs.
--
-- Causa: a versão anterior destas RPCs era LANGUAGE sql com "p_crcs IS NULL OR CRC = ANY(p_crcs)".
-- Função SQL é planejada de forma genérica, então o banco varria os ~157 mil contribuintes
-- comparando cada um com a lista inteira do TXT (milhares de CRCs) e ainda calculava, para
-- todos, se tinham telefone/e-mail. Com um TXT grande a consulta passava do tempo limite.
--
-- Agora as funções montam a consulta só com os filtros usados (SQL dinâmico, planejado com os
-- valores reais): com TXT, partimos da lista de CRCs e buscamos pelo índice da chave; as
-- verificações de telefone/e-mail só rodam quando esses filtros estão ativos.

CREATE OR REPLACE FUNCTION public._campanha_contribuintes_where(
  p_search text,
  p_cpf text,
  p_contact_filter text,
  p_crcs bigint[],
  p_phone_filter text,
  p_email_filter text
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_tel text := $q$(
      (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
      OR EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
      )
    )$q$;
  v_email text := $q$(
      (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
      OR EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
      )
    )$q$;
  v_where text := 'true';
BEGIN
  IF COALESCE(p_search, '') <> '' THEN
    v_where := v_where || format(
      ' AND (c."Nome" ILIKE %1$L OR c."CgcCpf" ILIKE %1$L)', '%' || p_search || '%');
  END IF;
  IF COALESCE(p_cpf, '') <> '' THEN
    v_where := v_where || format(' AND c."CgcCpf" ILIKE %L', '%' || p_cpf || '%');
  END IF;

  -- Filtro combinado antigo (mantido por compatibilidade)
  CASE COALESCE(p_contact_filter, 'todos')
    WHEN 'com_telefone' THEN v_where := v_where || ' AND ' || v_tel;
    WHEN 'com_email' THEN v_where := v_where || ' AND ' || v_email;
    WHEN 'com_ambos' THEN v_where := v_where || ' AND ' || v_tel || ' AND ' || v_email;
    WHEN 'sem_telefone' THEN v_where := v_where || ' AND NOT ' || v_tel;
    WHEN 'sem_email' THEN v_where := v_where || ' AND NOT ' || v_email;
    ELSE NULL;
  END CASE;

  -- Filtros independentes
  IF p_phone_filter = 'com' THEN
    v_where := v_where || ' AND ' || v_tel;
  ELSIF p_phone_filter = 'sem' THEN
    v_where := v_where || ' AND NOT ' || v_tel;
  END IF;
  IF p_email_filter = 'com' THEN
    v_where := v_where || ' AND ' || v_email;
  ELSIF p_email_filter = 'sem' THEN
    v_where := v_where || ' AND NOT ' || v_email;
  END IF;

  RETURN v_where;
END;
$$;

REVOKE ALL ON FUNCTION public._campanha_contribuintes_where(text, text, text, bigint[], text, text) FROM PUBLIC, anon, authenticated;

-- FROM: com TXT, parte da lista de CRCs (sem repetição) e usa o índice da chave
CREATE OR REPLACE FUNCTION public._campanha_contribuintes_from(p_crcs bigint[])
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_crcs IS NULL THEN 'public."Contribuintes" c'
    ELSE '(SELECT DISTINCT u.crc FROM unnest($1) AS u(crc)) l JOIN public."Contribuintes" c ON c."CRC" = l.crc'
  END;
$$;

REVOKE ALL ON FUNCTION public._campanha_contribuintes_from(bigint[]) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.get_contribuintes_campanha(text, text, text, integer, integer, bigint[], text, text);
CREATE FUNCTION public.get_contribuintes_campanha(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_crcs bigint[] DEFAULT NULL,
  p_phone_filter text DEFAULT 'todos'::text,
  p_email_filter text DEFAULT 'todos'::text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from text := public._campanha_contribuintes_from(p_crcs);
  v_where text := public._campanha_contribuintes_where(
    p_search, p_cpf, p_contact_filter, p_crcs, p_phone_filter, p_email_filter);
  v_total bigint;
  v_data jsonb;
BEGIN
  IF p_crcs IS NOT NULL AND cardinality(p_crcs) = 0 THEN
    RETURN jsonb_build_object('total', 0, 'data', '[]'::jsonb);
  END IF;

  EXECUTE format('SELECT count(*) FROM %s WHERE %s', v_from, v_where)
    INTO v_total
    USING p_crcs;

  EXECUTE format($q$
    WITH page AS (
      SELECT c."CRC", c."Nome", c."CgcCpf", c."Email", c."Telefones", c."TpPessoa"
      FROM %s
      WHERE %s
      ORDER BY c."Nome" NULLS LAST, c."CRC"
      LIMIT $2 OFFSET $3
    ),
    contatos_agg AS (
      SELECT ct.contribuinte_crc,
        jsonb_agg(jsonb_build_object('id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal)) AS contatos_json
      FROM public.contatos ct
      WHERE ct.contribuinte_crc IN (SELECT "CRC" FROM page)
      GROUP BY ct.contribuinte_crc
    )
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'CRC', p."CRC", 'Nome', p."Nome", 'CgcCpf', p."CgcCpf",
        'Email', p."Email", 'Telefones', p."Telefones", 'TpPessoa', p."TpPessoa",
        'contatos', COALESCE(ca.contatos_json, '[]'::jsonb)
      ) ORDER BY p."Nome" NULLS LAST, p."CRC"
    ), '[]'::jsonb)
    FROM page p
    LEFT JOIN contatos_agg ca ON ca.contribuinte_crc = p."CRC"
  $q$, v_from, v_where)
    INTO v_data
    USING p_crcs, GREATEST(COALESCE(p_limit, 50), 0), GREATEST(COALESCE(p_offset, 0), 0);

  RETURN jsonb_build_object('total', COALESCE(v_total, 0), 'data', COALESCE(v_data, '[]'::jsonb));
END;
$$;

DROP FUNCTION IF EXISTS public.get_campanha_all_crcs(text, text, text, bigint[], text, text);
CREATE FUNCTION public.get_campanha_all_crcs(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_crcs bigint[] DEFAULT NULL,
  p_phone_filter text DEFAULT 'todos'::text,
  p_email_filter text DEFAULT 'todos'::text
)
RETURNS TABLE(crc bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_crcs IS NOT NULL AND cardinality(p_crcs) = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY EXECUTE format(
    'SELECT c."CRC"::bigint FROM %s WHERE %s ORDER BY c."Nome" NULLS LAST, c."CRC"',
    public._campanha_contribuintes_from(p_crcs),
    public._campanha_contribuintes_where(
      p_search, p_cpf, p_contact_filter, p_crcs, p_phone_filter, p_email_filter)
  ) USING p_crcs;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_contribuintes_campanha(text, text, text, integer, integer, bigint[], text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_campanha_all_crcs(text, text, text, bigint[], text, text) TO authenticated;
