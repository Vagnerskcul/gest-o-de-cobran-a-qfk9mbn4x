-- View: view_debitos_agrupados
-- Groups Debitos by IdGuia, CodTributo, ExercicioLancto, IdOrigem, IdDevedor
-- Only includes groups where at least one installment is NOT in an active wallet

CREATE OR REPLACE VIEW public.view_debitos_agrupados
WITH (security_invoker = true) AS
SELECT
  d."IdGuia",
  d."CodTributo",
  d."ExercicioLancto",
  d."IdOrigem",
  d."IdDevedor",
  MAX(f."Inscricao") AS "Inscricao",
  MAX(f."ImovelEndereco") AS "ImovelEndereco",
  MAX(f."ImovelBairro") AS "ImovelBairro",
  MAX(f."ImovelCep") AS "ImovelCep",
  MAX(f."ImovelLoteamento") AS "ImovelLoteamento",
  MAX(f."Matricula") AS "Matricula",
  MAX(f."ImovelQuadra") AS "ImovelQuadra",
  MAX(f."ImovelLotes") AS "ImovelLotes",
  MAX(c."Nome") AS "Nome",
  MAX(c."CgcCpf") AS "CgcCpf",
  MAX(c."CRC") AS "CRC",
  MAX(t."Descricao") AS tributo_descricao,
  MAX(t."Abreviacao") AS tributo_abreviacao,
  SUM(COALESCE(d."VlrParcela", d."VlrTotalGuia", 0)) AS vlr_total,
  MAX(COALESCE(d."VlrTotalGuia", 0)) AS vlr_total_guia,
  SUM(COALESCE(d."VlrOriginal", 0)) AS vlr_original,
  SUM(COALESCE(d."VlrCorrecao", 0)) AS vlr_correcao,
  SUM(COALESCE(d."VlrJuros", 0)) AS vlr_juros,
  SUM(COALESCE(d."VlrMulta", 0)) AS vlr_multa,
  SUM(COALESCE(d."VlrHonorarios", 0)) AS vlr_honorarios,
  COUNT(d."IdParcela") AS num_parcelas,
  bool_or(COALESCE(d.in_active_wallet, false) = false) AS has_available,
  bool_or(d.in_active_wallet = true) AS has_active_wallet,
  bool_or(EXISTS (
    SELECT 1 FROM public."Fisico_outros" fo
    WHERE fo."IdFisico" = d."IdOrigem" AND fo."Crc" = d."IdDevedor"
      AND fo."EhPrincipal" IN ('S', 'SIM', 'Sim', 'sim')
  )) AS has_principal,
  bool_or(EXISTS (
    SELECT 1 FROM public."Fisico_outros" fo
    WHERE fo."IdFisico" = d."IdOrigem" AND fo."Crc" = d."IdDevedor"
      AND fo."DtSaida" IS NULL
  )) AS has_dt_saida_null
FROM public."Debitos" d
LEFT JOIN public."Fisicos" f ON d."IdOrigem" = f."IdFisico"
LEFT JOIN public."Contribuintes" c ON d."IdDevedor" = c."CRC"
LEFT JOIN public."Tributos" t ON d."CodTributo" = t."IdTributo"
GROUP BY
  d."IdGuia", d."CodTributo", d."ExercicioLancto", d."IdOrigem", d."IdDevedor"
HAVING bool_or(COALESCE(d.in_active_wallet, false) = false);

GRANT SELECT ON public.view_debitos_agrupados TO authenticated;

-- Function: get_parcelas_by_groups
-- Returns IdParcela values for the given groups that are not in active wallets

CREATE OR REPLACE FUNCTION public.get_parcelas_by_groups(p_groups jsonb)
RETURNS TABLE(id_parcela bigint) AS $$
SELECT d."IdParcela" AS id_parcela
FROM public."Debitos" d
JOIN jsonb_array_elements(p_groups) AS g ON
  d."IdGuia" = (g->>'idGuia')::bigint AND
  d."CodTributo" IS NOT DISTINCT FROM (g->>'codTributo')::bigint AND
  d."ExercicioLancto" IS NOT DISTINCT FROM (g->>'exercicio')::bigint AND
  d."IdOrigem" IS NOT DISTINCT FROM (g->>'idOrigem')::bigint AND
  d."IdDevedor" IS NOT DISTINCT FROM (g->>'idDevedor')::bigint
WHERE COALESCE(d.in_active_wallet, false) = false;
$$ LANGUAGE sql SECURITY INVOKER;

GRANT EXECUTE ON FUNCTION public.get_parcelas_by_groups(jsonb) TO authenticated;
