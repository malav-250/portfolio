import type { NextRequest } from "next/server";
import type { IpEnrichment } from "@/types/analytics";
import { enrichIp } from "./ipinfo";

// ─── Where coarse location comes from ───────────────────────────────
//
// Two sources, selected by ANALYTICS_GEO_SOURCE:
//
//   "vercel" (DEFAULT)
//     Read the city/region/country Vercel already attached to the request.
//     No outbound call, so the visitor's IP is never disclosed to a third
//     party, and no organisation field is produced.
//
//   "ipinfo"
//     Send the IP to ipinfo.io and additionally collect `org` — the network
//     operator, which for a corporate visitor is their employer. This is the
//     most identifying field the system can hold, so it is opt-in.
//
//   "off"
//     Collect no location at all.
//
// The default is deliberately the one that transfers nothing. Changing it is
// a decision about how much is collected, so it is made in configuration
// rather than in code.

export type GeoSource = "vercel" | "ipinfo" | "off";

export function geoSource(): GeoSource {
  const raw = (process.env.ANALYTICS_GEO_SOURCE ?? "vercel").toLowerCase();
  if (raw === "ipinfo" || raw === "off") return raw;
  return "vercel";
}

/**
 * Vercel sets these on every incoming request at the edge. Non-ASCII values
 * are percent-encoded per RFC 3986, so the city needs decoding.
 *
 * Documented at https://vercel.com/docs/headers/request-headers. They are not
 * present when running locally, in which case every field comes back null and
 * the visitor is simply recorded without a location.
 */
function fromVercelHeaders(req: NextRequest): IpEnrichment {
  const read = (name: string): string | null => {
    const v = req.headers.get(name);
    if (!v) return null;
    try {
      return decodeURIComponent(v) || null;
    } catch {
      return v || null;
    }
  };

  return {
    city: read("x-vercel-ip-city"),
    region: read("x-vercel-ip-country-region"),
    country: read("x-vercel-ip-country"),
    // Never populated from this source — Vercel does not expose the network
    // operator, and we do not want it by default.
    org: null,
  };
}

/**
 * Resolve coarse location for a request under the configured policy.
 * Always resolves; never throws. `ip` is only read when the source is
 * "ipinfo", which is the only mode that discloses it externally.
 */
export async function resolveGeo(
  req: NextRequest,
  ip: string
): Promise<IpEnrichment> {
  switch (geoSource()) {
    case "off":
      return { city: null, region: null, country: null, org: null };
    case "ipinfo": {
      const enriched = await enrichIp(ip);
      return {
        city: enriched.city ?? null,
        region: enriched.region ?? null,
        country: enriched.country ?? null,
        org: enriched.org ?? null,
      };
    }
    case "vercel":
    default:
      return fromVercelHeaders(req);
  }
}
