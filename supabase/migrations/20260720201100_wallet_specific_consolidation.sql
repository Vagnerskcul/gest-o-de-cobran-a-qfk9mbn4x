-- =====================================================
-- Wallet-specific consolidation views
-- 1. view_debitos_agrupados: join carteira_debitos, group by IdGuia + IdOrigem
-- 2. view_debitos_consolidado_cadastro: sum per IdOrigem + carteira_id
-- 3. mat_view_debitos_agrupados: updated vlr_total = VlrOriginal + VlrJuros + VlrMulta + VlrHonorarios
-- 4. refresh_mat_view_debitos: ensures mat view refresh
-- =====================================================

-- Step 1: Replace view_debitos_agrupados to be wallet-specific
-- INNER JOIN carteira_debitos ensures only guias in active wallets are included
CREATE OR REPLACE VIEW public.view_debitos_agrupados AS
SELECT
  d."IdGuia",
  MAX(d."CodTributo") AS "CodTributo",
  MAX(d."ExercicioLancto") AS "ExercicioLancto",
  d."IdOrigem",
  MAX(d."IdDevedor") AS "IdDevedor",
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
  SUM(COALESCE(d."VlrOriginal", 0) + COALESCE(d."VlrJuros", 0) + COALESCE(d."VlrMulta", 0) + COALESCE(d."VlrHonorarios", 0)) AS vlr_total,
  MAX(COALESCE(d."VlrTotalGuia", 0)) AS vlr_total_guia,
  SUM(COALESCE(d."VlrOriginal", 0)) AS vlr_original,
  SUM(COALESCE(d."VlrCorrecao", 0)) AS vlr_correcao,
  SUM(COALESCE(d."VlrJuros", 0)) AS vlr_juros,
  SUM(COALESCE(d."VlrMulta", 0)) AS vlr_multa,
  SUM(COALESCE(d."VlrHonorarios", 0)) AS vlr_honorarios,
  COUNT(d."IdParcela") AS num_parcelas,
  false AS has_available,
  true AS has_active_wallet,
  bool_or(EXISTS (
    SELECT 1 FROM public."Fisico_outros" fo
    WHERE fo."IdFisico" = d."IdOrigem" AND fo."Crc" = d."IdDevedor"
      AND fo."EhPrincipal" IN ('S', 'SIM', 'Sim', 'sim')
  )) AS has_principal,
  bool_or(EXISTS (
    SELECT 1 FROM public."Fisico_outros" fo
    WHERE fo."IdFisico" = d."IdOrigem" AND fo."Crc" = d."IdDevedor"
      AND fo."DtSaida" IS NULL
  )) AS has_dt_saida_null,
  cd.carteira_id
FROM public."Debitos" d
INNER JOIN public.carteira_debitos cd ON cd.guia_id = d."IdGuia"
INNER JOIN public.carteiras ca ON cd.carteira_id = ca.id AND ca.status != 'Excluída'
LEFT JOIN public."Fisicos" f ON d."IdOrigem" = f."IdFisico"
LEFT JOIN public."Contribuintes" c ON d."IdDevedor" = c."CRC"
LEFT JOIN public."Tributos" t ON d."CodTributo" = t."IdTributo"
GROUP BY d."IdGuia", d."IdOrigem", cd.carteira_id;

GRANT SELECT ON public.view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.view_debitos_agrupados TO anon;
GRANT SELECT ON public.view_debitos_agrupados TO service_role;

-- Step 2: Replace view_debitos_consolidado_cadastro
-- Now depends on view_debitos_agrupados (wallet-specific), includes carteira_id
CREATE OR REPLACE VIEW public.view_debitos_consolidado_cadastro AS
SELECT
  v."IdOrigem",
  SUM(v.vlr_total) AS vlr_total,
  SUM(v.vlr_original) AS vlr_original,
  SUM(v.vlr_correcao) AS vlr_correcao,
  SUM(v.vlr_juros) AS vlr_juros,
  SUM(v.vlr_multa) AS vlr_multa,
  SUM(v.vlr_honorarios) AS vlr_honorarios,
  v.carteira_id
FROM public.view_debitos_agrupados v
WHERE v."IdOrigem" IS NOT NULL
GROUP BY v."IdOrigem", v.carteira_id;

GRANT SELECT ON public.view_debitos_consolidado_cadastro TO authenticated;
GRANT SELECT ON public.view_debitos_consolidado_cadastro TO anon;
GRANT SELECT ON public.view_debitos_consolidado_cadastro TO service_role;

-- Step 3: Drop triggers and mat view, recreate with updated vlr_total calculation
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;

DROP MATERIALIZED VIEW IF EXISTS public.mat_view_debitos_agrupados CASCADE;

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
  SUM(COALESCE(d."VlrOriginal", 0) + COALESCE(d."VlrJuros", 0) + COALESCE(d."VlrMulta", 0) + COALESCE(d."VlrHonorarios", 0)) AS vlr_total,
  MAX(COALESCE(d."VlrTotalGuia", 0)) AS vlr_total_guia,
  SUM(COALESCE(d."VlrOriginal", 0)) AS vlr_original,
  SUM(COALESCE(d."VlrCorrecao", 0)) AS vlr_correcao,
  SUM(COALESCE(d."VlrJuros", 0)) AS vlr_juros,
  SUM(COALESCE(d."VlrMulta", 0)) AS vlr_multa,
  SUM(COALESCE(d."VlrHonorarios", 0)) AS vlr_honorarios,
  COUNT(d."IdParcela") AS num_parcelas,
  true AS has_available,
  false AS has_active_wallet,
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
WHERE NOT EXISTS (
  SELECT 1 FROM public.carteira_debitos cd
  JOIN public.carteiras ca ON cd.carteira_id = ca.id
  WHERE cd.guia_id = d."IdGuia" AND ca.status != 'Excluída'
)
GROUP BY d."IdGuia", d."CodTributo", d."ExercicioLancto", d."IdOrigem", d."IdDevedor";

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

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    CREATE INDEX IF NOT EXISTS idx_mat_view_nome_trgm ON public.mat_view_debitos_agrupados USING gin ("Nome" gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_mat_view_inscricao_trgm ON public.mat_view_debitos_agrupados USING gin ("Inscricao" gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_mat_view_cgccpf_trgm ON public.mat_view_debitos_agrupados USING gin ("CgcCpf" gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_mat_view_endereco_trgm ON public.mat_view_debitos_agrupados USING gin ("ImovelEndereco" gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_mat_view_bairro_trgm ON public.mat_view_debitos_agrupados USING gin ("ImovelBairro" gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS idx_mat_view_tributo_desc_trgm ON public.mat_view_debitos_agrupados USING gin (tributo_descricao gin_trgm_ops);
  END IF;
END $$;

GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;
GRANT SELECT ON public.mat_view_debitos_agrupados TO service_role;

-- Step 4: Recreate view_guias_detalhes (safety: may have been dropped by CASCADE)
CREATE OR REPLACE VIEW public.view_guias_detalhes AS
SELECT
  d."IdGuia",
  d."CodTributo",
  d."ExercicioLancto",
  d."IdOrigem",
  d."IdDevedor",
  MAX(f."Inscricao") AS "Inscricao",
  MAX(c."Nome") AS "Nome",
  MAX(c."CgcCpf") AS "CgcCpf",
  MAX(c."CRC") AS "CRC",
  MAX(t."Descricao") AS tributo_descricao,
  MAX(t."Abreviacao") AS tributo_abreviacao,
  SUM(COALESCE(d."VlrOriginal", 0) + COALESCE(d."VlrJuros", 0) + COALESCE(d."VlrMulta", 0) + COALESCE(d."VlrHonorarios", 0)) AS vlr_total,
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
GROUP BY d."IdGuia", d."CodTributo", d."ExercicioLancto", d."IdOrigem", d."IdDevedor";

GRANT SELECT ON public.view_guias_detalhes TO authenticated;
GRANT SELECT ON public.view_guias_detalhes TO anon;
GRANT SELECT ON public.view_guias_detalhes TO service_role;

-- Step 5: Update refresh functions
CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos()
RETURNS void AS $$
BEGIN
  SET LOCAL statement_timeout = '300s';
  BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mat_view_debitos_agrupados;
  EXCEPTION WHEN OTHERS THEN
    REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos() TO authenticated;

CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos_agrupados()
RETURNS trigger AS $$
BEGIN
  SET LOCAL statement_timeout = '300s';
  REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Failed to refresh mat_view_debitos_agrupados: %', SQLERRM;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos_agrupados() TO authenticated;

-- Step 6: Recreate triggers
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;
CREATE TRIGGER trg_refresh_mat_view_on_carteira_debitos
  AFTER INSERT OR DELETE ON public.carteira_debitos
  FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;
CREATE TRIGGER trg_refresh_mat_view_on_carteiras_update
  AFTER UPDATE OF status ON public.carteiras
  FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

-- Step 7: Initial refresh
SELECT public.refresh_mat_view_debitos();
