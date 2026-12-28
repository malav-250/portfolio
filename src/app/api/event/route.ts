import { NextResponse, type NextRequest } from "next/server";
import { eventSchema } from "@/lib/validators";
import { recordEvent } from "@/lib/analytics-service";
import {
  guard,
  isFailure,
  invalidInput,
  logFailure,
  MAX_METADATA_BYTES,
} from "@/lib/apiGuard";

// Records a discrete user action (resume_click, project_click, contact_click).
// `eventType` is allowlisted via Zod enum — anything else is rejected.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const g = await guard(req, { name: "event", limit: 30, windowMs: 60_000 });
  if (isFailure(g)) return g.response;

  const parsed = eventSchema.safeParse(g.body);
  if (!parsed.success) return invalidInput();

  // `metadata` is an open-ended object written straight into a JSONB column.
  // The route-level cap the original comment asked for lives here: the whole
  // body is already bounded, but this keeps one event from spending the entire
  // budget on a single blob and growing the column without limit.
  const metadata = parsed.data.metadata ?? null;
  if (metadata && Buffer.byteLength(JSON.stringify(metadata), "utf8") > MAX_METADATA_BYTES) {
    return invalidInput();
  }

  try {
    await recordEvent(parsed.data.sessionId, parsed.data.eventType, metadata);
    return NextResponse.json({ success: true });
  } catch (err) {
    logFailure("/api/event", err);
    return NextResponse.json({ success: false, error: "analytics_unavailable" });
  }
}
