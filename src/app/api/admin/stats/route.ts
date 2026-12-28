import { NextResponse, type NextRequest } from "next/server";
import {
  getRecentSessions,
  getResumeClickStats,
  getTopPages,
  getTotals,
  getUniqueVisitorsByDay,
} from "@/lib/analytics-service";
import { ADMIN_CACHE_HEADERS, adminConfig, isAuthorized } from "@/lib/adminAuth";
import { logFailure } from "@/lib/apiGuard";
import { rateLimit } from "@/lib/rateLimit";
import { getClientIp } from "@/lib/getClientIp";

// Aggregated stats for the admin dashboard.
//
// Auth: the signed `admin_session` cookie only — see src/lib/adminAuth.ts.
// The `?secret=` query parameter this route used to accept is gone; an old
// bookmark carrying one now receives a 401 like any other unauthenticated
// request.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!adminConfig()) {
    return NextResponse.json(
      { success: false, error: "admin_not_configured" },
      { status: 503, headers: ADMIN_CACHE_HEADERS }
    );
  }

  // Throttled even though it is authenticated: an unauthenticated caller can
  // still reach the handler, and the cost of answering 401 should not be free.
  const rl = await rateLimit(`admin-stats:${getClientIp(req)}`, 60, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { success: false, error: "rate_limited" },
      { status: 429, headers: { ...ADMIN_CACHE_HEADERS, "Retry-After": "60" } }
    );
  }

  if (!isAuthorized(req)) {
    return NextResponse.json(
      { success: false, error: "unauthorized" },
      { status: 401, headers: ADMIN_CACHE_HEADERS }
    );
  }

  try {
    // Parallelize independent queries to minimize total latency.
    const [
      recentSessions,
      topPages,
      resumeClicks,
      uniqueVisitorsByDay,
      totals,
    ] = await Promise.all([
      getRecentSessions(50),
      getTopPages(10),
      getResumeClickStats(),
      getUniqueVisitorsByDay(14),
      getTotals(),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: {
          recentSessions,
          topPages,
          resumeClicks,
          uniqueVisitorsByDay,
          totalVisitors: totals.totalVisitors,
          totalSessions: totals.totalSessions,
        },
      },
      { headers: ADMIN_CACHE_HEADERS }
    );
  } catch (err) {
    // Name and message only. The previous version logged the full stack, which
    // for a pg error can include the failing statement and its parameters.
    logFailure("/api/admin/stats", err);
    return NextResponse.json(
      { success: false, error: "internal_error" },
      { status: 500, headers: ADMIN_CACHE_HEADERS }
    );
  }
}
