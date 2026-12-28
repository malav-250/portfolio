// Domain types for visitor analytics. These mirror the Postgres schema
// but expose ISO timestamp strings (the pg client returns Date objects;
// the API layer serializes them to ISO 8601).

export interface Visitor {
  id: string;
  // Daily-rotating HMAC of the client IP. Pseudonymous, not anonymous —
  // see src/lib/privacy.ts. `ip` is retained only on rows written before
  // the privacy migration and is never populated by new writes.
  visitor_key: string | null;
  ip: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  org: string | null;
  created_at: string;
}

export interface Session {
  id: string;
  visitor_id: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  is_bounce: boolean;
}

export interface PageView {
  id: string;
  session_id: string;
  path: string;
  referrer: string | null;
  time_spent_seconds: number | null;
  max_scroll_pct: number | null;
  viewed_at: string;
}

export interface Event {
  id: string;
  session_id: string;
  event_type: string;
  metadata: Record<string, unknown> | null;
  occurred_at: string;
}

// Coarse location result. Produced either from Vercel's edge headers
// (default) or from IPinfo when explicitly enabled — see src/lib/geo.ts.
// `org` is only ever non-null under the IPinfo source.
export interface IpEnrichment {
  ip?: string;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  org?: string | null;
}

// Admin dashboard payload shapes
export interface SessionRow {
  session_id: string;
  // First 8 characters of the daily visitor key — enough to tell two
  // concurrent sessions apart in the table, not enough to identify anyone.
  visitor_ref: string | null;
  org: string | null;
  country: string | null;
  city: string | null;
  duration_seconds: number | null;
  is_bounce: boolean;
  page_count: number;
  started_at: string;
}

export interface TopPage {
  path: string;
  views: number;
  avg_time_spent: number | null;
}

export interface ResumeClickStats {
  last7Days: number;
  last30Days: number;
}

export interface UniqueVisitorsByDay {
  date: string;
  count: number;
}

export interface AdminStats {
  recentSessions: SessionRow[];
  topPages: TopPage[];
  resumeClicks: ResumeClickStats;
  uniqueVisitorsByDay: UniqueVisitorsByDay[];
  totalVisitors: number;
  totalSessions: number;
}

// API response envelopes
export interface ApiSuccess<T = Record<string, unknown>> {
  success: true;
  data?: T;
  [key: string]: unknown;
}

export interface ApiError {
  success: false;
  error: string;
}

export type ApiResponse<T = Record<string, unknown>> = ApiSuccess<T> | ApiError;
