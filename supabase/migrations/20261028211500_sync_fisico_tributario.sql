-- Função segura e idempotente para sincronizar dados cadastrais de Fisicos
-- PREENCHENDO APENAS CAMPOS VAZIOS / NULOS, preservando os existentes.
-- NÃO altera tabela FisicoOutros e NÃO adiciona colunas de proprietário em Fisicos.

CREATE OR REPLACE FUNCTION public.sync_fisico_tributario(
  p_id_fisico bigint,
  p_situacao_fisico text DEFAULT NULL,
  p_inscricao text DEFAULT NULL,
  p_imovel_endereco text DEFAULT NULL,
  p_imovel_cep text DEFAULT NULL,
  p_imovel_bairro text DEFAULT NULL,
  p_imovel_loteamento text DEFAULT NULL,
  p_id_loteamento text DEFAULT NULL,
  p_imovel_quadra text DEFAULT NULL,
  p_imovel_lotes text DEFAULT NULL,
  p_area_terreno double precision DEFAULT NULL,
  p_area_edificada double precision DEFAULT NULL,
  p_tp_construcao text DEFAULT NULL,
  p_matricula text DEFAULT NULL,
  p_cod_zona text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_exists boolean;
BEGIN
  IF p_id_fisico IS NULL OR p_id_fisico <= 0 THEN
    RETURN json_build_object('sucesso', false, 'erro', 'IdFisico invalido');
  END IF;

  SELECT EXISTS(SELECT 1 FROM public."Fisicos" WHERE "IdFisico" = p_id_fisico) INTO v_exists;

  IF NOT v_exists THEN
    INSERT INTO public."Fisicos" (
      "IdFisico",
      "SituacaoFisico",
      "Inscricao",
      "ImovelEndereco",
      "ImovelCep",
      "ImovelBairro",
      "ImovelLoteamento",
      "IdLoteamento",
      "ImovelQuadra",
      "ImovelLotes",
      "AreaTerreno",
      "AreaEdificada",
      "TpConstrucao",
      "Matricula",
      "CodZona",
      created_at
    ) VALUES (
      p_id_fisico,
      NULLIF(TRIM(p_situacao_fisico), ''),
      NULLIF(TRIM(p_inscricao), ''),
      NULLIF(TRIM(p_imovel_endereco), ''),
      NULLIF(TRIM(p_imovel_cep), ''),
      NULLIF(TRIM(p_imovel_bairro), ''),
      NULLIF(TRIM(p_imovel_loteamento), ''),
      NULLIF(TRIM(p_id_loteamento), ''),
      NULLIF(TRIM(p_imovel_quadra), ''),
      NULLIF(TRIM(p_imovel_lotes), ''),
      p_area_terreno,
      p_area_edificada,
      NULLIF(TRIM(p_tp_construcao), ''),
      NULLIF(TRIM(p_matricula), ''),
      NULLIF(TRIM(p_cod_zona), ''),
      now()
    );
  ELSE
    -- PREENCHER APENAS CAMPOS VAZIOS / NULOS, preservando os já existentes
    UPDATE public."Fisicos"
    SET
      "SituacaoFisico" = CASE
        WHEN "SituacaoFisico" IS NULL OR TRIM("SituacaoFisico") = ''
        THEN NULLIF(TRIM(p_situacao_fisico), '')
        ELSE "SituacaoFisico"
      END,
      "Inscricao" = CASE
        WHEN "Inscricao" IS NULL OR TRIM("Inscricao") = ''
        THEN NULLIF(TRIM(p_inscricao), '')
        ELSE "Inscricao"
      END,
      "ImovelEndereco" = CASE
        WHEN "ImovelEndereco" IS NULL OR TRIM("ImovelEndereco") = ''
        THEN NULLIF(TRIM(p_imovel_endereco), '')
        ELSE "ImovelEndereco"
      END,
      "ImovelCep" = CASE
        WHEN "ImovelCep" IS NULL OR TRIM("ImovelCep") = ''
        THEN NULLIF(TRIM(p_imovel_cep), '')
        ELSE "ImovelCep"
      END,
      "ImovelBairro" = CASE
        WHEN "ImovelBairro" IS NULL OR TRIM("ImovelBairro") = ''
        THEN NULLIF(TRIM(p_imovel_bairro), '')
        ELSE "ImovelBairro"
      END,
      "ImovelLoteamento" = CASE
        WHEN "ImovelLoteamento" IS NULL OR TRIM("ImovelLoteamento") = ''
        THEN NULLIF(TRIM(p_imovel_loteamento), '')
        ELSE "ImovelLoteamento"
      END,
      "IdLoteamento" = CASE
        WHEN "IdLoteamento" IS NULL OR TRIM("IdLoteamento") = ''
        THEN NULLIF(TRIM(p_id_loteamento), '')
        ELSE "IdLoteamento"
      END,
      "ImovelQuadra" = CASE
        WHEN "ImovelQuadra" IS NULL OR TRIM("ImovelQuadra") = ''
        THEN NULLIF(TRIM(p_imovel_quadra), '')
        ELSE "ImovelQuadra"
      END,
      "ImovelLotes" = CASE
        WHEN "ImovelLotes" IS NULL OR TRIM("ImovelLotes") = ''
        THEN NULLIF(TRIM(p_imovel_lotes), '')
        ELSE "ImovelLotes"
      END,
      "AreaTerreno" = CASE
        WHEN "AreaTerreno" IS NULL OR "AreaTerreno" = 0
        THEN p_area_terreno
        ELSE "AreaTerreno"
      END,
      "AreaEdificada" = CASE
        WHEN "AreaEdificada" IS NULL OR "AreaEdificada" = 0
        THEN p_area_edificada
        ELSE "AreaEdificada"
      END,
      "TpConstrucao" = CASE
        WHEN "TpConstrucao" IS NULL OR TRIM("TpConstrucao") = ''
        THEN NULLIF(TRIM(p_tp_construcao), '')
        ELSE "TpConstrucao"
      END,
      "Matricula" = CASE
        WHEN "Matricula" IS NULL OR TRIM("Matricula") = ''
        THEN NULLIF(TRIM(p_matricula), '')
        ELSE "Matricula"
      END,
      "CodZona" = CASE
        WHEN "CodZona" IS NULL OR TRIM("CodZona") = ''
        THEN NULLIF(TRIM(p_cod_zona), '')
        ELSE "CodZona"
      END
    WHERE "IdFisico" = p_id_fisico;
  END IF;

  RETURN json_build_object('sucesso', true, 'id_fisico', p_id_fisico);
END;
$$;
