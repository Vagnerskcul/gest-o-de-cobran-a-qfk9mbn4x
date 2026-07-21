CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS public.parcelamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  carteira_id UUID REFERENCES public.carteiras(id) ON DELETE SET NULL,
  contribuinte_crc BIGINT REFERENCES public."Contribuintes"("CRC") ON DELETE SET NULL,
  contribuinte_nome TEXT,
  valor_total REAL NOT NULL DEFAULT 0,
  numero_parcelas INTEGER NOT NULL DEFAULT 1,
  data_contrato TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'Em Dia',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public."Debitos" ADD COLUMN IF NOT EXISTS parcelamento_id UUID REFERENCES public.parcelamentos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_debitos_parcelamento_id ON public."Debitos" (parcelamento_id);

ALTER TABLE public.parcelamentos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_parcelamentos" ON public.parcelamentos;
CREATE POLICY "authenticated_all_parcelamentos" ON public.parcelamentos
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE OR REPLACE VIEW public.view_debitos_agrupados
WITH (security_invoker = true) AS
SELECT
  cd.carteira_id,
  d."IdGuia", d."CodTributo", d."ExercicioLancto", d."IdOrigem", d."IdDevedor",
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
LEFT JOIN public.carteira_debitos cd ON d."IdGuia" = cd.guia_id
LEFT JOIN public."Fisicos" f ON d."IdOrigem" = f."IdFisico"
LEFT JOIN public."Contribuintes" c ON d."IdDevedor" = c."CRC"
LEFT JOIN public."Tributos" t ON d."CodTributo" = t."IdTributo"
LEFT JOIN (
  SELECT fo."IdFisico", fo."Crc",
    bool_or(fo."EhPrincipal" IN ('S', 'SIM', 'Sim', 'sim')) AS has_principal,
    bool_or(fo."DtSaida" IS NULL) AS has_dt_saida_null
  FROM public."Fisico_outros" fo
  GROUP BY fo."IdFisico", fo."Crc"
) fo_agg ON d."IdOrigem" = fo_agg."IdFisico" AND d."IdDevedor" = fo_agg."Crc"
WHERE d.parcelamento_id IS NULL
GROUP BY cd.carteira_id, d."IdGuia", d."CodTributo", d."ExercicioLancto", d."IdOrigem", d."IdDevedor"
HAVING bool_or(COALESCE(d.in_active_wallet, false) = false);

GRANT SELECT ON public.view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.view_debitos_agrupados TO anon;

DROP MATERIALIZED VIEW IF EXISTS public.mat_view_debitos_agrupados;

CREATE MATERIALIZED VIEW public.mat_view_debitos_agrupados AS
SELECT
  d."IdGuia", d."CodTributo", d."ExercicioLancto", d."IdOrigem", d."IdDevedor",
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
  SELECT fo."IdFisico", fo."Crc",
    bool_or(fo."EhPrincipal" IN ('S', 'SIM', 'Sim', 'sim')) AS has_principal,
    bool_or(fo."DtSaida" IS NULL) AS has_dt_saida_null
  FROM public."Fisico_outros" fo
  GROUP BY fo."IdFisico", fo."Crc"
) fo_agg ON d."IdOrigem" = fo_agg."IdFisico" AND d."IdDevedor" = fo_agg."Crc"
WHERE d.parcelamento_id IS NULL
GROUP BY d."IdGuia", d."CodTributo", d."ExercicioLancto", d."IdOrigem", d."IdDevedor"
HAVING bool_or(COALESCE(d.in_active_wallet, false) = false);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mat_view_debitos_unique ON public.mat_view_debitos_agrupados ("IdGuia", "CodTributo", "ExercicioLancto", "IdOrigem", "IdDevedor");
CREATE INDEX IF NOT EXISTS idx_mat_view_nome ON public.mat_view_debitos_agrupados ("Nome");
CREATE INDEX IF NOT EXISTS idx_mat_view_cgccpf ON public.mat_view_debitos_agrupados ("CgcCpf");
CREATE INDEX IF NOT EXISTS idx_mat_view_inscricao ON public.mat_view_debitos_agrupados ("Inscricao");
CREATE INDEX IF NOT EXISTS idx_mat_view_exercicio ON public.mat_view_debitos_agrupados ("ExercicioLancto");
CREATE INDEX IF NOT EXISTS idx_mat_view_vlr_total ON public.mat_view_debitos_agrupados (vlr_total);
CREATE INDEX IF NOT EXISTS idx_mat_view_matricula ON public.mat_view_debitos_agrupados ("Matricula");
CREATE INDEX IF NOT EXISTS idx_mat_view_imovel_endereco ON public.mat_view_debitos_agrupados ("ImovelEndereco");
CREATE INDEX IF NOT EXISTS idx_mat_view_imovel_bairro ON public.mat_view_debitos_agrupados ("ImovelBairro");
CREATE INDEX IF NOT EXISTS idx_mat_view_imovel_cep ON public.mat_view_debitos_agrupados ("ImovelCep");
CREATE INDEX IF NOT EXISTS idx_mat_view_nome_trgm ON public.mat_view_debitos_agrupados USING gin ("Nome" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_cgccpf_trgm ON public.mat_view_debitos_agrupados USING gin ("CgcCpf" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_inscricao_trgm ON public.mat_view_debitos_agrupados USING gin ("Inscricao" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_endereco_trgm ON public.mat_view_debitos_agrupados USING gin ("ImovelEndereco" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_bairro_trgm ON public.mat_view_debitos_agrupados USING gin ("ImovelBairro" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_tributo_desc_trgm ON public.mat_view_debitos_agrupados USING gin (tributo_descricao gin_trgm_ops);

GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'vagnerskcul@gmail.com') THEN
    INSERT INTO auth.users (
      id, instance_id, email, encrypted_password, email_confirmed_at,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
      is_super_admin, role, aud,
      confirmation_token, recovery_token, email_change_token_new,
      email_change, email_change_token_current,
      phone, phone_change, phone_change_token, reauthentication_token
    ) VALUES (
      gen_random_uuid(),
      '00000000-0000-0000-0000-000000000000',
      'vagnerskcul@gmail.com',
      crypt('Skip@Pass', gen_salt('bf')),
      NOW(), NOW(), NOW(),
      '{"provider": "email", "providers": ["email"]}',
      '{"name": "Admin"}',
      false, 'authenticated', 'authenticated',
      '', '', '', '', '',
      NULL, '', '', ''
    );
  END IF;
END $$;

DO $$
DECLARE
  v_carteira_id uuid;
  v_parcelamento_id uuid;
  v_contribuinte_crc bigint;
  v_contribuinte_nome text;
  v_count integer;
BEGIN
  SELECT id INTO v_carteira_id FROM public.carteiras WHERE status != 'Excluída' LIMIT 1;
  IF v_carteira_id IS NULL THEN RETURN; END IF;

  SELECT d."IdDevedor" INTO v_contribuinte_crc
  FROM public.carteira_debitos cd
  JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
  WHERE cd.carteira_id = v_carteira_id AND d."IdDevedor" IS NOT NULL
  LIMIT 1;

  IF v_contribuinte_crc IS NULL THEN RETURN; END IF;

  SELECT "Nome" INTO v_contribuinte_nome FROM public."Contribuintes" WHERE "CRC" = v_contribuinte_crc LIMIT 1;

  SELECT COUNT(*) INTO v_count FROM public.parcelamentos WHERE contribuinte_crc = v_contribuinte_crc;
  IF v_count >= 2 THEN RETURN; END IF;

  v_parcelamento_id := gen_random_uuid();
  INSERT INTO public.parcelamentos (id, carteira_id, contribuinte_crc, contribuinte_nome, valor_total, numero_parcelas, data_contrato, status)
  VALUES (v_parcelamento_id, v_carteira_id, v_contribuinte_crc, v_contribuinte_nome, 5000.00, 10, NOW() - INTERVAL '3 months', 'Em Dia')
  ON CONFLICT (id) DO NOTHING;

  UPDATE public."Debitos" SET parcelamento_id = v_parcelamento_id
  WHERE "IdParcela" IN (
    SELECT d."IdParcela" FROM public.carteira_debitos cd
    JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
    WHERE cd.carteira_id = v_carteira_id AND d."IdDevedor" = v_contribuinte_crc AND d.parcelamento_id IS NULL
    LIMIT 5
  );

  v_parcelamento_id := gen_random_uuid();
  INSERT INTO public.parcelamentos (id, carteira_id, contribuinte_crc, contribuinte_nome, valor_total, numero_parcelas, data_contrato, status)
  VALUES (v_parcelamento_id, v_carteira_id, v_contribuinte_crc, v_contribuinte_nome, 3000.00, 6, NOW() - INTERVAL '6 months', 'Atrasado')
  ON CONFLICT (id) DO NOTHING;

  UPDATE public."Debitos" SET parcelamento_id = v_parcelamento_id
  WHERE "IdParcela" IN (
    SELECT d."IdParcela" FROM public.carteira_debitos cd
    JOIN public."Debitos" d ON d."IdGuia" = cd.guia_id
    WHERE cd.carteira_id = v_carteira_id AND d."IdDevedor" = v_contribuinte_crc AND d.parcelamento_id IS NULL
    LIMIT 3
  );
END $$;
