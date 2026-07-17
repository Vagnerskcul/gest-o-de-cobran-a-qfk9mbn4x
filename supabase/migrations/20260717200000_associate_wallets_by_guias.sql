-- =====================================================
-- Migrate carteira_debitos from parcela-level to guia-level association
-- =====================================================

-- 1. Drop triggers that depend on carteira_debitos columns
DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteira_debitos ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_update_debitos_on_carteira_status_change ON public.carteiras;
DROP TRIGGER IF EXISTS trg_refresh_mat_view_on_carteiras_update ON public.carteiras;

-- 2. Add guia_id column
ALTER TABLE public.carteira_debitos ADD COLUMN IF NOT EXISTS guia_id BIGINT;

-- 3. Migrate data: populate guia_id from debito_id
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'carteira_debitos' AND column_name = 'debito_id'
  ) THEN
    UPDATE public.carteira_debitos cd
    SET guia_id = d."IdGuia"
    FROM public."Debitos" d
    WHERE cd.debito_id = d."IdParcela" AND cd.guia_id IS NULL;
  END IF;
END $$;

-- 4. Remove orphaned records (guia_id is NULL)
DELETE FROM public.carteira_debitos WHERE guia_id IS NULL;

-- 5. Remove duplicate (carteira_id, guia_id) pairs keeping one
DELETE FROM public.carteira_debitos
WHERE ctid NOT IN (
  SELECT MIN(ctid) FROM public.carteira_debitos GROUP BY carteira_id, guia_id
);

-- 6. Drop FK constraint on debito_id
ALTER TABLE public.carteira_debitos DROP CONSTRAINT IF EXISTS carteira_debitos_debito_id_fkey;

-- 7. Drop existing PK
DO $$
DECLARE pk_name text;
BEGIN
  SELECT conname INTO pk_name
  FROM pg_constraint
  WHERE conrelid = '"carteira_debitos"'::regclass AND contype = 'p';
  IF pk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.carteira_debitos DROP CONSTRAINT %I', pk_name);
  END IF;
END $$;

-- 8. Drop debito_id column
ALTER TABLE public.carteira_debitos DROP COLUMN IF EXISTS debito_id;

-- 9. Set guia_id NOT NULL
ALTER TABLE public.carteira_debitos ALTER COLUMN guia_id SET NOT NULL;

-- 10. Add FK to Guias
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'carteira_debitos_guia_id_fkey' AND table_name = 'carteira_debitos'
  ) THEN
    ALTER TABLE public.carteira_debitos
    ADD CONSTRAINT carteira_debitos_guia_id_fkey
    FOREIGN KEY (guia_id) REFERENCES public."Guias"("IdGuia") ON DELETE CASCADE;
  END IF;
END $$;

-- 11. Add PK on (carteira_id, guia_id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = '"carteira_debitos"'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE public.carteira_debitos
    ADD CONSTRAINT carteira_debitos_pkey PRIMARY KEY (carteira_id, guia_id);
  END IF;
END $$;

-- 12. Update bulk_associate_debitos to accept guia_ids
DROP FUNCTION IF EXISTS public.bulk_associate_debitos(uuid, bigint[]);
CREATE OR REPLACE FUNCTION public.bulk_associate_debitos(
  p_carteira_id uuid,
  p_guia_ids bigint[]
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $function$
DECLARE
  v_inserted int;
  v_total int;
BEGIN
  IF p_guia_ids IS NULL OR array_length(p_guia_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('inserted', 0, 'already_linked', 0, 'total', 0);
  END IF;

  v_total := array_length(p_guia_ids, 1);

  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT p_carteira_id, UNNEST(p_guia_ids)
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'already_linked', v_total - v_inserted,
    'total', v_total
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_associate_debitos(uuid, bigint[]) TO authenticated;

-- 13. Update trigger function: update_debito_in_active_wallet (guia-based)
CREATE OR REPLACE FUNCTION public.update_debito_in_active_wallet()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.carteiras WHERE id = NEW.carteira_id AND status != 'Excluída') THEN
      UPDATE public."Debitos" SET in_active_wallet = true WHERE "IdGuia" = NEW.guia_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.carteira_debitos cd
      JOIN public.carteiras c ON cd.carteira_id = c.id
      WHERE cd.guia_id = OLD.guia_id AND c.status != 'Excluída'
    ) THEN
      UPDATE public."Debitos" SET in_active_wallet = false WHERE "IdGuia" = OLD.guia_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 14. Update trigger function: update_debitos_on_carteira_status_change (guia-based)
CREATE OR REPLACE FUNCTION public.update_debitos_on_carteira_status_change()
RETURNS trigger AS $$
BEGIN
  IF OLD.status != NEW.status THEN
    IF NEW.status = 'Excluída' THEN
      UPDATE public."Debitos" d
      SET in_active_wallet = false
      WHERE d."IdGuia" IN (
        SELECT cd.guia_id FROM public.carteira_debitos cd WHERE cd.carteira_id = NEW.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.carteira_debitos cd2
        JOIN public.carteiras c2 ON cd2.carteira_id = c2.id
        WHERE cd2.guia_id = d."IdGuia" AND c2.status != 'Excluída' AND c2.id != NEW.id
      );
    ELSIF OLD.status = 'Excluída' AND NEW.status != 'Excluída' THEN
      UPDATE public."Debitos" d
      SET in_active_wallet = true
      WHERE d."IdGuia" IN (
        SELECT cd.guia_id FROM public.carteira_debitos cd WHERE cd.carteira_id = NEW.id
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 15. Update merge_carteiras (4-param version)
CREATE OR REPLACE FUNCTION public.merge_carteiras(
  wallet_ids uuid[],
  new_name text,
  new_responsavel text,
  new_status text
) RETURNS uuid AS $$
DECLARE
  new_wallet_id uuid;
BEGIN
  INSERT INTO public.carteiras (nome, responsavel, status)
  VALUES (new_name, new_responsavel, new_status)
  RETURNING id INTO new_wallet_id;

  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT DISTINCT new_wallet_id, guia_id
  FROM public.carteira_debitos
  WHERE carteira_id = ANY(wallet_ids)
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  UPDATE public.acoes_carteira SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.ocorrencias_debito SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.processos_enriquecimento SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);

  UPDATE public.carteiras SET status = 'Excluída' WHERE id = ANY(wallet_ids);
  DELETE FROM public.carteira_debitos WHERE carteira_id = ANY(wallet_ids);

  RETURN new_wallet_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 16. Update merge_carteiras (5-param version with user_id)
DROP FUNCTION IF EXISTS public.merge_carteiras(uuid[], text, text, text, uuid);
CREATE OR REPLACE FUNCTION public.merge_carteiras(
  wallet_ids uuid[],
  new_name text,
  new_responsavel text,
  new_status text,
  new_user_id uuid DEFAULT NULL
) RETURNS uuid AS $$
DECLARE
  new_wallet_id uuid;
BEGIN
  INSERT INTO public.carteiras (nome, responsavel, status, user_id)
  VALUES (new_name, new_responsavel, new_status, new_user_id)
  RETURNING id INTO new_wallet_id;

  INSERT INTO public.carteira_debitos (carteira_id, guia_id)
  SELECT DISTINCT new_wallet_id, guia_id
  FROM public.carteira_debitos
  WHERE carteira_id = ANY(wallet_ids)
  ON CONFLICT (carteira_id, guia_id) DO NOTHING;

  UPDATE public.acoes_carteira SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.ocorrencias_debito SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
  UPDATE public.processos_enriquecimento SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);

  UPDATE public.carteiras SET status = 'Excluída' WHERE id = ANY(wallet_ids);
  DELETE FROM public.carteira_debitos WHERE carteira_id = ANY(wallet_ids);

  RETURN new_wallet_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 17. Update view_debitos_agrupados (check carteira_debitos by guia_id)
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
  bool_or(NOT EXISTS (
    SELECT 1 FROM public.carteira_debitos cd
    JOIN public.carteiras c ON cd.carteira_id = c.id
    WHERE cd.guia_id = d."IdGuia" AND c.status != 'Excluída'
  )) AS has_available,
  bool_or(EXISTS (
    SELECT 1 FROM public.carteira_debitos cd
    JOIN public.carteiras c ON cd.carteira_id = c.id
    WHERE cd.guia_id = d."IdGuia" AND c.status != 'Excluída'
  )) AS has_active_wallet,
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
HAVING NOT EXISTS (
  SELECT 1 FROM public.carteira_debitos cd
  JOIN public.carteiras c ON cd.carteira_id = c.id
  WHERE cd.guia_id = d."IdGuia" AND c.status != 'Excluída'
);

GRANT SELECT ON public.view_debitos_agrupados TO authenticated;

-- 18. Drop and recreate materialized view with guia-based has_active_wallet
SET statement_timeout = '300s';

DROP MATERIALIZED VIEW IF EXISTS public.mat_view_debitos_agrupados;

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
  bool_or(NOT EXISTS (
    SELECT 1 FROM public.carteira_debitos cd
    JOIN public.carteiras c ON cd.carteira_id = c.id
    WHERE cd.guia_id = d."IdGuia" AND c.status != 'Excluída'
  )) AS has_available,
  bool_or(EXISTS (
    SELECT 1 FROM public.carteira_debitos cd
    JOIN public.carteiras c ON cd.carteira_id = c.id
    WHERE cd.guia_id = d."IdGuia" AND c.status != 'Excluída'
  )) AS has_active_wallet,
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
HAVING NOT EXISTS (
  SELECT 1 FROM public.carteira_debitos cd
  JOIN public.carteiras c ON cd.carteira_id = c.id
  WHERE cd.guia_id = d."IdGuia" AND c.status != 'Excluída'
);

-- 19. Recreate indexes on mat view
CREATE UNIQUE INDEX IF NOT EXISTS idx_mat_view_debitos_unique
  ON public.mat_view_debitos_agrupados ("IdGuia", "CodTributo", "ExercicioLancto", "IdOrigem", "IdDevedor");

CREATE INDEX IF NOT EXISTS idx_mat_view_nome ON public.mat_view_debitos_agrupados ("Nome");
CREATE INDEX IF NOT EXISTS idx_mat_view_inscricao ON public.mat_view_debitos_agrupados ("Inscricao");
CREATE INDEX IF NOT EXISTS idx_mat_view_cgccpf ON public.mat_view_debitos_agrupados ("CgcCpf");
CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_crc ON public.mat_view_debitos_agrupados ("CRC");
CREATE INDEX IF NOT EXISTS idx_mat_view_exercicio ON public.mat_view_debitos_agrupados ("ExercicioLancto");
CREATE INDEX IF NOT EXISTS idx_mat_view_vlr_total ON public.mat_view_debitos_agrupados (vlr_total);
CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_endereco ON public.mat_view_debitos_agrupados ("ImovelEndereco");
CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_bairro ON public.mat_view_debitos_agrupados ("ImovelBairro");
CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_cep ON public.mat_view_debitos_agrupados ("ImovelCep");
CREATE INDEX IF NOT EXISTS idx_mat_view_matricula ON public.mat_view_debitos_agrupados ("Matricula");
CREATE INDEX IF NOT EXISTS idx_mat_view_debitos_tributo ON public.mat_view_debitos_agrupados (tributo_descricao, tributo_abreviacao);

CREATE INDEX IF NOT EXISTS idx_mat_view_nome_trgm ON public.mat_view_debitos_agrupados USING gin ("Nome" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_inscricao_trgm ON public.mat_view_debitos_agrupados USING gin ("Inscricao" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_cgccpf_trgm ON public.mat_view_debitos_agrupados USING gin ("CgcCpf" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_endereco_trgm ON public.mat_view_debitos_agrupados USING gin ("ImovelEndereco" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_bairro_trgm ON public.mat_view_debitos_agrupados USING gin ("ImovelBairro" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_mat_view_tributo_desc_trgm ON public.mat_view_debitos_agrupados USING gin (tributo_descricao gin_trgm_ops);

GRANT SELECT ON public.mat_view_debitos_agrupados TO authenticated;
GRANT SELECT ON public.mat_view_debitos_agrupados TO anon;

SET statement_timeout = DEFAULT;

-- 20. Ensure refresh functions exist
CREATE OR REPLACE FUNCTION public.refresh_mat_view_debitos()
RETURNS void AS $$
BEGIN
  SET LOCAL statement_timeout = '120s';
  REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.refresh_mat_view_debitos() TO authenticated;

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

-- 21. Recreate triggers
CREATE TRIGGER trg_update_debito_in_active_wallet
AFTER INSERT OR DELETE ON public.carteira_debitos
FOR EACH ROW EXECUTE FUNCTION public.update_debito_in_active_wallet();

CREATE TRIGGER trg_refresh_mat_view_on_carteira_debitos
AFTER INSERT OR DELETE ON public.carteira_debitos
FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

CREATE TRIGGER trg_update_debitos_on_carteira_status_change
AFTER UPDATE ON public.carteiras
FOR EACH ROW EXECUTE FUNCTION public.update_debitos_on_carteira_status_change();

CREATE TRIGGER trg_refresh_mat_view_on_carteiras_update
AFTER UPDATE OF status ON public.carteiras
FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_mat_view_debitos_agrupados();

-- 22. Sync in_active_wallet column
DO $$
BEGIN
  UPDATE public."Debitos" d
  SET in_active_wallet = true
  WHERE d."IdGuia" IN (
    SELECT DISTINCT cd.guia_id
    FROM public.carteira_debitos cd
    JOIN public.carteiras c ON cd.carteira_id = c.id
    WHERE c.status != 'Excluída'
  );

  UPDATE public."Debitos" d
  SET in_active_wallet = false
  WHERE d."IdGuia" NOT IN (
    SELECT DISTINCT cd.guia_id
    FROM public.carteira_debitos cd
    JOIN public.carteiras c ON cd.carteira_id = c.id
    WHERE c.status != 'Excluída'
  );
END $$;

-- 23. Update planner statistics
ANALYZE public."Debitos";
ANALYZE public.carteira_debitos;
ANALYZE public.mat_view_debitos_agrupados;

-- 24. Ensure user seed
DO $$
DECLARE
  new_user_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'vagnerskcul@gmail.com') THEN
    new_user_id := gen_random_uuid();
    INSERT INTO auth.users (
      id, instance_id, email, encrypted_password, email_confirmed_at,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
      is_super_admin, role, aud,
      confirmation_token, recovery_token, email_change_token_new,
      email_change, email_change_token_current,
      phone, phone_change, phone_change_token, reauthentication_token
    ) VALUES (
      new_user_id,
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
