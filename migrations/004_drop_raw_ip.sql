-- ════════════════════════════════════════════════════════════════════
-- 004 — Remove historical raw IP addresses
--
-- ⚠ IRREVERSIBLE. REQUIRES EXPLICIT APPROVAL. NOT PART OF ROUTINE DEPLOY.
--
-- Migration 002 stopped new writes from recording an address, but every row
-- written before it still holds one. This migration destroys those values.
-- There is no rollback: once the column is gone the addresses are gone, and
-- the only recovery is a database backup taken beforehand.
--
-- Prerequisites:
--   1. Migration 002 applied, and the application deployed with it, so that
--      nothing is still writing to `visitors.ip`.
--   2. A verified backup of the database taken and restorable.
--   3. A deliberate decision that the historical addresses are not wanted.
--
-- Check what will be destroyed first (this reads, it does not write):
--
--   SELECT COUNT(*) FILTER (WHERE ip IS NOT NULL)     AS rows_with_address,
--          COUNT(*) FILTER (WHERE visitor_key IS NULL) AS rows_without_key,
--          MIN(created_at)                             AS oldest,
--          MAX(created_at) FILTER (WHERE ip IS NOT NULL) AS newest_with_address
--   FROM visitors;
--
-- If `newest_with_address` is later than the deploy of migration 002, the
-- application is still writing addresses — stop and investigate.
-- ════════════════════════════════════════════════════════════════════

BEGIN;

DROP INDEX IF EXISTS idx_visitors_ip;
ALTER TABLE visitors DROP COLUMN IF EXISTS ip;

COMMIT;

-- ─── Softer alternative, if the rows are wanted but not the addresses ───
-- Blanks the values while keeping the column and the row count:
--
--   BEGIN;
--   UPDATE visitors SET ip = NULL WHERE ip IS NOT NULL;
--   COMMIT;
--
-- Equally irreversible as to the addresses, but it leaves the schema intact
-- so the application needs no further change.
