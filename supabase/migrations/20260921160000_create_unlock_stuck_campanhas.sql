-- Migration: create_unlock_stuck_campanhas_rpc
-- Permite destravar campanhas e envios individuais que permaneceram em 'Processando'
-- por mais de X minutos (default 15 minutos).

CREATE OR REPLACE FUNCTION public.unlock_stuck_campanhas(stuck_minutes integer DEFAULT 15)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_stuck_threshold interval;
  v_disparos_destravados integer := 0;
  v_campanhas_destravadas integer := 0;
  v_campanha_rec record;
  v_total_enviados integer;
  v_total_falhas integer;
  v_total_sem_contato integer;
  v_total_proc integer;
  v_final_status text;
BEGIN
  -- Definir intervalo de tolerância
  v_stuck_threshold := make_interval(mins => GREATEST(COALESCE(stuck_minutes, 15), 1));

  -- 1. Destravar disparos_campanha individuais travados em 'Processando'
  WITH updated_disparos AS (
    UPDATE public.disparos_campanha d
    SET
      status = 'Falha',
      mensagem_erro = 'Envio interrompido/timeout durante processamento em lote'
    FROM public.campanhas c
    WHERE d.campanha_id = c.id
      AND d.status = 'Processando'
      AND (
        d.created_at < (NOW() - v_stuck_threshold)
        OR c.created_at < (NOW() - v_stuck_threshold)
      )
    RETURNING d.id
  )
  SELECT count(*) INTO v_disparos_destravados FROM updated_disparos;

  -- 2. Atualizar status e totalizadores das campanhas que estavam em 'Processando'
  FOR v_campanha_rec IN
    SELECT id, created_at, total_selecionados
    FROM public.campanhas
    WHERE status = 'Processando'
      AND created_at < (NOW() - v_stuck_threshold)
  LOOP
    -- Calcular totais consolidados dos disparos da campanha
    SELECT
      COALESCE(count(*) FILTER (WHERE status = 'Enviado'), 0),
      COALESCE(count(*) FILTER (WHERE status IN ('Falha', 'Invalido')), 0),
      COALESCE(count(*) FILTER (WHERE status = 'Sem_Contato'), 0)
    INTO
      v_total_enviados,
      v_total_falhas,
      v_total_sem_contato
    FROM public.disparos_campanha
    WHERE campanha_id = v_campanha_rec.id;

    v_total_proc := v_total_enviados + v_total_falhas + v_total_sem_contato;

    IF v_total_enviados > 0 THEN
      v_final_status := 'Concluída';
    ELSIF v_total_proc = 0 THEN
      v_final_status := 'Interrompida';
    ELSE
      v_final_status := 'Falha';
    END IF;

    UPDATE public.campanhas
    SET
      status = v_final_status,
      total_processados = v_total_proc,
      total_enviados = v_total_enviados,
      total_falhas = v_total_falhas,
      total_sem_contato = v_total_sem_contato,
      completed_at = COALESCE(completed_at, NOW())
    WHERE id = v_campanha_rec.id;

    v_campanhas_destravadas := v_campanhas_destravadas + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'campanhas_destravadas', v_campanhas_destravadas,
    'disparos_destravados', v_disparos_destravados,
    'stuck_minutes', stuck_minutes
  );
END;
$$;

-- Grant permissão de execução aos usuários autenticados
GRANT EXECUTE ON FUNCTION public.unlock_stuck_campanhas(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_stuck_campanhas(integer) TO anon;
GRANT EXECUTE ON FUNCTION public.unlock_stuck_campanhas(integer) TO service_role;
