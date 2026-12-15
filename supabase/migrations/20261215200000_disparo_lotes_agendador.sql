-- Disparo de campanhas em lotes: agendador automático.
--
-- Como funciona:
-- 1) Ao criar a campanha, o front grava em campanha_lotes a quantidade por lote e o
--    intervalo (padrão 100 disparos a cada 5 minutos).
-- 2) A edge function process-campanha envia SOMENTE um lote por chamada e grava em
--    proximo_lote_em quando o próximo pode sair.
-- 3) Um job do pg_cron roda a cada minuto e, se houver lote com horário vencido, chama a
--    edge function (via pg_net) com { action: 'tick' }. Assim os lotes continuam saindo
--    mesmo com o navegador fechado.
--    A URL das functions e a chave pública (anon) são gravadas automaticamente pela
--    própria edge function na tabela sistema_agendador_config na primeira execução.

-- ---------------------------------------------------------------------------
-- Extensões (Supabase disponibiliza ambas; se não puder habilitar, só avisa)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_net;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_net indisponível: %', SQLERRM;
  END;
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron indisponível: %', SQLERRM;
  END;
END $$;

-- ---------------------------------------------------------------------------
-- Configuração interna do agendador (só a service role acessa: RLS sem policies)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sistema_agendador_config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  functions_url text,
  anon_key text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sistema_agendador_config ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Reserva atômica do próximo lote de uma campanha (evita envio duplicado quando o
-- agendador e o navegador chamam a function ao mesmo tempo). Um lote que ficou
-- "Processando" por mais de p_stale_minutes (ex.: function caiu) pode ser retomado.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_campanha_lote(
  p_campanha_id uuid,
  p_stale_minutes integer DEFAULT 10
)
RETURNS SETOF public.campanha_lotes
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.campanha_lotes
  SET status = 'Processando', updated_at = now()
  WHERE campanha_id = p_campanha_id
    AND (
      (status IN ('Na_fila', 'Aguardando') AND (proximo_lote_em IS NULL OR proximo_lote_em <= now()))
      OR (status = 'Processando' AND updated_at < now() - make_interval(mins => GREATEST(COALESCE(p_stale_minutes, 10), 1)))
    )
  RETURNING *;
$$;

REVOKE ALL ON FUNCTION public.claim_campanha_lote(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_campanha_lote(uuid, integer) TO service_role;

-- ---------------------------------------------------------------------------
-- Chamado pelo pg_cron a cada minuto: se houver lote vencido, aciona a edge function.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.disparar_lotes_pendentes()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg record;
  v_devidos integer;
BEGIN
  SELECT count(*) INTO v_devidos
  FROM public.campanha_lotes
  WHERE (status IN ('Na_fila', 'Aguardando') AND proximo_lote_em <= now())
     OR (status = 'Processando' AND updated_at < now() - interval '10 minutes');

  IF v_devidos = 0 THEN
    RETURN 0;
  END IF;

  SELECT functions_url, anon_key INTO v_cfg
  FROM public.sistema_agendador_config
  WHERE id = 1;

  IF v_cfg.functions_url IS NULL OR v_cfg.anon_key IS NULL THEN
    RAISE NOTICE 'Agendador de lotes sem configuração: rode qualquer campanha uma vez.';
    RETURN 0;
  END IF;

  PERFORM net.http_post(
    url := v_cfg.functions_url || '/process-campanha',
    body := jsonb_build_object('action', 'tick'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_cfg.anon_key,
      'apikey', v_cfg.anon_key
    ),
    timeout_milliseconds := 5000
  );

  RETURN v_devidos;
END;
$$;

REVOKE ALL ON FUNCTION public.disparar_lotes_pendentes() FROM PUBLIC, anon, authenticated;

-- Agenda o job (idempotente: remove o anterior com o mesmo nome)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    BEGIN
      PERFORM cron.unschedule('disparo-campanhas-em-lotes');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    PERFORM cron.schedule(
      'disparo-campanhas-em-lotes',
      '* * * * *',
      'SELECT public.disparar_lotes_pendentes();'
    );
  ELSE
    RAISE NOTICE 'pg_cron/pg_net não habilitados: os lotes só avançam com a tela da campanha aberta.';
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Não foi possível agendar o job de lotes: %', SQLERRM;
END $$;

-- ---------------------------------------------------------------------------
-- Remove as versões antigas das RPCs de contribuintes da campanha. Com a versão nova
-- (filtros de telefone e e-mail) coexistindo, o PostgREST não saberia qual escolher.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_contribuintes_campanha(text, text, text, integer, integer);
DROP FUNCTION IF EXISTS public.get_contribuintes_campanha(text, text, text, integer, integer, bigint[]);
DROP FUNCTION IF EXISTS public.get_campanha_all_crcs(text, text, text);
DROP FUNCTION IF EXISTS public.get_campanha_all_crcs(text, text, text, bigint[]);

-- ---------------------------------------------------------------------------
-- unlock_stuck_campanhas: não pode marcar como falha os disparos que estão
-- esperando o próximo lote. Campanhas com fila de lotes ativa (ou cancelada, que pode
-- ser retomada) ficam de fora.
-- ---------------------------------------------------------------------------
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
  v_stuck_threshold := make_interval(mins => GREATEST(COALESCE(stuck_minutes, 15), 1));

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
      AND NOT EXISTS (
        SELECT 1 FROM public.campanha_lotes l
        WHERE l.campanha_id = c.id
          AND l.status IN ('Na_fila', 'Processando', 'Aguardando', 'Cancelada')
      )
    RETURNING d.id
  )
  SELECT count(*) INTO v_disparos_destravados FROM updated_disparos;

  FOR v_campanha_rec IN
    SELECT c.id, c.created_at, c.total_selecionados
    FROM public.campanhas c
    WHERE c.status = 'Processando'
      AND c.created_at < (NOW() - v_stuck_threshold)
      AND NOT EXISTS (
        SELECT 1 FROM public.campanha_lotes l
        WHERE l.campanha_id = c.id
          AND l.status IN ('Na_fila', 'Processando', 'Aguardando', 'Cancelada')
      )
  LOOP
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
