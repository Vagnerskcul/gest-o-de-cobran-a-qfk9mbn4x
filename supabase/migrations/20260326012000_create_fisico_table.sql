CREATE TABLE IF NOT EXISTS public.fisico (
  id_fisico BIGINT PRIMARY KEY,
  id_faceda_quadra BIGINT,
  inscr_fisico TEXT,
  origem TEXT,
  crc_proprietario BIGINT,
  crc_compromissario BIGINT,
  crc_posseiro BIGINT,
  inscr_anterior TEXT,
  imovel_numero TEXT,
  imovel_complemento TEXT,
  imovel_quadra TEXT,
  imovel_lotes TEXT,
  id_imobiliaria BIGINT,
  id_loteamento BIGINT,
  id_cep_entrega BIGINT,
  entrega_numero TEXT,
  entrega_complemento TEXT,
  area_terreno NUMERIC,
  area_ocupada NUMERIC,
  testada NUMERIC,
  cobranca TEXT,
  tp_construcao TEXT,
  area_edificada NUMERIC,
  ano_construcao INTEGER,
  ano_inicio_tributacao INTEGER,
  qtd_pavimentos INTEGER,
  vagas_cobertas INTEGER,
  vagas_descobertas INTEGER,
  dt_alteracao TIMESTAMP WITH TIME ZONE,
  id_tipode_entrega BIGINT,
  situacao_fisico TEXT,
  usr_alteracao TEXT,
  ctm TEXT,
  matricula TEXT,
  crc_fisico BIGINT,
  id_lancamento BIGINT,
  dt_implantacao TIMESTAMP WITH TIME ZONE,
  dt_habitese TIMESTAMP WITH TIME ZONE,
  desconto_aposentado TEXT,
  qtd_testada INTEGER,
  recuo_residencial NUMERIC,
  recuo_comercial NUMERIC,
  qtd_pontos INTEGER,
  fracao_ideal_fisico NUMERIC,
  id_condominio BIGINT,
  transcricao TEXT,
  englobamento TEXT,
  id_fisico_empreendimento BIGINT,
  usar_pontuacao TEXT,
  pontos INTEGER,
  dt_transcricao TIMESTAMP WITH TIME ZONE,
  area_total_construida NUMERIC,
  carta_habitacao TEXT,
  area_nao_edificavel NUMERIC,
  testada_iluminacao NUMERIC,
  testada_conservacao NUMERIC,
  testada_limpeza NUMERIC,
  vinculo TEXT,
  nova_inscricao TEXT,
  area_edificada_anterior NUMERIC,
  area_comum NUMERIC,
  diferenca_area NUMERIC,
  quadra TEXT,
  lote TEXT,
  unidade TEXT,
  lado_logradouro TEXT,
  numero_futuro TEXT,
  numero_antigo TEXT,
  zoneamento TEXT,
  imovel_complemento_numero TEXT,
  entrega_complemento_numero TEXT,
  complemento_numero_futuro TEXT,
  complemento_numero_antigo TEXT,
  id_cartorio BIGINT,
  observacao TEXT
);

ALTER TABLE public.fisico ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_fisico" ON public.fisico;
CREATE POLICY "authenticated_select_fisico" ON public.fisico
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_insert_fisico" ON public.fisico;
CREATE POLICY "authenticated_insert_fisico" ON public.fisico
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_update_fisico" ON public.fisico;
CREATE POLICY "authenticated_update_fisico" ON public.fisico
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_delete_fisico" ON public.fisico;
CREATE POLICY "authenticated_delete_fisico" ON public.fisico
  FOR DELETE TO authenticated USING (true);
