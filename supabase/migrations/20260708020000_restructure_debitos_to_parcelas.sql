-- 1. Drop existing triggers
DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet ON public.carteira_debitos;
DROP TRIGGER IF EXISTS trg_update_debitos_on_carteira_status_change ON public.carteiras;

-- 2. Drop FK constraints from dependent tables that reference Debitos.IdGuia
ALTER TABLE IF EXISTS public.carteira_debitos DROP CONSTRAINT IF EXISTS carteira_debitos_debito_id_fkey;
ALTER TABLE IF EXISTS public.baixas_debitos DROP CONSTRAINT IF EXISTS fk_baixas_debitos_debito;
ALTER TABLE IF EXISTS public.acao_debitos DROP CONSTRAINT IF EXISTS acao_debitos_debito_id_fkey;
ALTER TABLE IF EXISTS public.ocorrencias_debito DROP CONSTRAINT IF EXISTS ocorrencias_debito_debito_id_fkey;
ALTER TABLE IF EXISTS public.disparos_meta DROP CONSTRAINT IF EXISTS disparos_meta_debito_id_fkey;

-- 3. TRUNCATE all data tables for clean migration
TRUNCATE TABLE IF EXISTS public.disparos_meta CASCADE;
TRUNCATE TABLE IF EXISTS public.acao_debitos CASCADE;
TRUNCATE TABLE IF EXISTS public.acoes_carteira CASCADE;
TRUNCATE TABLE IF EXISTS public.baixas_debitos CASCADE;
TRUNCATE TABLE IF EXISTS public.ocorrencias_debito CASCADE;
TRUNCATE TABLE IF EXISTS public.processos_enriquecimento CASCADE;
TRUNCATE TABLE IF EXISTS public.carteira_debitos CASCADE;
TRUNCATE TABLE IF EXISTS public.carteiras CASCADE;
TRUNCATE TABLE IF EXISTS public."Debitos" CASCADE;

-- 4. Create Guias table
CREATE TABLE IF NOT EXISTS public."Guias" (
  "IdGuia" BIGINT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public."Guias" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_all_Guias" ON public."Guias";
CREATE POLICY "authenticated_all_Guias" ON public."Guias"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 5. Add new columns to Debitos
ALTER TABLE public."Debitos" ADD COLUMN IF NOT EXISTS "IdParcela" BIGINT;
ALTER TABLE public."Debitos" ADD COLUMN IF NOT EXISTS "Vencto" DATE;
ALTER TABLE public."Debitos" ADD COLUMN IF NOT EXISTS "VlrParcela" REAL;
ALTER TABLE public."Debitos" ADD COLUMN IF NOT EXISTS "Desconto" REAL;
ALTER TABLE public."Debitos" ADD COLUMN IF NOT EXISTS "DtCorrecao" DATE;

-- 6. Drop old PK dynamically (constraint name may vary)
DO $$
DECLARE
  pk_name text;
BEGIN
  SELECT conname INTO pk_name
  FROM pg_constraint
  WHERE conrelid = '"Debitos"'::regclass AND contype = 'p';
  IF pk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public."Debitos" DROP CONSTRAINT %I', pk_name);
  END IF;
END $$;

-- 7. Set IdParcela as NOT NULL and create new PK
ALTER TABLE public."Debitos" ALTER COLUMN "IdParcela" SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = '"Debitos"'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE public."Debitos" ADD CONSTRAINT "Debitos_pkey" PRIMARY KEY ("IdParcela");
  END IF;
END $$;

-- 8. Add FK from Debitos.IdGuia to Guias.IdGuia
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'Debitos_IdGuia_fkey' AND table_name = 'Debitos'
  ) THEN
    ALTER TABLE public."Debitos"
    ADD CONSTRAINT "Debitos_IdGuia_fkey"
    FOREIGN KEY ("IdGuia") REFERENCES public."Guias"("IdGuia");
  END IF;
END $$;

-- 9. Recreate FK constraints on dependent tables to reference Debitos.IdParcela
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'carteira_debitos_debito_id_fkey'
  ) THEN
    ALTER TABLE public.carteira_debitos
    ADD CONSTRAINT carteira_debitos_debito_id_fkey
    FOREIGN KEY (debito_id) REFERENCES public."Debitos"("IdParcela") ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'fk_baixas_debitos_debito'
  ) THEN
    ALTER TABLE public.baixas_debitos
    ADD CONSTRAINT fk_baixas_debitos_debito
    FOREIGN KEY (debito_id) REFERENCES public."Debitos"("IdParcela") ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'acao_debitos_debito_id_fkey'
  ) THEN
    ALTER TABLE public.acao_debitos
    ADD CONSTRAINT acao_debitos_debito_id_fkey
    FOREIGN KEY (debito_id) REFERENCES public."Debitos"("IdParcela") ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'ocorrencias_debito_debito_id_fkey'
  ) THEN
    ALTER TABLE public.ocorrencias_debito
    ADD CONSTRAINT ocorrencias_debito_debito_id_fkey
    FOREIGN KEY (debito_id) REFERENCES public."Debitos"("IdParcela") ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'disparos_meta_debito_id_fkey'
  ) THEN
    ALTER TABLE public.disparos_meta
    ADD CONSTRAINT disparos_meta_debito_id_fkey
    FOREIGN KEY (debito_id) REFERENCES public."Debitos"("IdParcela") ON DELETE CASCADE;
  END IF;
END $$;

-- 10. Update trigger functions to use IdParcela instead of IdGuia
CREATE OR REPLACE FUNCTION public.update_debito_in_active_wallet()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.carteiras WHERE id = NEW.carteira_id AND status != 'Excluída') THEN
      UPDATE public."Debitos" SET in_active_wallet = true WHERE "IdParcela" = NEW.debito_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.carteira_debitos cd
      JOIN public.carteiras c ON cd.carteira_id = c.id
      WHERE cd.debito_id = OLD.debito_id AND c.status != 'Excluída'
    ) THEN
      UPDATE public."Debitos" SET in_active_wallet = false WHERE "IdParcela" = OLD.debito_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet ON public.carteira_debitos;
CREATE TRIGGER trg_update_debito_in_active_wallet
AFTER INSERT OR DELETE ON public.carteira_debitos
FOR EACH ROW EXECUTE FUNCTION public.update_debito_in_active_wallet();

CREATE OR REPLACE FUNCTION public.update_debitos_on_carteira_status_change()
RETURNS trigger AS $$
BEGIN
  IF OLD.status != NEW.status THEN
    IF NEW.status = 'Excluída' THEN
      UPDATE public."Debitos" d
      SET in_active_wallet = false
      FROM public.carteira_debitos cd
      WHERE cd.debito_id = d."IdParcela" AND cd.carteira_id = NEW.id
        AND NOT EXISTS (
          SELECT 1 FROM public.carteira_debitos cd2
          JOIN public.carteiras c2 ON cd2.carteira_id = c2.id
          WHERE cd2.debito_id = d."IdParcela" AND c2.status != 'Excluída' AND c2.id != NEW.id
        );
    ELSIF OLD.status = 'Excluída' AND NEW.status != 'Excluída' THEN
      UPDATE public."Debitos" d
      SET in_active_wallet = true
      FROM public.carteira_debitos cd
      WHERE cd.debito_id = d."IdParcela" AND cd.carteira_id = NEW.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_update_debitos_on_carteira_status_change ON public.carteiras;
CREATE TRIGGER trg_update_debitos_on_carteira_status_change
AFTER UPDATE ON public.carteiras
FOR EACH ROW EXECUTE FUNCTION public.update_debitos_on_carteira_status_change();

-- 11. Create reset_debt_data function for "Reset and Sync" feature
CREATE OR REPLACE FUNCTION public.reset_debt_data()
RETURNS void AS $$
BEGIN
  TRUNCATE TABLE IF EXISTS public.disparos_meta CASCADE;
  TRUNCATE TABLE IF EXISTS public.acao_debitos CASCADE;
  TRUNCATE TABLE IF EXISTS public.acoes_carteira CASCADE;
  TRUNCATE TABLE IF EXISTS public.baixas_debitos CASCADE;
  TRUNCATE TABLE IF EXISTS public.ocorrencias_debito CASCADE;
  TRUNCATE TABLE IF EXISTS public.processos_enriquecimento CASCADE;
  TRUNCATE TABLE IF EXISTS public.carteira_debitos CASCADE;
  TRUNCATE TABLE IF EXISTS public.carteiras CASCADE;
  TRUNCATE TABLE IF EXISTS public."Debitos" CASCADE;
  TRUNCATE TABLE IF EXISTS public."Guias" CASCADE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

REVOKE ALL ON FUNCTION public.reset_debt_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_debt_data() TO authenticated;

-- 12. Seed admin user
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
