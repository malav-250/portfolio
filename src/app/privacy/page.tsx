import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import CursorGlow from "@/components/CursorGlow";
import Footer from "@/components/Footer";
import { personalInfo } from "@/data/portfolio";
import { geoSource } from "@/lib/geo";
import { DEFAULT_RETENTION_DAYS, retentionDays } from "@/lib/analytics-service";

export const metadata: Metadata = {
  title: "Privacy | Malav Gajera",
  description:
    "What this site records when you read it, why, how long it is kept, and who else sees it.",
  openGraph: {
    title: "Privacy | Malav Gajera",
    description:
      "What this site records when you read it, why, how long it is kept, and who else sees it.",
    type: "website",
    url: "https://malavgajera.is-a.dev/privacy",
    images: [{ url: "/og/portfolio.png", width: 1200, height: 630 }],
  },
  alternates: { canonical: "https://malavgajera.is-a.dev/privacy" },
};

// This page is rendered from the same configuration the analytics code reads,
// so the two cannot drift apart silently. Note the consequence: changing
// ANALYTICS_GEO_SOURCE or ANALYTICS_RETENTION_DAYS needs a redeploy for the
// wording here to follow.
export default function PrivacyPage() {
  const source = geoSource();
  const days = retentionDays();

  return (
    <>
      <CursorGlow />
      <main className="min-h-screen bg-background text-text-primary">
        {/* Sticky back nav */}
        <div className="sticky top-0 z-40 glass border-b border-border">
          <div className="max-w-4xl mx-auto px-6 h-14 flex items-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-accent transition-colors"
            >
              <ArrowLeft size={16} />
              Home
            </Link>
          </div>
        </div>

        {/* Header */}
        <section className="pt-20 pb-12 px-6">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-sm font-medium text-accent mb-3 tracking-wider uppercase">
              Privacy
            </h2>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.1] mb-5">
              What this site records.
            </h1>
            <p className="text-text-secondary text-lg max-w-2xl leading-relaxed">
              This is a personal portfolio with a small analytics layer I wrote
              myself. It exists so I can tell whether anyone reads the case
              studies. Here is exactly what it stores, how long it keeps it, and
              what it does not do.
            </p>
          </div>
        </section>

        <section className="px-6 pb-24">
          <div className="max-w-3xl mx-auto space-y-12">
            <Block title="The short version">
              <p>
                No advertising, no third-party analytics product, no tracking
                across other websites, no profile that follows you between
                visits. No cookies are set for analytics. Your IP address is
                never written to this site&apos;s database — though the company
                that hosts the site necessarily sees it to deliver the page,
                which is covered below.
              </p>
            </Block>

            <Block title="What is recorded">
              <ul className="space-y-3 list-none pl-0">
                <Item label="A daily visitor key">
                  Not your IP address. The server computes a keyed hash of it
                  combined with today&apos;s date, keeps the hash, and discards
                  the address. Tomorrow the same IP produces a different key, so
                  there is nothing to join two days of reading together.{" "}
                  <strong className="text-text-primary">
                    This is pseudonymous, not anonymous
                  </strong>{" "}
                  — someone holding the secret key could test whether a
                  particular address visited on a particular day. What it rules
                  out is building a history.
                </Item>
                <Item label="Which pages you opened">
                  The path only. Anything after a <code>?</code> or{" "}
                  <code>#</code> is stripped before the path is stored.
                </Item>
                <Item label="How long you stayed, and how far you scrolled">
                  Per page, in seconds and whole percent.
                </Item>
                <Item label="Where you arrived from">
                  The referring site and page — <code>example.com/article</code>{" "}
                  — with its query string and fragment removed.
                </Item>
                <Item label="Three kinds of click">
                  Opening the résumé, opening a project, using a contact link.
                  Nothing else is instrumented.
                </Item>
                <Item label={locationLabel(source)}>{locationCopy(source)}</Item>
              </ul>
            </Block>

            <Block title="What is not recorded">
              <p>
                Your IP address. Your browser or device fingerprint — the
                user-agent string is never read or stored. Your name, your email
                address, anything you type. There is no form on this site that
                submits data; the contact links open your own mail client or
                another site, and I only learn you used one, not what you then
                did.
              </p>
            </Block>

            <Block title="Cookies and browser storage">
              <p>
                No cookies are used for analytics. A session identifier is held
                in <code>sessionStorage</code>, which your browser discards when
                you close the tab — it is what links your page views within a
                single visit, and it does not survive one.
              </p>
              <p>
                One cookie exists on this domain: <code>admin_session</code>. It
                is set only after I sign in to my own dashboard at{" "}
                <code>/admin</code>, and it is never set for anyone else.
              </p>
            </Block>

            <Block title="Who else sees it">
              <p>
                The data sits in a PostgreSQL database I control and is read
                only by me. It is not sold, shared, or sent to an analytics
                provider.
              </p>
              <p>{thirdPartyCopy(source)}</p>
              <p>
                Two things are outside that boundary and worth naming. The site
                is hosted on <strong className="text-text-primary">Vercel</strong>,
                whose edge network necessarily sees your request and keeps its
                own access logs under its own policy. Fonts are loaded from{" "}
                <strong className="text-text-primary">Google Fonts</strong>,
                which means your browser makes a request to Google when the page
                loads.
              </p>
            </Block>

            <Block title="How long it is kept">
              <p>
                The retention target is{" "}
                <strong className="text-text-primary">{days} days</strong>
                {daysNote(days)}: rows older than that are deleted. Deleting a
                visitor removes everything derived from it — the sessions, the
                page views, the clicks — because the database cascades the
                delete.
              </p>
              <p className="text-text-muted text-sm">
                Two honest qualifications. The first is that this window is
                enforced by my running a prune operation against the database,
                not by a background job that ticks on its own — so it is a
                policy I keep, not a timer you can rely on. The second is that
                this is a change. The analytics system previously stored a raw
                IP address against every visitor, and stopped doing so in the
                same release that put this page up. Rows collected before that
                release still hold one until I remove them, which is a separate
                and irreversible step I have not yet taken.
              </p>
            </Block>

            <Block title="If analytics fails">
              <p>
                Nothing happens to you. The tracking calls are
                fire-and-forget, every one of them is wrapped so a failure is
                discarded, and the site renders identically whether the
                analytics database is reachable or not.
              </p>
            </Block>

            <Block title="Asking me to remove something">
              <p>
                Because nothing stored identifies you, I generally cannot find
                &quot;your&quot; rows on request — there is no address to search
                for, and the key rotates daily. If you would rather not be
                counted at all, a content blocker or a browser that blocks
                scripts will stop the calls, and the site works fine without
                them. If you want to ask me anything about this, write to{" "}
                <a
                  href={`mailto:${personalInfo.email}`}
                  className="text-accent hover:underline"
                >
                  {personalInfo.email}
                </a>
                .
              </p>
            </Block>

            <Block title="Scope">
              <p className="text-text-muted text-sm">
                This page describes what the software on this site actually
                does, written against its source. It is a factual description,
                not a legal document, and I am not claiming certification or
                compliance with any particular regime. The analytics code is
                part of this site&apos;s repository and can be read directly.
              </p>
            </Block>
          </div>
        </section>

        <Footer />
      </main>
    </>
  );
}

// ─── Copy that follows the configuration ────────────────────────────

function locationLabel(source: ReturnType<typeof geoSource>): string {
  return source === "off" ? "No location" : "A coarse location";
}

function locationCopy(source: ReturnType<typeof geoSource>) {
  if (source === "off") {
    return <>Location is not derived or stored at all.</>;
  }
  if (source === "ipinfo") {
    return (
      <>
        City, region, country, and the name of the network your connection
        belongs to — which, from an office, is usually your employer. This is
        resolved by sending your IP address to{" "}
        <a
          href="https://ipinfo.io/privacy-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent hover:underline"
        >
          IPinfo
        </a>
        , a third party, under their policy.
      </>
    );
  }
  return (
    <>
      City, region and country, read from the headers Vercel already attaches
      to the request at its edge. No lookup is performed and your address is not
      sent anywhere to obtain it. The name of your network or employer is not
      collected.
    </>
  );
}

function thirdPartyCopy(source: ReturnType<typeof geoSource>) {
  if (source === "ipinfo") {
    return (
      <>
        One exception: your IP address is sent to IPinfo to resolve the location
        described above. That is a transfer of your address to a third party,
        and it is the only one the analytics code makes.
      </>
    );
  }
  return (
    <>
      The analytics code makes no outbound request about you to anyone. Your IP
      address never leaves the server that received it.
    </>
  );
}

function daysNote(days: number) {
  return days === DEFAULT_RETENTION_DAYS ? "" : " (the configured window)";
}

// ─── Layout primitives, matching the rest of the site ───────────────

function Block({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-4">
        {title}
      </h2>
      <div className="space-y-4 text-text-secondary leading-relaxed [&_code]:text-accent [&_code]:text-[0.9em] [&_code]:font-mono">
        {children}
      </div>
    </section>
  );
}

function Item({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li className="rounded-lg border border-border bg-surface-light/30 px-4 py-3">
      <p className="text-text-primary font-medium text-sm mb-1">{label}</p>
      <p className="text-sm leading-relaxed">{children}</p>
    </li>
  );
}
