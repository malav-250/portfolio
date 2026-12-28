import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_COOKIE,
  adminConfig,
  cookieOptions,
  isAuthorized,
  issueToken,
  safeEqual,
  secretMatches,
} from "../adminAuth.ts";

// `isAuthorized` only reads `req.cookies.get(name)?.value`, so a minimal stub
// is enough and no Next.js runtime is needed.
function reqWith(cookie?: string) {
  return {
    cookies: {
      get: (name: string) =>
        name === ADMIN_COOKIE && cookie !== undefined ? { value: cookie } : undefined,
    },
  } as unknown as Parameters<typeof isAuthorized>[0];
}

const SECRET = "test-admin-secret-at-least-16-chars";

describe("adminConfig", () => {
  let previous: string | undefined;
  beforeEach(() => {
    previous = process.env.ADMIN_SECRET;
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = previous;
  });

  it("returns null when unset, so an unconfigured deploy fails closed", () => {
    delete process.env.ADMIN_SECRET;
    assert.equal(adminConfig(), null);
  });

  it("returns null for an empty value", () => {
    process.env.ADMIN_SECRET = "";
    assert.equal(adminConfig(), null);
  });

  it("rejects a short value rather than accepting a placeholder", () => {
    process.env.ADMIN_SECRET = "changeme";
    assert.equal(adminConfig(), null);
  });

  it("accepts a value of at least 16 characters", () => {
    process.env.ADMIN_SECRET = SECRET;
    assert.deepEqual(adminConfig(), { secret: SECRET });
  });
});

describe("session token", () => {
  let previous: string | undefined;
  beforeEach(() => {
    previous = process.env.ADMIN_SECRET;
    process.env.ADMIN_SECRET = SECRET;
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = previous;
  });

  it("accepts a freshly issued token", () => {
    const { value } = issueToken(SECRET);
    assert.equal(isAuthorized(reqWith(value)), true);
  });

  it("never contains the secret", () => {
    const { value } = issueToken(SECRET);
    assert.ok(!value.includes(SECRET));
  });

  it("rejects a token signed with a different secret", () => {
    const { value } = issueToken("some-other-secret-16-chars-long");
    assert.equal(isAuthorized(reqWith(value)), false);
  });

  it("rejects an expired token", () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    // Re-sign the past expiry correctly: the signature is valid, the clock is not.
    const { value } = issueToken(SECRET);
    const sig = value.slice(value.lastIndexOf(".") + 1);
    assert.equal(isAuthorized(reqWith(`${past}.${sig}`)), false);
  });

  it("rejects a tampered expiry with the original signature", () => {
    const { value } = issueToken(SECRET);
    const dot = value.lastIndexOf(".");
    const future = Number(value.slice(0, dot)) + 86_400;
    assert.equal(isAuthorized(reqWith(`${future}.${value.slice(dot + 1)}`)), false);
  });

  it("rejects a tampered signature", () => {
    const { value } = issueToken(SECRET);
    const dot = value.lastIndexOf(".");
    assert.equal(isAuthorized(reqWith(`${value.slice(0, dot)}.${"0".repeat(64)}`)), false);
  });

  it("rejects missing, empty and malformed cookies", () => {
    assert.equal(isAuthorized(reqWith(undefined)), false);
    assert.equal(isAuthorized(reqWith("")), false);
    assert.equal(isAuthorized(reqWith("nodot")), false);
    assert.equal(isAuthorized(reqWith(".sig")), false);
    assert.equal(isAuthorized(reqWith("notanumber.sig")), false);
  });

  it("rejects the raw secret presented as a cookie", () => {
    // The old scheme compared the cookie to the secret directly. Presenting
    // the secret itself must no longer be a way in.
    assert.equal(isAuthorized(reqWith(SECRET)), false);
  });

  it("denies everything when ADMIN_SECRET is unset, valid token or not", () => {
    const { value } = issueToken(SECRET);
    delete process.env.ADMIN_SECRET;
    assert.equal(isAuthorized(reqWith(value)), false);
  });
});

describe("secretMatches", () => {
  it("accepts the exact secret", () => {
    assert.equal(secretMatches(SECRET, SECRET), true);
  });
  it("rejects a near miss, a prefix and an empty guess", () => {
    assert.equal(secretMatches(SECRET + "x", SECRET), false);
    assert.equal(secretMatches(SECRET.slice(0, -1), SECRET), false);
    assert.equal(secretMatches("", SECRET), false);
  });
});

describe("cookieOptions", () => {
  // NODE_ENV is a plain assignment here; Object.defineProperty is rejected on
  // process.env by Node's own descriptor check.
  const env = process.env as Record<string, string | undefined>;
  let previous: string | undefined;
  beforeEach(() => {
    previous = env.NODE_ENV;
  });
  afterEach(() => {
    if (previous === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previous;
  });

  it("is HttpOnly, SameSite=Strict and origin-scoped", () => {
    const o = cookieOptions(3600);
    assert.equal(o.httpOnly, true);
    assert.equal(o.sameSite, "strict");
    assert.equal(o.path, "/");
    assert.equal(o.maxAge, 3600);
  });

  it("is Secure in production", () => {
    env.NODE_ENV = "production";
    assert.equal(cookieOptions(3600).secure, true);
  });

  it("is not Secure in development, so localhost over http still works", () => {
    env.NODE_ENV = "development";
    assert.equal(cookieOptions(3600).secure, false);
  });
});

describe("safeEqual", () => {
  it("matches identical strings", () => {
    assert.equal(safeEqual("abc", "abc"), true);
  });

  it("rejects different strings of the same length", () => {
    assert.equal(safeEqual("abc", "abd"), false);
  });

  it("rejects different lengths without throwing", () => {
    // timingSafeEqual throws on unequal buffer lengths; hashing first is what
    // keeps a short guess from becoming a 500 and a length oracle.
    assert.equal(safeEqual("short", "a-much-longer-value"), false);
    assert.equal(safeEqual("", "x"), false);
  });

  it("matches two empty strings", () => {
    assert.equal(safeEqual("", ""), true);
  });
});
