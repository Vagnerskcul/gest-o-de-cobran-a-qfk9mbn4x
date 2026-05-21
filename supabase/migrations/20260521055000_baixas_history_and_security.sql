DO $$
DECLARE
  new_user_id uuid;
BEGIN
  -- Seed user 1 (idempotent: skip if email already exists)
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
      crypt('Skip@Pass2025', gen_salt('bf')),
      NOW(), NOW(), NOW(),
      '{"provider": "email", "providers": ["email"]}',
      '{"name": "Vagner"}',
      false, 'authenticated', 'authenticated',
      '', '', '', '', '',
      NULL, '', '', ''
    );
  END IF;
END $$;

-- Create history table
CREATE TABLE IF NOT EXISTS public.historico_importacoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nome_arquivo text NOT NULL,
    tipo_operacao text NOT NULL,
    data_importacao timestamptz NOT NULL DEFAULT now(),
    quantidade_registros integer NOT NULL DEFAULT 0,
    status_processamento text NOT NULL,
    user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Enable RLS on ALL tables to fix warnings
DO $$
DECLARE
    t text;
    tables text[] := ARRAY[
        'Contribuintes', 'Debitos', 'Fisico_outros', 'Fisicos', 'Tributos',
        'acao_debitos', 'acoes_carteira', 'baixas_debitos', 'carteira_debitos', 'carteiras',
        'configuracoes_sms', 'configuracoes_smtp', 'contatos', 'disparos_meta',
        'email_templates', 'sms_templates', 'tipos_mensagem', 'whatsapp_templates',
        'logs_higienizacao', 'ocorrencias_debito', 'processos_enriquecimento',
        'historico_importacoes'
    ];
BEGIN
    FOR t IN SELECT unnest(tables) LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'authenticated_all_' || t, t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'authenticated_select_' || t, t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'authenticated_insert_' || t, t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'authenticated_update_' || t, t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'authenticated_delete_' || t, t);
    END LOOP;
END $$;

-- Apply generic shared access policies to non-user specific tables
DO $$
DECLARE
    t text;
    shared_tables text[] := ARRAY[
        'Contribuintes', 'Debitos', 'Fisico_outros', 'Fisicos', 'Tributos',
        'acao_debitos', 'acoes_carteira', 'baixas_debitos', 'carteira_debitos', 'carteiras',
        'configuracoes_sms', 'configuracoes_smtp', 'contatos', 'disparos_meta',
        'email_templates', 'sms_templates', 'tipos_mensagem', 'whatsapp_templates'
    ];
BEGIN
    FOR t IN SELECT unnest(shared_tables) LOOP
        EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true);', 'authenticated_all_' || t, t);
    END LOOP;
END $$;

-- Apply user-specific policies to tables that belong to users
DO $$
DECLARE
    t text;
    user_tables text[] := ARRAY[
        'logs_higienizacao', 'ocorrencias_debito', 'processos_enriquecimento', 'historico_importacoes'
    ];
BEGIN
    FOR t IN SELECT unnest(user_tables) LOOP
        -- Everyone authenticated can select to see history/logs
        EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true);', 'authenticated_select_' || t, t);
        -- Only insert if user_id matches or is null
        EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR user_id IS NULL);', 'authenticated_insert_' || t, t);
        -- Only update/delete if it is yours
        EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (user_id = auth.uid() OR user_id IS NULL) WITH CHECK (user_id = auth.uid() OR user_id IS NULL);', 'authenticated_update_' || t, t);
        EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (user_id = auth.uid() OR user_id IS NULL);', 'authenticated_delete_' || t, t);
    END LOOP;
END $$;

-- Atomic RPC for batch processing baixas
CREATE OR REPLACE FUNCTION public.process_baixas_batch(payload jsonb, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    item record;
    pmt record;
    v_debito record;
    v_status text;
    v_total_pago real;
    v_total_guia real;
    st_changes int := 0;
    pmt_regs int := 0;
    not_found int := 0;
BEGIN
    FOR item IN SELECT * FROM jsonb_to_recordset(payload) AS x(id_guia bigint, status text, payments jsonb)
    LOOP
        -- Check if debito exists
        SELECT * INTO v_debito FROM public."Debitos" WHERE "IdGuia" = item.id_guia;
        IF NOT FOUND THEN
            not_found := not_found + 1;
            CONTINUE;
        END IF;

        v_status := item.status;
        v_total_guia := COALESCE(v_debito."VlrTotalGuia", 0);
        
        IF item.payments IS NOT NULL AND jsonb_array_length(item.payments) > 0 THEN
            FOR pmt IN SELECT * FROM jsonb_to_recordset(item.payments) AS p(valor real, parcela int)
            LOOP
                INSERT INTO public.baixas_debitos (debito_id, valor_pago, numero_parcela)
                VALUES (item.id_guia, pmt.valor, pmt.parcela);
                
                INSERT INTO public.ocorrencias_debito (debito_id, etapa, descricao, user_id)
                VALUES (item.id_guia, 'Pagamento', 
                        'Pagamento processado no valor de R$ ' || replace(trim(to_char(pmt.valor::numeric, '999999990.00')), '.', ','), 
                        p_user_id);
                        
                pmt_regs := pmt_regs + 1;
            END LOOP;
            
            -- If no explicit status, check if total paid >= total guia
            IF v_status IS NULL OR v_status = '' THEN
                SELECT COALESCE(SUM(valor_pago), 0) INTO v_total_pago FROM public.baixas_debitos WHERE debito_id = item.id_guia;
                IF v_total_pago >= v_total_guia THEN
                    v_status := 'Quitado';
                END IF;
            END IF;
        END IF;

        IF v_status IS NOT NULL AND v_status != '' AND (v_debito.status IS NULL OR v_debito.status != v_status) THEN
            UPDATE public."Debitos" SET status = v_status WHERE "IdGuia" = item.id_guia;
            
            INSERT INTO public.ocorrencias_debito (debito_id, etapa, descricao, user_id)
            VALUES (item.id_guia, 'Baixa', 'Status alterado para ' || v_status, p_user_id);
            
            st_changes := st_changes + 1;
        END IF;

    END LOOP;

    RETURN jsonb_build_object(
        'status_changes', st_changes,
        'payments_registered', pmt_regs,
        'not_found', not_found
    );
END;
$function$;
