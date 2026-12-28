import { NextResponse, type NextRequest } from "next/server";
import { pageViewSchema } from "@/lib/validators";
import { upsertPageView } from "@/lib/analytics-service";
import { guard, isFailure, invalidInput, logFailure } from "@/lib/apiGuard";
import { sanitizePath, sanitizeReferrer } from "@/lib/privacy";

// Records (or dedupes) a page view for a session.
//
// The limit is higher than /api/track because one session legitimately
// produces many of these: a reader moving through the case studies and blog
// in one sitting can cross a dozen routes in a minute.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const g = await guard(req, { name: "page-view", limit: 60, windowMs: 60_000 });
  if (isFailure(g)) return g.response;

  const parsed = pageViewSchema.safeParse(g.body);
  if (!parsed.success) return invalidInput();

  try {
    // Strip query strings and fragments from both. The path identifies which
    // page was read; anything after `?` is a disclosure risk with no
    // analytical value here.
    const id = await upsertPageView(
      parsed.data.sessionId,
      sanitizePath(parsed.data.path),
      sanitizeReferrer(parsed.data.referrer)
    );

    return NextResponse.json({ success: true, pageViewId: id });
  } catch (err) {
    logFailure("/api/page-view", err);
    return NextResponse.json({ success: false, error: "analytics_unavailable" });
  }
}
