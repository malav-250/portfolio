import { NextResponse, type NextRequest } from "next/server";
import { rateLimit } from "./rateLimit";
import { getClientIp } from "./getClientIp";

// ─── Shared guard for the write routes ──────────────────────────────
//
// Each analytics route accepts an unauthenticated POST from any visitor, so
// each needs the same three things before it touches the database: a bounded
// body, a request budget, and a response that says what happened without
// echoing anything the caller sent.
//
// ⚠ ON THE STRENGTH OF THESE LIMITS
//
// The limiter is only as good as its backend. With UPSTASH_REDIS_REST_URL and
// UPSTASH_REDIS_REST_TOKEN set, the counter is shared and the limit means what
// it says. Without them it is a Map inside one serverless instance: Vercel can
// run many instances concurrently, each with its own empty Map, so the
// effective ceiling is (limit × live instances) and a distributed caller is
// barely slowed. The in-memory path raises the cost of casual abuse. It is not
// a control you should describe as enforcing a global rate.

/** Largest body any analytics route will read, in bytes. */
export const MAX_BODY_BYTES = 4 * 1024;

/** Largest serialized `metadata` object accepted on an event. */
export const MAX_METADATA_BYTES = 1024;

export interface GuardFailure {
  response: NextResponse;
}

export interface GuardSuccess {
  body: unknown;
  ip: string;
}

export type GuardResult = GuardFailure | GuardSuccess;

export function isFailure(r: GuardResult): r is GuardFailure {
  return (r as GuardFailure).response !== undefined;
}

function tooLarge(): NextResponse {
  return NextResponse.json(
    { success: false, error: "payload_too_large" },
    { status: 413 }
  );
}

function limited(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { success: false, error: "rate_limited" },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}

/**
 * Apply the body cap and the per-IP budget, then parse JSON.
 *
 * Beacon payloads arrive as text/plain or application/json depending on the
 * Blob the client built, so the body is read as text and parsed by hand
 * rather than via `req.json()`.
 *
 * Malformed JSON is not an error here — it yields `{}`, which then fails the
 * route's Zod schema and produces a 400. That keeps parser behaviour out of
 * the error surface.
 */
export async function guard(
  req: NextRequest,
  opts: { name: string; limit: number; windowMs: number }
): Promise<GuardResult> {
  const ip = getClientIp(req);

  // Reject on the declared length before reading anything, when the client
  // declares one. sendBeacon always does; a hostile caller may not, which is
  // why the read below is also bounded.
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return { response: tooLarge() };
  }

  const windowSeconds = Math.ceil(opts.windowMs / 1000);
  const rl = await rateLimit(`${opts.name}:${ip}`, opts.limit, opts.windowMs);
  if (!rl.ok) return { response: limited(windowSeconds) };

  let text: string;
  try {
    text = await req.text();
  } catch {
    return { response: tooLarge() };
  }

  // Undeclared or mis-declared length: enforce the cap on what actually arrived.
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    return { response: tooLarge() };
  }

  let body: unknown = {};
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = {};
    }
  }

  return { body, ip };
}

/** Uniform 400 for anything that fails schema validation. Leaks no detail. */
export function invalidInput(): NextResponse {
  return NextResponse.json(
    { success: false, error: "invalid_input" },
    { status: 400 }
  );
}

/**
 * Log a route failure without the request body.
 *
 * Analytics payloads carry a session identifier and a path; neither belongs in
 * a log line that a later reader might treat as debugging material. Only the
 * error itself is recorded.
 */
export function logFailure(route: string, err: unknown): void {
  console.error(
    `[${route}]`,
    err instanceof Error ? `${err.name}: ${err.message}` : "non-error thrown"
  );
}
