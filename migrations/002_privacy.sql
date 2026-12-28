-- ════════════════════════════════════════════════════════════════════
-- 002 — Visitor pseudonymisation
--
-- Replaces the raw client IP as the visitor de-duplication key with a
-- daily-rotating HMAC computed in the application (see src/lib/privacy.ts).
--
-- This migration is ADDITIVE and REVERSIBLE. It does not read, rewrite or
-- delete any existing row, and it does not drop the `ip` column — existing
-- values stay exactly as they are. Removing them is migration 004, which is
-- irreversible and deliberately separate.
--
-- Run once:
--   psql "$DATABASE_URL" -f migrations/002_privacy.sql
-- ════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. The new key. Nullable, because historical rows have no value for it:
--    the daily HMAC cannot be recomputed from a past date's raw IP without
--    also knowing which day that row belonged to and holding the salt, and
--    we do not want the salt inside a migration file.
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS visitor_key TEXT;

-- 2. New writes no longer supply `ip`, so the NOT NULL constraint has to go.
--    Dropping a NOT NULL does not alter any stored value.
ALTER TABLE visitors ALTER COLUMN ip DROP NOT NULL;

-- 3. The de-duplication query matches on the visitor key and the UTC calendar
--    day, so index that pair rather than the address.
--
--    The day expression is written as (created_at AT TIME ZONE 'UTC')::date,
--    not created_at::date, for two reasons:
--
--      a) Postgres refuses the shorter form here. Casting timestamptz to date
--         is STABLE, not IMMUTABLE, because the result depends on the session
--         TimeZone setting, and an index expression must be IMMUTABLE.
--         Converting to a plain timestamp at a fixed zone first is immutable.
--
--      b) Correctness. The application rotates the visitor key on the UTC
--         day (see utcDay() in src/lib/privacy.ts). Had the index and query
--         used the session timezone, the de-duplication window and the key
--         rotation window would disagree whenever the database was not set
--         to UTC, silently splitting or merging a day's visitors.
--
--    src/lib/analytics-service.ts uses this exact expression so the query
--    can use this index.
CREATE INDEX IF NOT EXISTS idx_visitors_visitor_key_day
  ON visitors (visitor_key, ((created_at AT TIME ZONE 'UTC')::date));

COMMIT;

-- ─── Rollback ───────────────────────────────────────────────────────
-- Safe to run at any point before migration 004. Restoring NOT NULL only
-- succeeds if no row written after this migration is still present; drop
-- those rows first, or leave the column nullable.
--
--   BEGIN;
--   DROP INDEX IF EXISTS idx_visitors_visitor_key_day;
--   ALTER TABLE visitors DROP COLUMN IF EXISTS visitor_key;
--   -- optional, and only if every remaining row has a non-null ip:
--   -- ALTER TABLE visitors ALTER COLUMN ip SET NOT NULL;
--   COMMIT;
