-- Cadastro de campanhas.
-- Uma campanha cadastrada (ex.: "IPTU 2027") agrupa vários disparos. Com isso dá para
-- filtrar os contribuintes que AINDA NÃO RECEBERAM aquela campanha, somando todos os
-- disparos vinculados a ela, inclusive disparos antigos vinculados depois.

CREATE TABLE IF NOT EXISTS public.campanhas_cadastro (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  descricao text,
  ativa boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS campanhas_cadastro_nome_unico
  ON public.campanhas_cadastro (lower(trim(nome)));

ALTER TABLE public.campanhas_cadastro ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Autenticados gerenciam cadastro de campanhas" ON public.campanhas_cadastro;
CREATE POLICY "Autenticados gerenciam cadastro de campanhas"
  ON public.campanhas_cadastro FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

ALTER TABLE public.campanhas
  ADD COLUMN IF NOT EXISTS cadastro_id uuid REFERENCES public.campanhas_cadastro (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_campanhas_cadastro_id ON public.campanhas (cadastro_id);
CREATE INDEX IF NOT EXISTS idx_disparos_campanha_crc_status
  ON public.disparos_campanha (contribuinte_crc, status);

-- Resumo por campanha cadastrada: disparos vinculados e contribuintes já alcançados
CREATE OR REPLACE FUNCTION public.get_campanhas_cadastro_resumo()
RETURNS TABLE (
  id uuid,
  nome text,
  descricao text,
  ativa boolean,
  created_at timestamptz,
  total_disparos bigint,
  contribuintes_enviados bigint,
  contribuintes_pendentes bigint,
  ultimo_disparo_em timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    cc.id, cc.nome, cc.descricao, cc.ativa, cc.created_at,
    (SELECT count(*) FROM public.campanhas k WHERE k.cadastro_id = cc.id),
    (SELECT count(DISTINCT d.contribuinte_crc)
       FROM public.disparos_campanha d
       JOIN public.campanhas k ON k.id = d.campanha_id
      WHERE k.cadastro_id = cc.id AND d.status = 'Enviado'),
    (SELECT count(DISTINCT d.contribuinte_crc)
       FROM public.disparos_campanha d
       JOIN public.campanhas k ON k.id = d.campanha_id
      WHERE k.cadastro_id = cc.id AND d.status = 'Processando'),
    (SELECT max(k.created_at) FROM public.campanhas k WHERE k.cadastro_id = cc.id)
  FROM public.campanhas_cadastro cc
  ORDER BY cc.ativa DESC, cc.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_campanhas_cadastro_resumo() TO authenticated;

-- ---------------------------------------------------------------------------
-- Filtro "ainda não recebeu a campanha X": exclui quem já tem disparo Enviado ou
-- ainda na fila (Processando) em qualquer disparo vinculado à campanha cadastrada.
-- Quem só teve falha, contato inválido ou sem contato continua elegível.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public._campanha_contribuintes_where(text, text, text, bigint[], text, text);
CREATE OR REPLACE FUNCTION public._campanha_contribuintes_where(
  p_search text,
  p_cpf text,
  p_contact_filter text,
  p_crcs bigint[],
  p_phone_filter text,
  p_email_filter text,
  p_nao_recebeu_cadastro uuid DEFAULT NULL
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

  CASE COALESCE(p_contact_filter, 'todos')
    WHEN 'com_telefone' THEN v_where := v_where || ' AND ' || v_tel;
    WHEN 'com_email' THEN v_where := v_where || ' AND ' || v_email;
    WHEN 'com_ambos' THEN v_where := v_where || ' AND ' || v_tel || ' AND ' || v_email;
    WHEN 'sem_telefone' THEN v_where := v_where || ' AND NOT ' || v_tel;
    WHEN 'sem_email' THEN v_where := v_where || ' AND NOT ' || v_email;
    ELSE NULL;
  END CASE;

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

  IF p_nao_recebeu_cadastro IS NOT NULL THEN
    v_where := v_where || format($q$ AND NOT EXISTS (
        SELECT 1 FROM public.disparos_campanha d
        JOIN public.campanhas k ON k.id = d.campanha_id
        WHERE k.cadastro_id = %L::uuid
          AND d.contribuinte_crc = c."CRC"
          AND d.status IN ('Enviado', 'Processando')
      )$q$, p_nao_recebeu_cadastro);
  END IF;

  RETURN v_where;
END;
$$;

REVOKE ALL ON FUNCTION public._campanha_contribuintes_where(text, text, text, bigint[], text, text, uuid) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.get_contribuintes_campanha(text, text, text, integer, integer, bigint[], text, text);
CREATE FUNCTION public.get_contribuintes_campanha(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_crcs bigint[] DEFAULT NULL,
  p_phone_filter text DEFAULT 'todos'::text,
  p_email_filter text DEFAULT 'todos'::text,
  p_nao_recebeu_cadastro uuid DEFAULT NULL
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
    p_search, p_cpf, p_contact_filter, p_crcs, p_phone_filter, p_email_filter, p_nao_recebeu_cadastro);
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
  p_email_filter text DEFAULT 'todos'::text,
  p_nao_recebeu_cadastro uuid DEFAULT NULL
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
      p_search, p_cpf, p_contact_filter, p_crcs, p_phone_filter, p_email_filter, p_nao_recebeu_cadastro)
  ) USING p_crcs;
END;
$$;

DROP FUNCTION IF EXISTS public.get_campanha_crcs_lista(text, text, text, bigint[], text, text);
CREATE FUNCTION public.get_campanha_crcs_lista(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_crcs bigint[] DEFAULT NULL,
  p_phone_filter text DEFAULT 'todos'::text,
  p_email_filter text DEFAULT 'todos'::text,
  p_nao_recebeu_cadastro uuid DEFAULT NULL
)
RETURNS bigint[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result bigint[];
BEGIN
  IF p_crcs IS NOT NULL AND cardinality(p_crcs) = 0 THEN
    RETURN ARRAY[]::bigint[];
  END IF;

  EXECUTE format(
    'SELECT COALESCE(array_agg(c."CRC"::bigint ORDER BY c."Nome" NULLS LAST, c."CRC"), ARRAY[]::bigint[]) FROM %s WHERE %s',
    public._campanha_contribuintes_from(p_crcs),
    public._campanha_contribuintes_where(
      p_search, p_cpf, p_contact_filter, p_crcs, p_phone_filter, p_email_filter, p_nao_recebeu_cadastro)
  ) INTO v_result USING p_crcs;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_contribuintes_campanha(text, text, text, integer, integer, bigint[], text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_campanha_all_crcs(text, text, text, bigint[], text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_campanha_crcs_lista(text, text, text, bigint[], text, text, uuid) TO authenticated;
