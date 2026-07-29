-- =====================================================
-- Migration: Comprehensive Backfill of IdDevedor in Debitos from Fisico_outros
-- Target: Rows in public.Debitos where IdDevedor IS NULL
--
-- Strategy:
--   Pass 1: Active Principal taxpayers (EhPrincipal truthy and DtSaida IS NULL)
--   Pass 2: Any Active taxpayers (DtSaida IS NULL)
--   Pass 3: Any Historical taxpayers linked in Fisico_outros
--
-- Updates are executed in PK-ordered batches (by IdParcela, 5000 rows/batch)
-- Recreates view_guias_detalhes and refreshes mat_view_debitos_agrupados.
-- Idempotent: safe to execute multiple times.
-- =====================================================

SET statement_timeout = '300s';

-- -----------------------------------------------------
-- PASS 1: Active Principal Taxpayers
-- -----------------------------------------------------
DROP TABLE IF EXISTS _iddevedor_backfill_p1;
CREATE TEMP TABLE _iddevedor_backfill_p1 AS
SELECT DISTINCT ON (d."IdParcela")
  d."IdParcela",
  fo."Crc"
FROM public."Debitos" d
INNER JOIN public."Fisico_outros" fo ON d."IdOrigem" = fo."IdFisico"
WHERE d."IdDevedor" IS NULL
  AND UPPER(TRIM(COALESCE(fo."EhPrincipal", ''))) IN ('S', 'SIM', '1', 'TRUE', 'P', 'PRINCIPAL')
  AND fo."DtSaida" IS NULL
  AND fo."Crc" IS NOT NULL
ORDER BY d."IdParcela", fo."IdFisicoOutro" DESC;

CREATE INDEX IF NOT EXISTS _idx_iddevedor_backfill_p1 ON _iddevedor_backfill_p1 ("IdParcela");

DO $$
DECLARE
  batch_size INT := 5000;
  last_seen BIGINT := 0;
  affected INT;
BEGIN
  LOOP
    UPDATE public."Debitos" d
    SET "IdDevedor" = b."Crc"
    FROM _iddevedor_backfill_p1 b
    WHERE d."IdParcela" = b."IdParcela"
      AND d."IdDevedor" IS NULL
      AND d."IdParcela" > last_seen
      AND d."IdParcela" IN (
        SELECT "IdParcela"
        FROM _iddevedor_backfill_p1
        WHERE "IdParcela" > last_seen
        ORDER BY "IdParcela"
        LIMIT batch_size
      );

    GET DIAGNOSTICS affected = ROW_COUNT;
    EXIT WHEN affected = 0;

    SELECT COALESCE(MAX("IdParcela"), last_seen)
    INTO last_seen
    FROM _iddevedor_backfill_p1
    WHERE "IdParcela" > last_seen;
  END LOOP;
END $$;

DROP TABLE IF EXISTS _iddevedor_backfill_p1;

-- -----------------------------------------------------
-- PASS 2: Any Active Taxpayers (where IdDevedor still NULL)
-- -----------------------------------------------------
DROP TABLE IF EXISTS _iddevedor_backfill_p2;
CREATE TEMP TABLE _iddevedor_backfill_p2 AS
SELECT DISTINCT ON (d."IdParcela")
  d."IdParcela",
  fo."Crc"
FROM public."Debitos" d
INNER JOIN public."Fisico_outros" fo ON d."IdOrigem" = fo."IdFisico"
WHERE d."IdDevedor" IS NULL
  AND fo."DtSaida" IS NULL
  AND fo."Crc" IS NOT NULL
ORDER BY d."IdParcela", fo."IdFisicoOutro" DESC;

CREATE INDEX IF NOT EXISTS _idx_iddevedor_backfill_p2 ON _iddevedor_backfill_p2 ("IdParcela");

DO $$
DECLARE
  batch_size INT := 5000;
  last_seen BIGINT := 0;
  affected INT;
BEGIN
  LOOP
    UPDATE public."Debitos" d
    SET "IdDevedor" = b."Crc"
    FROM _iddevedor_backfill_p2 b
    WHERE d."IdParcela" = b."IdParcela"
      AND d."IdDevedor" IS NULL
      AND d."IdParcela" > last_seen
      AND d."IdParcela" IN (
        SELECT "IdParcela"
        FROM _iddevedor_backfill_p2
        WHERE "IdParcela" > last_seen
        ORDER BY "IdParcela"
        LIMIT batch_size
      );

    GET DIAGNOSTICS affected = ROW_COUNT;
    EXIT WHEN affected = 0;

    SELECT COALESCE(MAX("IdParcela"), last_seen)
    INTO last_seen
    FROM _iddevedor_backfill_p2
    WHERE "IdParcela" > last_seen;
  END LOOP;
END $$;

DROP TABLE IF EXISTS _iddevedor_backfill_p2;

-- -----------------------------------------------------
-- PASS 3: Historical Taxpayers in Fisico_outros (where IdDevedor still NULL)
-- -----------------------------------------------------
DROP TABLE IF EXISTS _iddevedor_backfill_p3;
CREATE TEMP TABLE _iddevedor_backfill_p3 AS
SELECT DISTINCT ON (d."IdParcela")
  d."IdParcela",
  fo."Crc"
FROM public."Debitos" d
INNER JOIN public."Fisico_outros" fo ON d."IdOrigem" = fo."IdFisico"
WHERE d."IdDevedor" IS NULL
  AND fo."Crc" IS NOT NULL
ORDER BY d."IdParcela", fo."DtEntrada" DESC NULLS LAST, fo."IdFisicoOutro" DESC;

CREATE INDEX IF NOT EXISTS _idx_iddevedor_backfill_p3 ON _iddevedor_backfill_p3 ("IdParcela");

DO $$
DECLARE
  batch_size INT := 5000;
  last_seen BIGINT := 0;
  affected INT;
BEGIN
  LOOP
    UPDATE public."Debitos" d
    SET "IdDevedor" = b."Crc"
    FROM _iddevedor_backfill_p3 b
    WHERE d."IdParcela" = b."IdParcela"
      AND d."IdDevedor" IS NULL
      AND d."IdParcela" > last_seen
      AND d."IdParcela" IN (
        SELECT "IdParcela"
        FROM _iddevedor_backfill_p3
        WHERE "IdParcela" > last_seen
        ORDER BY "IdParcela"
        LIMIT batch_size
      );

    GET DIAGNOSTICS affected = ROW_COUNT;
    EXIT WHEN affected = 0;

    SELECT COALESCE(MAX("IdParcela"), last_seen)
    INTO last_seen
    FROM _iddevedor_backfill_p3
    WHERE "IdParcela" > last_seen;
  END LOOP;
END $$;

DROP TABLE IF EXISTS _iddevedor_backfill_p3;

-- -----------------------------------------------------
-- Update view_guias_detalhes and Refresh Materialized Views
-- -----------------------------------------------------
CREATE OR REPLACE VIEW public.view_guias_detalhes AS
SELECT 
  d."IdGuia",
  MAX(d."CodTributo") AS "CodTributo",
  MAX(d."ExercicioLancto") AS "ExercicioLancto",
  MAX(d."IdOrigem") AS "IdOrigem",
  MAX(d."IdDevedor") AS "IdDevedor",
  MAX(f."Inscricao") AS "Inscricao",
  MAX(c."Nome") AS "Nome",
  MAX(c."CgcCpf") AS "CgcCpf",
  MAX(c."CRC") AS "CRC",
  MAX(t."Descricao") AS "tributo_descricao",
  MAX(t."Abreviacao") AS "tributo_abreviacao",
  SUM(COALESCE(d."VlrParcela", d."VlrTotalGuia", 0))::real AS "vlr_total",
  BOOL_OR(UPPER(TRIM(COALESCE(fo."EhPrincipal", ''))) IN ('S', 'SIM', '1', 'TRUE', 'P', 'PRINCIPAL')) AS "has_principal",
  BOOL_OR(fo."DtSaida" IS NULL) AS "has_dt_saida_null"
FROM public."Debitos" d
LEFT JOIN public."Contribuintes" c ON c."CRC" = d."IdDevedor"
LEFT JOIN public."Fisicos" f ON f."IdFisico" = d."IdOrigem"
LEFT JOIN public."Tributos" t ON t."IdTributo" = d."CodTributo"
LEFT JOIN public."Fisico_outros" fo ON fo."IdFisico" = d."IdOrigem" AND fo."Crc" = d."IdDevedor"
GROUP BY d."IdGuia";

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
