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
      '', '', '', '', '', NULL, '', '', ''
    );
  END IF;
END $$;

-- Setup Constraints for accurate Joins
DO $$
BEGIN
  -- Resolve orphaned Debitos_imoveis records before adding the foreign key
  INSERT INTO public."Contribuintes" ("CRC", "Nome", "CgcCpf")
  SELECT DISTINCT "IdDevedor", 'Desconhecido', '00000000000'
  FROM public."Debitos_imoveis"
  WHERE "IdDevedor" IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public."Contribuintes" c WHERE c."CRC" = public."Debitos_imoveis"."IdDevedor"
    );

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'Debitos_imoveis_IdDevedor_fkey'
  ) THEN
    ALTER TABLE public."Debitos_imoveis" 
    ADD CONSTRAINT "Debitos_imoveis_IdDevedor_fkey" 
    FOREIGN KEY ("IdDevedor") REFERENCES public."Contribuintes"("CRC");
  END IF;
END $$;

-- Setup RLS for existing tables
DROP POLICY IF EXISTS "authenticated_select_contribuintes" ON public."Contribuintes";
CREATE POLICY "authenticated_select_contribuintes" ON public."Contribuintes" FOR SELECT TO authenticated USING (true);
ALTER TABLE public."Contribuintes" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_debitos" ON public."Debitos_imoveis";
CREATE POLICY "authenticated_select_debitos" ON public."Debitos_imoveis" FOR SELECT TO authenticated USING (true);
ALTER TABLE public."Debitos_imoveis" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_fisico_outros" ON public."Fisico_outros";
CREATE POLICY "authenticated_select_fisico_outros" ON public."Fisico_outros" FOR SELECT TO authenticated USING (true);
ALTER TABLE public."Fisico_outros" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_fisicos" ON public."Fisicos";
CREATE POLICY "authenticated_select_fisicos" ON public."Fisicos" FOR SELECT TO authenticated USING (true);
ALTER TABLE public."Fisicos" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_tributos" ON public."Tributos";
CREATE POLICY "authenticated_select_tributos" ON public."Tributos" FOR SELECT TO authenticated USING (true);
ALTER TABLE public."Tributos" ENABLE ROW LEVEL SECURITY;

-- Create Carteiras
CREATE TABLE IF NOT EXISTS public.carteiras (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome TEXT NOT NULL,
    responsavel TEXT,
    status TEXT NOT NULL DEFAULT 'Ativa',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.carteiras ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_carteiras" ON public.carteiras;
CREATE POLICY "authenticated_all_carteiras" ON public.carteiras FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Create Carteira Debitos
CREATE TABLE IF NOT EXISTS public.carteira_debitos (
    carteira_id UUID REFERENCES public.carteiras(id) ON DELETE CASCADE,
    debito_id BIGINT REFERENCES public."Debitos_imoveis"("IdGuia") ON DELETE CASCADE,
    PRIMARY KEY (carteira_id, debito_id)
);
ALTER TABLE public.carteira_debitos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_carteira_debitos" ON public.carteira_debitos;
CREATE POLICY "authenticated_all_carteira_debitos" ON public.carteira_debitos FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Insert mock data so the grid is not empty for preview
DO $$
BEGIN
    INSERT INTO public."Tributos" ("IdTributo", "Abreviacao", "Descricao") VALUES
    (1, 'IPTU', 'Imposto Predial e Territorial Urbano'),
    (2, 'ISS', 'Imposto Sobre Serviços')
    ON CONFLICT ("IdTributo") DO NOTHING;

    INSERT INTO public."Fisicos" ("IdFisico", "Inscricao", "ImovelEndereco", "ImovelBairro") VALUES
    (1, '4-18-13-01-0001-0156-001', 'Rua das Flores, 123', 'Centro'),
    (2, '4-18-13-01-0001-0156-002', 'Av Brasil, 456', 'Jardins')
    ON CONFLICT ("IdFisico") DO NOTHING;

    INSERT INTO public."Contribuintes" ("CRC", "Nome", "CgcCpf") VALUES
    (1001, 'João da Silva', '123.456.789-00'),
    (1002, 'Maria Oliveira', '987.654.321-11')
    ON CONFLICT ("CRC") DO NOTHING;

    INSERT INTO public."Debitos_imoveis" ("IdGuia", "IdOrigem", "CodTributo", "ExercicioLancto", "VlrTotalGuia", "IdDevedor", "SetorOrigem", "SetorDevedor") VALUES
    (10001, 1, 1, 2023, 1500.50, 1001, 'Imobiliário', 'Contribuinte'),
    (10002, 2, 1, 2024, 850.00, 1002, 'Imobiliário', 'Contribuinte')
    ON CONFLICT ("IdGuia") DO NOTHING;
END $$;
