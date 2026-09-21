-- Migration: fix_unlock_stuck_campanhas_and_status
-- Corrige a função unlock_stuck_campanhas para respeitar a constraint campanhas_status_check
-- ('Processando', 'Concluída', 'Erro', 'Agendada', 'Cancelada')
-- e a regra de negócio: somente 'Processando' se houver disparos pendentes; se todos solucionados -> 'Concluída' (ou 'Erro' se 0 enviados e houver falhas).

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
  v_pendentes integer;
  v_final_status text;
BEGIN
  -- Definir intervalo de tolerância (mínimo 1 minuto, padrão 15)
  v_stuck_threshold := make_interval(mins => GREATEST(COALESCE(stuck_minutes, 15), 1));

  -- 1. Destravar disparos_campanha individuais travados em 'Processando' há mais de X minutos
  -- Usa d.created_at OU c.created_at para detectar disparos da campanha travada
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

  -- 2. Atualizar status e totalizadores de campanhas que estão em 'Processando' há mais de X minutos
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
      COALESCE(count(*) FILTER (WHERE status = 'Sem_Contato'), 0),
      COALESCE(count(*) FILTER (WHERE status = 'Processando'), 0)
    INTO
      v_total_enviados,
      v_total_falhas,
      v_total_sem_contato,
      v_pendentes
    FROM public.disparos_campanha
    WHERE campanha_id = v_campanha_rec.id;

    v_total_proc := v_total_enviados + v_total_falhas + v_total_sem_contato;

    -- Regra de negócio:
    -- Se ainda houver disparos em 'Processando' -> mantém 'Processando'
    -- Se todos os disparos foram solucionados (sem pendentes):
    --   Se ao menos 1 enviado -> 'Concluída'
    --   Se 0 enviados e houve falhas/sem contato -> 'Erro'
    --   Se nenhum disparo existia -> 'Cancelada'
    -- (Todos os status obedecem rigorosamente à constraint campanhas_status_check: 'Processando', 'Concluída', 'Erro', 'Agendada', 'Cancelada')
    IF v_pendentes > 0 THEN
      v_final_status := 'Processando';
    ELSIF v_total_enviados > 0 THEN
      v_final_status := 'Concluída';
    ELSIF (v_total_falhas + v_total_sem_contato) > 0 THEN
      v_final_status := 'Erro';
    ELSE
      v_final_status := 'Cancelada';
    END IF;

    UPDATE public.campanhas
    SET
      status = v_final_status,
      total_processados = v_total_proc,
      total_enviados = v_total_enviados,
      total_falhas = v_total_falhas,
      total_sem_contato = v_total_sem_contato,
      completed_at = CASE
        WHEN v_final_status IN ('Concluída', 'Erro', 'Cancelada') THEN COALESCE(completed_at, NOW())
        ELSE completed_at
      END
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

GRANT EXECUTE ON FUNCTION public.unlock_stuck_campanhas(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_stuck_campanhas(integer) TO anon;
GRANT EXECUTE ON FUNCTION public.unlock_stuck_campanhas(integer) TO service_role;

-- 3. Normalização de dados: atualizar campanhas e disparos com dados corrompidos ou inconsistentes
-- Passo 3.1: Marcar disparos 'Processando' de campanhas criadas há mais de 5 minutos como 'Falha' (tempo limite excedido)
UPDATE public.disparos_campanha d
SET
  status = 'Falha',
  mensagem_erro = 'Envio interrompido/timeout durante processamento em lote'
FROM public.campanhas c
WHERE d.campanha_id = c.id
  AND d.status = 'Processando'
  AND (
    d.created_at < (NOW() - INTERVAL '5 minutes')
    OR c.created_at < (NOW() - INTERVAL '5 minutes')
  );

-- Passo 3.2: Para cada campanha, recalcular os contadores e normalizar o status conforme a regra:
-- "Em processamento somente se algum disparo da campanha ainda não foi solucionado."
DO $$
DECLARE
  rec RECORD;
  v_enviados INTEGER;
  v_falhas INTEGER;
  v_sem_contato INTEGER;
  v_pendentes INTEGER;
  v_total_proc INTEGER;
  v_status TEXT;
BEGIN
  FOR rec IN SELECT id, status, completed_at FROM public.campanhas LOOP
    SELECT
      COALESCE(count(*) FILTER (WHERE status = 'Enviado'), 0),
      COALESCE(count(*) FILTER (WHERE status IN ('Falha', 'Invalido')), 0),
      COALESCE(count(*) FILTER (WHERE status = 'Sem_Contato'), 0),
      COALESCE(count(*) FILTER (WHERE status = 'Processando'), 0)
    INTO
      v_enviados,
      v_falhas,
      v_sem_contato,
      v_pendentes
    FROM public.disparos_campanha
    WHERE campanha_id = rec.id;

    v_total_proc := v_enviados + v_falhas + v_sem_contato;

    IF v_pendentes > 0 THEN
      v_status := 'Processando';
    ELSIF v_enviados > 0 THEN
      v_status := 'Concluída';
    ELSIF (v_falhas + v_sem_contato) > 0 THEN
      v_status := 'Erro';
    ELSE
      -- Se não tem disparos, mantém o status atual se for válido, ou Concluída
      v_status := CASE WHEN rec.status IN ('Agendada', 'Cancelada') THEN rec.status ELSE 'Concluída' END;
    END IF;

    UPDATE public.campanhas
    SET
      status = v_status,
      total_processados = v_total_proc,
      total_enviados = v_enviados,
      total_falhas = v_falhas,
      total_sem_contato = v_sem_contato,
      completed_at = CASE
        WHEN v_status IN ('Concluída', 'Erro', 'Cancelada') THEN COALESCE(completed_at, NOW())
        ELSE completed_at
      END
    WHERE id = rec.id;
  END LOOP;
END $$;
