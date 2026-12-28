import { NextResponse, type NextRequest } from "next/server";
import { guard, isFailure, logFailure } from "@/lib/apiGuard";
import { resolveGeo } from "@/lib/geo";
import { upsertVisitorByKey, createSession } from "@/lib/analytics-service";
import { visitorKey } from "@/lib/privacy";

// Initializes a session. Called on first page load.
//
// Steps:
//   1. Resolve client IP from forwarding headers — used for rate limiting and
//      to derive the daily visitor key, never stored
//   2. Rate-limit (10 req/min per IP)
//   3. Resolve coarse location under the configured policy (src/lib/geo.ts)
//   4. Upsert the visitor by daily key (deduped per day)
//   5. Create session row
//   6. Return { sessionId } for the client to persist
//
// The visitor id is no longer returned. The client never needed it, and
// handing a durable identifier to the browser is the kind of thing that turns
// a page-view counter into a tracking system.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const g = await guard(req, { name: "track", limit: 10, windowMs: 60_000 });
  if (isFailure(g)) return g.response;

  try {
    const key = visitorKey(g.ip);
    if (!key) return unavailable();

    const geo = await resolveGeo(req, g.ip);
    const visitorId = await upsertVisitorByKey(
      key,
      geo.city ?? null,
      geo.region ?? null,
      geo.country ?? null,
      geo.org ?? null
    );
    const sessionId = await createSession(visitorId);

    return NextResponse.json({ success: true, sessionId });
  } catch (err) {
    logFailure("/api/track", err);
    return unavailable();
  }
}

/**
 * Analytics is not part of the product. When the database is unreachable —
 * locally, where DATABASE_URL is usually unset, or during a provider outage —
 * the visitor should see nothing at all.
 *
 * A 500 here produced a red entry in every visitor's console on every failed
 * page load. 200 with `success: false` says the same thing to the caller (the
 * client already branches on `success`) without presenting a working page as
 * broken. The failure is still recorded server-side by logFailure above; it is
 * not swallowed, only kept off the visitor's screen.
 */
function unavailable() {
  return NextResponse.json({ success: false, error: "analytics_unavailable" });
}
