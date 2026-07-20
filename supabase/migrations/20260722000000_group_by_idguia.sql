-- Rebuild views to group by IdGuia instead of multiple columns
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;

DROP MATERIALIZED VIEW IF EXISTS public.mat_view_debitos_agrupados CASCADE;
DROP VIEW IF EXISTS public.view_debitos_agrupados CASCADE;

CREATE OR REPLACE VIEW public.view_debitos_agrupados AS
SELECT
  d."IdGuia",
  MAX(d."CodTributo") AS "CodTributo",
  MAX(d."ExercicioLancto") AS "ExercicioLancto",
  MAX(d."IdOrigem") AS "IdOrigem",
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
  SUM(COALESCE(d."VlrParcela", d."VlrTotalGuia", 0)) AS vlr_total,
  MAX(COALESCE(d."VlrTotalGuia", 0)) AS vlr_total_guia,
  SUM(COALESCE(d."VlrOriginal", 0)) AS vlr_original,
  SUM(COALESCE(d."VlrCorrecao", 0)) AS vlr_correcao,
  SUM(COALESCE(d."VlrJuros", 0)) AS vlr_juros,
  SUM(COALESCE(d."VlrMulta", 0)) AS vlr_multa,
  SUM(COALESCE(d."VlrHonorarios", 0)) AS vlr_honorarios,
  COUNT(d."IdParcela") AS num_parcelas,
  true AS has_available,
  false AS has_active_wallet,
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
WHERE NOT EXISTS (
  SELECT 1 FROM public.carteira_debitos cd
  JOIN public.carteiras ca ON cd.carteira_id = ca.id
  WHERE cd.guia_id = d."IdGuia" AND ca.status != 'Excluída'
)
GROUP BY d."IdGuia";

GRANT SELECT ON public.view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.view_debitos_agrupados TO anon;
GRANT SELECT ON public.view_debitos_agrupados TO service_role;

CREATE MATERIALIZED VIEW public.mat_view_debitos_agrupados AS
SELECT
  d."IdGuia",
  MAX(d."CodTributo") AS "CodTributo",
  MAX(d."ExercicioLancto") AS "ExercicioLancto",
  MAX(d."IdOrigem") AS "IdOrigem",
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
  SUM(COALESCE(d."VlrParcela", d."VlrTotalGuia", 0)) AS vlr_total,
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
GROUP BY d."IdGuia";

CREATE UNIQUE INDEX IF NOT EXISTS idx_mat_view_debitos_unique
  ON public.mat_view_debitos_agrupados ("IdGuia");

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
GRANT SELECT ON public.mat_view_debitos_agrupados TO service_role;

CREATE TRIGGER trg_refresh_mat_view_on_carteira_debitos
AFTER INSERT OR DELETE ON public.carteira_debitos
FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

CREATE TRIGGER trg_refresh_mat_view_on_carteiras_update
AFTER UPDATE OF status ON public.carteiras
FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

CREATE OR REPLACE FUNCTION public.get_parcelas_by_groups(p_groups jsonb)
RETURNS TABLE(id_parcela bigint) AS $$
SELECT d."IdParcela" AS id_parcela
FROM public."Debitos" d
JOIN jsonb_array_elements(p_groups) AS g ON
  d."IdGuia" = (g->>'idGuia')::bigint
WHERE NOT EXISTS (
  SELECT 1 FROM public.carteira_debitos cd
  JOIN public.carteiras ca ON cd.carteira_id = ca.id
  WHERE cd.guia_id = d."IdGuia" AND ca.status != 'Excluída'
);
$$ LANGUAGE sql SECURITY INVOKER;

GRANT EXECUTE ON FUNCTION public.get_parcelas_by_groups(jsonb) TO authenticated;

-- Create the new consolidated view for IdOrigem (Cadastro/Fisico)
CREATE OR REPLACE VIEW public.view_debitos_consolidado_cadastro AS
SELECT
  "IdOrigem",
  SUM(vlr_total) AS vlr_total,
  SUM(vlr_original) AS vlr_original,
  SUM(vlr_correcao) AS vlr_correcao,
  SUM(vlr_juros) AS vlr_juros,
  SUM(vlr_multa) AS vlr_multa,
  SUM(vlr_honorarios) AS vlr_honorarios
FROM public.mat_view_debitos_agrupados
WHERE "IdOrigem" IS NOT NULL
GROUP BY "IdOrigem";

GRANT SELECT ON public.view_debitos_consolidado_cadastro TO authenticated;
GRANT SELECT ON public.view_debitos_consolidado_cadastro TO anon;
GRANT SELECT ON public.view_debitos_consolidado_cadastro TO service_role;
