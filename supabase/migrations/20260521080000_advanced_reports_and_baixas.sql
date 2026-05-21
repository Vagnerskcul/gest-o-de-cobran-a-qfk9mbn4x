-- Function: process_baixas_batch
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
                        -- Strip time part if present: '10/04/2026 00:00:00' -> '10/04/2026'
                        v_parsed_date := to_date(split_part(pmt.dt_baixa, ' ', 1), 'DD/MM/YYYY');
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
            SELECT COUNT(DISTINCT COALESCE(data_pagamento, CAST(created_at AS date))) INTO v_distinct_dates FROM public.baixas_debitos WHERE debito_id = item.id_guia;
            
            -- If no explicit status, check if total paid >= total guia
            IF v_status IS NULL OR v_status = '' THEN
                IF v_total_pago >= v_total_guia AND v_total_guia > 0 THEN
                    IF v_distinct_dates > 1 THEN
                        v_status := 'Quitado (pago parcelado)';
                    ELSE
                        v_status := 'Quitado (À Vista)';
                    END IF;
                ELSIF v_total_pago > 0 THEN
                    v_status := 'Parcelado';
                END IF;
            ELSE
                IF v_status ILIKE 'quitado%' THEN
                    IF v_distinct_dates > 1 THEN
                        v_status := 'Quitado (pago parcelado)';
                    ELSE
                        v_status := 'Quitado (À Vista)';
                    END IF;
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

-- Function: get_arrecadacao_reports (update to include p_carteira_id)
CREATE OR REPLACE FUNCTION public.get_arrecadacao_reports(
    p_start_date date DEFAULT NULL, 
    p_end_date date DEFAULT NULL,
    p_carteira_id uuid DEFAULT NULL
)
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
          AND (p_carteira_id IS NULL OR c.id = p_carteira_id)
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
          AND (p_carteira_id IS NULL OR c.id = p_carteira_id)
        GROUP BY COALESCE(c.responsavel, 'Não Atribuído')
        ORDER BY total_arrecadado DESC
    ) u;

    SELECT jsonb_agg(row_to_json(p)) INTO res_periodo
    FROM (
        SELECT 
            to_char(COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)), 'YYYY-MM') AS periodo,
            SUM(bd.valor_pago) AS total_arrecadado
        FROM public.baixas_debitos bd
        JOIN public.carteira_debitos cd ON bd.debito_id = cd.debito_id
        WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
          AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
          AND (p_carteira_id IS NULL OR cd.carteira_id = p_carteira_id)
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

-- Function: get_advanced_reports (NEW)
CREATE OR REPLACE FUNCTION public.get_advanced_reports(
    p_start_date date DEFAULT NULL, 
    p_end_date date DEFAULT NULL,
    p_carteira_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    res_tempo_medio numeric;
    res_indice_vista numeric;
    total_quitados int;
    total_quitados_vista int;
BEGIN
    -- Calculate Average Time to Quitação (in days)
    SELECT COALESCE(AVG(
        EXTRACT(EPOCH FROM (final_baixa.dt_pagamento - d.created_at))/(3600*24)
    ), 0) INTO res_tempo_medio
    FROM public."Debitos" d
    JOIN (
        SELECT debito_id, MAX(COALESCE(data_pagamento, CAST(created_at AS date))) as dt_pagamento
        FROM public.baixas_debitos
        GROUP BY debito_id
    ) final_baixa ON d."IdGuia" = final_baixa.debito_id
    LEFT JOIN public.carteira_debitos cd ON d."IdGuia" = cd.debito_id
    WHERE d.status IN ('Quitado (À Vista)', 'Quitado (pago parcelado)', 'Quitado à vista', 'Quitado parcelado', 'Quitado')
      AND (p_carteira_id IS NULL OR cd.carteira_id = p_carteira_id)
      AND (p_start_date IS NULL OR CAST(d.created_at AS date) >= p_start_date)
      AND (p_end_date IS NULL OR CAST(d.created_at AS date) <= p_end_date);

    -- Calculate Índice de Pagamento à Vista
    SELECT COUNT(DISTINCT d."IdGuia") INTO total_quitados
    FROM public."Debitos" d
    LEFT JOIN public.carteira_debitos cd ON d."IdGuia" = cd.debito_id
    WHERE d.status IN ('Quitado (À Vista)', 'Quitado (pago parcelado)', 'Quitado à vista', 'Quitado parcelado', 'Quitado')
      AND (p_carteira_id IS NULL OR cd.carteira_id = p_carteira_id)
      AND (p_start_date IS NULL OR CAST(d.created_at AS date) >= p_start_date)
      AND (p_end_date IS NULL OR CAST(d.created_at AS date) <= p_end_date);

    SELECT COUNT(DISTINCT d."IdGuia") INTO total_quitados_vista
    FROM public."Debitos" d
    LEFT JOIN public.carteira_debitos cd ON d."IdGuia" = cd.debito_id
    WHERE d.status IN ('Quitado (À Vista)', 'Quitado à vista')
      AND (p_carteira_id IS NULL OR cd.carteira_id = p_carteira_id)
      AND (p_start_date IS NULL OR CAST(d.created_at AS date) >= p_start_date)
      AND (p_end_date IS NULL OR CAST(d.created_at AS date) <= p_end_date);

    IF total_quitados > 0 THEN
        res_indice_vista := (total_quitados_vista::numeric / total_quitados::numeric) * 100;
    ELSE
        res_indice_vista := 0;
    END IF;

    RETURN jsonb_build_object(
        'tempo_medio_quitacao_dias', ROUND(res_tempo_medio, 1),
        'indice_pagamento_vista', ROUND(res_indice_vista, 1),
        'total_quitados', total_quitados,
        'total_quitados_vista', total_quitados_vista
    );
END;
$function$;
