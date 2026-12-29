import { Pool, type PoolConfig, type QueryResultRow } from "pg";
// Declared in pg's own exports map ("./lib/*"), so this is a supported entry
// point rather than a reach into package internals. It is the only way to see
// the settings pg will ACTUALLY use, which is the whole point of the guard
// below: the connection string outranks anything we pass.
import ConnectionParameters from "pg/lib/connection-parameters";

// Lazy singleton pg Pool — created on first query, not at module load.
//
// On Vercel serverless: each container reuses the pool across warm invocations.
// Cold starts open a new pool. Keep `max` small to avoid exhausting your DB's
// connection limit. For Neon/Supabase, point DATABASE_URL at their pooler
// endpoint (PgBouncer) so we can scale beyond the raw connection cap.
//
// Lazy init means importing this module at build time (where DATABASE_URL is
// often unset) doesn't emit warnings. The warning surfaces only at request time.

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
}

let warned = false;

// ─── TLS policy ─────────────────────────────────────────────────────
//
// What was here before: `ssl: { rejectUnauthorized: false }` in production.
//
// That line read as "verification off", but it was usually inert, because pg
// lets the parsed connection string replace the caller's ssl object outright
// (pg/lib/connection-parameters.js:59-61 — `Object.assign({}, config,
// parse(connectionString))`). The parser produces an `ssl` key whenever the
// URL carries sslmode, sslcert, sslkey or sslrootcert. So the effective policy
// was decided by a string nobody validated, and two ordinary actions flipped
// it to "encrypted but unauthenticated" with no error and no log line:
//
//   1. Editing DATABASE_URL to a form with no sslmode — the object applied and
//      verification really was off.
//   2. Upgrading to pg 9, where prefer/require/verify-ca adopt libpq semantics
//      and `require` sets rejectUnauthorized:false itself.
//
// Hence two parts. The default verifies, and the guard refuses to build a pool
// whose RESOLVED settings would accept an unverified server. There is no
// opt-out: a deployment that cannot verify should fail loudly and be fixed,
// not quietly accept any certificate.

/** Applied in production when the connection string is silent about TLS. */
export const PRODUCTION_SSL: PoolConfig["ssl"] = { rejectUnauthorized: true };

/**
 * Ask pg what TLS settings it would actually use for this connection string
 * under the production policy.
 *
 * Returns the resolved `ssl` value. Deliberately does not throw on a malformed
 * URL: pg does not reject one either (it yields a nonsense host), and URL
 * validity is not this function's business — the connection attempt will fail
 * on its own and be handled as a soft analytics failure.
 */
export function resolveSslConfig(connectionString: string | undefined): unknown {
  try {
    // @types/pg's ConnectionParametersConfig omits `connectionString`, even
    // though pg's constructor reads it (connection-parameters.js:59) and it is
    // the whole input here. The cast records that gap in the published types
    // rather than working around it somewhere less visible.
    const input = { connectionString, ssl: PRODUCTION_SSL } as ConstructorParameters<
      typeof ConnectionParameters
    >[0];
    return new ConnectionParameters(input).ssl;
  } catch (err) {
    // Reached when the URL names a certificate file that cannot be read.
    // pg's message is not propagated: parse errors can quote fragments of the
    // connection string, and this error travels to a log. The error class is
    // enough to identify the failure without risking that.
    throw new Error(
      `[db] could not resolve TLS settings from DATABASE_URL (${
        err instanceof Error ? err.name : "unknown error"
      }). Check sslrootcert/sslcert/sslkey paths.`
    );
  }
}

/**
 * Refuse a resolved TLS configuration that would accept an unverified server.
 *
 * Three distinct properties, all required, because checking one is not enough:
 *
 *   • encryption          — `ssl` falsy means plaintext
 *   • chain verification  — `rejectUnauthorized: false` trusts any certificate
 *   • hostname verification — a stubbed `checkServerIdentity` accepts a valid
 *     certificate issued for a different host. pg does exactly this for
 *     sslmode=verify-ca, and it leaves rejectUnauthorized untouched, so a
 *     guard that only looked at that flag would wave it through.
 *
 * A custom CA is fine and is deliberately accepted: pinning a private root is
 * stricter than the public roots, not weaker.
 *
 * Never includes the connection string, host, or any credential in its message.
 */
export function assertVerifiedTls(ssl: unknown): void {
  // `true` means "TLS with Node's defaults", which verify chain and hostname.
  if (ssl === true) return;

  if (!ssl || typeof ssl !== "object") {
    throw new Error(
      "[db] refusing to connect: TLS is not enabled for this database " +
        "connection. Remove sslmode=disable from DATABASE_URL, or use " +
        "sslmode=verify-full."
    );
  }

  const s = ssl as {
    rejectUnauthorized?: unknown;
    checkServerIdentity?: unknown;
  };

  if (s.rejectUnauthorized === false) {
    throw new Error(
      "[db] refusing to connect: certificate verification is disabled. " +
        "This accepts any certificate, including an attacker's. Use " +
        "sslmode=verify-full in DATABASE_URL."
    );
  }

  if (typeof s.checkServerIdentity === "function") {
    throw new Error(
      "[db] refusing to connect: hostname verification is disabled. " +
        "The certificate chain is checked but not that it belongs to this " +
        "host. Use sslmode=verify-full in DATABASE_URL."
    );
  }
}

function getPool(): Pool {
  if (global.__pgPool) return global.__pgPool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString && !warned) {
    warned = true;
    console.warn("[db] DATABASE_URL is not set — analytics queries will fail.");
  }

  const config: PoolConfig = {
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  };

  // Production TLS policy: verify, then check that we actually got it.
  //
  // Setting `ssl` here only governs the case where DATABASE_URL says nothing
  // about TLS — when the URL carries sslmode/sslcert/sslkey/sslrootcert, pg
  // replaces this object wholesale and the URL wins. So the assignment sets a
  // safe default and the assertion enforces the requirement; neither is
  // sufficient alone.
  if (process.env.NODE_ENV === "production") {
    config.ssl = PRODUCTION_SSL;
    assertVerifiedTls(resolveSslConfig(connectionString));
  }

  const pool = new Pool(config);
  global.__pgPool = pool;
  return pool;
}

/**
 * Run a parameterized SQL query and return rows.
 * All callers MUST use $1, $2, ... placeholders — never string interpolation.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const pool = getPool();
  const result = await pool.query<T>(sql, params as unknown[] as never[]);
  return result.rows;
}

// Backwards-compatible export — call .query() on this proxy and it lazily
// initializes the pool. Most callers should use the `query()` helper above.
export const pool = {
  get query() {
    return getPool().query.bind(getPool());
  },
};
