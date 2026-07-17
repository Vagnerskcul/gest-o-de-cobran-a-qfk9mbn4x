-- =====================================================
-- Materialized View for debitos agrupados
-- Resolves statement timeout (57014) on debt dashboard
-- Pre-computes aggregation, enabling indexed queries
-- =====================================================

SET statement_timeout = '300s';

-- Drop any existing view/mat view with this name
DROP VIEW IF EXISTS public.mat_view_debitos_agrupados;
DROP MATERIALIZED VIEW IF EXISTS public.mat_view_debitos_agrupados;

-- Create materialized view (same query as view_debitos_agrupados)
CREATE MATERIALIZED VIEW public.mat_view_debitos_agrupados AS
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

-- Unique index for CONCURRENTLY refresh support
CREATE UNIQUE INDEX IF NOT EXISTS idx_mat_view_debitos_unique
  ON public.mat_view_debitos_agrupados ("IdGuia", "CodTributo", "ExercicioLancto", "IdOrigem", "IdDevedor");

-- Performance indexes for filtering and sorting
CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_nome
  ON public.mat_view_debitos_agrupados ("Nome");

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_exercicio
  ON public.mat_view_debitos_agrupados ("ExercicioLancto");

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_vlr_total
  ON public.mat_view_debitos_agrupados (vlr_total);

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_inscricao
  ON public.mat_view_debitos_agrupados ("Inscricao");

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_cgccpf
  ON public.mat_view_debitos_agrupados ("CgcCpf");

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_crc
  ON public.mat_view_debitos_agrupados ("CRC");

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_bairro
  ON public.mat_view_debitos_agrupados ("ImovelBairro");

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_cep
  ON public.mat_view_debitos_agrupados ("ImovelCep");

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_endereco
  ON public.mat_view_debitos_agrupados ("ImovelEndereco");

CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_tributo
  ON public.mat_view_debitos_agrupados (tributo_descricao, tributo_abreviacao);

-- Grant access
GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;

-- Refresh function (extends timeout for the refresh operation)
CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos()
RETURNS void AS $$
BEGIN
  SET LOCAL statement_timeout = '60s';
  REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos() TO authenticated;

-- Update planner statistics
ANALYZE public.mat_view_debitos_agrupados;
