import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { Pool } from "pg";
import {
  PRODUCTION_SSL,
  assertVerifiedTls,
  resolveSslConfig,
} from "../db.ts";

// Run with:  npm test
//
// ─── Why this file exists ───────────────────────────────────────────
//
// db.ts used to set `ssl: { rejectUnauthorized: false }` in production. That
// looked like it disabled certificate verification; in practice it was
// neutralised whenever DATABASE_URL carried an sslmode, because pg lets the
// parsed connection string replace the caller's ssl object outright
// (pg/lib/connection-parameters.js:59-61). So the real behaviour depended on a
// string nobody validated, and two ordinary actions silently flipped it to
// "encrypted but unauthenticated": editing DATABASE_URL to a form without
// sslmode, and upgrading to pg 9, where `require` takes libpq semantics.
//
// The fix is two-part: verify by default, and refuse to build a pool whose
// RESOLVED settings would accept an unverified server. These tests pin both,
// across every connection-string shape the parser treats differently.
//
// Everything here is synthetic. `synthetic.example.invalid` is a reserved TLD
// that cannot resolve, the credentials are fake, and no socket is opened —
// ConnectionParameters only parses. No test reads DATABASE_URL.

const BASE = "postgres://synthuser:synthpass@synthetic.example.invalid/synthdb";
const url = (qs: string) => (qs ? `${BASE}?${qs}` : BASE);

/** True when assertVerifiedTls rejects this connection string. */
function rejects(connectionString: string | undefined): boolean {
  try {
    assertVerifiedTls(resolveSslConfig(connectionString));
    return false;
  } catch {
    return true;
  }
}

// PGSSLMODE participates in pg's resolution when no ssl config is supplied,
// so it is cleared to keep every case below deterministic.
let savedPgSslMode: string | undefined;
beforeEach(() => {
  savedPgSslMode = process.env.PGSSLMODE;
  delete process.env.PGSSLMODE;
});
afterEach(() => {
  if (savedPgSslMode === undefined) delete process.env.PGSSLMODE;
  else process.env.PGSSLMODE = savedPgSslMode;
});

describe("PRODUCTION_SSL", () => {
  it("verifies by default rather than disabling verification", () => {
    assert.deepEqual(PRODUCTION_SSL, { rejectUnauthorized: true });
  });

  it("never carries rejectUnauthorized:false", () => {
    assert.notEqual(
      (PRODUCTION_SSL as { rejectUnauthorized?: boolean }).rejectUnauthorized,
      false
    );
  });
});

describe("assertVerifiedTls — what it accepts", () => {
  it("accepts ssl:true (Node defaults verify chain and hostname)", () => {
    assert.doesNotThrow(() => assertVerifiedTls(true));
  });

  it("accepts an empty object (Node defaults again)", () => {
    assert.doesNotThrow(() => assertVerifiedTls({}));
  });

  it("accepts rejectUnauthorized:true", () => {
    assert.doesNotThrow(() => assertVerifiedTls({ rejectUnauthorized: true }));
  });

  it("accepts a custom CA — a private root still verifies", () => {
    assert.doesNotThrow(() =>
      assertVerifiedTls({ ca: "-----BEGIN CERTIFICATE-----\nsynthetic\n" })
    );
  });

  it("accepts a client certificate pair alongside verification", () => {
    assert.doesNotThrow(() =>
      assertVerifiedTls({ cert: "synthetic", key: "synthetic" })
    );
  });
});

describe("assertVerifiedTls — what it refuses", () => {
  it("refuses ssl:false — encryption is not optional in production", () => {
    assert.throws(() => assertVerifiedTls(false), /TLS is not enabled/);
  });

  it("refuses undefined — an absent policy is not a safe policy", () => {
    assert.throws(() => assertVerifiedTls(undefined), /TLS is not enabled/);
  });

  it("refuses null", () => {
    assert.throws(() => assertVerifiedTls(null), /TLS is not enabled/);
  });

  it("refuses rejectUnauthorized:false", () => {
    assert.throws(
      () => assertVerifiedTls({ rejectUnauthorized: false }),
      /certificate verification is disabled/
    );
  });

  // The reason the guard cannot be a rejectUnauthorized check alone: pg's own
  // verify-ca handling stubs checkServerIdentity, which leaves the chain
  // verified and the hostname unchecked. rejectUnauthorized is untouched.
  it("refuses a stubbed checkServerIdentity — hostname verification off", () => {
    assert.throws(
      () => assertVerifiedTls({ checkServerIdentity: () => undefined }),
      /hostname verification is disabled/
    );
  });

  it("refuses a stub even when rejectUnauthorized is explicitly true", () => {
    assert.throws(
      () =>
        assertVerifiedTls({
          rejectUnauthorized: true,
          checkServerIdentity: () => undefined,
        }),
      /hostname verification is disabled/
    );
  });

  it("refuses a non-object, non-boolean ssl value", () => {
    assert.throws(() => assertVerifiedTls("require"), /TLS is not enabled/);
  });

  it("never names the connection string in its message", () => {
    try {
      assertVerifiedTls({ rejectUnauthorized: false });
      assert.fail("expected a throw");
    } catch (err) {
      const msg = (err as Error).message;
      assert.ok(!msg.includes("synthpass"));
      assert.ok(!msg.includes("postgres://"));
    }
  });
});

describe("resolved behaviour, by sslmode", () => {
  it("no sslmode — the production default applies and verifies", () => {
    assert.deepEqual(resolveSslConfig(url("")), { rejectUnauthorized: true });
    assert.equal(rejects(url("")), false);
  });

  it("sslmode=require — parsed config wins, and it verifies on pg 8", () => {
    assert.equal(rejects(url("sslmode=require")), false);
  });

  it("sslmode=verify-full — the explicit, upgrade-safe form", () => {
    assert.equal(rejects(url("sslmode=verify-full")), false);
  });

  it("sslmode=verify-ca — verifies on pg 8, where it aliases verify-full", () => {
    assert.equal(rejects(url("sslmode=verify-ca")), false);
  });

  it("sslmode=prefer — same alias on pg 8", () => {
    assert.equal(rejects(url("sslmode=prefer")), false);
  });

  it("sslmode=disable — REFUSED, this would be plaintext", () => {
    assert.equal(resolveSslConfig(url("sslmode=disable")), false);
    assert.equal(rejects(url("sslmode=disable")), true);
  });

  it("sslmode=no-verify — REFUSED, encrypted but unauthenticated", () => {
    assert.equal(rejects(url("sslmode=no-verify")), true);
  });
});

describe("libpq compatibility — the pg 9 trap, pinned now", () => {
  // uselibpqcompat=true opts into the semantics that pg 9 will adopt for
  // everyone. Under it, sslmode=require stops verifying. This test is the
  // early-warning system: it asserts the guard refuses that configuration
  // today, so the pg 9 upgrade surfaces as a red test and a loud startup
  // failure rather than as a silent downgrade in production.
  it("uselibpqcompat=true&sslmode=require — REFUSED", () => {
    assert.equal(rejects(url("uselibpqcompat=true&sslmode=require")), true);
  });

  it("uselibpqcompat=true&sslmode=prefer — REFUSED", () => {
    assert.equal(rejects(url("uselibpqcompat=true&sslmode=prefer")), true);
  });

  it("uselibpqcompat=true&sslmode=verify-full — still verifies, still accepted", () => {
    assert.equal(rejects(url("uselibpqcompat=true&sslmode=verify-full")), false);
  });
});

describe("conflicting and duplicated parameters", () => {
  // Measured against pg-connection-string 2.12.0: the LAST occurrence wins.
  // That makes a duplicate a silent downgrade vector, which is exactly the
  // class of mistake the guard exists to catch.
  it("sslmode=require&sslmode=disable — last wins, and is REFUSED", () => {
    assert.equal(resolveSslConfig(url("sslmode=require&sslmode=disable")), false);
    assert.equal(rejects(url("sslmode=require&sslmode=disable")), true);
  });

  it("sslmode=verify-full&sslmode=no-verify — last wins, and is REFUSED", () => {
    assert.equal(rejects(url("sslmode=verify-full&sslmode=no-verify")), true);
  });

  it("sslmode=disable&sslmode=require — last wins, and is accepted", () => {
    assert.equal(rejects(url("sslmode=disable&sslmode=require")), false);
  });

  it("ssl=0 — REFUSED, this disables TLS outright", () => {
    assert.equal(rejects(url("ssl=0")), true);
  });

  it("ssl=true — accepted", () => {
    assert.equal(rejects(url("ssl=true")), false);
  });
});

describe("unrecognised and encoded parameters fail safe", () => {
  // None of these are decoded or normalised into a recognised mode, so the
  // parser leaves verification on. Asserted so that a future parser change
  // which DOES normalise them cannot quietly alter the outcome.
  it("percent-encoded sslmode=%72equire is not decoded into 'require'", () => {
    assert.equal(rejects(url("sslmode=%72equire")), false);
  });

  it("uppercase value sslmode=REQUIRE matches no case and stays verified", () => {
    assert.equal(rejects(url("sslmode=REQUIRE")), false);
  });

  it("uppercase key SSLMODE=REQUIRE is not recognised; our default survives", () => {
    assert.deepEqual(resolveSslConfig(url("SSLMODE=REQUIRE")), {
      rejectUnauthorized: true,
    });
    assert.equal(rejects(url("SSLMODE=REQUIRE")), false);
  });

  it("sslmode=bogus matches no case and stays verified", () => {
    assert.equal(rejects(url("sslmode=bogus")), false);
  });

  it("an empty sslmode= leaves the production default in place", () => {
    assert.equal(rejects(url("sslmode=")), false);
  });
});

describe("absent and malformed connection strings", () => {
  // Credentialless Preview and local `next dev` both land here. The guard must
  // not throw: there is nothing unsafe about an absent URL, and the connection
  // simply fails later and is handled as a soft analytics failure.
  it("undefined DATABASE_URL resolves to the verified default, not a throw", () => {
    assert.deepEqual(resolveSslConfig(undefined), { rejectUnauthorized: true });
    assert.equal(rejects(undefined), false);
  });

  it("empty DATABASE_URL behaves the same", () => {
    assert.equal(rejects(""), false);
  });

  // Measured: pg does not reject this, it produces a nonsense host. The guard
  // is about TLS policy, not URL validity, so it must stay quiet here and let
  // the connection attempt fail on its own.
  it("a malformed URL keeps the verified default rather than throwing", () => {
    assert.equal(rejects("not a url"), false);
  });

  it("a scheme-only URL keeps the verified default", () => {
    assert.equal(rejects("postgres://"), false);
  });
});

describe("the regression that started this", () => {
  // Before the fix, production passed { rejectUnauthorized: false }. With a
  // DATABASE_URL carrying no sslmode, that object survived and verification
  // was off. This asserts the old behaviour is gone and would be caught.
  it("the previous default would now be refused by the guard", () => {
    assert.throws(
      () => assertVerifiedTls({ rejectUnauthorized: false }),
      /certificate verification is disabled/
    );
  });

  it("the current default, with a silent URL, resolves to verification on", () => {
    const resolved = resolveSslConfig(BASE) as { rejectUnauthorized?: boolean };
    assert.equal(resolved.rejectUnauthorized, true);
  });
});

// ─── Does the guard inspect what pg actually uses? ──────────────────
//
// resolveSslConfig reconstructs pg's resolution from the connection string.
// That is only sound while it agrees with the object pg hands a real client.
// Reading the source says it does: Pool shallow-copies its options
// (pg-pool/index.js:69) and passes them to `new this.Client(this.options)`
// (:241), whose constructor runs the same ConnectionParameters
// (pg/lib/client.js:43) and uses `.ssl` for the socket (:80, :89). Only
// `connectionString` and `ssl` feed that resolution today.
//
// "Today" is the problem. A pg upgrade could add a third input, or change
// where resolution happens, and the guard would quietly start checking
// something other than the live configuration. So this compares the two
// directly, through the real Pool, and fails if they ever diverge.

/** The ssl object pg would give a client created from this pool config. */
function sslPgWouldUse(connectionString: string | undefined): unknown {
  const pool = new Pool({
    connectionString,
    ssl: PRODUCTION_SSL,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });
  // Exactly what pg-pool does in newClient(). Constructing a client parses the
  // configuration; it does not open a socket.
  const client = new (pool as unknown as { Client: new (o: unknown) => { connectionParameters: { ssl: unknown } } }).Client(
    (pool as unknown as { options: unknown }).options
  );
  return client.connectionParameters.ssl;
}

/** Comparable form — deepEqual cannot compare two distinct stub functions. */
function sslShape(v: unknown): string {
  if (v === null || typeof v !== "object") return `${typeof v}:${JSON.stringify(v)}`;
  const o = v as Record<string, unknown>;
  return Object.keys(o)
    .sort()
    .map((k) => `${k}=${typeof o[k] === "function" ? "fn" : JSON.stringify(o[k])}`)
    .join(",");
}

describe("the guard inspects the configuration pg will actually use", () => {
  const cases: (string | undefined)[] = [
    BASE,
    url("sslmode=require"),
    url("sslmode=verify-full"),
    url("sslmode=verify-ca"),
    url("sslmode=prefer"),
    url("sslmode=disable"),
    url("sslmode=no-verify"),
    url("ssl=true"),
    url("ssl=0"),
    url("ssl="),
    url("uselibpqcompat=true&sslmode=require"),
    url("sslmode=bogus"),
    undefined,
    "",
    "not-a-url",
  ];

  for (const connectionString of cases) {
    const label = connectionString === undefined
      ? "undefined"
      : connectionString === ""
        ? "(empty)"
        : connectionString.replace(BASE, "").replace(/^\?/, "") || "(no ssl params)";

    it(`matches pg's own resolution for ${label}`, () => {
      assert.equal(
        sslShape(resolveSslConfig(connectionString)),
        sslShape(sslPgWouldUse(connectionString)),
        "resolveSslConfig has drifted from what pg.Pool gives its client"
      );
    });
  }
});

// ─── Hostname verification, disabled on its own ─────────────────────
//
// The two checkServerIdentity cases above hand the guard a hand-built object,
// which proves the logic but not that pg ever produces that shape. It does:
// under libpq semantics, verify-ca with a root certificate verifies the chain
// and stubs the hostname check (pg-connection-string/index.js:111-118). The
// result leaves rejectUnauthorized untouched, so a guard that only read that
// flag would accept a certificate issued for a different host.

describe("verify-ca disables hostname checking without touching rejectUnauthorized", () => {
  let caPath: string;

  beforeEach(() => {
    // Content is never parsed — pg-connection-string only reads the bytes.
    caPath = join(mkdtempSync(join(tmpdir(), "pg-tls-test-")), "synthetic-ca.pem");
    writeFileSync(caPath, "-----BEGIN CERTIFICATE-----\nSYNTHETIC\n-----END CERTIFICATE-----\n");
  });
  afterEach(() => {
    rmSync(dirname(caPath), { recursive: true, force: true });
  });

  it("produces exactly the shape a rejectUnauthorized-only check would miss", () => {
    const resolved = resolveSslConfig(
      url(`uselibpqcompat=true&sslmode=verify-ca&sslrootcert=${encodeURIComponent(caPath)}`)
    ) as { rejectUnauthorized?: unknown; checkServerIdentity?: unknown };

    assert.notEqual(resolved.rejectUnauthorized, false, "chain verification is still on");
    assert.equal(typeof resolved.checkServerIdentity, "function", "hostname check is stubbed");
  });

  it("is REFUSED anyway, because the third check catches it", () => {
    assert.equal(
      rejects(url(`uselibpqcompat=true&sslmode=verify-ca&sslrootcert=${encodeURIComponent(caPath)}`)),
      true
    );
  });

  it("reports a missing root certificate without quoting the path", () => {
    assert.throws(
      () => resolveSslConfig(url("sslmode=verify-full&sslrootcert=%2Fno%2Fsuch%2Fca.pem")),
      (err: unknown) => {
        const message = (err as Error).message;
        assert.equal(message.includes("/no/such/ca.pem"), false);
        assert.equal(message.includes("synthpass"), false);
        return true;
      }
    );
  });
});

// ─── Environment variables cannot reach the production path ─────────
//
// pg falls back to PGSSLMODE only when no ssl config is supplied
// (connection-parameters.js:83). Production always supplies one, so the
// variable is inert there — but that is a consequence of an upstream
// conditional, not a promise, so it is pinned.

describe("PGSSLMODE cannot weaken the production default", () => {
  for (const mode of ["disable", "no-verify", "prefer", "require", "verify-full"]) {
    it(`PGSSLMODE=${mode} leaves a TLS-silent URL verified`, () => {
      process.env.PGSSLMODE = mode;
      assert.deepEqual(resolveSslConfig(BASE), PRODUCTION_SSL);
      assert.equal(rejects(BASE), false);
    });
  }

  it("PGSSLMODE=no-verify does not rescue an explicit sslmode=disable", () => {
    process.env.PGSSLMODE = "verify-full";
    assert.equal(rejects(url("sslmode=disable")), true);
  });
});
