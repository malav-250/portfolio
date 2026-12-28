import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { ADMIN_CACHE_HEADERS } from "../adminAuth.ts";

// Regression tests for a defect found on 28 Dec 2026.
//
// Both admin route handlers returned every response — including the
// authenticated 200 carrying visitor analytics — with NO Cache-Control header
// at all. `dynamic = "force-dynamic"` governs Next's build-time cache and does
// not emit one. A response with no directive may be heuristically cached, and
// these responses flip between 401 and 200 on a cookie.
//
// Verified against the running dev server before the fix:
//   GET /api/admin/stats     -> 401, headers: vary, content-type. No Cache-Control.
//   POST /api/admin/session  -> 401, no Cache-Control.
//
// These tests assert the header constant is right and that every NextResponse
// in both routes is constructed with it. They read the source rather than
// invoking the handlers, because the handlers reach for a database; the HTTP
// behaviour itself is covered by the live checks recorded in the review package.

describe("ADMIN_CACHE_HEADERS", () => {
  it("prevents storage in shared and private caches", () => {
    const cc = ADMIN_CACHE_HEADERS["Cache-Control"];
    assert.ok(cc, "Cache-Control must be present");
    for (const directive of ["private", "no-store", "max-age=0", "must-revalidate"]) {
      assert.ok(cc.includes(directive), `Cache-Control must include ${directive}`);
    }
  });

  it("varies on Cookie, since the response differs by session", () => {
    assert.equal(ADMIN_CACHE_HEADERS["Vary"], "Cookie");
  });
});

describe("admin routes apply the cache headers", () => {
  const routes = [
    "src/app/api/admin/stats/route.ts",
    "src/app/api/admin/session/route.ts",
  ];

  for (const route of routes) {
    it(`${route} imports ADMIN_CACHE_HEADERS`, () => {
      const src = readFileSync(route, "utf8");
      assert.match(src, /ADMIN_CACHE_HEADERS/);
    });

    it(`${route} attaches them to every NextResponse.json call`, () => {
      const src = readFileSync(route, "utf8");
      // Count response constructions and uses of the header constant inside
      // them. Every NextResponse.json in these two files must carry it.
      const responses = src.match(/NextResponse\.json\(/g) ?? [];
      const applications = src.match(/ADMIN_CACHE_HEADERS/g) ?? [];
      assert.ok(responses.length > 0, "expected at least one response");
      // One import line plus one application per response.
      assert.ok(
        applications.length >= responses.length + 1,
        `${responses.length} responses but only ${applications.length} ` +
          `references to ADMIN_CACHE_HEADERS (expected >= ${responses.length + 1})`
      );
    });
  }
});
