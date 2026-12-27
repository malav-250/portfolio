export const personalInfo = {
  name: "Malav Gajera",
  title: "Backend & Cloud Engineer",
  email: "gajera.ma@northeastern.edu",
  phone: "+1 857-605-9334",
  github: "https://github.com/malav-250",
  linkedin: "https://www.linkedin.com/in/malav-gajera-884003202/",
  resumeUrl: "/resume.pdf",
  location: "Boston, MA",
};

export const heroContent = {
  headline: "Backend & Cloud",
  headlineAccent: "Engineer",
  subheadline:
    "MS in Software Engineering Systems @ Northeastern (3.9 GPA), December 2026. Building production APIs, cloud infrastructure, and CI/CD pipelines. Most recently a Software Engineer Co-op at Crewasis in New York.",
  stats: [
    { value: "3.9", label: "MS GPA — Northeastern" },
    { value: "Dec '26", label: "Graduation" },
    { value: "Jan '27", label: "Available From" },
  ],
};

export const aboutContent = {
  description:
    "I'm a backend and cloud engineer. MS in Software Engineering Systems, Northeastern University — 3.9 GPA, December 2026. Most recently I spent five months in New York as a Software Engineer Co-op at Crewasis — writing Django APIs, optimizing PostgreSQL queries, provisioning AWS infrastructure, and shipping weekly. Before that, a year at Tatvasoft in Ahmedabad building REST APIs in C#/ASP.NET Core, and nine months as a research assistant at Nirma University working on reinforcement learning and audio classification. I focus on backend services, cloud infrastructure, and the CI/CD that ties them together. I also have an open pull request to pika, the Python RabbitMQ client — a channel lifecycle and resource-cleanup fix with regression tests, addressing a maintainer-filed issue.",
  highlights: [
    {
      title: "Backend Services",
      description:
        "Building REST APIs with Django, Spring Boot, FastAPI, and ASP.NET Core. Query optimization, connection pooling, and caching with Redis for low-latency responses.",
      icon: "server",
    },
    {
      title: "Cloud & Infrastructure",
      description:
        "AWS (EC2, RDS, S3, Lambda, SNS), Terraform IaC, Docker containers, and GitHub Actions CI/CD. Infrastructure that's reproducible and version-controlled.",
      icon: "cloud",
    },
    {
      title: "Databases & Storage",
      description:
        "PostgreSQL, MySQL, MongoDB, Redis. Schema design, indexing strategies, query plan analysis, and caching layers for production workloads.",
      icon: "database",
    },
  ],
};

export interface ProjectDecision {
  title: string;
  body: string;
}

export interface ProjectScreenshot {
  // Path relative to /public (e.g. "/screenshots/foo.png")
  src: string;
  alt: string;
  caption?: string;
  // Optional kind hint for layout (full-bleed dashboard vs. social card)
  kind?: "dashboard" | "card" | "diagram";
}

export interface CaseStudyDiagram {
  title: string;
  // Mermaid source
  diagram: string;
  caption?: string;
  // true => a capability/conceptual view, NOT a runtime call graph.
  // Rendered with an explicit label so it can't be misread as one.
  conceptual?: boolean;
}

export interface CaseStudy {
  // Reading time estimate ("4 min read")
  readingTime?: string;
  // Architecture diagram in Mermaid syntax
  architecture: {
    diagram: string;
    caption?: string;
  };
  // Optional extra diagrams (sequences, before/after). Omitted by every
  // pre-existing case study, so they render exactly as before.
  diagrams?: CaseStudyDiagram[];
  // Optional reference links (source, release, docs). Prefer tag-pinned
  // URLs so a reader lands on the exact revision the page describes.
  links?: { label: string; href: string }[];
  // Deeper problem framing for the detail page
  problemDeep: string;
  // The interesting technical decisions, each with its trade-off
  decisions: ProjectDecision[];
  // What actually shipped / measurable outcomes
  outcomes: string[];
  // Honest list of what you'd improve / next steps
  nextSteps: string[];
  // Optional screenshots: repo OG cards, running dashboards, etc.
  screenshots?: ProjectScreenshot[];
}

export interface Project {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  problem: string;
  solution: string;
  impact: string[];
  // Honest constraints / known gaps for projects without a full case study.
  // Rendered in the same "05 — Next" section the case studies use.
  limitations?: string[];
  techStack: string[];
  categories: string[];
  github?: string;
  // Label for the repo link. Defaults to "Code"; set to "Docs" when the
  // public repo holds documentation rather than implementation source.
  githubLabel?: string;
  live?: string;
  featured: boolean;
  badge?: string;
  caseStudy?: CaseStudy;
}

export const projects: Project[] = [
  {
    id: "agent-operations-platform",
    title: "Event-Sourced AI Agent Operations Platform",
    subtitle:
      "Reliable event processing, fenced task execution, and policy-governed AI agent deployments.",
    description:
      "A reference implementation of the reliability substrate an AI agent platform needs underneath it: durable event persistence with schema validation before append, per-handler completion tracking, targeted failure recovery, generation-fenced task claims, and policy-gated deployment promotion with SHA-256 evidence verification. Python and SQLite, standard library only.",
    problem:
      "Agent platforms fail quietly. A handler raises, a shared cursor has already moved past the event, and ordinary replay never offers that work again — the record is still on disk, but nothing will re-run it. Scheduled work has the mirror problem: a worker whose claim has expired is not stopped, and if nothing re-checks ownership at the moment of the write, its stale result lands anyway.",
    solution:
      "Make the dangerous moments explicit and testable. Validate registered schemas before the durable append, record completion per handler rather than per consumer group, re-drive exactly one event into exactly one handler, and check claim identity, generation and expiry inside the same SQLite transaction that performs the protected task-state write. Four reproducible experiments demonstrate the failure modes rather than asserting them.",
    impact: [
      "237 regression tests passing on Python 3.11 and 3.12 in CI.",
      "43 registered event schemas with validation before durable append.",
      "4 reproducible engineering experiments.",
      "Zero third-party runtime dependencies.",
      "10 demonstrations verified locally; CI runs a demonstration smoke test plus all four experiments.",
      "126 Python files in the package, including 22 package initializers.",
      "MIT-licensed public v0.1.0 release.",
    ],
    techStack: [
      "Python",
      "asyncio",
      "SQLite WAL",
      "Event Sourcing",
      "AI Infrastructure",
      "Distributed Systems",
    ],
    categories: ["backend", "ai"],
    github: "https://github.com/malav-250/agent-operations-platform",
    featured: true,
    caseStudy: {
      readingTime: "12 min read",
      links: [
        { label: "Source — v0.1.0", href: "https://github.com/malav-250/agent-operations-platform/tree/v0.1.0" },
        { label: "Release — v0.1.0 (MIT)", href: "https://github.com/malav-250/agent-operations-platform/releases/tag/v0.1.0" },
        { label: "Architecture docs", href: "https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/docs/architecture.md" },
        { label: "Operations runbook", href: "https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/docs/operations.md" },
        { label: "Experiments", href: "https://github.com/malav-250/agent-operations-platform/tree/v0.1.0/experiments" },
        { label: "Test suite", href: "https://github.com/malav-250/agent-operations-platform/tree/v0.1.0/tests" },
        { label: "Technical article — A Lease That Expires Is Not a Lock", href: "/blog/a-lease-that-expires-is-not-a-lock" },
      ],
      problemDeep:
        "This is a reference implementation, not a production system. It runs on SQLite-backed persistence with simulated agent workloads, and it exists to explore one question: what does an AI agent platform need underneath it before anyone should trust it with real work?\n\nThe interesting failures in event-driven systems are not the loud ones. In the original implementation that preceded this release, a handler would raise an exception, the consumer group's shared high-watermark cursor would already have advanced past that offset, and from then on ordinary replay skipped it. The released v0.1.0 implementation does not behave that way — it is what replaced it. Nothing was deleted — the event is still in the durable log, and the failure is recorded in the dead-letter queue — but no routine mechanism will ever hand that event back to the handler that failed it. The work is unreachable rather than lost, which is worse in one specific way: every dashboard says the pipeline is healthy.\n\nScheduled work fails in the mirror image. A lease expires while a worker is still running. The worker is not paused, killed, or notified. If the write path checks ownership *before* doing the work instead of *at* the write, the stale result commits over a newer owner's state. The fix is not a better lock — it is moving the ownership check inside the transaction that performs the protected write.\n\nEverything below was built to make those two moments explicit, and then to demonstrate them with experiments anyone can re-run from the repository.",
      architecture: {
        diagram: `flowchart TB
  P["Publisher"] --> V{"Schema registry<br/>43 topics"}
  V -->|"invalid, or<br/>unregistered + strict"| REJ["Rejected<br/>before append"]
  V -->|"valid, or<br/>unregistered + permissive"| LOG
  LOG[("SQLite event log · WAL")] --> BUS["Durable event bus"]
  LOG -->|"replay"| BUS
  LOG -->|"invalid historical<br/>record"| QR[("Quarantine")]
  BUS --> H["Handlers<br/>serialized per handler"]
  H --> COMP[("Per-handler<br/>completion records")]
  H -->|"raises"| DLQ[("Dead-letter queue")]
  DLQ --> RA["Targeted recovery<br/>one event, one handler"]
  RA --> BUS
  BUS -.->|"events"| SCH
  BUS -.->|"events"| GOV

  subgraph SCH["Scheduler — one SQLite transaction"]
    CL["claim_due<br/>BEGIN IMMEDIATE"] --> TASK[("scheduled_tasks<br/>claim · owner · generation<br/>expiry · status")]
    CM["commit_transition<br/>BEGIN IMMEDIATE"] --> TASK
  end

  subgraph GOV["Governance"]
    POL["Policy engine"] --> AUTH["Promotion<br/>authorization"]
    APPR["Scoped approvals"] --> AUTH
    EVD[("SHA-256 evidence")] --> AUTH
    AUTH --> FSM["Deployment FSM<br/>+ canary"]
  end`,
        caption:
          "Actual subsystem boundaries. Solid arrows are real call or data paths; dotted arrows indicate that the scheduler and governance subsystems publish and consume events through the same bus. Note that live publish, replay, dead-lettering, quarantine and targeted recovery are four distinct paths into delivery — quarantine is reached only by replay of an invalid historical record, not by a live handler failure.",
      },
      diagrams: [
        {
          title: "Validation happens before the durable append",
          diagram: `sequenceDiagram
  autonumber
  participant C as Caller
  participant B as Durable bus
  participant R as Schema registry
  participant L as SQLite event log
  C->>B: publish(envelope)
  B->>R: validate(topic, payload)
  alt registered schema, payload invalid
    R-->>B: SchemaValidationError
    B-->>C: raises — log unchanged
  else unregistered topic, strict_schema=True
    R-->>B: rejected
    B-->>C: raises — log unchanged
  else unregistered topic, permissive (default)
    R-->>B: allowed
    B->>L: append
  else registered schema, payload valid
    R-->>B: ok
    B->>L: append
  end`,
          caption:
            "Validation precedes persistence, so a registered event that fails its schema never reaches the log. The default configuration is permissive: a topic with no registered schema is accepted. Strict mode rejects it. An invalid record already on disk is handled separately — on replay it is quarantined and replay continues.",
        },
        {
          title: "The cursor gap, and what replaced it",
          diagram: `sequenceDiagram
  autonumber
  participant L as Event log
  participant G as Group cursor
  participant H as Handler
  Note over L,H: Before — one shared high-watermark cursor
  L->>H: offset 1
  H--xL: raises
  L->>H: offset 2
  H-->>L: ok
  G->>G: cursor advances to 2
  Note over L,G: offset 1 is still in the log and in the DLQ,<br/>but replay from the cursor will never offer it again
  Note over L,H: After — completion recorded per handler
  L->>H: offset 1
  H--xL: raises — no completion record written
  L->>H: offset 2
  H-->>L: ok — completion record written for offset 2
  Note over L,H: offset 1 has no completion for this handler,<br/>so targeted recovery can re-drive exactly it`,
          caption:
            "“Before” is the original implementation that preceded this release; “after” is the released v0.1.0. The event was never deleted — advancing a shared cursor past a failed offset simply made it unreachable by ordinary replay. Per-handler completion records make the gap addressable, and targeted recovery re-drives one event into one handler. The cost is real: one completion row per handler per event instead of one cursor per group. Handler effects and completion records are not committed atomically. A crash after an effect succeeds but before completion is recorded can cause that effect to be repeated during recovery. The implementation does not guarantee exactly-once execution or universal at-least-once delivery.",
        },
        {
          title: "An expired claim cannot commit",
          diagram: `sequenceDiagram
  autonumber
  participant A as Worker A
  participant DB as scheduled_tasks (SQLite)
  participant B as Worker B
  A->>DB: claim_due() — BEGIN IMMEDIATE
  DB-->>A: claim_id=c1, generation=1, expires=T
  Note over A: A keeps running past T.<br/>Nothing stops its execution.
  A->>DB: commit_transition(claim c1, gen 1)
  Note over DB: WHERE task_id AND claim_id AND claimed_by<br/>AND claim_generation AND status<br/>AND claim_expires_at > now
  DB-->>A: refused — CLAIM_EXPIRED
  B->>DB: claim_due() — BEGIN IMMEDIATE
  DB-->>B: claim_id=c2, generation=2
  A->>DB: retry commit (claim c1, gen 1)
  DB-->>A: refused — CLAIM_LOST
  B->>DB: commit_transition(claim c2, gen 2)
  DB-->>B: committed`,
          caption:
            "The predicate and the mutation are the same statement inside one BEGIN IMMEDIATE transaction, so no stale write can slip between an ownership check and the update it was meant to authorize. Expiry is terminal: A is refused at the first attempt, before B has claimed anything. A replacement claim receives a newer generation, and a stale generation is refused as CLAIM_LOST. What this protects is task-state commitment — not execution. Worker A may still be running code and producing external effects the database cannot see.",
        },
      ],
      decisions: [
        {
          title: "Validate before the durable append, not after",
          body: "Validation runs against the schema registry before anything is written, so a registered event with an invalid payload is rejected and the log is unchanged. The honest caveat is the default: topics with no registered schema are accepted in permissive mode and only rejected when strict mode is enabled. That means \"every event is validated\" would be false — 43 topics are registered, and anything outside that set passes unless you opt in. An invalid record that is already on disk is a different problem: during replay it is quarantined with its offset, digest and error, and replay continues rather than halting.",
        },
        {
          title: "Per-handler completion records instead of a shared cursor",
          body: "A single high-watermark cursor per consumer group cannot express \"handler A finished this, handler B did not.\" Once it advances past a failed offset, that offset is unreachable by replay even though the event is still durable and the failure is in the DLQ. Recording completion per handler makes the gap addressable. The cost is storage and write amplification — a row per handler per event — and a handler's effect and its completion record are not committed atomically, so a crash between the two can cause the effect to be repeated during recovery.",
        },
        {
          title: "Targeted redrive instead of blanket replay",
          body: "Re-running a failed event by replaying the log re-delivers it to every matching subscriber, which turns one recovery into N side effects. Targeted recovery re-drives exactly one event into exactly one handler, through the existing serialized worker and the existing durable record — no second log entry. It needs its own attempt store, and the attempt is re-checked for completion at execution time rather than at request time, because an attempt can sit queued while another path completes the same work.",
        },
        {
          title: "Claim expiry is terminal, and fencing happens at the protected write",
          body: "Scheduled-task authority lives in the scheduler's own SQLite table, not in the generic lease manager. The UPDATE that performs a task-state transition carries claim_id, owner, generation, expiry and the legal source status in its WHERE clause, inside BEGIN IMMEDIATE. An expired claim is refused immediately — before any replacement exists — and a replacement claim gets a higher generation, so a stale worker's retry is refused as CLAIM_LOST rather than silently overwriting. The guarantee is precise and narrow: protected task-state commitment. It is not exclusive execution. An expired worker can still run code and call external services.",
        },
        {
          title: "Deployment legality and authorization are separate checks",
          body: "The deployment state machine answers whether a transition is structurally legal. It does not answer whether it is permitted. Promotion goes through a separate authorization path that consults the policy engine, checks for open approval requests scoped to the target environment, treats a rejected approval as a denial rather than a missing one, evaluates the rollout, and verifies the evidence bundle. Policy may legitimately authorize a promotion with no human in the loop — approval is required where policy says it is, not universally. Trust and coordination here are local: a single process, an in-repo policy definition, and no external identity provider.",
        },
        {
          title: "SHA-256 evidence integrity, deliberately not signatures",
          body: "Each evidence artifact is canonically serialized and hashed, and a bundle digest binds the promotion's identity fields to its evidence manifest. Verification recomputes the digests and compares against the expected values, so an evidence artifact swapped after the fact produces a digest mismatch, and a removed approval surfaces as missing evidence. This is integrity verification of evidence against expected SHA-256 digests, and nothing more. There are no signatures, no key management and no external authority, so an actor who can rewrite both the evidence and the expected digests is outside the guarantee by construction.",
        },
        {
          title: "Deterministic seeded simulation, with the limits measured",
          body: "Agent scenarios run against a seeded mock LLM, so the same (scenario, agent version, seed) reproduces a semantically equal transcript: identical per-turn inputs and outputs, token counts, invariant verdicts, score and event ordering. It is explicitly not a byte-identical run record. Experiment J measured this across three same-seed repetitions: the semantic transcript compared equal, canonical bytes of the full run differed, and masking the seven declared non-deterministic fields — run_id, trace_id, started_at, ended_at, and per-turn timestamp, latency_ms and invocation_id — made them equal again. All sixteen differing leaf paths fell inside those seven fields. The OpenAI adapter in the tree is a documented stub whose complete() raises NotImplementedError; there is no live model integration.",
        },
      ],
      outcomes: [
        "237 regression tests, passing on Python 3.11 and 3.12 in GitHub Actions against the released commit.",
        "43 registered event schemas across 43 distinct topics, validated before durable append.",
        "Experiment 1 — expired claims and stale workers: a stale commit is refused as CLAIM_EXPIRED before any replacement claim exists; the replacement claims at generation 2; the stale worker's retry is then refused as CLAIM_LOST; two external effects occurred but only one commit was accepted.",
        "Experiment 2 — completion tracking and recovery: after a handler failure followed by later successes, the healthy handler has no outstanding work while the failing handler still shows its missed stage, with all events still present in the log.",
        "Experiment 3 — validation before persistence: an invalid publish raises with the log count unchanged; a seeded invalid record is quarantined on replay and replay continues. The quarantine row stores offset, digest, error and schema version — and no payload values.",
        "Experiment 4 — governed promotion: five distinct outcomes, one accepted promotion and four refusals (policy blocked, pending approval, subject mismatch, evidence verification failed), each refusal producing zero promotion events.",
        "10 demonstrations verified locally. CI runs a demonstration smoke test and all four experiments — not all ten demos.",
        "126 Python files in the package, including 22 package initializers; 104 modules excluding them.",
        "Zero third-party runtime dependencies, confirmed by an offline wheel install into a clean virtual environment resolving no dependencies.",
        "Deterministic concurrency testing, demonstrated by a real failure: a recovery test passed locally in the full suite but failed in CI on both Python versions. The invariant held — the completion re-check at execution time was correct — but the test never guaranteed the completion record was written before the worker reached that check. Adding an explicit barrier, rather than a sleep, took it from 0/15 to 30/30 in isolation and green in CI.",
        "MIT-licensed public v0.1.0 release.",
      ],
      nextSteps: [
        "Event processing and governance coordination assume a single process. The bus, its serialized workers and the governance path are not designed for multiple concurrent application processes.",
        "Scheduled-task claims are the exception: claim acquisition and the protected state transition are atomic in SQLite under BEGIN IMMEDIATE, so task-state commitment is safe against a concurrent claimant.",
        "Handler execution is not fenced across processes. A worker whose claim has expired may still run code and produce external effects; only its task-state write is refused.",
        "There is no distributed consensus and no multi-node deployment story. SQLite is the persistence boundary, and cross-database write atomicity under WAL is not available via ATTACH, which constrains how lease and task state can be co-located.",
        "Agent workloads are simulated against a seeded mock. Integrating a real model provider would reintroduce latency, cost and non-determinism that none of the current evidence accounts for.",
        "Scalability is unproven. There are no throughput, latency or availability measurements, because none were taken.",
      ],
      screenshots: [
        {
          src: "/screenshots/repo-agent-ops.png",
          alt: "GitHub repository page for malav-250/agent-operations-platform",
          caption:
            "Source: github.com/malav-250/agent-operations-platform — released as v0.1.0 under the MIT License. Architecture and operations documentation, all four experiments, and the full test suite are in the repository.",
          kind: "card",
        },
      ],
    },
  },
  {
    id: "distributed-task-queue",
    title: "Distributed Task Queue",
    subtitle: "Celery + RabbitMQ — Circuit Breakers, Observability, Terraform",
    description:
      "Production-grade distributed task queue processing asynchronous workloads (image transformation, PDF rendering, webhook dispatch) with FastAPI, Celery, and RabbitMQ. Includes fault-tolerant resilience patterns, full observability, and Terraform-based AWS deployment.",
    problem:
      "Async workloads like image processing and webhook delivery need reliable queue-based processing with retry logic, deduplication, and observability — without dropping messages under load.",
    solution:
      "Built a FastAPI service backed by Celery workers and RabbitMQ with exponential-backoff retries and application-level dead-letter routing, so a terminal failure lands in an inspectable, replayable state instead of disappearing. Added per-client sliding-window rate limiting, Redis-backed circuit breakers, and Postgres-enforced idempotency-key deduplication. Provisioned Prometheus + Grafana dashboards and structured JSON logging with correlation-ID tracing. Containerized 8 services via Docker Compose and codified AWS deployment (ECS Fargate, RDS, ElastiCache) with Terraform.",
    impact: [
      "Every terminal failure recorded in an inspectable dead-letter state — no silent drops",
      "Zero duplicate executions across 10K jobs under induced worker crashes",
      "8 containerized services with Prometheus/Grafana observability",
    ],
    techStack: [
      "FastAPI",
      "Celery",
      "RabbitMQ",
      "Redis",
      "Prometheus",
      "Grafana",
      "Docker Compose",
      "Terraform",
      "AWS ECS Fargate",
      "PostgreSQL",
    ],
    categories: ["backend", "cloud"],
    github: "https://github.com/malav-250/distributed-task-queue",
    featured: true,
    caseStudy: {
      readingTime: "5 min read",
      problemDeep:
        "Async workloads — image transforms, PDF rendering, webhook delivery — need queue-based processing. Production task queues fail in subtle ways: silent message drops under broker restarts, duplicate execution when a worker dies mid-task, and cascading failures when a downstream API gets slow and consumes every worker thread. A naive Celery setup hits all three within the first month of real traffic.",
      architecture: {
        diagram: `flowchart LR
    Client["FastAPI<br/>Producer"]
    RL[("Redis<br/>rate limit")]
    RMQ[["RabbitMQ<br/>main queue"]]
    Workers["Celery<br/>Workers"]
    DLQ[["Dead Letter<br/>Queue"]]
    CB[("Redis<br/>Circuit Breaker")]
    DB[("PostgreSQL<br/>job state<br/>+ idempotency")]
    Prom["Prometheus"]
    Graf["Grafana"]

    Client -->|"check limit"| RL
    Client -->|"check idem key"| DB
    Client -->|"publish"| RMQ
    RMQ --> Workers
    Workers -->|"retry × 3<br/>exp backoff"| RMQ
    Workers -->|"terminal failure"| DLQ
    Workers -->|"upstream slow"| CB
    Workers -->|"status transitions"| DB
    Workers -->|"metrics"| Prom
    Prom --> Graf`,
        caption:
          "The producer checks a Postgres-enforced idempotency key before publishing. RabbitMQ retries with exponential backoff; the worker's failure hook — not the broker — moves terminal failures to a DLQ and records the state transition in Postgres. Redis-backed circuit breakers shed load when downstream APIs slow down.",
      },
      decisions: [
        {
          title: "Dead-lettering in the application, not the broker",
          body: "RabbitMQ will dead-letter for you: set x-dead-letter-exchange on a queue and the broker routes rejected messages itself. I chose not to let it. Celery's failure hook classifies the exception, writes a dead_lettered status to Postgres, and forwards a summary to a dedicated queue. That makes the DLQ a SQL predicate rather than a FIFO queue — filterable, paginated, carrying per-attempt audit history, and replayable with a single HTTP call. The cost is real and I'd name it in an interview: broker-level dead-lettering keeps working when my application or my database is down, and mine does not.",
        },
        {
          title: "Idempotency keys, not natural-key dedup",
          body: "Natural-key dedup (e.g. 'has this user_id+image_id been processed?') breaks down when retries cross worker boundaries. Clients pass an idempotency key on enqueue and a uniqueness constraint on the jobs table enforces it, so a duplicate submission returns the original job with a 200 rather than creating a second one. Execution-level dedup is a separate mechanism: the worker skips a job only if it is already completed, and that status is written after the work finishes, never before — marking it first would turn a mid-task crash into silent loss.",
        },
        {
          title: "Circuit breakers in Redis, not in-process",
          body: "An in-process circuit breaker (e.g. pybreaker) doesn't share state across worker processes — each one has to fail independently before tripping. Backing the breaker state in Redis makes it cluster-wide: one worker tripping the breaker protects the whole pool from hammering a sick upstream.",
        },
        {
          title: "RabbitMQ over Kafka or SQS",
          body: "Kafka's strengths (high-throughput log, replay) didn't match the workload — these are jobs, not events. SQS is fine but FIFO queue limits made it awkward. RabbitMQ gives me per-queue priority support (x-max-priority), first-class Celery integration, and a well-understood operational model.",
        },
      ],
      outcomes: [
        "Every terminal failure landed in an inspectable dead_lettered state — no failure exited the system unrecorded",
        "Zero duplicate executions across 10K jobs with workers SIGKILL-ed mid-task",
        "At-least-once execution with a narrow residual window, not exactly-once — the duplicate-counting harness cannot certify zero loss",
        "8 services orchestrated via Docker Compose; Terraform deploys the same topology to ECS Fargate",
      ],
      nextSteps: [
        "Replace Docker Compose with EKS to practice K8s operational patterns",
        "Add OpenTelemetry distributed tracing — correlation IDs are propagated but not yet emitted as spans",
        "Add a Kafka topic for fan-out events (e.g. job completed → downstream consumers)",
        "Publish load-test results from k6 with p50/p95/p99 graphs as part of the README",
      ],
      screenshots: [
        {
          src: "/screenshots/repo-task-queue.png",
          alt: "GitHub repository preview for distributed-task-queue",
          caption: "Source repo on GitHub — FastAPI, Celery, RabbitMQ, observability stack",
          kind: "card",
        },
      ],
    },
  },
{
    id: "cloud-native-app",
    title: "Resilient Cloud Deployment Platform",
    subtitle: "Full AWS Stack — Terraform IaC, Multi-AZ, Rolling CI/CD",
    description:
      "Production-grade cloud platform spanning 3 repositories: a FastAPI web service, Terraform IaC for the full AWS stack, and serverless Lambda functions for event-driven email verification. Designed to survive an AZ outage and ship via PR-triggered rolling deploys from immutable AMIs.",
    problem:
      "Building a real production deployment surface — not a toy demo — means handling the hard parts: AZ failure, replacing a running fleet without dropping traffic, private-subnet databases, and IaC that you can hand off without a runbook.",
    solution:
      "FastAPI app baked into custom Packer AMIs and deployed to an Auto Scaling Group spread across 3 AZs behind an internet-facing ALB with ACM TLS. RDS PostgreSQL sits in private subnets with no public access, reachable only from the app-tier security group. Serverless email verification: SNS triggers Lambda, which writes tokens to DynamoDB and dispatches via SendGrid. Entire stack codified in Terraform — VPC, subnets, route tables, ASG, ALB, RDS, S3, customer-managed KMS keys, Secrets Manager, and IAM. GitHub Actions gates integration tests, bakes the AMI, promotes it cross-account, and rolls the fleet via a checkpointed ASG instance refresh.",
    impact: [
      "Multi-AZ VPC across 3 zones with Auto Scaling + ALB",
      "Terraform IaC managing every resource across 3 repos",
      "CI/CD: integration tests → AMI bake → cross-account promotion → checkpointed ASG instance refresh",
      "Serverless email flow: SNS → Lambda → DynamoDB → SendGrid",
      "Load-tested to a 10K+ daily-request target",
    ],
    techStack: [
      "AWS",
      "Terraform",
      "FastAPI",
      "Packer",
      "GitHub Actions",
      "Lambda",
      "SNS",
      "DynamoDB",
      "RDS PostgreSQL",
      "S3",
      "KMS",
      "Secrets Manager",
      "CloudWatch",
    ],
    categories: ["cloud", "backend"],
    github: "https://github.com/malav-250/cloud-webapp",
    featured: true,
    caseStudy: {
      readingTime: "5 min read",
      problemDeep:
        "A 'real' production deployment surface — not a toy demo — has to handle the hard parts: AZ failure, replacing an entire running fleet without dropping traffic, private-subnet databases, IAM that follows least privilege, and infrastructure-as-code you can hand to the next engineer without a runbook. Most class projects stop at 'deploys to EC2'. This one had to survive an availability zone going dark.",
      architecture: {
        diagram: `flowchart TB
    User["User"]
    DNS["Route 53"]
    ALB{"ALB<br/>SSL/TLS"}

    subgraph VPC["VPC — 3 AZs"]
        subgraph Public["Public Subnets — ALB + ASG"]
            EC2a["FastAPI EC2<br/>AZ-a"]
            EC2b["FastAPI EC2<br/>AZ-b"]
            EC2c["FastAPI EC2<br/>AZ-c"]
        end
        subgraph Private["Private Subnets — no internet route"]
            RDS[("RDS PostgreSQL<br/>not publicly accessible")]
        end
    end

    S3[("S3<br/>image storage")]
    SNS["SNS<br/>signup events"]
    Lambda["Lambda<br/>email verifier"]
    DDB[("DynamoDB<br/>verification tokens")]
    SG["SendGrid"]

    User --> DNS
    DNS --> ALB
    ALB --> EC2a
    ALB --> EC2b
    ALB --> EC2c
    EC2a --> RDS
    EC2b --> RDS
    EC2c --> RDS
    EC2a --> S3
    EC2a -->|"user signed up"| SNS
    SNS --> Lambda
    Lambda --> DDB
    Lambda --> SG`,
        caption:
          "Three-AZ Auto Scaling Group behind an internet-facing ALB. The ASG runs in the public subnets; RDS lives in the private subnets with no public access and no internet route, reachable only from the app-tier security group. Multi-AZ RDS is a Terraform variable, off by default and intended for production. Email verification runs as a serverless side-channel (SNS → Lambda → DynamoDB → SendGrid) so signup latency stays low.",
      },
      decisions: [
        {
          title: "3 AZs over 2",
          body: "AWS bills for cross-AZ traffic, so 3 AZs costs more than 2. But with 2 AZs, losing one means halving capacity instantly; with 3, you keep 67%. For a service that's supposed to survive a real outage, the math favors 3. Production AWS deployments rarely use fewer.",
        },
        {
          title: "Custom Packer AMIs over containers",
          body: "ECS/EKS would be cleaner long-term, but the goal here was to learn the IaC-from-scratch surface: VPC, subnets, route tables, SGs, IAM, ASG, launch templates. Packer bakes the FastAPI app + deps + systemd unit into an AMI; the ASG launches new instances from each AMI version. Slower than container redeploys, but every primitive is in Terraform.",
        },
        {
          title: "Rolling replacement via ASG instance refresh — not blue-green",
          body: "Each new AMI version triggers an ASG instance refresh. The refresh replaces instances in checkpointed batches with a minimum-healthy-percentage floor, so the ALB always has healthy targets; ELB health checks drive ASG health, and the refresh only advances past a checkpoint once new instances pass. This is deliberately not blue-green — there is one Auto Scaling Group, not two parallel environments, and there is no atomic traffic cutover. A failed refresh halts and leaves the surviving instances serving; it does not roll back automatically, and no CI step reverts the launch template. Recovering from a bad AMI means shipping a new one.",
        },
        {
          title: "DynamoDB for verification tokens, not RDS",
          body: "Tokens are short-lived (TTL-expiring), high-write, low-read, and access-pattern is just 'lookup by token string'. RDS would mean adding another connection from Lambda → RDS through a VPC endpoint (slow cold starts, more config). DynamoDB is fully managed, has built-in TTL, and Lambda hits it over the public AWS API with millisecond latency.",
        },
        {
          title: "SNS/Lambda for email — out of the request path",
          body: "Sending email synchronously during signup ties your p99 latency to SendGrid's worst day. By publishing to SNS instead and letting Lambda handle email, the signup request returns the moment the user row is persisted. If email is slow or failing, the user still gets a fast signup; verification just takes longer.",
        },
      ],
      outcomes: [
        "Multi-AZ VPC across 3 zones; verified failover by terminating instances in a single AZ",
        "Terraform manages every resource across 3 repos — webapp, infra, serverless",
        "CI/CD: integration tests → Packer AMI bake → cross-account AMI promotion → checkpointed ASG instance refresh",
        "Load-tested to a 10K+ daily-request target (a load-test target, not observed production traffic)",
        "Serverless email side-channel keeps signup p99 latency decoupled from SendGrid",
      ],
      nextSteps: [
        "Add CloudFront in front of the ALB for global edge caching of static assets",
        "Migrate to ECS Fargate to drop the AMI bake step and tighten the deploy loop",
        "Run a real GameDay: terminate an AZ via Chaos Engineering and measure recovery time",
        "Publish a cost teardown — $/month per traffic tier, separated by service",
      ],
      screenshots: [
        {
          src: "/screenshots/repo-cloud-webapp.png",
          alt: "GitHub repository: FastAPI web service",
          caption: "FastAPI web service (repo 1 of 3)",
          kind: "card",
        },
        {
          src: "/screenshots/repo-cloud-iac.png",
          alt: "GitHub repository: Terraform infrastructure",
          caption: "Terraform IaC for the full AWS stack (repo 2 of 3)",
          kind: "card",
        },
        {
          src: "/screenshots/repo-cloud-serverless.png",
          alt: "GitHub repository: serverless email verification",
          caption: "Lambda email verifier (repo 3 of 3)",
          kind: "card",
        },
      ],
    },
  },
{
    id: "voice-agent",
    title: "Real-Time AI Voice Agent",
    subtitle: "Sub-Second Phone Conversations — Streaming STT + LLM + TTS",
    description:
      "Production voice agent that handles real phone calls with sub-second response latency. Composes Deepgram STT/TTS with an LLM router into a streaming pipeline so the agent starts replying before the caller has finished speaking.",
    problem:
      "Real-time voice AI lives or dies on latency: every 200ms past a turn-taking threshold feels like an awkward pause. Naive STT → LLM → TTS pipelines serialize three slow systems and blow the budget on the first sentence.",
    solution:
      "Built a streaming pipeline over Twilio Media Streams (bidirectional WebSocket audio): Deepgram's STT emits partial transcripts as the caller speaks, an interrupt-aware router commits to a response once the utterance stabilizes, and TTS chunks stream back as the LLM token-streams. Barge-in support lets the user cut the agent off mid-sentence — the router drops in-flight TTS and resets to listening.",
    impact: [
      "Sub-second perceived latency via end-to-end streaming (no full STT→LLM→TTS wait)",
      "Barge-in support — caller can interrupt the agent mid-sentence",
      "Interrupt-aware router discards stale partial transcripts",
      "Twilio Media Streams + WebSocket for full-duplex audio",
    ],
    techStack: [
      "Python",
      "Deepgram",
      "Twilio Media Streams",
      "WebSocket",
      "LLM",
      "Streaming",
    ],
    categories: ["ai", "backend"],
    github: "https://github.com/malav-250/deepgram-voice-agent",
    featured: true,
    caseStudy: {
      readingTime: "4 min read",
      problemDeep:
        "Real-time voice AI lives or dies on perceived latency. Human turn-taking happens around 200ms; anything past 500ms feels awkward. A naive STT → LLM → TTS pipeline serializes three slow systems — each waits for the previous to finish — so the user hears a multi-second pause after every utterance. The voice agent needs to start replying before the caller has even finished speaking.",
      architecture: {
        diagram: `flowchart LR
    Phone["Phone Caller"]
    TW["Twilio<br/>Media Streams"]
    Server["FastAPI<br/>WebSocket Server"]
    STT["Deepgram STT<br/>(streaming)"]
    Router["Interrupt-Aware<br/>Router"]
    LLM["LLM<br/>(token stream)"]
    TTS["Deepgram TTS<br/>(streaming)"]

    Phone <-->|"audio"| TW
    TW <-->|"WebSocket<br/>bidirectional"| Server
    Server -->|"caller chunks"| STT
    STT -->|"partial<br/>transcripts"| Router
    Router -->|"stable<br/>utterance"| LLM
    LLM -->|"streaming<br/>tokens"| TTS
    TTS -->|"audio chunks"| Server
    Router -.->|"barge-in:<br/>drop in-flight"| TTS`,
        caption:
          "Audio streams in both directions over a single WebSocket. STT emits partial transcripts continuously; the router decides when the utterance is stable enough to commit to an LLM call. TTS chunks start playing as the LLM token-streams.",
      },
      decisions: [
        {
          title: "Stream everything, never wait",
          body: "Deepgram's STT emits partial transcripts every ~100ms. The LLM emits tokens as they're generated. TTS speaks chunks as they arrive. Every stage starts producing output before the previous stage finishes — total perceived latency becomes the latency of the *slowest single chunk*, not the sum of all stages.",
        },
        {
          title: "Interrupt-aware router for utterance commitment",
          body: "When does the caller actually mean 'go'? Pause detection is fragile (some people speak slowly, some don't pause). The router watches for transcript stability — when the last N partial transcripts agree on the same text, the utterance is committed and sent to the LLM. If the caller resumes speaking mid-commit, the in-flight LLM call is cancelled.",
        },
        {
          title: "Barge-in support",
          body: "When the agent is mid-sentence and the caller starts talking, the agent has to stop. The router detects new STT input, sends a cancellation signal to the LLM, and immediately drops the in-flight TTS audio buffer. This is the single biggest UX difference between a 'voice AI demo' and something a real customer would tolerate.",
        },
        {
          title: "Twilio Media Streams over WebRTC",
          body: "WebRTC would give lower latency but requires JS in a browser. Twilio Media Streams works over the public switched telephone network — any phone, anywhere, no app required. The latency hit (~80-150ms round-trip over the carrier network) is acceptable for the use case (customer service, scheduling, lead qualification).",
        },
      ],
      outcomes: [
        "End-to-end perceived latency well under 1 second on a real phone call",
        "Barge-in works reliably — caller can cut the agent off and the agent immediately yields",
        "Interrupt-aware router prevents 'commit and regret' loops when speech is hesitant",
        "Single FastAPI service handles the entire bidirectional audio pipeline",
      ],
      nextSteps: [
        "Add an eval harness: scripted dialogues + measured turn-taking latency + transcript accuracy",
        "Add a tool-calling layer (e.g. lookup calendar, book appointment) with structured-output validation",
        "Persist conversation transcripts + audio for offline review",
        "Test fallback paths: STT timeout, LLM provider outage, TTS quota exceeded",
      ],
      screenshots: [
        {
          src: "/screenshots/repo-voice-agent.png",
          alt: "GitHub repository preview for deepgram-voice-agent",
          caption: "Source repo on GitHub — streaming pipeline over Twilio Media Streams",
          kind: "card",
        },
      ],
    },
  },
{
    id: "transportation-platform",
    title: "Vehicle Rental & Booking Platform",
    subtitle: "Spring Boot — Layered Architecture, Design Patterns, Team Project",
    description:
      "A vehicle rental application built by a five-person graduate team (CSYE 6200): a layered Spring Boot backend over PostgreSQL with a Next.js frontend. I built the authentication endpoint, the Command pattern behind booking actions, the admin vehicle-management interface, and an NLP chatbot for customer queries.",
    problem:
      "The engineering brief was object-oriented design under team pressure: five people committing in parallel to a domain of customers, vehicles, bookings and transactions. The real risk was structural — business logic drifting into controllers until no one could change a feature without reading the whole codebase.",
    solution:
      "A layered Spring Boot backend — controller, service, repository — over PostgreSQL through Spring Data JPA, with H2 for local runs and Hibernate generating the schema. The structure is carried by Gang-of-Four patterns chosen per problem: Command encapsulates booking actions so they can be issued uniformly from different entry points, Factory with singleton accessors centralises DTO construction, and the Repository and DTO layers keep JPA entities off the API surface. Authentication is Spring Security with JWT. The Next.js frontend uses NextUI and Redux Toolkit, with react-hook-form and Zod giving the booking forms schema-level validation that mirrors the backend's.",
    impact: [
      "Layered Spring Boot backend over PostgreSQL — 44 Java classes across controller, service, repository and model packages",
      "Design patterns applied per problem rather than decoratively: Command, Factory, Singleton, Repository and DTO",
      "Next.js and NextUI frontend with Redux Toolkit state and Zod-validated forms",
      "My contribution: the Spring Security login endpoint, the Command pattern for booking actions, the admin vehicle-management interface, and the chatbot (corpus, preprocessing and model selection)",
    ],
    limitations: [
      "Vehicle availability is currently evaluated during search, when listings are built. To prevent overlapping reservations under concurrent requests, I would enforce the invariant during booking creation: a PostgreSQL exclusion constraint on vehicle and reservation time range, or serializing booking attempts per vehicle and rechecking availability inside the same transaction. Neither protection exists in the current code.",
      "Deployment was out of scope for the course: a single application instance, no container image, and no CI pipeline. Test coverage is one Spring context-load test, so the next thing I would add is service-layer tests around the booking path.",
    ],
    techStack: [
      "Java",
      "Spring Boot",
      "Spring Data JPA",
      "Spring Security / JWT",
      "PostgreSQL",
      "Next.js",
    ],
    categories: ["backend"],
    github: "https://github.com/malav-250/transportation-platform",
    featured: true,
  },
{
    id: "distributed-training-infra",
    title: "Distributed GPU Training Pipeline",
    subtitle: "PyTorch DDP, FSDP & DataParallel — Surveillance Video at Scale",
    description:
      "A two-person graduate project (CSYE 7105) on making video training tractable: a parallel preprocessing pipeline that turns surveillance footage into a compact feature store, and a measured comparison of three PyTorch parallelism strategies — DataParallel, DistributedDataParallel and FSDP — training an anomaly-detection model on top of it.",
    problem:
      "Video is an expensive training input. Decoding MP4 every epoch starves the GPUs long before the model becomes the bottleneck, so the useful question is not \"how do I train faster\" but \"which bottleneck am I actually paying for.\" That splits into two: getting frames into a form a GPU can stream, and then finding out which parallelism strategy earns its coordination overhead on a single multi-GPU node.",
    solution:
      "Preprocessing runs once and is designed to be thrown away cheaply. A 950-video UCF-Crime subset (~60 hours) is sampled at every 15th frame, capped at 300 frames per clip, resized to 224×224, and pushed through ResNet-50 into 2048-dimensional feature vectors written to a single HDF5 store — so training streams tensors instead of decoding video. Extraction is parallelised across worker processes with Joblib and Dask. Training experiments then explored three PyTorch parallelism strategies. DDP and FSDP both train the anomaly-detection head on the extracted features, sharding a fixed training set across GPUs with a DistributedSampler over NCCL; FSDP adds parameter sharding, fp16 mixed precision and a gradient scaler. A separate DataParallel benchmark measures scaling on a synthetic tensor workload instead. Across these runs the training set is fixed and sharded, while the global batch size changes with GPU count — so the figures below describe fixed-dataset training at varying batch sizes.",
    impact: [
      "Feature store: 950 videos reduced from 2.5M frames to 167K sampled frames, as 2048-d ResNet-50 vectors in one HDF5 file, replacing per-epoch video decoding",
      "Preprocessing decode-and-load, benchmarked at one worker process per CPU over 917 videos: Joblib scaled 962.0s → 429.5s from one to four CPUs (2.24×, 55% less elapsed time), while Dask recorded its lowest time at two CPUs and showed no further improvement at four",
      "DDP on the real feature store, against a single-GPU baseline: 1.30× at 2 GPUs (65% efficiency), 1.41× at 3 GPUs (47% efficiency) — the efficiency drop is the honest result",
      "FSDP with fp16 mixed precision reached 1.65× at 3 GPUs, cutting training time ~39% versus a single GPU",
    ],
    limitations: [
      "The three strategies are not measured on a common workload. DDP and FSDP train on the real feature store; the DataParallel benchmark runs a synthetic tensor workload, so its timings (389s → 261s across 1–3 GPUs) describe scaling behaviour but cannot be ranked against the other two.",
      "Single multi-GPU node throughout. Multi-node scaling was scoped as future work and never measured, so nothing here speaks to cross-host gradient synchronisation.",
      "The scaling runs vary two things at once: the training set is fixed and sharded across GPUs, but the harness also changes the batch size with GPU count, so batch-size effects are not separated from parallelism effects. Holding the global batch fixed across GPU counts would be the cleaner comparison and was not run.",
      "Per-run configuration and metric history were not retained, so the exact sharding strategy behind the recorded FSDP numbers cannot be reconstructed from the artifacts. Persisting run configs alongside results is the first thing I would change.",
      "The preprocessing benchmark times a decode-and-load pass — directory walk, OpenCV decode, resize, JSON load — not the full feature pipeline; ResNet-50 extraction and HDF5 writing sit outside the timed region. Each configuration is a single observation, and the Dask runs build and tear down a local cluster inside their timed region while the Joblib runs do not, so the two are compared against their own baselines rather than against each other.",
    ],
    techStack: [
      "Python",
      "PyTorch",
      "DDP / FSDP",
      "NCCL",
      "Mixed Precision",
      "HDF5",
      "Dask / Joblib",
    ],
    categories: ["ai", "backend"],
    github: "https://github.com/malav-250/distributed-training-pipeline",
    // Public repo holds the technical write-up only; the implementation is
    // team-owned academic coursework and is not published.
    githubLabel: "Docs",
    featured: false,
  },
{
    id: "rare-disease-hackathon",
    title: "RareSense — Rare Disease Diagnostic Tool",
    subtitle: "Harvard Rare Disease Hackathon 2025",
    description:
      "AI-powered diagnostic tool using phenotype-driven disease matching with the Human Phenotype Ontology (HPO) to help healthcare professionals identify rare genetic disorders.",
    problem:
      "Rare diseases affect millions but are notoriously difficult to diagnose, with patients often waiting years for an accurate diagnosis due to the vast number of potential conditions.",
    solution:
      "Built a Streamlit-based web application that allows healthcare professionals to input patient phenotypes and match them against known genetic disorders using the HPO database, providing ranked differential diagnoses.",
    impact: [
      "Phenotype-driven matching across known genetic disorders",
      "Built at Harvard Rare Disease Hackathon 2025",
      "Interactive Streamlit UI for healthcare professionals",
      "Leverages Human Phenotype Ontology for accurate matching",
    ],
    techStack: [
      "Python",
      "Streamlit",
      "HPO",
      "Bioinformatics",
      "Data Science",
    ],
    categories: ["ai", "fullstack"],
    github: "https://github.com/malav-250/Harvard-Rare-Disease-Hackathon-2025",
    featured: false,
    badge: "Hackathon Winner",
  },
{
    id: "papervet",
    title: "PaperVet — Research Paper Compliance AI",
    subtitle: "MINeD 2025 Hackathon · 3rd Place",
    description:
      "Computer-vision pipeline that audits research papers against submission guidelines automatically — catching formatting and compliance issues before reviewers see them.",
    problem:
      "Research papers frequently get desk-rejected on formatting alone (margins, fonts, figure resolution, citation style). Authors waste days on revisions that an automated checker could surface in seconds.",
    solution:
      "Built an OCR + computer-vision audit pipeline: PyTesseract extracts text, OpenCV measures layout properties (margins, line spacing, font sizes), and a rules engine validates each property against a configurable submission template. Generates an annotated PDF report flagging every violation with location and fix.",
    impact: [
      "40% reduction in research paper rejection rates among test users",
      "Annotated PDF reports pinpoint every compliance violation",
      "Configurable rule engine — swap submission templates per venue",
      "3rd place at MINeD 2025 Hackathon",
    ],
    techStack: [
      "Python",
      "OpenCV",
      "PyTesseract",
      "OCR",
      "Computer Vision",
      "Rule Engine",
    ],
    categories: ["ai", "fullstack"],
    featured: false,
    badge: "Hackathon Winner",
  },
{
    id: "air-chords",
    title: "Air Chords",
    subtitle: "Vision-Based Musical Interface with Hand Gestures",
    description:
      "Real-time computer vision application that transforms hand gestures into musical chords using OpenCV and MIDI synthesis.",
    problem:
      "Traditional musical instruments have steep learning curves. Gesture-based interfaces can make music creation more accessible and interactive.",
    solution:
      "Built a real-time vision-based musical interface using Python and OpenCV for hand gesture recognition, mapping detected gestures to MIDI chord synthesis for an intuitive, touchless musical experience.",
    impact: [
      "Real-time hand gesture recognition via OpenCV",
      "Gesture-to-MIDI chord mapping for touchless music creation",
      "Low-latency computer vision pipeline for responsive interaction",
      "Creative intersection of computer vision and music technology",
    ],
    techStack: [
      "Python",
      "OpenCV",
      "MIDI",
      "Computer Vision",
      "Real-Time Processing",
    ],
    categories: ["ai"],
    github: "https://github.com/malav-250/Air-Chords",
    featured: false,
  },
{
    id: "lung-sound-detection",
    title: "Lung Sound Disease Detection",
    subtitle: "Attention over Pre-trained EfficientNet — ICBHI 2017",
    description:
      "Six-class respiratory disease classification from lung auscultation audio, using mel-spectrogram features and an EfficientNet-B0 backbone with an added attention mechanism.",
    problem:
      "Respiratory disease screening from auscultation depends on clinician experience and is hard to scale. The ICBHI 2017 dataset is the standard benchmark, and it is small, class-imbalanced, and recorded on mixed hardware — which makes it very easy to build a model that scores well and generalises badly.",
    solution:
      "Carried out as a Research Assistant at Nirma University under Prof. Anuja Nair, under the working title 'Lung Sound Disease Detection using Attention over Pre-trained EfficientNet Architecture'. Audio was bandpass-filtered with a Butterworth filter between 250Hz and 2000Hz to keep the range where adventitious sounds live, augmented by time stretching, pitch shifting and audio shifting, and converted to mel spectrograms. Classification across six classes — Healthy, COPD, URTI, LRTI, Bronchiectasis and Pneumonia — used EfficientNet-B0 pre-trained on ImageNet with an attention mechanism added over the feature maps.",
    impact: [
      "~92% accuracy on a cycle-level split — optimistic, and stated here with the protocol because the protocol is the reason it is high",
      "ICBHI 2017 has 126 patients, so a cycle-level split places the same patient in train and test, and augmentation was applied before the split so augmented copies of one clip land on both sides",
      "A patient-level split is the correct protocol for this dataset and would score lower — for scale, on the official patient-disjoint split Nguyen & Pernkopf report an ICBHI score of 58.29% on the four-class sound-event task",
      "That is a different and harder task than six-class disease classification, so 92% isn't absurd — but the split, not the architecture, is what makes it high",
    ],
    techStack: [
      "Python",
      "PyTorch",
      "EfficientNet-B0",
      "Attention",
      "Librosa",
      "Mel Spectrograms",
      "ICBHI 2017",
    ],
    categories: ["research", "ai"],
    featured: false,
    badge: "Research",
  },
{
    id: "vehicle-collision-avoidance",
    title: "Autonomous Vehicle Collision Avoidance",
    subtitle: "Reinforcement Learning in a SUMO Traffic Simulation",
    description:
      "A collision-avoidance policy for autonomous vehicles, trained with reinforcement learning inside a SUMO traffic simulation environment.",
    problem:
      "Collision-avoidance behaviour can't be learned safely on real roads, and hand-written rules struggle with the long tail of traffic situations. Training needs an environment that generates those situations repeatedly and cheaply.",
    solution:
      "Carried out as a Research Assistant at Nirma University under Prof. Anuja Nair. Built the traffic simulation environment in SUMO to generate the interaction scenarios, then trained a reinforcement-learning policy against it to produce the avoidance behaviour.",
    impact: [
      "Traffic simulation environment built in SUMO to generate collision scenarios repeatably",
      "Collision-avoidance policy learned through reinforcement learning rather than hand-written rules",
      "No benchmark figures are published here — the evaluation was in-simulation and I don't have a protocol I'd stand behind",
    ],
    techStack: [
      "Python",
      "SUMO",
      "Reinforcement Learning",
      "Traffic Simulation",
    ],
    categories: ["research", "ai"],
    featured: false,
    badge: "Research",
  },
];

export const projectCategories = [
  { id: "all", label: "All Projects" },
  { id: "backend", label: "Backend" },
  { id: "cloud", label: "Cloud & DevOps" },
  { id: "ai", label: "AI / ML" },
  { id: "fullstack", label: "Full Stack" },
  { id: "research", label: "Research" },
];

export interface SkillCategory {
  title: string;
  icon: string;
  skills: string[];
}

export const skills: SkillCategory[] = [
  {
    title: "Languages",
    icon: "code",
    skills: ["Python", "TypeScript", "Java", "C#", "SQL", "Bash"],
  },
  {
    title: "Backend & APIs",
    icon: "layers",
    skills: [
      "Django",
      "FastAPI",
      "Spring Boot",
      "ASP.NET Core",
      "Celery",
      "Pydantic",
      "Entity Framework",
    ],
  },
  {
    title: "Frontend",
    icon: "monitor",
    skills: ["Next.js", "React", "Tailwind CSS", "Framer Motion"],
  },
  {
    title: "Cloud & Infrastructure",
    icon: "cloud",
    skills: [
      "AWS (EC2, S3, RDS, Lambda, ECS Fargate)",
      "Docker",
      "Terraform",
      "RabbitMQ",
      "Packer",
    ],
  },
  {
    title: "Databases & Caching",
    icon: "database",
    skills: ["PostgreSQL", "MySQL", "MongoDB", "Redis", "DynamoDB"],
  },
  {
    title: "Observability & Testing",
    icon: "shield",
    skills: [
      "Prometheus",
      "Grafana",
      "OpenTelemetry",
      "CloudWatch",
      "PyTest",
      "xUnit",
    ],
  },
  {
    title: "AI & ML",
    icon: "brain",
    skills: [
      "PyTorch",
      "TensorFlow",
      "BERT / Transformers",
      "Hugging Face",
      "OpenCV",
      "NLP",
    ],
  },
  {
    title: "Tools",
    icon: "wrench",
    skills: [
      "Cursor",
      "Claude Code",
      "Git",
      "GitHub Actions",
      "Azure DevOps",
      "Postman",
    ],
  },
];

export interface ExperienceRole {
  role: string;
  period: string;
  // Explicit duration so a reader never has to do date arithmetic.
  duration: string;
  achievements: string[];
  technologies: string[];
  // Cross-links to related work on this site, the way the blog posts link
  // to each other.
  links?: { label: string; href: string }[];
}

export interface Experience {
  company: string;
  location: string;
  // Country shown separately so the India -> United States progression is
  // legible at a glance rather than inferred from city names.
  region: string;
  // Optional company-level note — e.g. that two separate stints happened.
  note?: string;
  roles: ExperienceRole[];
}

// Reverse-chronological. The progression (research -> industry in India ->
// US co-op) is stated in the section header rather than by reordering,
// because recruiters scan most-recent-first.
export const experiences: Experience[] = [
  {
    company: "Crewasis",
    location: "New York, NY",
    region: "United States",
    roles: [
      {
        role: "Software Engineer Co-op",
        period: "Jan 2026 — May 2026",
        duration: "5 months",
        achievements: [
          "Shipped backend features in Python (Django, FastAPI) with a React/TypeScript UI on a decision-intelligence platform serving 5K+ monthly active users, holding test coverage above 90% on the modules I wrote",
          "Cut p95 latency ~35% (measured in Django Debug Toolbar) and query volume ~30% (measured with pg_stat_statements) through PostgreSQL query-plan optimization and a Redis cache layer",
          "Reduced release cycle time ~40% by containerizing the services with Docker and moving builds and deploys into GitHub Actions, replacing a manual release process",
          "Provisioned the AWS footprint the application runs on — EC2, RDS, S3 and Lambda — with Terraform, to support blue-green releases",
        ],
        technologies: [
          "Python",
          "Django",
          "FastAPI",
          "React",
          "TypeScript",
          "AWS",
          "Terraform",
          "Docker",
          "PostgreSQL",
          "Redis",
          "GitHub Actions",
        ],
      },
    ],
  },
  {
    company: "Tatvasoft",
    location: "Ahmedabad, India",
    region: "India",
    roles: [
      {
        role: "Software Developer Intern",
        period: "July 2023 — July 2024",
        duration: "13 months",
        achievements: [
          "Developed and contributed to 110+ REST API endpoints across 8+ modules in C#/ASP.NET Core and Entity Framework, with async controllers and service-layer design; load-tested to a 100+ concurrent-user target at p95 under 500ms",
          "Raised database throughput (queries/sec) ~30% and cut average query execution time ~30% across 15+ high-traffic PostgreSQL tables through query profiling, composite indexes, Repository Pattern refactoring, and optimized LINQ data access",
          "Automated CI/CD in Azure DevOps with xUnit unit and integration test gates to catch regressions before release; contributed to a 20% reduction in production defects across iterative development and sprint cycles",
        ],
        technologies: [
          "C#",
          "ASP.NET Core",
          "ASP.NET MVC",
          "Entity Framework",
          "LINQ",
          "PostgreSQL",
          "Azure DevOps",
          "xUnit",
          "REST APIs",
        ],
      },
    ],
  },
  {
    company: "Nirma University",
    location: "Ahmedabad, India",
    region: "India",
    note: "Research assistant under Prof. Anuja Nair, across two projects.",
    roles: [
      {
        role: "Research Assistant",
        period: "Mar 2023 — Dec 2023",
        duration: "9 months",
        achievements: [
          "Autonomous vehicle collision avoidance: built the traffic simulation environment in SUMO and trained a reinforcement-learning policy for the avoidance behaviour",
          "Lung sound disease detection: six-class classification over the ICBHI 2017 respiratory sound dataset — Butterworth bandpass filtering at 250–2000 Hz, augmentation by time stretching, pitch shifting and audio shifting, mel-spectrogram features, and EfficientNet-B0 with an added attention mechanism",
          "Reached ~92% accuracy on a cycle-level split, which I'd now call optimistic: ICBHI has 126 patients, so splitting at cycle level puts the same patient on both sides, and augmented copies of one clip land in train and test together. A patient-level split is the correct protocol for this dataset and would score lower",
        ],
        technologies: [
          "Python",
          "PyTorch",
          "EfficientNet",
          "SUMO",
          "Reinforcement Learning",
          "Librosa",
        ],
        links: [
          { label: "Lung Sound Detection", href: "/projects/lung-sound-detection" },
          {
            label: "Collision Avoidance",
            href: "/projects/vehicle-collision-avoidance",
          },
        ],
      },
    ],
  },
];

export const education = [
  {
    school: "Northeastern University",
    degree: "Master of Science in Software Engineering Systems",
    location: "Boston, MA",
    period: "Sept 2024 — Dec 2026",
    gpa: "3.9",
    coursework: [
      "Object-Oriented Design",
      "Data Structures & Algorithms",
      "Cloud Computing",
      "High-Performance Parallel Computing",
      "Data Science Engineering",
    ],
  },
  {
    school: "Nirma University",
    degree: "Bachelor of Technology in Computer Science & Engineering",
    location: "Ahmedabad, India",
    period: "Oct 2020 — May 2024",
    coursework: [
      "Database Management Systems",
      "Operating Systems",
      "Computer Networks",
      "Discrete Mathematics",
    ],
  },
];
