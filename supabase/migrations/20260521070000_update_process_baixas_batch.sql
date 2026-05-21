-- Update process_baixas_batch function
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
    v_parsed_date date;
    v_existing_pmt boolean;
    v_distinct_dates int;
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
            FOR pmt IN SELECT * FROM jsonb_to_recordset(item.payments) AS p(valor real, parcela int, dt_baixa text)
            LOOP
                -- Idempotency check
                IF pmt.parcela IS NOT NULL THEN
                    SELECT true INTO v_existing_pmt FROM public.baixas_debitos 
                    WHERE debito_id = item.id_guia AND numero_parcela = pmt.parcela 
                    LIMIT 1;
                ELSE
                    SELECT true INTO v_existing_pmt FROM public.baixas_debitos 
                    WHERE debito_id = item.id_guia AND valor_pago = pmt.valor 
                    LIMIT 1;
                END IF;

                IF v_existing_pmt THEN
                    CONTINUE;
                END IF;

                v_parsed_date := NULL;
                IF pmt.dt_baixa IS NOT NULL AND pmt.dt_baixa != '' THEN
                    BEGIN
                        v_parsed_date := to_date(pmt.dt_baixa, 'DD/MM/YYYY');
                    EXCEPTION WHEN OTHERS THEN
                        v_parsed_date := NULL;
                    END;
                END IF;

                INSERT INTO public.baixas_debitos (debito_id, valor_pago, numero_parcela, data_pagamento)
                VALUES (item.id_guia, pmt.valor, pmt.parcela, v_parsed_date);
                
                INSERT INTO public.ocorrencias_debito (debito_id, etapa, descricao, user_id, created_at)
                VALUES (
                    item.id_guia, 
                    'Pagamento', 
                    'Pagamento processado no valor de R$ ' || replace(trim(to_char(pmt.valor::numeric, '999999990.00')), '.', ',') || COALESCE(' referente à parcela ' || pmt.parcela::text, ''), 
                    p_user_id,
                    COALESCE(v_parsed_date::timestamp with time zone, now())
                );
                        
                pmt_regs := pmt_regs + 1;
            END LOOP;
            
            -- Re-calculate total pago
            SELECT COALESCE(SUM(valor_pago), 0) INTO v_total_pago FROM public.baixas_debitos WHERE debito_id = item.id_guia;
            SELECT COUNT(DISTINCT data_pagamento) INTO v_distinct_dates FROM public.baixas_debitos WHERE debito_id = item.id_guia;
            
            -- If no explicit status, check if total paid >= total guia
            IF v_status IS NULL OR v_status = '' THEN
                IF v_total_pago >= v_total_guia AND v_total_guia > 0 THEN
                    IF v_debito.status = 'Parcelado' THEN
                        v_status := 'Quitado Parcelado';
                    ELSIF v_debito.status = 'Quitado' AND v_distinct_dates > 1 THEN
                        v_status := 'Quitado Parcelado';
                    ELSIF v_distinct_dates > 1 THEN
                        v_status := 'Quitado Parcelado';
                    ELSE
                        v_status := 'Quitado';
                    END IF;
                ELSIF v_total_pago > 0 THEN
                    v_status := 'Parcelado';
                END IF;
            ELSE
                IF v_status = 'Quitado' AND v_distinct_dates > 1 THEN
                    v_status := 'Quitado Parcelado';
                END IF;
            END IF;
            
            -- Update debt status if it changed
            IF v_status IS NOT NULL AND v_status != '' AND (v_debito.status IS NULL OR v_debito.status != v_status) THEN
                UPDATE public."Debitos" SET status = v_status WHERE "IdGuia" = item.id_guia;
                
                INSERT INTO public.ocorrencias_debito (debito_id, etapa, descricao, user_id)
                VALUES (item.id_guia, 'Baixa', 'Status alterado para ' || v_status, p_user_id);
                
                st_changes := st_changes + 1;
            END IF;
        END IF;

    END LOOP;

    RETURN jsonb_build_object(
        'status_changes', st_changes,
        'payments_registered', pmt_regs,
        'not_found', not_found
    );
END;
$function$;

-- Create get_arrecadacao_reports function
CREATE OR REPLACE FUNCTION public.get_arrecadacao_reports(p_start_date date DEFAULT NULL, p_end_date date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    res_carteiras jsonb;
    res_usuarios jsonb;
    res_periodo jsonb;
BEGIN
    SELECT jsonb_agg(row_to_json(t)) INTO res_carteiras
    FROM (
        SELECT 
            c.id AS carteira_id,
            c.nome AS carteira_nome,
            SUM(bd.valor_pago) AS total_arrecadado
        FROM public.baixas_debitos bd
        JOIN public.carteira_debitos cd ON bd.debito_id = cd.debito_id
        JOIN public.carteiras c ON cd.carteira_id = c.id
        WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
          AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
        GROUP BY c.id, c.nome
        ORDER BY total_arrecadado DESC
    ) t;

    SELECT jsonb_agg(row_to_json(u)) INTO res_usuarios
    FROM (
        SELECT 
            COALESCE(c.responsavel, 'Não Atribuído') AS user_name,
            SUM(bd.valor_pago) AS total_arrecadado
        FROM public.baixas_debitos bd
        JOIN public.carteira_debitos cd ON bd.debito_id = cd.debito_id
        JOIN public.carteiras c ON cd.carteira_id = c.id
        WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
          AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
        GROUP BY COALESCE(c.responsavel, 'Não Atribuído')
        ORDER BY total_arrecadado DESC
    ) u;

    SELECT jsonb_agg(row_to_json(p)) INTO res_periodo
    FROM (
        SELECT 
            to_char(COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)), 'YYYY-MM') AS periodo,
            SUM(bd.valor_pago) AS total_arrecadado
        FROM public.baixas_debitos bd
        WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
          AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
        GROUP BY periodo
        ORDER BY periodo ASC
    ) p;

    RETURN jsonb_build_object(
        'por_carteira', COALESCE(res_carteiras, '[]'::jsonb),
        'por_usuario', COALESCE(res_usuarios, '[]'::jsonb),
        'por_periodo', COALESCE(res_periodo, '[]'::jsonb)
    );
END;
$function$;
