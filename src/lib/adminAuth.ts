import { createHmac, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

// ─── Admin session handling ─────────────────────────────────────────
//
// What changed and why:
//
// The dashboard used to be opened as /admin?secret=<the secret>. Vercel's
// access log records the full request line, so every visit wrote the secret
// into a log that outlives the session, and the browser kept it in history,
// in the Referer of any outbound link, and in localStorage where any script
// on the origin could read it. /api/admin/stats accepted the same query
// parameter, unthrottled, which made it a guessing target with no cost per
// attempt.
//
// Now the secret is sent once, in a POST body, and exchanged for a signed
// session cookie. The cookie is not the secret: it is `exp.signature`, where
// the signature is an HMAC over the expiry under ADMIN_SECRET. Someone who
// obtains the cookie gets access until it expires; they do not get the secret,
// and the cookie cannot be extended without it.
//
// This is a single-operator dashboard, so there is no user table and no
// session store — the signature is the whole mechanism. Everything here uses
// Node's crypto; nothing invents a scheme of its own.

/**
 * Compare two strings without leaking their relationship through timing.
 * Both sides are hashed first so `timingSafeEqual` always receives equal-length
 * buffers — it throws otherwise, which would turn a short guess into a 500 and
 * hand the attacker a length oracle.
 */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHmac("sha256", "compare").update(a).digest();
  const hb = createHmac("sha256", "compare").update(b).digest();
  return timingSafeEqual(ha, hb);
}

const COOKIE_NAME = "admin_session";
const TTL_SECONDS = 12 * 60 * 60; // 12 hours

export interface AdminConfig {
  secret: string;
}

/**
 * Read ADMIN_SECRET, or null when it is absent or implausibly short.
 *
 * Returning null makes every caller fail closed: an unconfigured deployment
 * denies access rather than defaulting to open. A short value is treated the
 * same as a missing one so that a placeholder left in an env var cannot
 * silently become the credential.
 */
export function adminConfig(): AdminConfig | null {
  const secret = process.env.ADMIN_SECRET;
  if (!secret || secret.length < 16) return null;
  return { secret };
}

function sign(expiresAt: number, secret: string): string {
  return createHmac("sha256", secret).update(String(expiresAt)).digest("hex");
}

/** Build the cookie value for a session starting now. */
export function issueToken(secret: string): { value: string; maxAge: number } {
  const expiresAt = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  return {
    value: `${expiresAt}.${sign(expiresAt, secret)}`,
    maxAge: TTL_SECONDS,
  };
}

function tokenIsValid(token: string | undefined, secret: string): boolean {
  if (!token) return false;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return false;

  const expiresAt = Number.parseInt(token.slice(0, dot), 10);
  if (!Number.isFinite(expiresAt)) return false;
  if (expiresAt <= Math.floor(Date.now() / 1000)) return false;

  return safeEqual(token.slice(dot + 1), sign(expiresAt, secret));
}

/**
 * True when the request carries a valid, unexpired admin session cookie.
 *
 * Only the cookie is consulted. The query parameter is no longer read at all,
 * so an old bookmark carrying `?secret=` grants nothing — which also means the
 * secret in any historical log entry no longer opens anything by itself.
 */
export function isAuthorized(req: NextRequest): boolean {
  const config = adminConfig();
  if (!config) return false;
  return tokenIsValid(req.cookies.get(COOKIE_NAME)?.value, config.secret);
}

/** Verify a submitted secret in constant time. */
export function secretMatches(submitted: string, secret: string): boolean {
  return safeEqual(submitted, secret);
}

export const ADMIN_COOKIE = COOKIE_NAME;

/**
 * Cookie attributes. `secure` is dropped outside production so the login
 * works over plain http on localhost; everywhere else the cookie is
 * HttpOnly (no script can read it), Secure (TLS only), SameSite=Strict
 * (never sent on a cross-site navigation) and scoped to the whole origin.
 */
export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge,
  };
}

/**
 * Cache directives for every admin response, authenticated or not.
 *
 * Route handlers marked `force-dynamic` are not prerendered, but that governs
 * Next's own build-time cache — it does not emit a Cache-Control header, so
 * without this the response carries no directive at all and a browser or any
 * intermediary is free to apply heuristic freshness to it. For a body that is
 * visitor analytics, and for a 401/200 pair that flips on a cookie, that is
 * the wrong default.
 *
 * `private` keeps it out of shared caches, `no-store` out of disk, and
 * `must-revalidate` stops a stale copy being served after logout. `Vary:
 * Cookie` is included because the response genuinely differs by cookie, so a
 * cache that ignores the above still cannot serve one user's answer to
 * another.
 */
export const ADMIN_CACHE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  Vary: "Cookie",
};
