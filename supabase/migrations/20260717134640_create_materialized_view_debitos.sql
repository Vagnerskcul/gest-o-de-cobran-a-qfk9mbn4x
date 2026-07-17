-- =====================================================
-- Materialized View for debitos_agrupados
-- Resolves statement timeout (57014) by pre-computing the aggregation
-- =====================================================

SET statement_timeout = '300s';

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE MATERIALIZED VIEW IF NOT EXISTS public.mat_view_debitos_agrupados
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

CREATE UNIQUE INDEX IF NOT EXISTS idx_mat_view_debitos_unique
  ON public.mat_view_debitos_agrupados ("IdGuia", "CodTributo", "ExercicioLancto", "IdOrigem", "IdDevedor");

CREATE INDEX IF NOT EXISTS idx_mat_view_nome ON public.mat_view_debitos_agrupados ("Nome");
CREATE INDEX IF NOT EXISTS idx_mat_view_inscricao ON public.mat_view_debitos_agrupados ("Inscricao");
CREATE INDEX IF NOT EXISTS idx_mat_view_cgccpf ON public.mat_view_debitos_agrupados ("CgcCpf");
CREATE INDEX IF NOT EXISTS idx_mat_view_exercicio ON public.mat_view_debitos_agrupados ("ExercicioLancto");
CREATE INDEX IF NOT EXISTS idx_mat_view_vlr_total ON public.mat_view_debitos_agrupados (vlr_total);
CREATE INDEX IF NOT EXISTS idx_mat_view_imovel_endereco ON public.mat_view_debitos_agrupados ("ImovelEndereco");
CREATE INDEX IF NOT EXISTS idx_mat_view_imovel_bairro ON public.mat_view_debitos_agrupados ("ImovelBairro");
CREATE INDEX IF NOT EXISTS idx_mat_view_imovel_cep ON public.mat_view_debitos_agrupados ("ImovelCep");
CREATE INDEX IF NOT EXISTS idx_mat_view_matricula ON public.mat_view_debitos_agrupados ("Matricula");

CREATE INDEX IF NOT EXISTS idx_mat_view_nome_trgm ON public.mat_view_debitos_agrupados USING gin ("Nome" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_inscricao_trgm ON public.mat_view_debitos_agrupados USING gin ("Inscricao" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_cgccpf_trgm ON public.mat_view_debitos_agrupados USING gin ("CgcCpf" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_endereco_trgm ON public.mat_view_debitos_agrupados USING gin ("ImovelEndereco" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_bairro_trgm ON public.mat_view_debitos_agrupados USING gin ("ImovelBairro" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_tributo_desc_trgm ON public.mat_view_debitos_agrupados USING gin (tributo_descricao gin_trgm_ops);

GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;

CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos_agrupados()
RETURNS trigger AS $$
BEGIN
  REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Failed to refresh mat_view_debitos_agrupados: %', SQLERRM;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos_agrupados() TO authenticated;

DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;
CREATE TRIGGER trg_refresh_mat_view_on_carteira_debitos
AFTER INSERT OR DELETE ON public.carteira_debitos
FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;
CREATE TRIGGER trg_refresh_mat_view_on_carteiras_update
AFTER UPDATE OF status ON public.carteiras
FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

ANALYZE public.mat_view_debitos_agrupados;

SET statement_timeout = DEFAULT;
