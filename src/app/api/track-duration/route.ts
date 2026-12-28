import { NextResponse, type NextRequest } from "next/server";
import { trackDurationSchema } from "@/lib/validators";
import { updatePageDuration } from "@/lib/analytics-service";
import { guard, isFailure, invalidInput, logFailure } from "@/lib/apiGuard";
import { sanitizePath } from "@/lib/privacy";

// Updates time spent + max scroll depth for a page view.
// Called via navigator.sendBeacon on visibilitychange/beforeunload.
//
// Beacon payloads arrive with content-type text/plain or application/json
// depending on the Blob the client used, so the guard reads raw text and
// parses it rather than relying on req.json().
//
// This fires on every route change and every tab-hide, so it is the busiest
// of the write routes and gets the same allowance as page-view.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const g = await guard(req, { name: "track-duration", limit: 60, windowMs: 60_000 });
  if (isFailure(g)) return g.response;

  const parsed = trackDurationSchema.safeParse(g.body);
  if (!parsed.success) return invalidInput();

  try {
    await updatePageDuration(
      parsed.data.sessionId,
      sanitizePath(parsed.data.path),
      parsed.data.timeSpentSeconds,
      parsed.data.maxScrollPct
    );
    return NextResponse.json({ success: true });
  } catch (err) {
    logFailure("/api/track-duration", err);
    return NextResponse.json({ success: false, error: "analytics_unavailable" });
  }
}
