-- Lista completa de CRCs de uma campanha como um único array.
-- get_campanha_all_crcs devolve uma linha por contribuinte e a API do Supabase corta
-- respostas em 1.000 linhas: campanhas de "todos os filtrados" com mais de 1.000
-- contribuintes eram criadas só com os 1.000 primeiros. Um array é um valor só e não
-- sofre esse corte.

CREATE OR REPLACE FUNCTION public.get_campanha_crcs_lista(
  p_search text DEFAULT ''::text,
  p_cpf text DEFAULT ''::text,
  p_contact_filter text DEFAULT 'todos'::text,
  p_crcs bigint[] DEFAULT NULL,
  p_phone_filter text DEFAULT 'todos'::text,
  p_email_filter text DEFAULT 'todos'::text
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
      p_search, p_cpf, p_contact_filter, p_crcs, p_phone_filter, p_email_filter)
  ) INTO v_result USING p_crcs;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_campanha_crcs_lista(text, text, text, bigint[], text, text) TO authenticated;
