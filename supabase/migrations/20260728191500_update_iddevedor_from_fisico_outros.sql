-- =====================================================
-- Backfill missing IdDevedor in Debitos from Fisico_outros
-- Only affects rows where IdDevedor IS NULL
--
-- Strategy:
--   1. Build a temp table of (IdParcela, Crc) pairs once,
--      avoiding repeated correlated joins on Fisico_outros.
--   2. Update Debitos in PK-ordered batches (by IdParcela),
--      so each iteration touches at most batch_size rows.
--   3. The mat-view refresh is in a SEPARATE migration to
--      avoid exceeding the platform's HTTP 524 timeout.
--
-- Idempotent: safe to run multiple times.
-- =====================================================

-- Use a modest per-statement timeout; each batch should finish quickly.
SET statement_timeout = '60s';

-- Step 1: Collect target pairs into a temp table (single scan of each table)
CREATE TEMP TABLE IF NOT EXISTS _iddevedor_backfill AS
SELECT d."IdParcela", fo."Crc"
FROM public."Debitos" d
INNER JOIN public."Fisico_outros" fo
  ON d."IdOrigem" = fo."IdFisico"
WHERE d."IdDevedor" IS NULL
  AND fo."EhPrincipal" IN ('S', 'SIM', 'Sim', 'sim')
  AND fo."DtSaida" IS NULL
  AND fo."Crc" IS NOT NULL;

-- Index the temp table for fast lookups
CREATE INDEX IF NOT EXISTS _idx_iddevedor_backfill
  ON _iddevedor_backfill ("IdParcela");

-- Step 2: Batch update using a cursor over PK-ordered IdParcela values.
-- Each iteration updates at most batch_size rows, bounded by the LIMIT.
DO $$
DECLARE
  batch_size INT := 5000;
  last_seen BIGINT := 0;
  affected INT;
BEGIN
  LOOP
    UPDATE public."Debitos" d
    SET "IdDevedor" = b."Crc"
    FROM _iddevedor_backfill b
    WHERE d."IdParcela" = b."IdParcela"
      AND d."IdDevedor" IS NULL
      AND d."IdParcela" > last_seen
      AND d."IdParcela" IN (
        SELECT "IdParcela"
        FROM _iddevedor_backfill
        WHERE "IdParcela" > last_seen
        ORDER BY "IdParcela"
        LIMIT batch_size
      );

    GET DIAGNOSTICS affected = ROW_COUNT;
    EXIT WHEN affected = 0;

    -- Advance the cursor past the batch we just processed
    SELECT COALESCE(MAX("IdParcela"), last_seen)
    INTO last_seen
    FROM _iddevedor_backfill
    WHERE "IdParcela" > last_seen
    ORDER BY "IdParcela"
    LIMIT batch_size;
  END LOOP;
END $$;

-- Step 3: Clean up
DROP TABLE IF EXISTS _iddevedor_backfill;

-- Lightweight ANALYZE only (full mat-view refresh is in a separate migration)
ANALYZE public."Debitos";

SET statement_timeout = DEFAULT;
