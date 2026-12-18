-- Reduz o consumo de Disk IO do disparo de campanhas em lotes.
--
-- Diagnóstico (17/12, banco ficou Unhealthy por cota de Disk IO esgotada após ~16 mil disparos):
-- 1) A cada lote, a edge function buscava os próximos 100 disparos com
--    campanha_id + status = 'Processando' ORDER BY created_at, id. Só havia índice em campanha_id,
--    então o banco lia do disco TODAS as linhas da campanha (com o payload jsonb) e ordenava,
--    lote após lote.
-- 2) Depois de cada lote, mais 4 count(*) por status, cada um relendo todas as linhas da campanha.
-- 3) O índice só em "status" (coluna que muda a cada envio) e o índice só em contribuinte_crc
--    (repetido pelo índice crc+status) faziam cada UPDATE de status gravar em índices a mais.
-- 4) cron.job_run_details ganha 1 linha por minuto e nunca é limpo.
--
-- Este script cria índices certos para essas consultas, troca os 4 counts por uma função que
-- conta tudo numa passada só, espaça o agendador para cada 2 minutos e agenda uma limpeza diária
-- do histórico do pg_cron.

-- ---------------------------------------------------------------------------
-- Índices de disparos_campanha
-- ---------------------------------------------------------------------------

-- Fila de envio: só as linhas ainda pendentes. Fica pequeno porque a linha sai do índice
-- quando é enviada. Atende a busca do próximo lote (já na ordem certa) e o unlock_stuck_campanhas.
CREATE INDEX IF NOT EXISTS idx_disparos_campanha_fila
  ON public.disparos_campanha (campanha_id, created_at, id)
  WHERE status = 'Processando';

-- Contadores por campanha e status (consulta só no índice, sem ler o payload)
CREATE INDEX IF NOT EXISTS idx_disparos_campanha_campanha_status
  ON public.disparos_campanha (campanha_id, status);

-- Redundantes: campanha_id já é o começo do índice acima; contribuinte_crc já é o começo de
-- idx_disparos_campanha_crc_status; o índice só em status passa a ser coberto pelo índice parcial.
DROP INDEX IF EXISTS public.idx_disparos_campanha_campanha_id;
DROP INDEX IF EXISTS public.idx_disparos_campanha_crc;
DROP INDEX IF EXISTS public.idx_disparos_campanha_status;

-- Garante o índice crc+status (usado pelo filtro "ainda não recebeu" e pelo FK de Contribuintes)
CREATE INDEX IF NOT EXISTS idx_disparos_campanha_crc_status
  ON public.disparos_campanha (contribuinte_crc, status);

ANALYZE public.disparos_campanha;

-- ---------------------------------------------------------------------------
-- Contadores da campanha numa única leitura (substitui 4 count(*) por lote)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_campanha_contadores(p_campanha_id uuid)
RETURNS TABLE (
  enviados bigint,
  falhas bigint,
  sem_contato bigint,
  pendentes bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    count(*) FILTER (WHERE status = 'Enviado'),
    count(*) FILTER (WHERE status IN ('Falha', 'Invalido')),
    count(*) FILTER (WHERE status = 'Sem_Contato'),
    count(*) FILTER (WHERE status = 'Processando')
  FROM public.disparos_campanha
  WHERE campanha_id = p_campanha_id;
$$;

REVOKE ALL ON FUNCTION public.get_campanha_contadores(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_campanha_contadores(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Agendador: a cada 2 minutos (antes era a cada minuto) + limpeza diária do histórico
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    -- Só muda o horário do job de lotes, se ele existir. alter_job mantém o estado atual:
    -- se ele foi pausado (active = false), continua pausado.
    PERFORM cron.alter_job(jobid, schedule := '*/2 * * * *')
    FROM cron.job
    WHERE jobname = 'disparo-campanhas-em-lotes';

    -- Mantém só 3 dias de histórico de execuções do pg_cron
    PERFORM cron.schedule(
      'limpeza-historico-cron',
      '17 6 * * *',
      $job$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '3 days'$job$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Não foi possível ajustar os jobs do pg_cron: %', SQLERRM;
END $$;
