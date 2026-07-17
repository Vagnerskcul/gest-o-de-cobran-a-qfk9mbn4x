-- Recreate get_parcelas_by_groups to handle both an array of explicit groups and a filter payload object
DROP FUNCTION IF EXISTS public.get_parcelas_by_groups(jsonb);

CREATE OR REPLACE FUNCTION public.get_parcelas_by_groups(p_groups jsonb)
RETURNS TABLE(id_parcela bigint) AS $func$
BEGIN
  IF jsonb_typeof(p_groups) = 'array' THEN
    RETURN QUERY
    SELECT d."IdParcela" AS id_parcela
    FROM public."Debitos" d
    -- Optimized processing of massive manual selection payloads using recordset
    JOIN jsonb_to_recordset(p_groups) AS g(
      "idGuia" bigint, 
      "codTributo" bigint, 
      "exercicio" bigint, 
      "idOrigem" bigint, 
      "idDevedor" bigint
    ) ON 
      d."IdGuia" = g."idGuia" AND
      d."CodTributo" IS NOT DISTINCT FROM g."codTributo" AND
      d."ExercicioLancto" IS NOT DISTINCT FROM g."exercicio" AND
      d."IdOrigem" IS NOT DISTINCT FROM g."idOrigem" AND
      d."IdDevedor" IS NOT DISTINCT FROM g."idDevedor"
    WHERE COALESCE(d.in_active_wallet, false) = false;
  
  ELSIF jsonb_typeof(p_groups) = 'object' THEN
    RETURN QUERY
    SELECT d."IdParcela" AS id_parcela
    FROM public."Debitos" d
    JOIN public.mat_view_debitos_agrupados v ON 
      d."IdGuia" = v."IdGuia" AND
      d."CodTributo" IS NOT DISTINCT FROM v."CodTributo" AND
      d."ExercicioLancto" IS NOT DISTINCT FROM v."ExercicioLancto" AND
      d."IdOrigem" IS NOT DISTINCT FROM v."IdOrigem" AND
      d."IdDevedor" IS NOT DISTINCT FROM v."IdDevedor"
    WHERE COALESCE(d.in_active_wallet, false) = false
      -- idFisico / IdOrigem (Supports both Exact Match and Range)
      AND (
        (p_groups->'filters'->>'idFisicoMode' IS NULL OR p_groups->'filters'->>'idFisicoMode' = 'exato') 
        AND (p_groups->'filters'->>'idFisico' IS NULL OR p_groups->'filters'->>'idFisico' = '' OR v."IdOrigem" = (p_groups->'filters'->>'idFisico')::bigint)
        OR
        (p_groups->'filters'->>'idFisicoMode' = 'faixa' 
        AND (p_groups->'filters'->>'idFisicoMin' IS NULL OR p_groups->'filters'->>'idFisicoMin' = '' OR v."IdOrigem" >= (p_groups->'filters'->>'idFisicoMin')::bigint)
        AND (p_groups->'filters'->>'idFisicoMax' IS NULL OR p_groups->'filters'->>'idFisicoMax' = '' OR v."IdOrigem" <= (p_groups->'filters'->>'idFisicoMax')::bigint))
      )
      -- exercicio / ExercicioLancto (Supports both Exact Match and Range)
      AND (
        (p_groups->'filters'->>'exercicioMode' IS NULL OR p_groups->'filters'->>'exercicioMode' = 'exato')
        AND (p_groups->'filters'->>'exercicio' IS NULL OR p_groups->'filters'->>'exercicio' = '' OR v."ExercicioLancto" = (p_groups->'filters'->>'exercicio')::bigint)
        OR
        (p_groups->'filters'->>'exercicioMode' = 'faixa'
        AND (p_groups->'filters'->>'exercicioMin' IS NULL OR p_groups->'filters'->>'exercicioMin' = '' OR v."ExercicioLancto" >= (p_groups->'filters'->>'exercicioMin')::bigint)
        AND (p_groups->'filters'->>'exercicioMax' IS NULL OR p_groups->'filters'->>'exercicioMax' = '' OR v."ExercicioLancto" <= (p_groups->'filters'->>'exercicioMax')::bigint))
      )
      -- other filters integration matching the UI state
      AND (p_groups->'filters'->>'inscricao' IS NULL OR p_groups->'filters'->>'inscricao' = '' OR v."Inscricao" ILIKE '%' || (p_groups->'filters'->>'inscricao') || '%')
      AND (p_groups->'filters'->>'endereco' IS NULL OR p_groups->'filters'->>'endereco' = '' OR v."ImovelEndereco" ILIKE '%' || (p_groups->'filters'->>'endereco') || '%')
      AND (p_groups->'filters'->>'bairro' IS NULL OR p_groups->'filters'->>'bairro' = '' OR v."ImovelBairro" ILIKE '%' || (p_groups->'filters'->>'bairro') || '%')
      AND (p_groups->'filters'->>'cep' IS NULL OR p_groups->'filters'->>'cep' = '' OR v."ImovelCep" ILIKE '%' || (p_groups->'filters'->>'cep') || '%')
      AND (p_groups->'filters'->>'loteamento' IS NULL OR p_groups->'filters'->>'loteamento' = '' OR v."ImovelLoteamento" ILIKE '%' || (p_groups->'filters'->>'loteamento') || '%')
      AND (p_groups->'filters'->>'matricula' IS NULL OR p_groups->'filters'->>'matricula' = '' OR v."Matricula" ILIKE '%' || (p_groups->'filters'->>'matricula') || '%')
      AND (p_groups->'filters'->>'quadra' IS NULL OR p_groups->'filters'->>'quadra' = '' OR v."ImovelQuadra" ILIKE '%' || (p_groups->'filters'->>'quadra') || '%')
      AND (p_groups->'filters'->>'lotes' IS NULL OR p_groups->'filters'->>'lotes' = '' OR v."ImovelLotes" ILIKE '%' || (p_groups->'filters'->>'lotes') || '%')
      AND (p_groups->'filters'->>'nome' IS NULL OR p_groups->'filters'->>'nome' = '' OR v."Nome" ILIKE '%' || (p_groups->'filters'->>'nome') || '%')
      AND (p_groups->'filters'->>'cgccpf' IS NULL OR p_groups->'filters'->>'cgccpf' = '' OR v."CgcCpf" ILIKE '%' || (p_groups->'filters'->>'cgccpf') || '%' OR (regexp_replace(p_groups->'filters'->>'cgccpf', '\D', '', 'g') <> '' AND v."CgcCpf" ILIKE '%' || regexp_replace(p_groups->'filters'->>'cgccpf', '\D', '', 'g') || '%'))
      AND (p_groups->'filters'->>'crc' IS NULL OR p_groups->'filters'->>'crc' = '' OR v."CRC" = (p_groups->'filters'->>'crc')::bigint)
      AND (p_groups->'filters'->>'tributo' IS NULL OR p_groups->'filters'->>'tributo' = '' OR v.tributo_descricao ILIKE '%' || (p_groups->'filters'->>'tributo') || '%' OR v.tributo_abreviacao ILIKE '%' || (p_groups->'filters'->>'tributo') || '%')
      AND (p_groups->'filters'->>'vlrMin' IS NULL OR p_groups->'filters'->>'vlrMin' = '' OR v.vlr_total >= (p_groups->'filters'->>'vlrMin')::real)
      AND (p_groups->'filters'->>'vlrMax' IS NULL OR p_groups->'filters'->>'vlrMax' = '' OR v.vlr_total <= (p_groups->'filters'->>'vlrMax')::real)
      AND (p_groups->'filters'->>'tipoContribuinte' IS NULL OR p_groups->'filters'->>'tipoContribuinte' = 'todos' OR p_groups->'filters'->>'tipoContribuinte' = '' OR
           (p_groups->'filters'->>'tipoContribuinte' = 'principal' AND v.has_principal = true) OR
           (p_groups->'filters'->>'tipoContribuinte' = 'ativos' AND v.has_dt_saida_null = true))
      AND (p_groups->>'searchTerm' IS NULL OR p_groups->>'searchTerm' = '' OR v."Inscricao" ILIKE '%' || (p_groups->>'searchTerm') || '%');
  END IF;
END;
$func$ LANGUAGE plpgsql SECURITY INVOKER;

GRANT EXECUTE ON FUNCTION public.get_parcelas_by_groups(jsonb) TO authenticated;
