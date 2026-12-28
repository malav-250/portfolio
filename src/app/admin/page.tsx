"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminStats } from "@/types/analytics";

// Minimal admin dashboard.
//
// Auth: the secret is typed into the form below and POSTed to
// /api/admin/session, which returns an HttpOnly cookie. The secret is never
// placed in the URL and never stored in localStorage — the browser holds only
// a cookie this page cannot read, which is the point.

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [data, setData] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/stats", { cache: "no-store" });
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || `HTTP ${res.status}`);
      setData(json.data as AdminStats);
      setAuthed(true);
    } catch (err) {
      setAuthed(false);
      setError(err instanceof Error ? err.message : "Failed to load");
    }
  }, []);

  // An existing cookie means no login is needed; a 401 shows the form.
  useEffect(() => {
    void load();
  }, [load]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(
          res.status === 429
            ? "Too many attempts. Wait 15 minutes."
            : res.status === 503
              ? "ADMIN_SECRET is not configured on this deployment."
              : "Incorrect secret."
        );
      }
      // Drop it from component state as soon as it has been exchanged.
      setSecret("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setSubmitting(false);
    }
  };

  const signOut = async () => {
    await fetch("/api/admin/session", { method: "DELETE" });
    setData(null);
    setAuthed(false);
  };

  if (authed === null) {
    return (
      <main className="min-h-screen bg-background text-text-primary p-8 max-w-6xl mx-auto">
        <p className="text-text-secondary">Loading…</p>
      </main>
    );
  }

  if (!authed) {
    return (
      <main className="min-h-screen bg-background text-text-primary p-8 max-w-sm mx-auto">
        <h1 className="text-2xl font-bold mb-2">Admin Dashboard</h1>
        <p className="text-text-secondary text-sm mb-6">
          Sign in to view visitor analytics.
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <label htmlFor="admin-secret" className="sr-only">
            Admin secret
          </label>
          <input
            id="admin-secret"
            type="password"
            name="admin-secret"
            autoComplete="current-password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="Admin secret"
            className="w-full px-3 py-2 rounded-lg bg-surface-light border border-border text-sm focus:outline-none focus:border-accent/60"
          />
          <button
            type="submit"
            disabled={submitting || secret.length === 0}
            className="w-full px-3 py-2 rounded-lg border border-border text-sm hover:border-accent/50 hover:text-accent transition disabled:opacity-40 disabled:hover:border-border disabled:hover:text-text-primary"
          >
            {submitting ? "Signing in…" : "Sign in"}
          </button>
          {error && <p className="text-red-400 text-sm">{error}</p>}
        </form>
      </main>
    );
  }

  if (!data) return null;

  return (
    <main className="min-h-screen bg-background text-text-primary p-6 sm:p-10 max-w-6xl mx-auto">
      <header className="mb-10 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Visitor Analytics</h1>
          <p className="text-text-muted text-sm mt-1">
            Internal dashboard — refreshed on load.
          </p>
        </div>
        <button
          onClick={signOut}
          className="text-xs px-3 py-1.5 rounded border border-border hover:border-accent/50 hover:text-accent transition shrink-0"
        >
          Sign out
        </button>
      </header>

      {/* Top-level KPIs */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        <Stat label="Total Visitors" value={data.totalVisitors} />
        <Stat label="Total Sessions" value={data.totalSessions} />
        <Stat label="Resume clicks (7d)" value={data.resumeClicks.last7Days} />
        <Stat label="Resume clicks (30d)" value={data.resumeClicks.last30Days} />
      </section>

      {/* Unique visitors by day */}
      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3">Unique visitors — last 14 days</h2>
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="grid grid-cols-[1fr_auto] gap-4 px-4 py-2 bg-surface-light text-xs uppercase tracking-wider text-text-muted">
            <span>Date</span>
            <span>Count</span>
          </div>
          {data.uniqueVisitorsByDay.length === 0 ? (
            <p className="px-4 py-3 text-sm text-text-muted">No data yet.</p>
          ) : (
            data.uniqueVisitorsByDay.map((row) => (
              <div
                key={row.date}
                className="grid grid-cols-[1fr_auto] gap-4 px-4 py-2 border-t border-border text-sm"
              >
                <span className="text-text-secondary">{row.date}</span>
                <span className="font-mono">{row.count}</span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Top pages */}
      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3">Top pages</h2>
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="grid grid-cols-[1fr_80px_120px] gap-4 px-4 py-2 bg-surface-light text-xs uppercase tracking-wider text-text-muted">
            <span>Path</span>
            <span className="text-right">Views</span>
            <span className="text-right">Avg time (s)</span>
          </div>
          {data.topPages.length === 0 ? (
            <p className="px-4 py-3 text-sm text-text-muted">No data yet.</p>
          ) : (
            data.topPages.map((row) => (
              <div
                key={row.path}
                className="grid grid-cols-[1fr_80px_120px] gap-4 px-4 py-2 border-t border-border text-sm"
              >
                <span className="font-mono text-xs text-text-secondary truncate">{row.path}</span>
                <span className="text-right">{row.views}</span>
                <span className="text-right text-text-muted">
                  {row.avg_time_spent ?? "—"}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Recent sessions */}
      <section>
        <h2 className="text-lg font-semibold mb-3">Recent sessions</h2>
        <div className="rounded-lg border border-border overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-light text-xs uppercase tracking-wider text-text-muted">
              <tr>
                <th className="text-left px-4 py-2">Started</th>
                <th className="text-left px-4 py-2">Org</th>
                <th className="text-left px-4 py-2">Location</th>
                <th className="text-left px-4 py-2">Visitor</th>
                <th className="text-right px-4 py-2">Pages</th>
                <th className="text-right px-4 py-2">Duration</th>
                <th className="text-right px-4 py-2">Bounce</th>
              </tr>
            </thead>
            <tbody>
              {data.recentSessions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-3 text-text-muted">
                    No sessions yet.
                  </td>
                </tr>
              ) : (
                data.recentSessions.map((s) => (
                  <tr key={s.session_id} className="border-t border-border">
                    <td className="px-4 py-2 text-xs text-text-secondary whitespace-nowrap">
                      {formatDate(s.started_at)}
                    </td>
                    <td className="px-4 py-2 truncate max-w-[200px]">
                      {s.org ?? <span className="text-text-muted">—</span>}
                    </td>
                    <td className="px-4 py-2 text-text-secondary whitespace-nowrap">
                      {[s.city, s.country].filter(Boolean).join(", ") || "—"}
                    </td>
                    {/* Short prefix of the daily visitor key. Enough to tell
                        two sessions apart in this table, and it means nothing
                        tomorrow — the key rotates every UTC day. */}
                    <td className="px-4 py-2 font-mono text-xs text-text-muted">
                      {s.visitor_ref ?? "—"}
                    </td>
                    <td className="px-4 py-2 text-right">{s.page_count}</td>
                    <td className="px-4 py-2 text-right text-text-secondary">
                      {s.duration_seconds != null ? `${s.duration_seconds}s` : "—"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {s.is_bounce ? (
                        <span className="text-amber-400 text-xs">bounce</span>
                      ) : (
                        <span className="text-emerald-400 text-xs">engaged</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border p-4 bg-surface-light/40">
      <p className="text-[11px] uppercase tracking-wider text-text-muted">
        {label}
      </p>
      <p className="text-2xl font-bold mt-1 font-mono">{value}</p>
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return (
      d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
      " " +
      d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    );
  } catch {
    return iso;
  }
}
