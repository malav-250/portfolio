import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  sanitizePath,
  sanitizeReferrer,
  utcDay,
  visitorKey,
  hasConfiguredSalt,
} from "../privacy.ts";

// Run with:  npm test
//
// Node's built-in runner, no test framework added. These cover the pure
// functions that carry the privacy guarantees — if one of them regresses, the
// claims on /privacy stop being true, which is a worse failure than a bug.

describe("sanitizePath", () => {
  it("drops the query string", () => {
    assert.equal(sanitizePath("/blog?token=abc123"), "/blog");
  });

  it("drops the fragment", () => {
    assert.equal(sanitizePath("/projects/x#section-2"), "/projects/x");
  });

  it("drops both, query first", () => {
    assert.equal(sanitizePath("/a?b=c#d"), "/a");
  });

  it("keeps a plain path intact", () => {
    assert.equal(sanitizePath("/projects/distributed-task-queue"), "/projects/distributed-task-queue");
  });

  it("normalises the root and empty input", () => {
    assert.equal(sanitizePath("/"), "/");
    assert.equal(sanitizePath(""), "/");
  });

  it("forces a leading slash", () => {
    assert.equal(sanitizePath("blog"), "/blog");
  });

  it("strips one trailing slash", () => {
    assert.equal(sanitizePath("/blog/"), "/blog");
  });

  it("truncates rather than growing the column without bound", () => {
    assert.ok(sanitizePath("/" + "x".repeat(5000)).length <= 500);
  });

  it("does not leak a value that merely looks like a fragment", () => {
    // A literal '#' inside a path segment is still a fragment delimiter to a
    // browser, so treating it as one is correct, not over-eager.
    assert.equal(sanitizePath("/a#b?c=d"), "/a");
  });
});

describe("sanitizeReferrer", () => {
  it("keeps origin and pathname", () => {
    assert.equal(
      sanitizeReferrer("https://news.ycombinator.com/item"),
      "https://news.ycombinator.com/item"
    );
  });

  it("removes the query string", () => {
    assert.equal(
      sanitizeReferrer("https://mail.example.com/read?token=secret&user=a@b.com"),
      "https://mail.example.com/read"
    );
  });

  it("removes the fragment", () => {
    assert.equal(
      sanitizeReferrer("https://example.com/doc#access_token=xyz"),
      "https://example.com/doc"
    );
  });

  it("drops a bare origin's trailing slash", () => {
    assert.equal(sanitizeReferrer("https://example.com/"), "https://example.com");
  });

  it("returns null for empty, null and undefined", () => {
    assert.equal(sanitizeReferrer(""), null);
    assert.equal(sanitizeReferrer(null), null);
    assert.equal(sanitizeReferrer(undefined), null);
  });

  it("returns null for a relative or malformed value", () => {
    assert.equal(sanitizeReferrer("/not-absolute"), null);
    assert.equal(sanitizeReferrer("not a url at all"), null);
  });

  it("rejects non-http schemes", () => {
    assert.equal(sanitizeReferrer("javascript:alert(1)"), null);
    assert.equal(sanitizeReferrer("file:///etc/passwd"), null);
    assert.equal(sanitizeReferrer("data:text/html,<script>"), null);
  });

  it("preserves a non-default port, which is part of the origin", () => {
    assert.equal(sanitizeReferrer("http://localhost:3000/x?y=1"), "http://localhost:3000/x");
  });

  it("truncates", () => {
    const long = "https://example.com/" + "p".repeat(5000);
    assert.ok((sanitizeReferrer(long) ?? "").length <= 500);
  });
});

describe("visitorKey", () => {
  const SALT = "test-salt-not-a-real-secret-0123456789";
  let previous: string | undefined;

  before(() => {
    previous = process.env.ANALYTICS_IP_SALT;
    process.env.ANALYTICS_IP_SALT = SALT;
  });
  after(() => {
    if (previous === undefined) delete process.env.ANALYTICS_IP_SALT;
    else process.env.ANALYTICS_IP_SALT = previous;
  });

  const day1 = new Date("2026-06-01T12:00:00Z");
  const day2 = new Date("2026-06-02T12:00:00Z");

  it("never returns the address it was given", () => {
    const key = visitorKey("203.0.113.47", day1);
    assert.ok(key);
    assert.ok(!key.includes("203.0.113.47"));
    assert.ok(!key.includes("203"));
  });

  it("is stable within one UTC day, which is what de-duplication needs", () => {
    assert.equal(
      visitorKey("203.0.113.47", new Date("2026-06-01T00:00:01Z")),
      visitorKey("203.0.113.47", new Date("2026-06-01T23:59:59Z"))
    );
  });

  it("changes the next day, so two days cannot be joined", () => {
    assert.notEqual(visitorKey("203.0.113.47", day1), visitorKey("203.0.113.47", day2));
  });

  it("separates different addresses on the same day", () => {
    assert.notEqual(visitorKey("203.0.113.47", day1), visitorKey("203.0.113.48", day1));
  });

  it("is a fixed-width hex string", () => {
    const key = visitorKey("203.0.113.47", day1);
    assert.match(key ?? "", /^[0-9a-f]{32}$/);
  });

  it("returns null for an empty address rather than hashing nothing", () => {
    assert.equal(visitorKey("", day1), null);
  });

  it("depends on the salt — a different salt gives a different key", () => {
    const withTestSalt = visitorKey("203.0.113.47", day1);
    process.env.ANALYTICS_IP_SALT = "a-completely-different-salt-value-xyz";
    const withOtherSalt = visitorKey("203.0.113.47", day1);
    process.env.ANALYTICS_IP_SALT = SALT;
    assert.notEqual(withTestSalt, withOtherSalt);
  });

  it("reports the salt as configured", () => {
    assert.equal(hasConfiguredSalt(), true);
  });
});

describe("utcDay", () => {
  it("is the UTC calendar date, not the local one", () => {
    // 23:30 UTC on the 1st is already the 2nd in UTC+13; the key must not
    // depend on where the server happens to be.
    assert.equal(utcDay(new Date("2026-06-01T23:30:00Z")), "2026-06-01");
    assert.equal(utcDay(new Date("2026-06-02T00:30:00Z")), "2026-06-02");
  });
});
