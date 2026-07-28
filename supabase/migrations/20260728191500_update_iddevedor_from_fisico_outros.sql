-- =====================================================
-- Backfill missing IdDevedor in Debitos from Fisico_outros
-- Only affects rows where IdDevedor IS NULL
-- Processes in batches to avoid statement timeout
-- Refreshes mat_view_debitos_agrupados at the end
-- Idempotent: safe to run multiple times
-- =====================================================

SET statement_timeout = '300s';

DO $$
DECLARE
  batch_size INT := 10000;
  affected INT;
BEGIN
  LOOP
    UPDATE public."Debitos" d
    SET "IdDevedor" = fo."Crc"
    FROM public."Fisico_outros" fo
    WHERE d."IdOrigem" = fo."IdFisico"
      AND d."IdDevedor" IS NULL
      AND fo."EhPrincipal" IN ('S', 'SIM', 'Sim', 'sim')
      AND fo."DtSaida" IS NULL
      AND fo."Crc" IS NOT NULL
      AND d."IdParcela" IN (
        SELECT d2."IdParcela"
        FROM public."Debitos" d2
        JOIN public."Fisico_outros" fo2
          ON d2."IdOrigem" = fo2."IdFisico"
        WHERE d2."IdDevedor" IS NULL
          AND fo2."EhPrincipal" IN ('S', 'SIM', 'Sim', 'sim')
          AND fo2."DtSaida" IS NULL
          AND fo2."Crc" IS NOT NULL
        LIMIT batch_size
      );

    GET DIAGNOSTICS affected = ROW_COUNT;
    EXIT WHEN affected = 0;
  END LOOP;
END $$;

-- Refresh the materialized view so wallet detail screen shows correct contributor names
DO $$
BEGIN
  BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mat_view_debitos_agrupados;
  EXCEPTION WHEN OTHERS THEN
    REFRESH MATERIALIZED VIEW public.mat_view_debitos_agrupados;
  END;
END $$;

ANALYZE public."Debitos";

SET statement_timeout = DEFAULT;
