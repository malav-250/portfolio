-- ════════════════════════════════════════════════════════════════════
-- 003 — Retention
--
-- Installs a function that deletes analytics data older than a given number
-- of days. Sessions, page views and events cascade from `visitors`, so one
-- delete removes the whole trail for a visitor.
--
-- Installing this function DELETES NOTHING. It only defines the operation.
-- Nothing in the application calls it, and no schedule is created here.
--
-- Run once:
--   psql "$DATABASE_URL" -f migrations/003_retention.sql
-- ════════════════════════════════════════════════════════════════════

BEGIN;

CREATE OR REPLACE FUNCTION prune_analytics(retain_days INT DEFAULT 90)
RETURNS INT
LANGUAGE plpgsql
AS $$
DECLARE
  removed INT;
BEGIN
  IF retain_days IS NULL OR retain_days < 1 THEN
    RAISE EXCEPTION 'retain_days must be >= 1, got %', retain_days;
  END IF;

  WITH deleted AS (
    DELETE FROM visitors
    WHERE created_at < NOW() - (INTERVAL '1 day' * retain_days)
    RETURNING id
  )
  SELECT COUNT(*)::int INTO removed FROM deleted;

  RETURN removed;
END;
$$;

COMMENT ON FUNCTION prune_analytics(INT) IS
  'Deletes visitors older than retain_days; sessions/page_views/events cascade. Returns rows removed.';

COMMIT;

-- ─── Dry run: how much WOULD be removed, deleting nothing ───────────
--
--   SELECT COUNT(*) AS would_delete
--   FROM visitors
--   WHERE created_at < NOW() - (INTERVAL '1 day' * 90);
--
-- ─── Running it ─────────────────────────────────────────────────────
--
--   SELECT prune_analytics(90);
--
-- ─── Scheduling (NOT configured here — pick one deliberately) ───────
--
-- a) pg_cron, if the provider offers it (Supabase does; Neon does not):
--      CREATE EXTENSION IF NOT EXISTS pg_cron;
--      SELECT cron.schedule('prune-analytics', '0 4 * * *',
--                           $cron$ SELECT prune_analytics(90) $cron$);
--
-- b) A Vercel Cron Job hitting an authenticated route. Requires adding a
--    `crons` entry to vercel.json plus a route that verifies the
--    `Authorization: Bearer $CRON_SECRET` header Vercel sends. Neither has
--    been added — doing so would create a scheduled task.
--
-- c) Manual, from a laptop:  psql "$DATABASE_URL" -c 'SELECT prune_analytics(90)'
--
-- ─── Rollback ───────────────────────────────────────────────────────
--   DROP FUNCTION IF EXISTS prune_analytics(INT);
-- Dropping the function does not restore rows a previous run deleted.
