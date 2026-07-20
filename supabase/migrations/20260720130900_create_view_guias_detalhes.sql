-- View to get details of Guias without filtering by active wallet
-- Used by Wallet Details and Wallet Management screens to fetch complete data correctly

CREATE OR REPLACE VIEW public.view_guias_detalhes
WITH (security_invoker = true) AS
SELECT
  d."IdGuia",
  MAX(d."CodTributo") AS "CodTributo",
  MAX(d."ExercicioLancto") AS "ExercicioLancto",
  MAX(d."IdOrigem") AS "IdOrigem",
  MAX(d."IdDevedor") AS "IdDevedor",
  MAX(f."Inscricao") AS "Inscricao",
  MAX(c."Nome") AS "Nome",
  MAX(c."CgcCpf") AS "CgcCpf",
  MAX(c."CRC") AS "CRC",
  MAX(t."Descricao") AS tributo_descricao,
  MAX(t."Abreviacao") AS tributo_abreviacao,
  SUM(COALESCE(d."VlrParcela", d."VlrTotalGuia", 0)) AS vlr_total,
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
GROUP BY d."IdGuia";

GRANT SELECT ON public.view_guias_detalhes TO authenticated;
GRANT SELECT ON public.view_guias_detalhes TO anon;
