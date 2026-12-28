# Portfolio Project — Session Handoff

**Owner:** Malav Gajera
**Purpose of this doc:** full context transfer so a new Claude Code session can pick up
without re-deriving anything. Read this first, then ask what to work on.

**Last session ended:** Dec 28, 2026, end of the security/privacy/maintenance
phase (**§13**) — changes applied, validated and **committed locally in seven
commits, but NOT pushed and NOT deployed**. Production is still `2d2141f`. **Four** posts
are live. Posts 1 and 2 were audited and corrected on Sept 9 (§4a, §4b); post 3,
shipped Sept 18, is the write-up of those corrections and the source of the two
standing rules in §3. **§4c explains the shared pattern and is the most useful
thing in this document.** Post 4 shipped Dec 22 alongside the Agent Operations
Platform release and its case study. Git history was then rewritten to strip
automatic AI co-author trailers — **§10**. All work verified live on content,
not status codes.

**Every commit SHA in this document was remapped on Dec 22, 2026.** The history
rewrite in §10 changed 32 of 33 SHAs. If you are reading an older copy of this
file, its SHAs no longer resolve; the mapping is preserved on disk (§10).

**Start here next session: read §13, then the deployment runbook at
`C:\Users\malav\Downloads\Resume_project\PORTFOLIO-PRODUCTION-DEPLOYMENT-RUNBOOK.md`.**
A large security, privacy and maintenance change is **committed locally across
seven commits, but NOT pushed and NOT deployed** — the branch is ahead of
`origin/main` and production is untouched. Two review packages sit outside the
repo: `…\Resume_project\_portfolio_security-20261227-131237\` (implementation,
`00-summary.md` first) and `…\Resume_project\_portfolio_readiness-20261228\`
(production readiness, `00-FINAL-PRODUCTION-READINESS.md` first).

**Deploying is not a one-step operation.** `migrations/002_privacy.sql` must run
against the production database **before** the push, because the new code stops
writing `ip` while that column is still `NOT NULL`. `ANALYTICS_IP_SALT` must be
set in Vercel Production. `ADMIN_SECRET` must be rotated with or after the
deploy, never before. The runbook has the order.

Still blocked on Malav: **which LinkedIn URL is canonical**, and **whether to
drop the raw `ip` column** (migration 004, deferred, never executed anywhere).
Do not guess at either.

Also still open: **Stage D** (the `malav-250/malav-250` profile README and its
stale `resume.pdf`), prepared but not authorized. And post 3's §06 can get its
concrete before/after — the résumé revision landed (§11), and the degree-title and
Tatvasoft corrections are exactly the kind of artifact-vs-prose drift that section
argues about.

**The job-agent is PAUSED by Malav's instruction (Dec 27).** No discovery,
tailoring, scoring, research, scheduling or applications. Do not delete it or undo
any of its implementation — it is preserved for possible future use.

**The master résumé is final (§11). Do not reopen résumé optimization or the
flagship engineering audit.**

**Read before claiming anything shipped:** §6a. A successful `git push` does not
mean deployed; the Vercel Git integration was silently disconnected for three
months and a 200 response proved nothing.

---

## 1. What this project is

A personal portfolio site whose single job is to convert a recruiter or hiring manager
into an interview, for **new-grad backend / cloud / infrastructure roles starting
January 2027**. Every decision below was made against that goal — not against general
"nice website" criteria.

### Live surfaces

| Surface | URL | State |
|---|---|---|
| Portfolio (canonical) | https://malavgajera.is-a.dev | Live |
| Vercel default | https://portfolio-pearl-two-32.vercel.app | Live |
| Blog index | https://malavgajera.is-a.dev/blog | Live |
| GitHub profile | https://github.com/malav-250 | Live |
| Custom domain | https://malavgajera.com | **NXDOMAIN — not live, and advertised nowhere (§13)** |

**`malavgajera.com` does not resolve.** As of Sept 9, 2026, both A and NS queries
against Google's public resolver (8.8.8.8) return `Non-existent domain`. An
NXDOMAIN on the NS record means the domain isn't delegated at all — expired, or
never fully configured. This doc previously described it as "also live"; that was
wrong. Don't cite it as a live surface until DNS is fixed. `is-a.dev` resolves
correctly to `cname.vercel-dns.com`.

Canonical URLs, sitemap, and Open Graph tags all point at **`is-a.dev`**. Keep it that
way unless deliberately migrating — mixing canonical hosts will hurt the SEO work
already done.

### Repos

| Repo | Role |
|---|---|
| `github.com/malav-250/portfolio` | This site |
| `github.com/malav-250/malav-250` | GitHub profile README repo (also hosts `resume.pdf`) |
| `github.com/malav-250/distributed-task-queue` | Featured project |
| `github.com/malav-250/cloud-tf-aws-infra` | Cloud infra — Terraform |
| `github.com/malav-250/cloud-webapp` | Cloud infra — app |
| `github.com/malav-250/cloud-serverless` | Cloud infra — serverless |
| `github.com/malav-250/transportation-platform` | Vehicle rental project |

Local working copy: `C:\Users\malav\Downloads\portfolio`
(The Claude Code project directory registered as `C--Users-malav-Downloads-Port`.)

---

## 2. Stack and architecture

- **Next.js (App Router)** with **TypeScript**. Mostly static-generated — but
  **the site is NOT purely static.** See §2a: there is a Postgres-backed
  analytics layer with six dynamic API routes and an `/admin` dashboard.
- **Tailwind CSS** — no `@tailwindcss/typography`; prose styling is hand-rolled CSS to
  keep the bundle small. Don't add the plugin without a reason.
- **Framer Motion** for scroll and entrance animation
- **Mermaid** for architecture diagrams — **dynamically imported on case-study routes
  only** (~500 KB). The home page must never pull it in.
- **react-markdown + rehype-highlight + remark-gfm** for blog rendering, also
  dynamically imported. `/blog/[slug]` route bundle is ~92.5 kB.
- **Vercel** for hosting and deploys

### Routes

```
/                       Home — hero, projects, skills, contact          (static)
/projects/[slug]        Case studies — 8 prerendered paths              (SSG)
/blog                   Blog index                                      (static)
/blog/[slug]            Blog posts (4 live)                             (SSG)
/privacy                Privacy notice — ADDED Dec 27, local only       (static)
/admin                  Analytics dashboard — cookie-gated as of §13    (static shell)
/api/track              Session init — creates visitor + session rows   (dynamic)
/api/page-view          Records/dedupes a page view                     (dynamic)
/api/event              Records an allowlisted event                    (dynamic)
/api/session-end        Finalizes a session                             (dynamic)
/api/track-duration     Updates dwell time + scroll depth               (dynamic)
/api/admin/stats        Aggregated stats, cookie-gated as of §13        (dynamic)
/api/admin/session      Admin login/logout — ADDED Dec 27, local only   (dynamic)
/resume.pdf             Resume download
/robots.txt             Static
/sitemap.xml            Auto-generated from data files
```

`/projects/[slug]` prerenders **8** paths, not the 3 named below. `npm run build`
reports "3 shown + [+5 more paths]"; the three with written case-study content are
`distributed-task-queue`, `voice-agent`, `cloud-native-app`.

### 2a. The analytics layer (previously undocumented)

Discovered Sept 9, 2026 by reading `npm run build` output — it was not in this doc
and had been forgotten. It is real, deployed, and collecting.

| Path | Role |
|---|---|
| `src/app/admin/page.tsx` | Client dashboard. Reads `?secret=` → localStorage. |
| `src/app/api/*/route.ts` | Six route handlers, all `runtime = "nodejs"`, `dynamic = "force-dynamic"`. |
| `src/lib/analytics-service.ts` | All SQL. Parameterized (`$1..$n`) throughout. |
| `src/lib/db.ts` | Lazy singleton `pg` Pool. |
| `src/lib/validators.ts` | Zod schemas for every route payload. |
| `src/lib/ipinfo.ts` | IPinfo enrichment; has an "Ethical scope" comment. |
| `src/lib/getClientIp.ts` | Reads `x-forwarded-for`. Safe on Vercel — the platform overwrites it and does not forward external IPs, so it is not client-spoofable. |
| `src/lib/rateLimit.ts` | Upstash REST or in-memory fallback. |
| `migrations/001_init.sql` | Schema: `visitors`, `sessions`, `page_views`, `events`. |

**What it collects, per visitor, indefinitely:** raw IP (indexed), city, region,
country, **`org`** (the IPinfo organization — i.e. the visitor's employer or
network operator), plus per-path dwell time, max scroll %, referrer, session
duration, bounce, and resume/project/contact clicks. The dashboard displays IP,
org and location per session.

**Privacy work is PARKED and OUTSTANDING.** There is no `/privacy` route, no
consent notice, and no retention policy. A raw IP is personal data under GDPR and
the `org` enrichment makes it more identifying, not less. If asked in an
interview whether the site collects visitor data, the honest answer today is
"yes — your IP and your employer, with no notice." Planned: truncate or hash the
IP, 90-day retention, publish `/privacy`. Also outstanding: delete the probe row
created during testing on Sept 9, 2026 (`sessionId f3fc3b97-b0c4-44f5-8efc-020a9ff9a06c`,
`visitorId 0b9db8f1-e087-4e26-aef0-1f5507e9f50a`).

Env vars (see `.env.example`): `DATABASE_URL` and `ADMIN_SECRET` required;
`IPINFO_TOKEN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` optional.
Without `DATABASE_URL`, `/api/track` returns 500 in local dev — expected, and
itself a parked item (it should degrade rather than hard-fail).

### Key files

| Path | Contains |
|---|---|
| `src/data/blog.ts` | All blog posts. **Adding a post = appending one object here.** |
| `src/components/Hero.tsx` | Hero section — text-only, no headshot (deliberate, see §4) |
| `src/components/Projects.tsx` | Project cards; navigate to `/projects/[slug]` |
| `src/components/CaseStudyView.tsx` | Case study page template |

Case study slugs: `distributed-task-queue`, `voice-agent`, `cloud-native-app`.

### Case study page structure

Each follows a fixed five-section template — reuse it for any new one:

```
Hero (title, subtitle, tech chips, read time)
01 — PROBLEM        What was actually hard
02 — ARCHITECTURE   Mermaid diagram + caption
03 — DECISIONS      4–5 named trade-offs, interview-defensible
04 — OUTCOMES       Real results, no fluff
05 — NEXT           Honest gaps (K8s, OTel, Kafka)
Contact CTA
```

---

## 3. Ground-truth facts — do not contradict these

These were inconsistent across the site early on and cost real credibility. They are now
correct everywhere (portfolio, GitHub README, resume, LinkedIn). **Any new content must
match:**

- Graduating **December 2026**. The official degree title is **"Master of Science in
  Software Engineering Systems"**, Northeastern. *Superseded: "Computer Software
  Engineering" — wrong, used site-wide until 23 Dec 2026.* The title was settled
  against two authoritative local documents (the Northeastern offer letter,
  `PROGRAM: Software Engineering Systems` / `DEGREE: Master of Science`, and the
  Certificate of Program Completion, `Major: Software Engineering Systems`). The
  three transcript PDFs are image-only and carry no text layer. Keep "(Expected)"
  until Malav confirms conferral.
- Available **January 2027, full-time only** — *not* seeking summer internships
- Crewasis role is titled **"Software Engineer Co-op"** — never "Intern"
- **Tatvasoft was ONE continuous engagement: July 2023 – July 2024, 13 months**,
  Software Developer Intern, Ahmedabad. *Superseded: the "two separate internships"
  framing (Jun–Aug 2023 + Jan–May 2024) — wrong, corrected 23 Dec 2026.* Never split
  it again. Its database was **PostgreSQL, not SQL Server**; SQL Server stays a
  general skill but is never attributed to Tatvasoft.
- **Tatvasoft query time is ~30%.** *Superseded: 45% — never reintroduce it.*
  Throughput is a separate measurement: **~30% increase in queries/sec**. The two are
  independent; do not derive one from the other.
- The GPU project's résumé- and site-facing display name is **"Distributed GPU
  Training Pipeline"**. *Superseded: "Distributed Training" / "Distributed Training
  Infrastructure" — retired 26 Dec 2026.* The GitHub repo keeps its existing name
  (`distributed-training-pipeline`) and the route slug stays `distributed-training-infra`;
  neither was renamed. **That repo contains only `README.md` — no source.** Link it as
  documentation, never as implementation source; the code is team-owned coursework.
- **The GPU and Transportation project claims were audited 26 Dec 2026 — see §12.**
  Both carried unsupported claims. Do not restore any of the retired figures.
- No published papers. The lung-sound work is framed as research + implementation
  he carried out, not as a publication
- **The academic cloud project deploys by rolling replacement, not blue-green.**
  One ASG, checkpointed instance refresh with a minimum-healthy-percentage floor, no
  atomic cutover, **no automated rollback**, **no Docker** (the artifact is a Packer
  AMI), **no NAT gateway**, **no SQS**. *Superseded: "Blue-Green CI/CD",
  "blue-green cutover", "zero-downtime" — all removed 23 Dec 2026.* Blue-green
  belongs to **Crewasis only**, and even there it implies neither zero downtime nor
  automated rollback.

### Standing rule — greppability

**Any claim in a blog post or portfolio copy that references the distributed task
queue must be greppable in `malav-250/distributed-task-queue` before it ships.**
If a function, setting, header, or mechanism is named, it must be findable in that
repo. Cite file and line when proposing the copy.

This rule exists because it was violated at scale. See §4a.

Corollary: the same standard applies to any stated fact — prices, versions, model
names, library APIs. Verify against a primary source in-session and provide the
link. If it can't be verified, cut it rather than soften it.

### Standing rule — sourced figures and verification dates

**Every price, rate, or figure in a post must be traced to a primary source, and
any post carrying prices must state a verification date in the body.** Not a
footnote — in the body, next to the numbers, where a reader comparing them to
their own bill will see it.

- Primary source means AWS's own published data, not a blog or a summary. The
  machine-readable feeds are the best option: the Price List API
  (`https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/<OFFER>/current/<region>/index.json`
  or `index.csv`) and the AWS-hosted feeds the pricing pages render from
  (`https://b0.p.awsstatic.com/pricing/2.0/meteredUnitMaps/...`). Both carry
  publication dates. Rendered pricing pages are second-best — they often show
  only worked examples for one region.
- Region must be stated. us-east-1 unless the post says otherwise.
- If a figure is an estimate rather than a published rate, **label it as one in
  the text.** Post 2's CloudWatch allowance now reads "an estimate from my bills,
  not a published price." One unsourced number wearing the same clothes as seven
  sourced ones is what makes the whole set look invented.
- Recompute every derived total after re-verifying. Show the arithmetic before
  editing, and if a correction changes a conclusion, **say so** rather than
  adjusting numbers until the original conclusion survives.

**The measured decay rate: one of seven AWS prices moved in roughly fourteen
months.** db.t3.micro went $0.017/hr → $0.018/hr between the post being written
and Sept 9, 2026. That is the empirical reason posts carrying prices get dated —
not a stylistic preference. At that rate a "current" bill is wrong within a year,
and a dated snapshot ages honestly while an undated one silently rots.

#### Worked example — the rule catching an error in a spec Malav wrote himself

Drafting post 3 (Sept 18, 2026), the spec cited the USENIX Security 2025 package
hallucination study as *"19.7% of recommended packages across 576,000 samples."*
Going to the paper rather than the secondary summaries showed two problems:

1. **Wrong denominator.** 19.7% is a share of the **2.23 million package
   references** those samples produced, not of the 576,000 code samples. The
   paper: *"These 30 tests generated a total of 2.23 million packages in response
   to our prompts, of which 440,445 (19.7%) were determined to be
   hallucinations, including 205,474 unique non-existent packages."* Most
   secondary coverage flattens this.
2. **The aggregate hides a 4× split.** The paper puts commercial models at
   **5.2%** and open-source at **21.7%**. Quoting 19.7% at a reader who uses a
   commercial assistant overstates their exposure roughly fourfold — accurate,
   sourced, and materially misleading, which is one of the failure modes post 3's
   own §07 names. The post therefore states both figures and uses the split as a
   live example.

Two lessons worth keeping. **The rule catches errors in Malav's own specs, not
just in generated text** — the instruction to verify was itself the thing that
found the mistake. And **secondary summaries are where denominators go to die**:
every number in that spec traced back to real reporting, and the reporting had
dropped the distinction. Go to the paper. If the PDF won't parse through a fetch
tool, download it and inflate the text streams — that is how this one was read.

### Standing rule — a metric ships with its evaluation protocol, or not at all

**No accuracy, score, or benchmark figure appears anywhere on this site without
the evaluation protocol attached in the same sentence or bullet.** Not in a
footnote, not on a detail page while the card shows the bare number. If the
caveat won't fit, cut the number and describe the method instead.

This is the third rule, alongside greppability and sourced figures, and it comes
from the lung-sound work (Sept 18, 2026).

The case: the model reached **~92% on a cycle-level split**, and that number is
optimistic by an unknown margin for two compounding reasons.

1. **ICBHI 2017 has 126 patients.** Splitting at *cycle* level puts the same
   patient in train and test, so the model can learn the patient rather than the
   pathology.
2. **Augmentation was applied to the full dataset before splitting**, so
   augmented copies of a single clip land on both sides.

Either alone leaks; together they make the figure uninterpretable as a
generalisation estimate. A **patient-level split** is the correct protocol for
this dataset.

A prior version of this claim on the site cited 99.72/99.82% accuracy. Those
numbers came from a README that is **not Malav's** — disregard them entirely and
never reintroduce them.

**Also a worked example of why "for reference" figures need checking.** The brief
supplied "~65%" as the state of the art on the ICBHI four-class task with the
official patient-disjoint split. That did not survive verification. Nguyen &
Pernkopf (*Lung Sound Classification Using Co-tuning and Stochastic
Normalization*, arXiv 2108.01991) report, from the paper text: *"the highest
ICBHI average score at 58.29% and 64.74% for the 4-class and 2-class ALSC task,
respectively."* The ~65% is the **two-class** figure; four-class results on the
official 60/40 split sit in the high 50s in that paper's comparison table, and
every 4-class entry above 64% there uses 5-fold CV or an overlapping 80/20 split
rather than the official one. A secondary summary did quote 64.92% for a 4-class
model, untraceable to a paper.

So the site now cites the figure it can source — 58.29%, attributed to Nguyen &
Pernkopf — and does **not** call it "state of the art," because that is a claim
about the whole field and ages badly. Task/split conflation is the specific trap
with benchmark numbers: the same dataset supports several tasks and several
splits, and a number quoted without both is close to meaningless.

### The experience section is structurally outside greppability

**Employment claims have no artifact to grep.** There is no repo behind a co-op.
This is failure mode #3 from post 3 ("claims with no artifact") showing up in
practice, and it means the greppability rule simply does not reach the experience
section.

The standard there is different and Malav set it: **"can I explain where this
number came from," not "can a stranger reproduce it."** He was in the room; if he
profiled the query and watched the number move, he can defend it in an interview,
and that is the real test. So employment metrics are not held to the repo
standard — they are held to the derivation standard.

What that requires in practice: **every number carries its basis in the copy
itself.** A percentile, a measurement tool, or the fact that it was a load test.
"Cut p95 latency ~35% (measured in Django Debug Toolbar)" is defensible; a bare
"35% faster" is not, because the second one gives an interviewer nothing to ask
about and Malav nothing to answer with.

#### Kept metrics and their derivations — Sept 18, 2026

Settled directly with Malav. **Do not re-ask, and do not invent a basis for any
of these.** A future session rewriting this copy should treat this table the way
it treats the grep table in post 3's §01.

| Metric | Derivation | Copy |
|---|---|---|
| Coverage >90% | Coverage of **the modules he wrote**, not the whole repo | "holding test coverage above 90% on the modules I wrote" |
| p95 latency ~35% | **p95**, read from **Django Debug Toolbar** | "Cut p95 latency ~35% (measured in Django Debug Toolbar)" |
| Query volume ~30% | **Query count**, from **pg_stat_statements** | "query volume ~30% (measured with pg_stat_statements)" |
| 100+ concurrent users | A **load-test target**, not observed production traffic | "load-tested to a 100+ concurrent-user target" |
| sub-500ms | **p95**, under **load testing** | "at p95 under 500ms" |
| Query time ~30% (Tatvasoft) | Before/after from PostgreSQL query plans | "Cut query time ~30% … through PostgreSQL indexing and query-plan analysis" |

#### Cut, and why — do not restore without new evidence

| Metric | Why it was cut |
|---|---|
| "6 backend features" | True but self-harming — six over five months invites "only six?" Cut on judgment, not honesty. |
| "40% deployment time" | **No before/after timings existed.** A felt improvement. Per Malav's own instruction, a number that can't be stated honestly gets cut rather than hedged into vagueness. The Docker + GitHub Actions substance stayed; the number went. |
| "5K+ monthly active users" | A property of the product, not of his work, and not clearly his to publish. |
| "Reduced production defects 20%" | The counterfactual isn't available to him over a five-month internship; attribution of the drop to his CI work specifically can't be defended. |
| "sub-500ms" (bare, pre-Sept-18) | Was parked backlog item #8. Resolved by adding the percentile and the load-test basis. |

---

## 4. Decisions already made — don't relitigate

Each of these was a deliberate call. Reversing one needs a reason, not a default.

- **No headshot in the hero.** Two photos were tried (LinkedIn shoot and a seaside
  crop), previewed locally, and rejected. The image files were deleted from `public/`
  and the `Image` import removed from `Hero.tsx`. Hero is text-only.
- **Project modal deleted.** The old `ProjectModal` component is gone. Cards now
  navigate to real case-study URLs — better SEO, shareable, deep-linkable.
- **Four projects removed** as filler: Healthcare MVC, Quora Duplicate Detection,
  Lung Sound Detection, Vehicle Collision Avoidance (V2X).
- **AI Voice Agent promoted to Featured**, above Vehicle Rental.
- **Skills taxonomy fixed:** TypeScript replaces JavaScript; Next.js moved out of
  "Backend Frameworks"; a Tools row added (Cursor / Claude Code / Git / Postman);
  OpenTelemetry sits next to Prometheus.
- **AI Doc Compliance** reformatted — the "$200" prize mention and Streamlit framing
  were dropped.
- **Blog post dates are spaced on purpose.** May 14 and June 8, 2026 — roughly monthly.
  This reads as a habit rather than a pre-application sprint. Keep future posts on
  that cadence; don't backdate three posts at once.

---

## 4a. The dead-letter post rewrite — Sept 9, 2026 (`8160818`)

Post #1 was rewritten because **its architecture did not match the repo it linked
to.** This is the most important lesson in this document.

The original, "Designing dead-letter routing for a distributed task queue,"
described a **RabbitMQ Dead Letter Exchange** design: `x-dead-letter-exchange`
queue arguments, `x-death` header inspection, `pika` topology declaration, and
`basic_get`/`basic_nack` inspect-and-replay scripts. The repo implements none of
that. It dead-letters at the **application layer**: Celery's `on_failure` hook
classifies the exception, writes `DEAD_LETTERED` to Postgres, increments
`jobs_dead_lettered_total`, and forwards to a dedicated `dlq` Celery queue.
`pika` is not even a dependency.

Every code block in the original was fabricated. `declare_topology`,
`inspect_dlq`, `replay_dlq`, `seen_recently`, `mark_seen`, `transform_image`,
`DeadLetterAware`, `x-dead-letter-exchange`, `x-death` — all zero grep hits
against the repo the footer pointed readers to.

**Why this mattered more than a bug:** a reader who followed the link found a
different system. That reads as aspirational, not as a typo, and it's a far more
expensive failure than a code defect.

The idempotency snippet was also actively wrong. It marked the job as seen
*before* doing the work, so a mid-task crash would make the redelivery skip as
"already processed" — silent loss, in a post whose entire thesis was against
silent loss. The real code writes `COMPLETED` in `on_success`, **after** the task
body returns, and `before_start` gates only on `COMPLETED`, so a crash leaves
`RUNNING` and the job re-runs. Duplicated, not dropped — the correct direction.

Now titled **"Dead-lettering without a Dead Letter Exchange"**, built around the
real decision (broker-level vs application-level) with the cost named: DLX keeps
working when the application or its database is down, and this design does not.
**Slug stayed `dead-letter-routing`** so the live URL, sitemap entry, and post 2's
inbound link all survived.

Same defect class corrected in `src/data/portfolio.ts`: the "explicit dead-letter
exchange in RabbitMQ" claim, "native DLQ exchanges" as a reason for choosing
RabbitMQ, "Redis SETNX gates duplicate enqueues" (idempotency is Postgres-enforced
via `uq_jobs_idempotency_key`; the Redis service's return value is discarded at
`job_service.py:78`), the Mermaid node attributing idempotency to Redis, both
"100% duplicate elimination" claims, both "sub-50ms" latency claims (removed, not
replaced — no percentile, no benchmark, and the two copies contradicted each
other), and "zero message loss."

### The 3% duplicate-rate figure — CUT, may be restorable

The original claimed "~3% of jobs ran twice" without idempotency keys. **Cut
entirely** rather than reworded, because the control condition could not be
verified — the original attributed it to a mechanism (`seen_recently`/`mark_seen`)
that doesn't exist in the repo, so what was actually toggled is unknown.

The surviving claim is "zero duplicate executions across 10K jobs" under induced
`kill -9`, which is what was measured.

**Malav may restore the 3% figure if he can reconstruct what he actually toggled
and how he counted.** Don't reintroduce it, or any substitute number, without that.

### Honest limits the post now carries — keep them

These are load-bearing, not hedging. Don't let a future edit remove them:

- No mutual exclusion on `RUNNING` — `before_start` gates only on `COMPLETED`, so
  a redelivery during a live run executes concurrently. No lock is held.
- `on_success` commits in its own session, so the work→marker window persists.
- At-least-once with a narrow residual window, **not** exactly-once.
- `HighDLQDepth` alerts on `jobs_dead_lettered_total > 10`, but that's a *counter*
  — it only goes up, so the alert fires forever once eleven jobs have ever
  dead-lettered. It measures cumulative dead-letters, not current backlog. A real
  flaw in the shipped code, and a genuine ergonomic cost of moving the DLQ out of
  the broker (DLX would have given a `rabbitmq_queue_messages` gauge for free).

### Résumé bullet — corrected wording

The old bullet claimed "reducing duplicate job execution by 100%," which asserts
exactly-once. Replaced with:

> Designed the reliability layer of a distributed task queue — sliding-window
> rate limiting, Redis circuit breakers, and Postgres-enforced idempotency with
> completion-gated retries — holding zero duplicate executions across 10K jobs
> under induced worker crashes.

"Redis circuit breakers" was verified line by line against
`src/services/circuit_breaker.py`: genuine three-state breaker, all state in
Redis, failure-ratio threshold over a sliding window with a `min_calls` floor.
Two flaws not to claim out loud: the `# Allow one probe` comment is wrong (every
request after cooldown expiry passes, so probes are unbounded), and
`hgetall`→`hset` transitions are non-atomic.

The "sub-50ms" clause was cut and **not replaced**. `public/resume.pdf` must stay
byte-identical to the copy in the profile repo. ~~Note: `resume.pdf` was **not
found** in a local clone of `malav-250/malav-250` on Sept 9, 2026 — verify where
it's actually hosted.~~ **Resolved 23 Dec 2026:** it *is* in the profile-repo root,
and as of that date both copies were byte-identical at `30a7026e…`, 161,508 B.
`public/resume.pdf` has now been replaced (§11); the profile-repo copy has **not**
— they are currently out of sync and must be re-synced in Stage D.

---

## 4b. Post 2 correction — Sept 9, 2026 (`f3f9b68`)

"The cost of three AZs" had two defects, both in the bill the post is built on.

**The cross-AZ ratio was wrong.** The post claimed roughly 1/N of traffic crosses
an AZ boundary. With cross-zone load balancing across N zones the ALB spreads
requests over every registered target, so a request lands out-of-zone **(N−1)/N**
of the time. At N=2 the stated 50% was accidentally correct — which is exactly why
it survived review for four months. At N=3 the real figure is 67%, not 33%. The
published $2 line item didn't follow from the stated model in either direction:
under 1/N, three zones would have been *cheaper* than two, not double. Corrected
to $1.33 vs $1.00, with the model written out.

**One AWS price had moved.** db.t3.micro is $0.018/hr, not $0.017 — so Multi-AZ is
$26.28/mo, not $24.82. AWS lists Multi-AZ at exactly 2× single-AZ, which
independently confirms the post's methodology was sound.

All seven rates re-verified against AWS primary sources on Sept 9, 2026. Six
matched exactly: NAT Gateway hourly and per-GB ($0.045 both), t3.small ($0.0208),
ALB hour ($0.0225), LCU ($0.008), inter-AZ transfer ($0.01/GB, billed **both**
directions per the AWS CUR docs). An eighth figure not on the original list was
also checked and corrected: interface VPC endpoints are $0.01/hr = $7.30/mo, not
"$7."

**The conclusion held.** ~$138/~$187/+$49 became ~$140/~$188/+$48; 35.45% became
34.60%; both round to the ~35% the post claims. Isolating the fixes — ratio alone
34.96%, price alone 35.08% — showed neither was load-bearing. Presenting that
isolation table is what established the conclusion survived, rather than asserting
it.

One verification worth remembering: the data-transfer price list contains
`USE1-DataTransfer-xAZ-In-Bytes` and `xAZ-Out-Bytes` at **$0.00/GB**, which looks
like cross-AZ transfer having become free and would have zeroed the line item.
It hasn't — those are artifacts of the April 2025 billing reorganization that
split VPC-peering traffic into its own product family. $0.01/GB each way stands.
Don't be fooled by it next time.

---

## 4c. Both posts have now been audited — this is the pattern

| Post | Audited | What was wrong |
|---|---|---|
| 1 — dead-letter routing | Sept 9, 2026 (`8160818`) | Fabricated mechanisms. Described a RabbitMQ DLX architecture the linked repo doesn't implement; every code block invented; the idempotency snippet inverted the real design into the exact failure it avoids. |
| 2 — cost of three AZs | Sept 9, 2026 (`f3f9b68`) | Unverified arithmetic and prices. Cross-AZ ratio inverted; seven prices with no in-page source; one had drifted. |

**Both were written in sessions where the source of truth wasn't open.** Post 1 was
written without `distributed-task-queue` cloned locally — so plausible-looking
Celery/RabbitMQ code got written from general knowledge instead of from the repo.
Post 2's prices were written without AWS's pricing data in front of the author —
so figures that were roughly right at some past date got stated as current.

Neither failure was carelessness about *writing*. Both were the same structural
mistake: **producing specific technical claims without the artifact open.** The
two standing rules in §3 exist to prevent exactly this, and they are cheap to
follow — clone the repo, or pull the price list, *before* drafting. A session
that can't do that shouldn't be writing the claim.

Practical consequence for future posts: if a post will reference a repo, clone it
into `.context/` first. If it will carry prices, pull the Price List API first.
Cite file and line, or source and date, as you draft — not afterwards.

---

## 5. Where things stand

### Shipped

| Phase | Work | Status |
|---|---|---|
| 1 | Credibility fixes — dates, co-op title, filler removal, name mismatches | Done |
| 2 | Hero and nav — specific Crewasis pill, GitHub CTA, contact copy with start date | Done |
| 3 | Project reorganization | Done |
| 4 | Skills cleanup | Done |
| 5 | Case studies — `/projects/[slug]` route, 3 written with Mermaid diagrams | Done |
| 6 | Screenshots wired into case studies | Done |
| 8 | GitHub profile README + `/blog` route + first post | Done |
| 9 | SEO — sitemap, robots.txt, OG image, Person JSON-LD, Google Search Console | Done |

### Blog posts live

1. **"Dead-lettering without a Dead Letter Exchange"** — May 14, 2026, ~2,300 words
   of prose (~3,500 with code). Slug `dead-letter-routing`. **Rewritten Sept 9, 2026
   — see §4a for why.** Broker-level vs application-level dead-lettering as an
   explicit decision; the SQL-queryable DLQ; Postgres-driven replay; what was given
   up (DLX works when your app doesn't); the completion gate and why the commit
   point goes after the work; what the test can and cannot show; what does *not*
   get dead-lettered (`failed` as waypoint vs `dead_lettered` as destination); the
   `HighDLQDepth`-on-a-counter flaw. Every code block corresponds to real source.
2. **"The cost of three AZs"** — June 8, 2026, ~1,900 words. 2-AZ vs 3-AZ AWS line
   items, the shared-NAT-vs-per-AZ trap, ~$138/mo vs ~$187/mo comparison, when each is
   the right call, hidden costs.
   **Both defects CORRECTED Sept 9, 2026 (`f3f9b68`) — see §4b.** Current
   figures: ~$140 (2 AZ) vs ~$188 (3 AZ), +$48/mo (+35%), ~$580/year. Both price
   tables carry "verified 9 September 2026" in the body. Don't refresh these
   numbers without re-running the verification and re-dating them.
3. **"When the code is real and the description isn't"** — Sept 18, 2026, ~2,700
   words of prose. Slug `architectural-hallucination`. Shipped `a7bb4f7`.
   **This post is the correction record for posts 1 and 2**, and the source of
   the two standing rules in §3.

   Argument: published work on AI code hallucination is almost entirely about
   packages that don't exist, which **fail closed** — the runtime is the check.
   Post 1 failed the other way. Every component it named was real, the linked
   code was real and working, and the prose described an architecture that
   wasn't built. Nothing executes a blog post, so nothing caught it.

   Section 01 carries the real grep data — 14 identifiers from the pre-rewrite
   post (recovered via `git show 8160818^:src/data/blog.ts`, not from memory),
   each with zero hits in the linked repo. Reproducible any time.
   Section 03 works through why each layer was structurally incapable: type
   checkers see a valid string literal; tests compare code to code; CI built a
   site that was fine; an AI reviewer shares the generating distribution and so
   approves its own hallucination. The load-bearing admission is the last one —
   careful reading checks *coherence*, and the text was coherent. Broken code
   looks broken; a false sentence looks finished.
   Section 07 is deliberately unflattering to the rule and should stay that way.

   **Known soft spot — §06.** It records that the fabricated mechanism had also
   reached the portfolio case study and the résumé, and that all three drifted
   the same direction (toward claiming more) because each was written from the
   previous artifact rather than from the repo. It **asserts that drift without
   showing it**, because the résumé was being revised separately and quoting it
   was out of scope. Every other section has data behind it; this one has only
   an argument. **Once the résumé revision lands, add one concrete before/after
   to §06.** That closes the only gap a skeptical reader can push on.

### Open — Phase 7 and beyond

- **Testimonials — blocked on Malav.** Needs three short quotes: Crewasis EM,
  Tatvasoft lead, one Northeastern professor. Nothing to build until quotes exist.
- **Blog post #3** — suggested topic: *"Why I chose RabbitMQ over Kafka and SQS for a
  10K-job queue."* Natural close to a three-post arc on distributed messaging, and the
  trade-offs are already sketched in the Task Queue case study.
- **Live demos** — every project has a `[Code]` button; none have `[Live Demo]`.
  Deploying the Voice Agent and Vehicle Rental frontend (Fly.io / Render) is the
  highest-conversion item left. Full-stack deploys of all seven projects were ruled out
  as costly and prone to going stale.
- **Loom walkthrough** — 90-second demo of the task queue, embedded in its case study.
  Never recorded.

---

## 5a. Parked backlog — tracked, in Malav's stated priority order

Nothing here is started. Post 2's defects (§5, above) come first next session.

| # | Item | Notes |
|---|---|---|
| 1 | ~~**Privacy**~~ | **IMPLEMENTED LOCALLY 27 Dec 2026 — §13. Not deployed.** The Sept 9 probe row is still in production. Original item: truncate or hash IP, 90-day retention, publish `/privacy`, delete the Sept 9 probe row. See §2a. |
| 2 | ~~**ADMIN_SECRET out of the query string**~~ | **IMPLEMENTED LOCALLY 27 Dec 2026 — §13. Not deployed.** Original item: it's logged in Vercel access logs on every `/admin` load. Cookie path is half-built (the route already reads `admin_secret`); needs `HttpOnly; Secure; SameSite=Strict`, a constant-time compare, and a rate limit — `/api/admin/stats` is currently brute-forceable unthrottled. |
| 3 | ~~**Rate limits on four unthrottled write routes**~~ | **IMPLEMENTED LOCALLY 27 Dec 2026 — §13. Not deployed.** Original item: only `/api/track` is limited (10/min/IP). `/api/page-view`, `/api/event`, `/api/session-end`, `/api/track-duration` have none. Mint session UUIDs at 10/min, then hammer `page-view` with unbounded distinct `path` values → unbounded row growth. Also cap `event.metadata` size (currently uncapped JSONB). |
| 4 | **`ssl: { rejectUnauthorized: false }`** | `src/lib/db.ts:40`. Looks like it disables cert verification in production, but on `pg` 8.20.0 it is **probably dead code** — see §9. Resolve which branch applies before touching it. |
| 5 | ~~**9 npm audit vulnerabilities**~~ | **SUPERSEDED — the real baseline was 21 audit entries, not 9 (2 critical, 9 high). 21 → 4 locally, 27 Dec 2026, §13. Not deployed.** Original item said 3 moderate, 5 high, 1 critical. Own commit — it's a lockfile change. |
| 6 | ~~**`/api/track` hard-fails 500**~~ | **IMPLEMENTED LOCALLY 27 Dec 2026 — §13. Not deployed.** Original item: should degrade quietly; it's non-essential tracking. Same fail-soft argument as the Upstash path in `src/lib/rateLimit.ts`. |
| 7 | ~~**README "110+ APIs shipped, 99.9% uptime"**~~ | **CLOSED 23 Dec 2026 — the item was stale, not the claim.** A fresh clone of `malav-250/malav-250` at `616f153` has **0 hits** for "110+", "99.9", "uptime" and "APIs shipped"; README.md:22 is now `</a>`. The claims had already been removed. **99.9% uptime remains prohibited everywhere** until an observation window is documented. |
| 8 | ~~**`portfolio.ts:702` "sub-500ms latency"**~~ | **CLOSED 23 Dec 2026.** `grep -rn "sub-500" src/` → 0 hits; line 702 is now a `github:` URL. The two surviving `500ms` strings are both defensible: the Tatvasoft bullet says `at p95 under 500ms` under load test, and the voice-agent case study's is a general statement about human turn-taking, not a claim about his work. |
| 9 | ~~**`malavgajera.com` NXDOMAIN**~~ | **CLOSED 27 Dec 2026 — the item was mis-stated.** Still NXDOMAIN (re-verified against 8.8.8.8, A and NS), but advertised **nowhere**: zero hits in `src/`, `public/`, the profile README, the GPU docs repo, the canonical `.tex`, and the published PDF's link annotations. The only occurrences are the lines in this file saying it is not live. See §13. |
| 10 | **Git history authorship — CORRECTED, mostly closed** | ~~"All 19 pre-`6f87599` commits are grey on `malav-250`."~~ **That was wrong.** Those 19 commits are authored `gajera.ma@northeastern.edu`, which is linked to **`malavgajera250`** — Malav's own secondary GitHub account. They are not grey or unlinked; they resolve to a real account and show as 19 contributions in GitHub's contributors API. The repo therefore has **two** contributors, both Malav. Consolidating the two accounts into one would mean rewriting author emails on 19 commits — a separate decision, **not** approved, and deliberately declined on Dec 22, 2026. `user.email` is fixed going forward (`78475119+malav-250@users.noreply.github.com`, local and global) — **verify it before any commit.** |

---

## 6. Longer-horizon gaps

From an earlier audit of the profile against 2026 backend hiring. These are development
goals, not website tasks — listed so a new session doesn't re-derive them:

- **Kubernetes** — no signal anywhere. Task queue runs on ECS Fargate. Suggested:
  redeploy to small EKS or k3s, write up why.
- **Kafka** — messaging story is Celery + RabbitMQ only.
- **Applied LLM stack** — has PyTorch/TensorFlow/BERT/HuggingFace (research stack), but
  no RAG over a real corpus, eval harness, prompt versioning, or cost/latency telemetry.
  Assessed as the highest-leverage gap.
- **Open-source contributions** — no merged PRs to recognized projects.
- **AWS Solutions Architect Associate** — not held. (Skip Cloud Practitioner.)

---

## 6a. Deploys — a successful `git push` does NOT mean deployed

**Read this before claiming anything is live.**

On Sept 9, 2026 the rewrite was committed and pushed successfully — remote `main`
confirmed at the new SHA — and then *nothing happened for fifteen minutes*. All
routes returned 200 while serving the old content, identical stale ETags across
every host. Root cause: **the Vercel Git integration had silently disconnected
after Jun 6, 2026 and gone unnoticed for three months.** Malav reconnected it and
pushed an empty trigger commit (`c544660`) to force a build.

Consequences to internalize:

1. **A 200 is not evidence.** Static pages keep serving happily from the old
   deployment. Status codes tell you nothing about whether your change shipped.
2. **`git push` succeeding tells you only that GitHub has the commit.** It says
   nothing about Vercel.
3. **Every "deployed" claim must be backed by fetching the live page and
   asserting on content** — a string that exists only in the new version, and
   ideally a string that exists only in the old one, asserted absent. Report both.
4. A changed `ETag` between before and after is good corroborating evidence. A
   large `Age` header suggests you're looking at a long-lived cached response.

A useful diagnostic worth remembering: during that outage, the suspicion was that
deploys had been broken since June, which would have meant `f66f1ed` (the resume
sync) never shipped. That was **disproved** by checking that live `/resume.pdf` is
161,508 bytes, matching local. Test the hypothesis before reporting it.

### Vercel CLI

**Vercel CLI 59.14.0 is now installed** as a fallback path for inspecting
deployments when the dashboard isn't at hand and the Git integration is in doubt.
Project link lives in `.vercel/project.json` (gitignored):
`projectId prj_6glODkP1QrVMOpykuzb4ta6TJzGu`.

**`gh` CLI 2.108.0 (2026-12-16) IS installed and authenticated as `malav-250`.**
*Superseded: this section previously said it was not on the PowerShell path —
corrected 23 Dec 2026.* Use it directly for GitHub API work (PR status, contributor
data, cross-repo reads) rather than scripting around `git`.

### Local toolchain gotchas

- **Node lives at `C:\Program Files\nodejs`** but may not be on a given shell's
  PATH — a session started before installation inherits a stale environment.
  Prepend it explicitly: `$env:Path = "C:\Program Files\nodejs;" + $env:Path`.
- **`next dev` and `next build` share `.next/`.** Running a production build while
  the dev server is live clobbers the dev chunk manifest and produces
  `Cannot find module './vendor-chunks/lucide-react.js'` 500s that look like
  content errors but aren't. Stop the dev server before building.
- **Use `npm ci`, not `npm install`**, when reproducing a known-good build — the
  dependency ranges are all carets and the lockfile is the only thing pinning
  them. npm 11 blocks install scripts by default, so `sharp` and `unrs-resolver`
  don't run theirs; the build doesn't need them.
- A `.claude/launch.json` for the dev server needs `cmd.exe` plus the 8.3 short
  path (`C:\PROGRA~1\nodejs\npm.cmd`) to work around PATH and quoting issues.

---

## 7. How Malav likes to work

Worth honoring — this came up repeatedly:

- **Preview before deploy.** He asks to see changes on `localhost:3000` first, then
  says "deploy" explicitly. Don't push to production unprompted.
- **On approval, ship the whole thing:** build → commit → push → deploy → verify live
  URLs return 200. He expects the verification table.
- **One phase at a time.** He picks a phase, it gets completed and shipped, then he
  picks the next. Don't run ahead into unrequested phases.
- **Straight assessments over encouragement.** He asked directly for what would make a
  recruiter bounce, and acted on all of it.

---

## 8. Suggested opening move for the new session

```
Read CLAUDE.md — §4c first, then §2a. The portfolio is at
C:\Users\malav\Downloads\portfolio, live at malavgajera.is-a.dev.

Both blog posts are audited and clean. Next up is the privacy work on
the analytics layer. Confirm the repo is clean and on main.
```

Sanity checks before any new work:

```bash
git -C "C:\Users\malav\Downloads\portfolio" status
git -C "C:\Users\malav\Downloads\portfolio" log --oneline -5
git -C "C:\Users\malav\Downloads\portfolio" config user.email
```

Expect a clean tree on `main`, and `78475119+malav-250@users.noreply.github.com`
for the email — **stop and say so if the email differs**, don't commit. The most
recent commits are listed at the bottom of this file. Then, with Node on
PATH (§6a):

```bash
npm ci && npm run build
```

Expect a clean build with **23** pages prerendered from committed `main` as of
23 Dec 2026 (4 blog posts, 11 project paths) — or **24** with the uncommitted §13
changes applied, which add `/privacy`. The count grows by one per blog post and
one per project.

Also, as of §13: `npm test` → 49 pass, 0 fail. `npm run lint` → 0 errors and 2
**pre-existing** warnings. `npx tsc --noEmit` → 0 errors.

---

## 9. The `pg` SSL question — analysed Sept 9, 2026, nothing changed

`src/lib/db.ts` passes `connectionString` **and**, in production, `ssl: {
rejectUnauthorized: false }`. Which wins is the opposite of what the code implies.

**The connection string wins.** `pg/lib/connection-parameters.js:59-61`:

```js
// if the config has a connectionString defined, parse IT into the config we use
// this will override other default values with what is stored in connectionString
if (config.connectionString) {
  config = Object.assign({}, config, parse(config.connectionString))
}
```

`Object.assign` gives the later source precedence, so anything `parse()` produces
overwrites what the caller passed. The docs say the same: *"If any of these
options are used then the `ssl` object is replaced and any additional options
provided there will be lost."*

And `pg-connection-string/index.js:77-79` sets `config.ssl = {}` whenever the URL
contains `sslcert`, `sslkey`, `sslrootcert`, **or `sslmode`**. So:

- **If `DATABASE_URL` contains `?sslmode=...`** → parsed `ssl` replaces
  `{ rejectUnauthorized: false }`. For `prefer` / `require` / `verify-ca` /
  `verify-full`, the switch at `:132-152` leaves `ssl = {}` — no
  `rejectUnauthorized` override — so Node's TLS defaults apply: verification and
  hostname checking **ON**. The `db.ts` line is dead code and the connection is
  *more* secure than it looks.
- **If `DATABASE_URL` has no ssl params** → `parse()` returns no `ssl` key,
  `Object.assign` doesn't clobber it, and `{ rejectUnauthorized: false }` applies.
  Verification genuinely **OFF**.

`.env.example` documents `?sslmode=require` for Neon, which suggests the first
branch — but the real value is a Vercel env var and was not inspected.

### What `sslmode=require` silently becomes

On 8.20.0, without `uselibpqcompat`, `require` is an **alias for `verify-full`** —
stricter than libpq, where `require` means encrypt-without-verify. The library
warns about this (`pg-connection-string/index.js:216-223`):

> SECURITY WARNING: The SSL modes 'prefer', 'require', and 'verify-ca' are treated
> as aliases for 'verify-full'. In the next major version (pg-connection-string
> v3.0.0 and pg v9.0.0), these modes will adopt standard libpq semantics, which
> have weaker security guarantees.

**This is a latent security downgrade on a future major bump.** Today
`sslmode=require` verifies fully; under pg 9 it will silently stop verifying. The
fix the library recommends is to write `sslmode=verify-full` explicitly, which
pins current behavior across the upgrade.

**Note there is no `pg` v9 today** — latest published is 8.23.0; this project is
pinned at 8.20.0. The v9 reference comes from that warning, not from a release.

### How to settle which branch is live

Look in Vercel runtime logs for the `SECURITY WARNING` string above. Present →
`DATABASE_URL` carries an `sslmode`, verification is on, `db.ts:40` is inert.
Absent → no `sslmode`, and verification is off for real.

Also worth knowing: outside production `config.ssl` is undefined, so
`connection-parameters.js:85` falls back to `readSSLConfigFromEnvironment()` —
`PGSSLMODE` / `PGSSLROOTCERT` can influence local behavior.

---

## 10. Attribution cleanup and the Dec 22, 2026 history rewrite

**What was wrong.** GitHub's contributor graph listed **`@claude`** as a third
contributor. The cause was not authorship — Claude was never an author or a
committer on any commit. **27 of the 33 commits carried one automatically
generated `Co-Authored-By: Claude … <noreply@anthropic.com>` trailer**, and
GitHub's web contributor graph credits trailer co-authors (its REST
`/contributors` endpoint does not, which is why the API showed 2 and the graph
showed 3).

**This removed automatic Git co-author trailers only. It did not and must not
erase the record that AI tooling was used on this project.** That record is
load-bearing: post 3 is *about* an AI-generated architectural hallucination,
§4a–§4c document the failure and the rules that came out of it, and a commit
body still names Claude Code in a tools list. All of that stays. Do not treat
this cleanup as licence to scrub tool-use documentation.

### Result

| | |
|---|---|
| Original HEAD | `74e50ba450a2cd509342d9a4e306a73ca9036e9a` |
| Rewritten HEAD | `b025ffcf105743464f8050e4a08df9d7511316d3` |
| Trailers removed | **exactly 27**, one per affected commit |
| Commits | 33 before, 33 after |
| SHAs changed | 32 (only the root `a31e738` kept its SHA) |
| Messages changed | 27; the other 6 are byte-identical |
| Source trees | **all 33 identical** — tree-hash sequence SHA-256 `7092deab42cae296338ae101f297eb1dcd9970298e89fb63eda06b96c1871e9c`, unchanged |
| HEAD tree | `dec0ae8f26a855839b15e37c5c0aa26cad043b2c`, unchanged |
| Author / committer identities and dates | **all 33 unchanged** |
| Contributors | 2, both Malav — `malav-250` (14) and `malavgajera250` (19). See §5a item 10 |

Method: `git filter-branch --msg-filter` on `refs/heads/main` only, deleting
lines matching `^Co-Authored-By:.*<noreply@anthropic.com>$` and normalising the
orphaned blank line. No author rewriting, no squash, no date changes.

### Recovery artifacts — do not delete

`C:\Users\malav\portfolio-rewrite-20261222\` holds the mirror clone
(`portfolio-backup.git`), the bundle (`portfolio-backup.bundle`, verified), the
old→new SHA map (`sha_mapping.tsv` / `.json`, 33 rows), the original commit
messages and metadata, the filter script, and `README-RESTORE.txt`.
`refs/original/refs/heads/main` in the local repo still points at `74e50ba4`.
**Do not run `git gc` or delete `refs/original`.**

Old SHA permalinks on github.com still resolve (the objects are unreferenced,
not deleted) and those *old* pages still show the trailer. They are unreachable
from `main`; `git merge-base --is-ancestor 4fb6bec main` fails, by design.

### Preventing recurrence

`.claude/settings.local.json` (project-local, gitignored via `.gitignore:41`)
now carries:

```json
"attribution": { "commitTrailers": false }
```

Verified against Claude Code **2.1.252**, whose schema exposes
`attribution: ["commit","pr","sessionUrl","commitTrailers"]` and marks the older
`includeCoAuthoredBy` *"Deprecated: Use attribution instead."* **Do not use
`includeCoAuthoredBy`.** Because `.claude/` is gitignored the setting is local
only — it will not travel to a fresh clone, so re-apply it there.

### Also completed in this stretch (Dec 2026)

- **Agent Operations Platform released publicly** — `github.com/malav-250/agent-operations-platform`, MIT, tagged `v0.1.0`.
- **Portfolio case study** — `/projects/agent-operations-platform`, now the flagship entry, first in the projects list.
- **Blog post 4** — "A lease that expires is not a lock", slug `a-lease-that-expires-is-not-a-lock`, ~3,400 prose words, 13 min. Exclusive *execution* vs exclusive *commitment*; fencing; what fencing does not protect. Carries a disclosed limitation: the expiry predicate compares against a wall-clock timestamp sampled before the write lock, connection and `BEGIN IMMEDIATE`, and no monotonic guard exists.

### Still outstanding

1. ~~**Master résumé update** — paused mid-assessment, 17 open questions.~~
   **COMPLETE 23 Dec 2026 — see §11.** All 17 answered; the master résumé is final.
   **Do not reopen résumé optimization.**
2. **Privacy work** (§2a, §5a item 1) — including the Sept 9, 2026 analytics probe row (`sessionId f3fc3b97-b0c4-44f5-8efc-020a9ff9a06c`, `visitorId 0b9db8f1-e087-4e26-aef0-1f5507e9f50a`), **still not deleted**.
3. The rest of §5a, unchanged, except items 7, 8 and 10 which are now closed.

---

## 11. Master résumé synchronization — Dec 23, 2026 (Stage C)

The master résumé was finalized and the portfolio aligned to it. **The résumé itself
is closed — do not reopen résumé optimization or the flagship engineering audit.**

### Canonical source of truth

The résumé lives **outside this repo**, at
`C:\Users\malav\Downloads\Resume_project\Malav_Gajera_Claude_Project_Setup\Claude_Resume_Project_Setup\`.

| | sha256 | bytes |
|---|---|---|
| `Malav_Gajera_Master_Base.tex` | `f37637356511a8437db8fe3e92d73faba04caba9507171463fc237dc0fe2bed5` | 10,182 |
| `Malav_Gajera_Master_Base.pdf` | `085112fb932c391153c4b62b11804beb960be61681f537dbd7adba52ec3eec47` | 139,668 |

**`public/resume.pdf` is now byte-identical to that PDF** — same sha256, 139,668 B,
1 page, 8 hyperlinks. The superseded 6 June 2026 build (`30a7026e…`, 161,508 B) is
archived at `Resume_project\_resume_archive\portfolio-resume-replaced-20261223\`
with a `SHA256SUMS.txt`. A private evidence register sits beside the canonical
résumé; **it is deliberately NOT in this repository and must never be copied here.**

### Portfolio corrections applied

| Area | Before → After |
|---|---|
| Degree | "Computer Software Engineering" → **"Software Engineering Systems"** in `portfolio.ts` (education, hero, about) and `layout.tsx` (SEO description + Person JSON-LD). GPA, dates and "(Expected)" untouched. |
| Tatvasoft | Two role objects (Jun–Aug 2023, 3 mo + Jan–May 2024, 5 mo) and a "two separate internships" note → **one role, July 2023 – July 2024, 13 months**. Bullets rewritten to the confirmed set: 110+ endpoints across 8+ modules, ~30% queries/sec **and** ~30% query-execution time across 15+ PostgreSQL tables, Azure DevOps + xUnit with "contributed to a 20% reduction in production defects". `Experience.tsx` intro copy and the trajectory strip ("3 + 5 mo" → "13 mo") also corrected. |
| Crewasis | Aligned to the résumé: added 5K+ MAU as platform-scale context, FastAPI/React/TypeScript/Terraform, and the **~40%** release-cycle figure. Kept the p95/query-volume bullet verbatim — it already carried its measurement tools. Blue-green retained **here only**. |
| Cloud project | Seven blue-green references removed. Subtitle → "Rolling CI/CD". The decision card is now "Rolling replacement via ASG instance refresh — **not** blue-green" and states explicitly that a failed refresh halts without rolling back. Diagram: **NAT Gateway node deleted**, EC2 moved from Private to Public subnets (`vpc_zone_identifier = aws_subnet.public[*].id`), RDS relabelled "not publicly accessible". KMS / Secrets Manager / CloudWatch added to the tech stack. 10K+ figure kept **with its load-test qualifier**. |
| `EngineerMindset.tsx` | **Unused** — zero imports repo-wide, verified. Its six unsourced achievement badges were replaced with plain capability labels and a comment explaining why. **Not mounted; do not mount without re-reviewing every string.** |
| Open source | One sentence added to `aboutContent.description`: an **open** PR to pika. Re-verified live via `gh` on 23 Dec 2026: `state: open`, `merged: false`. Never describe it as merged, and never attribute maintainer Luke Bakken's two branch commits (`72be1c6a`, `e20b19ed`) to Malav. The PR's AI-use disclosure is untouched. |

### An architecture finding worth keeping

Re-verifying the cloud repos turned up two diagram errors beyond the blue-green
wording: the ASG runs in the **public** subnets, not the private ones, and
`db_multi_az` **defaults to `false`** ("Set to true for production"), so the
database the default config deploys is not Multi-AZ even though the VPC, ASG and
ALB genuinely are. The diagram said otherwise on both counts. Same defect class as
§4a — prose and diagrams drifting from the repo they point at.

### Still out of sync

The profile repo `malav-250/malav-250` still carries the old degree title
(README.md:29), blue-green wording (README.md:60-61), and the superseded
`resume.pdf`. **Stage D is deferred and not authorized.**

---

## 12. GPU and Transportation project audit — Dec 26, 2026

Same defect class as §4a and §11: **prose describing a system the artifacts don't
support.** Found while building evidence for these two as résumé-substitutable
alternatives. Both entries in `portfolio.ts` were corrected; the Stage C commit
(`3f8a3b6`) was left intact and these are a separate change.

Teammate names are deliberately omitted from this file — both are group academic
submissions and this repo is public. Student identifiers must never appear here.

### Distributed GPU Training Pipeline (CSYE 7105, two-person team)

Sources: course report, slide deck, speaker-notes script, `Code_files/*.py`,
`Processed_data/metadata/*`, and the public README.

| Claim | Verdict |
|---|---|
| NVIDIA **A100** | **CONTRADICTED.** Zero hits anywhere. Report says 4× Tesla V100 + RTX A5000; the speaker notes say **three** V100s. Count unresolved — state the GPU class, not a count. |
| **Slurm** / `sbatch` / Explorer cluster | **UNSUPPORTED.** Zero hits across every artifact; no submission scripts, no Slurm stdout/stderr anywhere on disk. |
| **Multi-node** execution | **UNSUPPORTED.** The deck lists "testing on larger clusters (8+ GPUs)" as *future work*. |
| **25× faster data retrieval** | **CONTRADICTED as stated.** The 24.8× is 104 GB → 4.2 GB, a *size ratio*, and not a lossless one: `pipeline_stats.json` records `sample_rate: 15`, `max_frames: 300`, `resize_shape: [224,224]`, and features are ResNet-50 2048-d vectors over a **950-video subset**, not the full corpus. Measured frame retention is 166,756 / 2,493,073 = **6.69%**. Not compression, not retrieval speed. |
| **~8× speedup at 16 CPUs** | **UNATTRIBUTABLE — corrected 26 Dec 2026.** *Superseded: the earlier verdict "cite 5.95× at 8" — withdrawn.* `benchmark_results.csv` does record 5.95× at 8 workers (efficiency 0.744), but its timings are 0.2207 / 0.1193 / 0.0565 / 0.0371 s — three orders of magnitude below the real pipeline — **no code in `Code_files/` writes that CSV**, and `cpu_benchmark_results.png` carries no workload label. It cannot be attributed to the video pipeline and must not be published. The real preprocessing benchmark is `joblib_vs_dask_multi_cpu_comparison.png`; see the measurements table below. |
| FSDP **39%** | **CONFIRMED as training *time*,** 1→3 GPUs. It is **not** a memory figure — there is **zero** GPU-memory instrumentation in the codebase (no `max_memory_allocated`/`reserved`). Never state it as memory saved. |
| FSDP **SHARD_GRAD_OP** "best balance" | **NOT ESTABLISHED, either way.** Deck and README say it was used and was best; the speaker notes say *"we didn't implement it in this project."* The code's **default** is `FULL_SHARD`, but `--sharding_strategy` is a CLI argument, so the default is not evidence of the executed run — and we know the run overrode at least one default (`gpu_counts` defaults to `[1,2,4]`, the charts show 1/2/3). The executed value *was* written into `training_results_fsdp_*gpu.json` at `FSDP_Multiple_Gpu.py:751`, but **no result JSON survives**. Distinguish the implementation default from the benchmark configuration; attribute the measured numbers to neither strategy. |
| **AMP 1.5×** | **SCOPE ERROR.** AMP exists **only** in `FSDP_Multiple_Gpu.py` (fp16 `MixedPrecision` + `GradScaler`). Zero AMP in the DDP and DP scripts. Never attribute it to DDP. |
| DDP speedup | **RESOLVED — 1.41× at 3 GPUs.** `DDPspeedup_vs_gpus.png` is generated by the benchmark code from measured values and carries explicit data labels: **1.00× / 1.30× / 1.41×** at 1/2/3 GPUs, with 100% / 65.2% / 47.2% efficiency. This is primary evidence and it backs the speaker notes. The deck's "1.98× at 4 GPUs" has **no surviving 4-GPU data point**; the notes' own "nearly 2× with 3 GPUs" conclusion is contradicted by their own chart. Safe to publish 1.30×/1.41× with the efficiency figures. |
| DP vs DDP comparison | **INVALID.** `DP_Gpu.py` benchmarks a `SyntheticDataset` of `torch.rand` tensors through a `HeavyComputationModel`; DDP and FSDP read the real HDF5 feature store. Different workloads — not comparable. Both also scale the batch with GPU count (weak scaling). |
| **81% acc / 0.83 P / 0.69 R / 0.78 F1** | **MUTUALLY INCONSISTENT as a single binary evaluation.** `f1_score(y_true, y_pred)` is called with no `average=`, so sklearn's binary positive-class default applies and the harmonic mean must hold: 2(0.83·0.69)/(0.83+0.69) = **0.7536**, not 0.78. **Rounding does not explain it** — with P∈[0.825,0.835) and R∈[0.685,0.695), F1 is bounded by **[0.7485, 0.7586]**, while a reported 0.78 requires ≥0.775; the intervals are disjoint by 0.0164. **Why they disagree is NOT established.** Independent best-metric tracking is *one plausible* mechanism (`best_val_f1` is a running maximum over 16 epochs, tracked separately from `best_val_loss`, and precision/recall have no "best" tracker), but no checkpoint, W&B run or metric history survives, so **do not assert the figures came from different epochs.** Do not publish them, and do not silently restate F1 as 0.75. |

**On the accuracy inference.** Precision and recall alone do not determine
accuracy — prevalence is also required. The derivation used
`train_test_split.json`, which records `test_size: 190` and
`test_anomaly_ratio: 0.47368421052631576` → 90 positives / 100 negatives, giving
TP=62.1, FP=12.7, TN=87.3 and accuracy **0.7862** against a reported 81%.
That source is the recorded evaluation split, **not** the training distribution —
but whether the reported figures were computed on *that* split is **not
established**, so treat the 78.6% as conditional on an unproven premise rather
than as a contradiction of the 81%. (For reference, 81% would be consistent with
P/R at ~42% prevalence, i.e. ~80 positives, not the 90 recorded.)

**Verified measurements that DO survive**, read from charts the benchmark code
generated with embedded data labels — these are publishable:

| Measurement | Value | Source |
|---|---|---|
| DDP speedup (real feature store) | 1.00× / **1.30×** / **1.41×** at 1/2/3 GPUs; 100% / 65.2% / 47.2% efficiency | `DDPspeedup_vs_gpus.png` |
| FSDP speedup (real feature store) | 1.00× / ~1.35× / **~1.65×** at 1/2/3 GPUs → **~39% training-time reduction** | `fsdp_speedup_vs_gpus.png` |
| DataParallel (**synthetic** workload) | 388.7s / 315.9s / 261.0s at 1/2/3 GPUs (1.49×) | `DP.png` |
| Preprocessing decode-and-load, Joblib | 962.0 / 728.1 / **429.5** s at 1/2/4 CPUs — **2.24×**, 55.4% less elapsed time | `joblib_vs_dask_multi_cpu_comparison.png` |
| Preprocessing decode-and-load, Dask | 482.2 / **414.1** / 416.0 s at 1/2/4 CPUs — 1.16× at 2 CPUs, **no improvement at 4** (+1.9 s) | same chart |

**Scope of the preprocessing benchmark — established 26 Dec 2026.** It times a
decode-and-load pass only: directory walk, OpenCV decode at every **30th** frame
(not the pipeline’s 15th), resize to 224×224, JSON load. **917 videos and 151 JSON
files**, 0 pickle files (the PoseLift directory was absent). ResNet-50 extraction,
the 300-frame cap and HDF5 writing are all **outside** the timed region. One worker
process per CPU — the chart title’s "4 workers per CPU" is a print-statement label
contradicted by the code (`threads_per_worker = 1`). Single observations, no
repeats. Dask builds and tears down a `LocalCluster` **inside** its timed region
and Joblib does not, so the two are not symmetric; report each against its own
baseline and never call either universally faster. No CPU affinity control, no
output-equivalence check. The retained notebook sets `cpu_counts = [1, 2]` and its
captured run logs different timings (Joblib 607.89/469.57/251.24 s), so the chart
comes from a session whose configuration no longer exists.

Note the DP figure *exceeds* DDP's on its own workload, so "DDP outperformed DP"
is unsupported **in both directions** — they measure different things. Always
state which workload a number came from.

Also established: evaluation is binary at threshold 0.5 on a **stratified 760/190
video-level split** (`random_seed: 42`) — a legitimate video-disjoint split, but
**not** the official UCF-Crime test split. Dataset actually processed: **950
videos, 60.6 hours** (the README's "1,900 videos / 128 hours" describes the full
public corpus, not the subset).

### Vehicle Rental & Booking Platform (CSYE 6200, five-person team)

| Claim | Verdict |
|---|---|
| **Microservices** | **FALSE.** One `pom.xml`, one `application.properties`, one `uhaul.backend` package. A layered monolith. |
| **Redis caching** / sub-200ms reads | **FALSE.** Zero Redis anywhere in the repo — no dependency, no config, no client. The latency figure has no benchmark. |
| **Row-level / pessimistic locking** | **FALSE**, and worse than absent. The complete write path — `BookingController:31` → `BookingService:45` `createBooking` — looks up customer and vehicle, writes a PENDING transaction, and saves the booking. **It never checks availability at all.** No `@Lock`, no `LockModeType`, no `@Version`, no `FOR UPDATE`, no native query, no `@UniqueConstraint` on `BookingAssignment`, no DDL (Hibernate `ddl-auto=update` generates the schema). The overlap query at `BookingRepository:21` is **commented out**. The availability filter at `VehicleService:125` is read-path only, used to build listings, and is never consulted on write. So there is no double-booking prevention of any kind — concurrent or sequential. Now documented as an honest limitation on the project page. |
| JWT / RBAC as Malav's work | **NOT HIS.** Per the milestone document, customer and admin auth flows were two teammates'. His own: chatbot corpus/preprocessing/model selection, a Spring Security **login endpoint**, the admin vehicle-management UI, and the **Command** pattern. Attribute only those. |
| "Python, Flask" in the milestone stack line | Not in the repo. Ignore it. |

Genuinely supported: Spring Boot + Spring Data JPA + PostgreSQL (H2 locally),
Spring Security with jjwt, 44 Java classes, GoF patterns (Factory with
`synchronized` singleton accessors, Command, Repository, DTO), and a Next.js +
NextUI + Redux Toolkit frontend with Zod-validated forms. One default Spring
context-load test; no Dockerfile, no CI.

### Site changes made

`limitations?: string[]` and `githubLabel?: string` were added to the `Project`
interface. `limitations` renders through the **existing** "05 — Next" section in
`CaseStudyView.tsx` (titled "Honest limitations" when it comes from a project
rather than a case study) — no new component, no new CSS. `githubLabel` lets the
GPU card read **Docs** instead of **Code**, because that repo publishes a
write-up and no source.

---

## 13. Portfolio security, privacy and maintenance phase — Dec 27, 2026

**Status: implemented, verified and COMMITTED LOCALLY on 28 Dec 2026. NOTHING IS
PUSHED OR DEPLOYED.** Production still runs `2d2141f`, which has the raw-IP
analytics and the URL-secret admin page. **No production security or privacy
improvement is active**, and none will be until the deploy and migration 002 both
complete. Do not describe any of this as live.

Two review packages, both outside the repository:
`…\Resume_project\_portfolio_security-20261227-131237\` (the implementation
review — start at `00-summary.md`) and
`…\Resume_project\_portfolio_readiness-20261228\` (the production-readiness
review — start at `00-FINAL-PRODUCTION-READINESS.md`, then
`11-proposed-commits.md`). The deployment procedure is
`…\Resume_project\PORTFOLIO-PRODUCTION-DEPLOYMENT-RUNBOOK.md`.
Backup: `_portfolio_backup-20261227-131237\`.

### Two baseline facts that earlier notes got wrong

- **There was no ESLint config file**, despite `eslint`, `eslint-config-next` and
  a `"lint": "next lint"` script. On ESLint 9 that script could not pass
  meaningfully. Any earlier "lint passes" claim about this repo was empty.
  `eslint.config.mjs` now exists; the run is 0 errors, 2 **pre-existing**
  warnings (`layout.tsx:134` custom font, `db.ts:14` unused disable directive).
- **There were no tests and no test framework.** There are now 49, on Node 24's
  built-in runner, with zero new dependencies.

### What changed (local)

| Area | Before → After |
|---|---|
| Visitor IP | Raw, indexed, indefinite → daily-rotating HMAC key; address discarded. **Pseudonymous, not anonymous** — say it that way. |
| IPinfo `org` | Collected every new visitor → **not collected**; geo comes from Vercel edge headers. IPinfo is opt-in via `ANALYTICS_GEO_SOURCE`. |
| Query strings | Stored in paths and referrers → stripped at `?`/`#`, client and server |
| User-agent | Stored → not read |
| Retention | Indefinite → 90 days, configurable. **Prune is manual; nothing schedules it.** |
| `/privacy` | Did not exist → exists, footer-linked, in the sitemap, 24 prerendered pages (was 23) |
| Admin secret | `?secret=` in the URL → signed `HttpOnly; Secure; SameSite=Strict` cookie, 12 h, constant-time compare. Query path **removed**, not deprecated. |
| Admin unconfigured | Check skipped → **503, fails closed** |
| Rate limits | 1 of 5 write routes → 5 of 5, plus both admin routes; 4 KB body cap, 1 KB metadata cap |
| Analytics failure | 500 → 200 with `success:false` |
| npm audit | **21** entries (2 critical, 9 high) → **4** (0 critical). `package.json` dependencies **unchanged** — lockfile only. `next` 15.5.14 → 15.5.31 closed all three criticals inside `^15`. |

**The 4 remaining advisories, precisely.** npm reports 4 *entries* covering **5
unique GHSAs** across two chains. Entry counts and advisory counts are not the
same number; don't quote one as the other.

| Package | Installed | Path | Severity | GHSAs |
|---|---|---|---|---|
| `postcss` | 8.4.31 | `node_modules/next/node_modules/postcss` | high | GHSA-qx2v-qp2m-jg93, GHSA-6g55-p6wh-862q, GHSA-fxqj-rqcc-2cmp, GHSA-r28c-9q8g-f849 |
| `next` | 15.5.31 | `node_modules/next` | moderate | none of its own — flagged *via* the postcss above |
| `katex` | 0.16.47 | `node_modules/katex` | low | GHSA-238p-pmpm-9mq7 |
| `mermaid` | 11.17.2 | `node_modules/mermaid` | low | none of its own — flagged *via* katex |

**`postcss` is not vendored.** It is an ordinary npm package installed twice:
`node_modules/postcss` **8.5.35** (this project's own devDependency `^8.5.0` —
clean, and what the Tailwind/Next build actually uses for our CSS) and a nested
copy at 8.4.31 that exists only because `next` declares `"postcss": "8.4.31"` as
an **exact** version, which cannot satisfy `^8.5.0` and so gets its own tree.
There is no `next/dist/compiled/postcss`. An exact pin is a version constraint,
not bundling — don't call it vendoring.

That exact pin is also why `overrides` does not help: two forms were tried
(`"$postcss"` and a literal `8.5.35`) and neither moved the nested copy.

**Demonstrated exposure: none, on current evidence.** The postcss advisories need
attacker-controlled CSS or an attacker-controlled `sourceMappingURL` at build
time; all CSS here is repository-controlled and the build runs on commit. KaTeX
is reachable **only** through mermaid — there is no `remark-math` or
`rehype-katex`, `react-markdown` runs with exactly `[remarkGfm]` and
`[rehypeHighlight]` (`BlogPostView.tsx:116-117`), and no `$$` math delimiter
appears in any data file. Every renderer input is repository-controlled: blog
bodies and diagram source live in `src/data/`, the only `dangerouslySetInnerHTML`
calls are JSON-LD from those same files plus the mermaid SVG, and the admin page
renders neither markdown nor mermaid. **No visitor-supplied content reaches a
markdown, mermaid or katex renderer.** Installed-and-vulnerable is not the same
as exposed; this is a reasoned assessment, not a dismissal.

Both chains are fixable only by `next@16.5.3` / `mermaid@13.0.0` — **major
migrations, deferred to a separate maintenance proposal, not this checkpoint.**

**The in-memory rate limiter is per serverless instance.** Without Upstash it does
not enforce a global rate. Never describe it as if it does.

### Migrations — tested locally, NOT executed in production

**Nothing has been run against the production database.** No production security
or privacy improvement is active until the deploy completes; until then production
still stores raw IPs.

`002_privacy.sql` (additive, reversible) · `003_retention.sql` (installs the prune
function; installing deletes nothing) · `004_drop_raw_ip.sql` (**IRREVERSIBLE** —
drops the `ip` column; **deferred, not part of the publication set**). Ordering
matters: **002 must run before the deploy**, because the new code stops writing
`ip` while it is still `NOT NULL`.

**001, 002 and 003 were executed on 28 Dec 2026 against a disposable local
PostgreSQL 17.6 cluster** (`initdb`, port 54399, synthetic rows only, deleted
afterwards). Scenarios that passed: fresh database 001→002→003; 002 over an
existing schema holding three synthetic visitors aged 5/120/200 days, with every
row and IP preserved; idempotent re-run of 002 and 003; rollback of 002; new-code
INSERT rejected before 002 and accepted after; old-code INSERT still accepted
after 002; `prune_analytics(90)` cascading correctly and `prune_analytics(0)`
refused by its guard. **004 was never executed anywhere.**

That run is also what found the blocker: the index expression in 002 was
originally `(created_at::date)`, which PostgreSQL rejects because the
`timestamptz → date` cast is STABLE, not IMMUTABLE. Corrected to
`(created_at AT TIME ZONE 'UTC')::date`, and `upsertVisitorByKey` in
`analytics-service.ts` was changed to match — the visitor key rotates on the UTC
day, so a session-local comparison would disagree with it outside UTC.

### Blocked on Malav

1. **Which LinkedIn URL is canonical.** `portfolio.ts:7` and `layout.tsx:102` say
   `www.linkedin.com/in/malav-gajera-884003202/`; the résumé and GitHub profile say
   `linkedin.com/in/malavgajera`. Probes: **999** (LinkedIn anti-bot) on both `www`
   forms, **200** on the apex form which was a `Checking your browser - reCAPTCHA`
   interstitial. **Ownership cannot be established from an unauthenticated probe.**
   Not changed. Do not guess.
2. **`ADMIN_SECRET` rotation.** It was written into Vercel access logs on every
   `/admin` load for the life of the old page. Treat it as exposed. Procedure in
   `05-admin-authentication.md`; rotate **after or with** the deploy, not before.
3. **Whether to drop the `ip` column.**

### Closed this phase

- **§5a item 1 (privacy)** — implemented locally; production steps remain.
- **§5a item 2 (ADMIN_SECRET in query string)** — implemented locally.
- **§5a item 3 (unthrottled write routes)** — implemented locally.
- **§5a item 5 (npm audit)** — 21 → 4 locally.
- **§5a item 6 (`/api/track` hard-fails 500)** — fails soft locally.
- **§5a item 9 (`malavgajera.com`)** — **CLOSED, and the item was mis-stated.** The
  domain is still NXDOMAIN (re-verified 27 Dec 2026 against 8.8.8.8, both A and NS),
  but it is **advertised nowhere**: zero hits in `src/`, `public/`, the profile
  README, the GPU docs repo, the canonical `.tex`, and the published PDF's eight
  link annotations. The only three occurrences anywhere are the lines in this file
  that already describe it as not live. Nothing to fix.

### Still open

- **§5a item 4** — `db.ts:40` `ssl: { rejectUnauthorized: false }`. Unresolved; the
  live `DATABASE_URL` was not inspected. `.env.example` now recommends
  `sslmode=verify-full`, which pins safe behaviour across a future `pg` 9 bump.
- The **Sept 9, 2026 probe row** is still in production. Deleting it is a production
  database modification and was out of scope.

### AI-Powered-Audio-Summarizer-main credential review (read-only)

**No credential is detectable in that public repo's current source or in any
revision of its complete 9-commit history.** All four tracked files are present in
every commit — no `.env` was ever committed and removed. Every revision of
`main2.py` scanned clean against twelve credential patterns; the only outbound host
in any revision is `localhost` (Ollama + whisper.cpp), and there is no `os.environ`,
`getenv` or `dotenv` usage at all.

**Caveat:** the original finding's wording could not be retrieved — it is in no
private report, and extracting it from the old transcript was blocked as a
credential-exposure risk, correctly, and not retried. So this confirms the repo is
clean; it does not identify what the original finding named. If Malav recalls a real
key ever being in that project, **rotate it regardless.** Minor hygiene gap, not
fixed (out of scope): its `.gitignore` ignores `.env/` the directory, not `.env` the
file.

### Local-only artifact to remove after review

`portfolio/.env.local` holds **dummy** `ADMIN_SECRET` and `ANALYTICS_IP_SALT` values
used for the auth test. Gitignored via `.gitignore:30`. Delete it when done.

---

## Recent commit history

Commits from `aa101f6` onward carry SHAs assigned by the Dec 22, 2026 rewrite
(§10). Pre-rewrite SHAs are in `sha_mapping.tsv`; see §10 for the path.

| Commit | What |
|---|---|
| `b025ffc` | Post 4 published — "A lease that expires is not a lock"; Mermaid fences in blog posts; inline-code wrap fix; reciprocal case-study link (was `74e50ba`) |
| `c7de5ff` | Agent Operations Platform added as the flagship portfolio case study (was `d7198db`) |
| `0dde6cb` | Availability copy made time-robust so it stops rotting (was `d02d58b`) |
| `31a553d` | Post 3 spec tracked (was `5c30907`) |
| `5d8ed11` | Experience section — missing roles added, Crewasis concluded, section restructured (was `e61ae38`) |
| `a7bb4f7` | Post 3 added — "When the code is real and the description isn't"; the correction record for posts 1 and 2 (see §5) |
| `086582c` | CLAUDE.md — sourced-figures rule, §4b post 2 correction, §4c the shared pattern |
| `f3f9b68` | Post 2 corrected — cross-AZ ratio (1/N → (N−1)/N), db.t3.micro price moved, totals refreshed and re-sourced against the AWS Price List API, both tables dated (see §4b) |
| `4e91f65` | Corrected the pg SSL note in CLAUDE.md; added §9 analysis |
| `06f132e` | CLAUDE.md — analytics layer, greppability rule, deploy verification |
| `c544660` | Empty trigger commit — forced a build after the Vercel Git reconnect |
| `8160818` | Dead-letter post rewritten to match the shipped architecture; portfolio.ts claims corrected; blog date hydration bug fixed (see §4a) |
| `6f87599` | CLAUDE.md tracked; `.gitignore` broadened `.env*.local` → `.env*` with `!.env.example`, and `.context/` ignored |
| `f66f1ed` | Resume PDF synced to portfolio + GitHub profile repo (161,508 bytes both) |
| `2080337` | Blog post #2 + headshot reverted and files removed |
| `7565a2f` | Case study pages — `/projects/[slug]`, Mermaid diagrams, modal deleted |
| `b71211c` | Blog system — `/blog`, `/blog/[slug]`, first post, profile README refresh |
