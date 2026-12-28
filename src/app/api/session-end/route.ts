import { NextResponse, type NextRequest } from "next/server";
import { sessionEndSchema } from "@/lib/validators";
import { endSession } from "@/lib/analytics-service";
import { guard, isFailure, invalidInput, logFailure } from "@/lib/apiGuard";

// Finalizes a session. Sent via navigator.sendBeacon on tab hidden/unload.
// `is_bounce` is computed in the DB layer based on page count + duration.
//
// A session ends more than once in practice — every tab-hide fires this, and
// a reader switching away and back repeatedly is normal — so the limit allows
// for that while still bounding a caller that mints identifiers in a loop.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const g = await guard(req, { name: "session-end", limit: 30, windowMs: 60_000 });
  if (isFailure(g)) return g.response;

  const parsed = sessionEndSchema.safeParse(g.body);
  if (!parsed.success) return invalidInput();

  try {
    await endSession(parsed.data.sessionId, parsed.data.durationSeconds);
    return NextResponse.json({ success: true });
  } catch (err) {
    logFailure("/api/session-end", err);
    return NextResponse.json({ success: false, error: "analytics_unavailable" });
  }
}
