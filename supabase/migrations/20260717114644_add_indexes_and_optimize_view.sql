-- =====================================================
-- Index optimization for view_debitos_agrupados
-- Resolves statement timeout (57014) on debt dashboard
-- =====================================================

-- 1. Indexes on Debitos for JOIN and FILTER columns
CREATE INDEX IF NOT EXISTS idx_debitos_idguia ON public."Debitos" ("IdGuia");
CREATE INDEX IF NOT EXISTS idx_debitos_iddevedor ON public."Debitos" ("IdDevedor");
CREATE INDEX IF NOT EXISTS idx_debitos_idorigem ON public."Debitos" ("IdOrigem");
CREATE INDEX IF NOT EXISTS idx_debitos_codtributo ON public."Debitos" ("CodTributo");
CREATE INDEX IF NOT EXISTS idx_debitos_in_active_wallet ON public."Debitos" (in_active_wallet);
CREATE INDEX IF NOT EXISTS idx_debitos_exercicio ON public."Debitos" ("ExercicioLancto");

-- Composite index to support GROUP BY in the view
CREATE INDEX IF NOT EXISTS idx_debitos_group_by
  ON public."Debitos" ("IdGuia", "CodTributo", "ExercicioLancto", "IdOrigem", "IdDevedor");

-- 2. Indexes on Contribuintes for filter performance
CREATE INDEX IF NOT EXISTS idx_contribuintes_nome ON public."Contribuintes" ("Nome");
CREATE INDEX IF NOT EXISTS idx_contribuintes_cgccpf ON public."Contribuintes" ("CgcCpf");

-- 3. Indexes on Fisicos for filter performance
CREATE INDEX IF NOT EXISTS idx_fisicos_inscricao ON public."Fisicos" ("Inscricao");
CREATE INDEX IF NOT EXISTS idx_fisicos_imovel_endereco ON public."Fisicos" ("ImovelEndereco");
CREATE INDEX IF NOT EXISTS idx_fisicos_imovel_bairro ON public."Fisicos" ("ImovelBairro");
CREATE INDEX IF NOT EXISTS idx_fisicos_imovel_cep ON public."Fisicos" ("ImovelCep");
CREATE INDEX IF NOT EXISTS idx_fisicos_matricula ON public."Fisicos" ("Matricula");

-- 4. Composite index on Fisico_outros for the view's join condition
CREATE INDEX IF NOT EXISTS idx_fisico_outros_idfisico_crc
  ON public."Fisico_outros" ("IdFisico", "Crc");

-- 5. Recreate the view with optimized joins
--    Replace correlated EXISTS subqueries with a pre-aggregated LEFT JOIN subquery
--    This computes the Fisico_outros aggregation once instead of per-row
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
  bool_or(fo_agg.has_principal) AS has_principal,
  bool_or(fo_agg.has_dt_saida_null) AS has_dt_saida_null
FROM public."Debitos" d
LEFT JOIN public."Fisicos" f ON d."IdOrigem" = f."IdFisico"
LEFT JOIN public."Contribuintes" c ON d."IdDevedor" = c."CRC"
LEFT JOIN public."Tributos" t ON d."CodTributo" = t."IdTributo"
LEFT JOIN (
  SELECT
    fo."IdFisico",
    fo."Crc",
    bool_or(fo."EhPrincipal" IN ('S', 'SIM', 'Sim', 'sim')) AS has_principal,
    bool_or(fo."DtSaida" IS NULL) AS has_dt_saida_null
  FROM public."Fisico_outros" fo
  GROUP BY fo."IdFisico", fo."Crc"
) fo_agg ON d."IdOrigem" = fo_agg."IdFisico" AND d."IdDevedor" = fo_agg."Crc"
GROUP BY
  d."IdGuia", d."CodTributo", d."ExercicioLancto", d."IdOrigem", d."IdDevedor"
HAVING bool_or(COALESCE(d.in_active_wallet, false) = false);

GRANT SELECT ON public.view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.view_debitos_agrupados TO anon;

-- 6. Update planner statistics for all affected tables
ANALYZE public."Debitos";
ANALYZE public."Contribuintes";
ANALYZE public."Fisicos";
ANALYZE public."Fisico_outros";
ANALYZE public."Tributos";
