-- Migration: Cleanup antiga API-ponte (DESTRUTIVO, expressamente autorizado pelo usuário)
-- 1. Limpeza de registros de débitos, guias, baixas, ocorrências e vínculos de débitos
-- 2. Limpeza/remoção de tabelas e configurações da API-ponte (sync_progress, sync_config)
-- 3. Limpeza de dados importados pela API-ponte preservando contatos, carteiras manuais, campanhas e usuários

DO $$
BEGIN
  -- Truncate das tabelas operacionais ligadas a débitos
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'acao_debitos') THEN
    TRUNCATE TABLE public.acao_debitos CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'carteira_debitos') THEN
    TRUNCATE TABLE public.carteira_debitos CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'baixas_debitos') THEN
    TRUNCATE TABLE public.baixas_debitos CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ocorrencias_debito') THEN
    TRUNCATE TABLE public.ocorrencias_debito CASCADE;
  END IF;

  -- Desvincular parcelamento_id em Debitos se houver
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'Debitos') THEN
    TRUNCATE TABLE public."Debitos" CASCADE;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'Guias') THEN
    TRUNCATE TABLE public."Guias" CASCADE;
  END IF;

  -- Remover histórico de importações gerados pela sincronização legado/API-ponte
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'historico_importacoes') THEN
    DELETE FROM public.historico_importacoes WHERE nome_arquivo LIKE '%Sincronização Legado%' OR tipo_operacao = 'Sincronização';
  END IF;

  -- Remover tabelas específicas da API-ponte
  DROP TABLE IF EXISTS public.sync_progress CASCADE;
  DROP TABLE IF EXISTS public.sync_config CASCADE;

END $$;

-- Atualizar/reconstruir view materializada vazia se existir
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_matviews WHERE schemaname = 'public' AND matviewname = 'mat_view_debitos_agrupados') THEN
    REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
  END IF;
END $$;
