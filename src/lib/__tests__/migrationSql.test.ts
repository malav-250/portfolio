import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// Regression tests for a defect found on 28 Dec 2026.
//
// migrations/002_privacy.sql could not run. It created an index on
// `(visitor_key, (created_at::date))`, and casting timestamptz to date is
// STABLE rather than IMMUTABLE in PostgreSQL — the result depends on the
// session TimeZone — so the server rejects it:
//
//   ERROR: functions in index expression must be marked IMMUTABLE
//
// The migration is wrapped in BEGIN/COMMIT, so it failed closed and applied
// nothing. Deploying the new code against that database would then have
// broken every write, because `visitors.ip` was still NOT NULL and the new
// INSERT does not supply it.
//
// The fix converts at a fixed zone first. That also removes a second, quieter
// bug: visitorKey() rotates on the UTC day, while `created_at::date` and
// CURRENT_DATE follow the session timezone. Demonstrated on PostgreSQL 17.6
// with TimeZone='Pacific/Kiritimati', where CURRENT_DATE read 2026-12-29
// while the UTC day was 2026-12-28 — a full day of de-duplication split in
// two.
//
// Both tests below pin the two files to the same expression, which is the
// invariant that was actually violated.

const MIGRATION = "migrations/002_privacy.sql";
const SERVICE = "src/lib/analytics-service.ts";

/** The only day expression either file may use. */
const UTC_DAY = /\(\s*created_at AT TIME ZONE 'UTC'\s*\)\s*::date/;

describe("migration 002 day expression", () => {
  it("uses an IMMUTABLE expression so the index can be created", () => {
    const sql = readFileSync(MIGRATION, "utf8");
    assert.match(sql, UTC_DAY);
  });

  it("never uses the bare created_at::date cast, which Postgres rejects here", () => {
    const sql = readFileSync(MIGRATION, "utf8");
    const statements = sql
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("--"))
      .join("\n");
    assert.doesNotMatch(
      statements,
      /[^')]created_at::date/,
      "bare created_at::date is STABLE and cannot be indexed"
    );
  });

  it("keeps the ip column rather than dropping it", () => {
    const sql = readFileSync(MIGRATION, "utf8");
    const statements = sql
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("--"))
      .join("\n");
    assert.doesNotMatch(statements, /DROP COLUMN/i);
    assert.match(statements, /ALTER COLUMN ip DROP NOT NULL/i);
  });
});

describe("the de-duplication query matches the index", () => {
  it("uses the same UTC day expression as the migration", () => {
    const src = readFileSync(SERVICE, "utf8");
    assert.match(src, UTC_DAY);
  });

  it("compares against the UTC day, not the session-local CURRENT_DATE", () => {
    const src = readFileSync(SERVICE, "utf8");
    assert.doesNotMatch(
      src,
      /created_at::date\s*=\s*CURRENT_DATE/,
      "session-local date disagrees with utcDay() outside UTC"
    );
    assert.match(src, /\(\s*NOW\(\) AT TIME ZONE 'UTC'\s*\)\s*::date/);
  });

  it("does not read or write the raw ip column", () => {
    const src = readFileSync(SERVICE, "utf8");
    // [^`]* already spans newlines, so no dotAll flag is needed (and the
    // `s` flag would require an es2018 target, which this project does not set).
    assert.doesNotMatch(src, /INSERT INTO visitors[^`]*\bip\b/i);
    assert.doesNotMatch(src, /\bv\.ip\b/);
  });
});
