import { createHmac, randomBytes } from "crypto";

// ─── Data minimisation helpers for the analytics layer ──────────────
//
// These exist so the analytics system can answer "how many distinct people
// visited today" without retaining anything that identifies them later.
//
// IMPORTANT WORDING: the visitor key produced here is PSEUDONYMOUS, not
// anonymous. Anyone holding the salt can recompute the key for a candidate IP
// and confirm whether that IP visited on a given day. What the daily rotation
// removes is *linkability across days* — the same IP produces a different key
// tomorrow, so no long-lived visitor profile can be assembled from the stored
// data. Do not describe the output as anonymised.

const SALT_ENV = "ANALYTICS_IP_SALT";

let fallbackSalt: string | null = null;
let warnedAboutSalt = false;

/**
 * Resolve the HMAC salt. A configured salt is required for the daily visitor
 * key to be stable across serverless instances.
 *
 * If it is missing we fail *safe*, not open: rather than hashing with a known
 * or empty key — which would be trivially reversible, since the entire IPv4
 * space can be enumerated in seconds — we generate a random per-process salt.
 * Deduplication then degrades to per-instance (the same visitor may be counted
 * more than once), which is a correctness cost, not a privacy one.
 */
function getSalt(): string {
  const configured = process.env[SALT_ENV];
  if (configured && configured.length > 0) return configured;

  if (!fallbackSalt) {
    fallbackSalt = randomBytes(32).toString("hex");
    if (!warnedAboutSalt) {
      warnedAboutSalt = true;
      console.warn(
        `[privacy] ${SALT_ENV} is not set. Using a per-process random salt; ` +
          "visitor de-duplication will be approximate across serverless instances."
      );
    }
  }
  return fallbackSalt;
}

/** UTC calendar day, YYYY-MM-DD. The rotation period for the visitor key. */
export function utcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Derive the stored visitor key from a client IP.
 *
 * HMAC-SHA256(salt, `${ip}|${utcDay}`), truncated to 32 hex characters.
 * The day component means the key is only comparable within one UTC day,
 * which is exactly the window the visitor de-duplication query already used.
 *
 * Returns null for an IP we would not have stored anyway.
 */
export function visitorKey(ip: string, now: Date = new Date()): string | null {
  if (!ip) return null;
  return createHmac("sha256", getSalt())
    .update(`${ip}|${utcDay(now)}`)
    .digest("hex")
    .slice(0, 32);
}

/** True when a configured salt is present (used by the privacy page copy). */
export function hasConfiguredSalt(): boolean {
  const configured = process.env[SALT_ENV];
  return Boolean(configured && configured.length > 0);
}

// ─── URL hygiene ────────────────────────────────────────────────────
//
// Query strings and fragments are where personal data hides: reset tokens,
// email addresses in `?email=`, session identifiers pasted into chat, UTM
// payloads carrying a campaign recipient. None of it is needed to know which
// page was read, so none of it is kept.

const MAX_PATH = 500;
const MAX_REFERRER = 500;

/**
 * Reduce a path to its bare pathname. Strips `?query` and `#fragment`,
 * collapses an empty result to "/", and truncates.
 */
export function sanitizePath(raw: string): string {
  if (!raw) return "/";
  let out = raw.split("#")[0].split("?")[0].trim();
  if (!out.startsWith("/")) out = `/${out}`;
  if (out.length > 1 && out.endsWith("/")) out = out.slice(0, -1);
  return out.slice(0, MAX_PATH) || "/";
}

/**
 * Reduce a referrer to `origin + pathname`. The origin is the part with
 * attribution value ("they came from Hacker News"); the query string is the
 * part with disclosure risk, so it is discarded rather than truncated.
 *
 * Returns null for anything that is not an absolute http(s) URL.
 */
export function sanitizeReferrer(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  // A bare origin keeps no path at all, so "https://example.com/" and
  // "https://example.com" record identically rather than as two referrers.
  let pathname = url.pathname === "/" ? "" : url.pathname;
  if (pathname.endsWith("/")) pathname = pathname.slice(0, -1);
  return `${url.origin}${pathname}`.slice(0, MAX_REFERRER);
}
