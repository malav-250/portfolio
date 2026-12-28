import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  ADMIN_CACHE_HEADERS,
  ADMIN_COOKIE,
  adminConfig,
  cookieOptions,
  issueToken,
  secretMatches,
} from "@/lib/adminAuth";
import { rateLimit } from "@/lib/rateLimit";
import { getClientIp } from "@/lib/getClientIp";
import { MAX_BODY_BYTES } from "@/lib/apiGuard";

// POST — exchange the admin secret for a session cookie.
// DELETE — clear it.
//
// The secret travels in the request body, never in the URL, so it does not
// reach the access log, the browser history, or a Referer header.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z.object({ secret: z.string().min(1).max(512) });

// Deliberately tight. A human types this a handful of times a day at most, so
// five attempts per quarter-hour costs the operator nothing and turns an
// online guessing attack into something that would take longer than the
// secret's useful life. See the note in apiGuard about what this limit is
// worth without a shared backend.
const ATTEMPT_LIMIT = 5;
const ATTEMPT_WINDOW_MS = 15 * 60_000;

export async function POST(req: NextRequest) {
  const config = adminConfig();
  if (!config) {
    // Unconfigured means closed, and says so plainly rather than pretending
    // the credential was wrong.
    return NextResponse.json(
      { success: false, error: "admin_not_configured" },
      { status: 503, headers: ADMIN_CACHE_HEADERS }
    );
  }

  const ip = getClientIp(req);
  const rl = await rateLimit(`admin-login:${ip}`, ATTEMPT_LIMIT, ATTEMPT_WINDOW_MS);
  if (!rl.ok) {
    return NextResponse.json(
      { success: false, error: "rate_limited" },
      {
        status: 429,
        headers: {
          ...ADMIN_CACHE_HEADERS,
          "Retry-After": String(ATTEMPT_WINDOW_MS / 1000),
        },
      }
    );
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return unauthorized();
  }
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { success: false, error: "payload_too_large" },
      { status: 413, headers: ADMIN_CACHE_HEADERS }
    );
  }

  let body: unknown = {};
  try {
    body = JSON.parse(text);
  } catch {
    return unauthorized();
  }

  const parsed = loginSchema.safeParse(body);
  // A malformed body and a wrong secret get the same answer, so the shape of
  // the response says nothing about which part was wrong.
  if (!parsed.success) return unauthorized();
  if (!secretMatches(parsed.data.secret, config.secret)) return unauthorized();

  const { value, maxAge } = issueToken(config.secret);
  const res = NextResponse.json({ success: true }, { headers: ADMIN_CACHE_HEADERS });
  res.cookies.set(ADMIN_COOKIE, value, cookieOptions(maxAge));
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true }, { headers: ADMIN_CACHE_HEADERS });
  res.cookies.set(ADMIN_COOKIE, "", cookieOptions(0));
  return res;
}

function unauthorized() {
  // Nothing is logged here. A failed login's body is the one piece of request
  // data most likely to be a real credential, mistyped or otherwise.
  return NextResponse.json(
    { success: false, error: "unauthorized" },
    { status: 401, headers: ADMIN_CACHE_HEADERS }
  );
}
