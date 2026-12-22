export interface BlogPost {
  slug: string;
  title: string;
  subtitle?: string;
  excerpt: string;
  publishedAt: string; // ISO date (yyyy-mm-dd)
  readingTime: string;
  tags: string[];
  // Markdown content. Supports GFM (tables, strikethrough) and code blocks
  // with language fences for syntax highlighting via rehype-highlight.
  content: string;
}

export const blogPosts: BlogPost[] = [
  {
    slug: "dead-letter-routing",
    title: "Dead-lettering without a Dead Letter Exchange",
    subtitle:
      "RabbitMQ will route failed messages for you at the broker level. I chose not to let it — here's what that bought, and what it cost.",
    excerpt:
      "RabbitMQ has a built-in mechanism for failed messages: point a queue at a Dead Letter Exchange and the broker routes them for you. I built the dead-letter path in my application instead. That made my DLQ a SQL table and my replay an HTTP call — and gave up the one thing the broker does that my application can't.",
    publishedAt: "2026-05-14",
    readingTime: "9 min read",
    tags: ["Backend", "Distributed Systems", "Celery", "RabbitMQ", "Postgres"],
    content: `## The decision

Every Celery + RabbitMQ walkthrough that gets as far as failure handling arrives at the same place: RabbitMQ's **Dead Letter Exchange**. Set \`x-dead-letter-exchange\` on a queue, and when a message is rejected without requeue — or expires, or overflows a length limit — the broker routes it to an exchange of your choosing instead of dropping it. It's a good mechanism. It's well documented, it's battle-tested, and it keeps working whether or not your consumers are healthy.

I had that option and I didn't take it.

In the task queue I built, a job that exhausts its retries doesn't get dead-lettered by RabbitMQ. It gets dead-lettered by my application: a Celery failure hook classifies the exception, writes a terminal state to Postgres, increments a counter, and forwards a summary to a dedicated queue. RabbitMQ never learns that anything went wrong.

This post is about why, what that bought, and — the part that matters more — what it cost. The broker-level design has one real advantage I gave up, and it isn't small.

## What the two designs actually are

**Broker-level (DLX).** The queue carries an argument. On terminal rejection, RabbitMQ moves the message to the dead-letter exchange and stamps an \`x-death\` header with the reason, the originating queue, and a count. Your DLQ *is* a RabbitMQ queue. To see what's in it, you consume from it. To replay, you republish.

**Application-level.** The working queues carry no dead-letter argument at all. The worker's failure hook decides instead. My job table already had a \`status\` column and a lifecycle:

\`\`\`python
# src/domain/enums.py
class JobStatus(StrEnum):
    PENDING = "pending"
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    DEAD_LETTERED = "dead_lettered"
\`\`\`

Dead-lettering, in this design, is a state transition. The DLQ isn't a queue holding messages; it's a \`WHERE status = 'dead_lettered'\` predicate over rows I was already writing.

That reframing is the whole decision. Everything below follows from it.

## The topology, and what's conspicuously absent

\`\`\`python
# src/worker/celery_app.py
default_exchange = Exchange("tasks", type="direct")
dlq_exchange = Exchange("dlq", type="direct")

celery_app.conf.task_queues = (
    Queue("critical", default_exchange, routing_key="critical",
          queue_arguments={"x-max-priority": 10}),
    Queue("default", default_exchange, routing_key="default",
          queue_arguments={"x-max-priority": 10}),
    Queue("bulk", default_exchange, routing_key="bulk",
          queue_arguments={"x-max-priority": 10}),
    Queue("dlq", dlq_exchange, routing_key="dlq"),
)
\`\`\`

Four queues: three priority tiers and a \`dlq\`. Note what isn't there. No \`x-dead-letter-exchange\`, no \`x-dead-letter-routing-key\` on any working queue. The \`dlq\` queue exists, but **nothing in the broker routes to it.** My application does.

The two settings that make any of this matter:

\`\`\`python
# src/worker/celery_app.py
celery_app.conf.task_acks_late = True
celery_app.conf.task_reject_on_worker_lost = True
celery_app.conf.worker_prefetch_multiplier = 1  # Fair dispatch
\`\`\`

\`task_acks_late\` moves the broker acknowledgement to *after* the task returns rather than before it starts, so a worker that dies mid-task leaves the message unacknowledged and it gets redelivered. \`task_reject_on_worker_lost\` means a SIGKILL doesn't count as a clean ack. Together they buy at-least-once delivery, which is the foundation everything else rests on. They also create the duplicate-execution problem I'll get to.

## Failure classification lives next to the domain

The first thing application-level dead-lettering bought: the decision about whether a failure is terminal gets made in Python, next to the code that knows what the failure means.

\`\`\`python
# src/worker/tasks/base.py
class TransientError(Exception):
    """Retriable error (network issues, upstream 5xx, timeouts)."""
    pass


class PermanentError(Exception):
    """Non-retriable error (validation failures, 4xx from upstream)."""
    pass
\`\`\`

That taxonomy drives the retry policy declaratively:

\`\`\`python
class BaseTask(celery.Task):
    autoretry_for = (TransientError,)
    retry_backoff = True
    retry_backoff_max = settings.retry_backoff_max
    retry_jitter = True
    max_retries = settings.default_max_retries
\`\`\`

And the failure hook decides terminality:

\`\`\`python
def on_failure(self, exc, task_id, args, kwargs, einfo):
    job_id = kwargs.get("job_id")
    # ...
    with SyncSessionFactory() as session:
        job = session.get(Job, uuid.UUID(job_id))
        # ...
        if isinstance(exc, PermanentError) or job.retry_count >= job.max_retries:
            # Move to DLQ
            job.status = JobStatus.DEAD_LETTERED.value
            session.add(JobLog(
                job_id=job.id, event="dead_lettered",
                detail={"error": str(exc)[:500], "retries_exhausted": job.retry_count},
            ))
            jobs_dead_lettered_total.labels(job_type=job.job_type).inc()

            # Publish to DLQ for monitoring
            from src.worker.celery_app import celery_app
            celery_app.send_task(
                "src.worker.tasks.base.handle_dead_letter",
                kwargs={"job_id": job_id, "error": str(exc)[:500]},
                queue="dlq",
            )
        else:
            job.status = JobStatus.FAILED.value
            # ...
        session.commit()
\`\`\`

Two conditions dead-letter a job: a \`PermanentError\`, or exhausted retries. With DLX the classification still lives in your code — you're the one calling \`basic_reject\` — but the *consequence* lives in broker configuration, split across a queue argument and an exchange binding. When someone asks "what happens to a job that fails validation," I answer by pointing at one function. In the DLX version I'd point at a function, plus a topology declaration, plus whatever set the queue arguments at deploy time.

That's not a dramatic win. It's a small one that repeats every time somebody new reads the code.

## The DLQ is a SQL table

This is the one that changed how I operate the system.

With DLX, inspecting the dead-letter queue means consuming from it. You pull messages, look at them, and put them back — and putting them back is fiddly, because a consumed-but-unacked message isn't visible to other consumers, and an acked one is gone. Filtering is worse. RabbitMQ queues are FIFO, not indexed. "Show me every dead-lettered image job from the last hour" is not a question a queue answers; it's a script that drains, filters in memory, and republishes what it didn't want.

Because my terminal state is a row, that question is a query. The repository takes a status filter, and the API exposes it:

\`\`\`python
# src/api/routers/jobs.py
@router.get("", response_model=PaginatedJobsResponse)
async def list_jobs(
    client_id: str | None = Query(None),
    status: str | None = Query(None),
    job_type: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    service: JobService = Depends(get_job_service),
):
\`\`\`

So the DLQ is a URL:

\`\`\`
GET /api/v1/jobs?status=dead_lettered&job_type=image_processing&page=1
\`\`\`

Paginated, filterable, ordered newest-first, with a total count — and inspecting it can't mutate it. On top of that, every state transition writes a \`JobLog\` row, so a dead-lettered job isn't just a payload and a reason. It's a payload, a reason, and an ordered history: created, started, retried, retried, dead_lettered. An \`x-death\` header gives you a count and a timestamp. A log table gives you the sequence.

## Replay is an HTTP call, not a republish loop

Same argument, different verb. Broker-level replay means consuming from the DLQ and republishing to the original exchange, and you own the correctness of that loop — right routing key, preserved headers, no lost messages if the script dies halfway through.

Because the job is a row, replay is a state transition plus a fresh dispatch:

\`\`\`python
# src/services/job_service.py
async def retry_job(self, job_id: uuid.UUID) -> Job | None:
    """Manually retry a dead-lettered job."""
    job = await self.repo.get_by_id(job_id)
    if not job or job.status != JobStatus.DEAD_LETTERED.value:
        return None

    job.retry_count = 0
    job.error_message = None

    from src.worker.celery_app import dispatch_job

    queue = PRIORITY_QUEUE_MAP.get(job.priority, "default")
    celery_task_id = dispatch_job(
        job_id=str(job.id), job_type=job.job_type,
        payload=job.payload, queue=queue, priority=job.priority,
    )
    await self.repo.update_status(
        job.id, JobStatus.QUEUED, celery_task_id=celery_task_id
    )
\`\`\`

Exposed as \`POST /api/v1/jobs/{job_id}/retry\`, which refuses anything not already dead-lettered:

\`\`\`python
# src/api/routers/jobs.py
@router.post("/{job_id}/retry", response_model=JobResponse)
async def retry_job(job_id: uuid.UUID, service: JobService = Depends(get_job_service)):
    job = await service.retry_job(job_id)
    if not job:
        raise HTTPException(
            status_code=404,
            detail="Job not found or not in dead_lettered status",
        )
\`\`\`

Retrying one job is one call. Retrying a hundred is a loop over a query result — and it's the same query you just used to decide which hundred.

There's a trade-off nested inside this one. Replay re-dispatches through \`dispatch_job\`, which mints a **new** Celery task ID against the same job row. That's the behavior I want: the job's identity is the row, not the message, so its history survives across replays. But it also means the original message is genuinely gone from the broker by then. There is no broker-side copy to fall back on if my Postgres write was wrong.

## What I gave up

Here is the honest cost, and it's the strongest case for the design I didn't pick.

**DLX works when my application doesn't.** RabbitMQ's dead-lettering is executed by the broker. It does not care whether my worker code is correct, whether Postgres is reachable, or whether my process is running at all. Message rejected or expired, broker routes it. That's a durability guarantee living outside my code.

Mine isn't. Every path to \`dead_lettered\` runs through \`on_failure\`, in my worker, which opens a Postgres session to record the outcome:

\`\`\`python
with SyncSessionFactory() as session:
    job = session.get(Job, uuid.UUID(job_id))
    if not job:
        return
\`\`\`

If that write fails — pool exhausted, database failing over, network partition — the job does not get marked dead-lettered. The exception surfaces inside a Celery failure handler and the job is left in whatever state it held, usually \`running\`. It isn't lost: \`acks_late\` means RabbitMQ still holds the message unacknowledged, so it gets redelivered. But my system's own record of the failure is missing, \`jobs_dead_lettered_total\` never increments, and the alert that should have fired doesn't. I traded a broker guarantee for an application guarantee, and my application has strictly more ways to fail than the broker does.

There's a second, quieter cost. With DLX the dead-letter path is declarative — it lives in the queue definition, visible to anyone who inspects the broker. Mine is imperative and only visible by reading Python. An operator who knows RabbitMQ but not my codebase can debug a DLX setup from the management UI. They cannot debug mine.

If I were running this somewhere a database outage and a message flood could plausibly coincide, I'd reach for DLX — or for both, with the broker as backstop and the application as the queryable index. For this workload, a SQL-queryable DLQ was worth more than a durability edge case. That's a judgment about my failure modes, not a general claim that one design wins.

## Duplicate execution, and the gate that stops it

\`acks_late\` is what makes the dead-letter path reliable. It's also what creates the next problem. If a worker finishes a job's side effects and dies before acknowledging, RabbitMQ redelivers. The same job runs twice.

The naive fix — mark the job as seen *before* doing the work — is worse than the disease. Mark it, crash mid-task, and the redelivery sees the mark and skips. The job silently never completes. That converts at-least-once delivery into at-most-once **with silent loss**, which is precisely the failure dead-lettering exists to prevent.

So the commit point has to come *after* the work, and the gate has to check for completion rather than attendance:

\`\`\`python
def before_start(self, task_id, args, kwargs):
    job_id = kwargs.get("job_id")
    # ...
    with SyncSessionFactory() as session:
        job = session.get(Job, uuid.UUID(job_id))
        # ...
        # Idempotency: skip if already completed
        if job.status == JobStatus.COMPLETED.value:
            logger.info("job_already_completed", job_id=job_id)
            raise celery.exceptions.Ignore()

        job.status = JobStatus.RUNNING.value
        job.started_at = datetime.now(timezone.utc)
        # ...
        session.commit()
\`\`\`

\`before_start\` runs ahead of the task body and skips only if the job is already \`completed\`. Anything else — \`queued\`, \`running\`, \`failed\` — falls through and executes. The terminal write happens in \`on_success\`, which Celery calls after the body returns:

\`\`\`python
def on_success(self, retval, task_id, args, kwargs):
    job_id = kwargs.get("job_id")
    # ...
    with SyncSessionFactory() as session:
        job = session.get(Job, uuid.UUID(job_id))
        # ...
        job.status = JobStatus.COMPLETED.value
        job.result = retval if isinstance(retval, dict) else {"result": str(retval)}
        job.completed_at = now
        # ...
        session.commit()
\`\`\`

Two states doing two different jobs. \`running\` is a **claim**: it records that someone started, and it deliberately does not block a retry. \`completed\` is a **commitment**: written only after the work is done, and the only state that suppresses re-execution. A worker killed mid-task leaves \`running\`, the message is redelivered, the gate lets it through, the job runs again. Duplicated, not dropped — and for this system that's the correct direction to err.

A separate mechanism handles a different problem one layer up: duplicate *submissions*. Clients may send an idempotency key, and the job table constrains it:

\`\`\`python
# src/domain/models.py
__table_args__ = (
    UniqueConstraint("idempotency_key", name="uq_jobs_idempotency_key"),
    # ...
)
\`\`\`

\`\`\`python
# src/services/job_service.py — inside create_job
if idempotency_key:
    existing_job = await self.repo.get_by_idempotency_key(idempotency_key)
    if existing_job:
        logger.info("idempotency_hit", key=idempotency_key, job_id=str(existing_job.id))
        return existing_job, False
\`\`\`

Which is why the create endpoint returns \`201\` for a new job and \`200\` for an idempotent duplicate — the caller can tell which happened. Worth being clear that this is a different guarantee from the execution gate: it deduplicates submissions, not runs.

## What the test shows, and what it doesn't

I measured this by killing workers with \`kill -9\` in a tight loop while a producer saturated the queue: zero duplicate executions across 10K jobs.

I want to be precise about what that establishes, because it's a duplicate-counting harness and there are two things it cannot see.

**It cannot detect a dropped job.** A harness that counts how many jobs ran more than once reads a job that ran *zero* times as a success. "Zero duplicates" and "nothing was lost" are different claims, and this test supports only the first. Confirming the second means counting completions against submissions, which I haven't done. Given the design — the gate skips only on \`completed\`, so an incomplete job stays eligible — I expect no loss. Expecting is not measuring.

**It cannot close the window it was built to narrow.** The gate shrinks the duplicate-execution window from "the whole task duration" to "the interval between the task body returning and \`on_success\` committing \`completed\`." That interval is short. It is not zero. A worker killed inside it leaves \`running\`, the message is redelivered, and the job runs a second time with its side effects already applied once. This is at-least-once execution with a narrow window, not exactly-once, and no amount of tightening makes it exactly-once. That would require the side effect and the marker to commit in the same transaction — and \`on_success\` opens its own session, separate from whatever the task body did.

Two further limits, stated rather than left to be found:

- **There is no mutual exclusion on \`running\`.** The gate skips only on \`completed\`, so if a redelivery arrives while a worker is still alive and processing, the second worker sees \`running\`, falls through, and executes concurrently. Nothing holds a lock. That's a deliberate bias toward at-least-once, but "two workers never process the same job simultaneously" is not a guarantee this system makes.
- **\`on_failure\` writes in its own session too**, so the dead-letter record carries the same commit-window exposure as the completion record.

## What does *not* get dead-lettered

The temptation with any dead-letter mechanism is to send everything to it. Then the DLQ becomes a landfill, the alert becomes noise, and you stop looking. The line I drew lives in one branch:

\`\`\`python
if isinstance(exc, PermanentError) or job.retry_count >= job.max_retries:
    job.status = JobStatus.DEAD_LETTERED.value
    # ...
else:
    job.status = JobStatus.FAILED.value
\`\`\`

Two states for two different meanings, and the distinction is the whole discipline:

- **\`failed\` means "this attempt didn't work and another one is coming."** A \`TransientError\` — upstream 5xx, a timeout, a connection reset — lands here. It's a waypoint, not a destination. Celery's \`autoretry_for\` will pick it up, \`on_retry\` will bump the retry count, and the job goes around again. Alerting on \`failed\` would page you for every blip on a flaky upstream.
- **\`dead_lettered\` means "no future attempt will help."** Only two things reach it: a \`PermanentError\`, or a job that has genuinely run out of retries. Both are terminal. Both deserve a human.

That gives me a rule of thumb I can apply without thinking: **the dead-letter state is for jobs that should have succeeded and didn't.** If retrying it later might work, it's \`failed\` and the retry machinery owns it. If retrying it later is *meaningless*, it doesn't belong in either state — it belongs in an outcome record.

That last category is the one worth being explicit about, because it's where DLQs usually rot:

- **Malformed payloads.** A job whose payload can't be deserialized will never succeed, no matter how many times you replay it. Raising \`PermanentError\` does keep it out of the retry loop — correct — but it still lands in \`dead_lettered\` alongside genuine incidents, and replaying it is guaranteed to fail again. My schema layer rejects bad shapes at submission with a 4xx, before a job row exists, which is the right place for it. What survives validation and still fails to deserialize is a bug in my code, not an operational event.
- **Failures that are the correct answer.** A webhook target that returns a durable 404 hasn't malfunctioned; it has told you something true. That's an outcome to record against the job, not an incident to page on.
- **Work that stopped mattering.** The user cancelled, or the entity was deleted while the job sat in the queue. Retrying is meaningless and dead-lettering is misleading. Drop it explicitly, with a structured log line saying why.

The cost of getting this wrong isn't a broken system — everything still runs. The cost is that \`HighDLQDepth\` fires for a reason nobody needs to act on, and three weeks later it's a rule people mute. An alert you've muted is worse than an alert you never wrote, because you think you have coverage.

## The observability that makes it operable

A dead-letter path nobody watches is the same as no dead-letter path. Because dead-lettering is application code here, the metrics come from the same place as the decision:

\`\`\`python
# src/infra/prometheus.py
job_retries_total = Counter(
    "job_retries_total", "Total job retries", ["job_type"],
)

jobs_dead_lettered_total = Counter(
    "jobs_dead_lettered_total", "Total jobs moved to DLQ", ["job_type"],
)
\`\`\`

\`on_failure\` increments the dead-letter counter on its terminal branch and \`on_retry\` increments the retry counter, so both are written by the code that made the call rather than inferred from broker state. The alerts sit on those series:

\`\`\`yaml
# monitoring/alerting_rules.yml
- alert: HighDLQDepth
  expr: jobs_dead_lettered_total > 10
  for: 5m
  labels:
    severity: critical

- alert: HighRetryRate
  expr: rate(job_retries_total[5m]) > 1
  for: 10m
  labels:
    severity: warning
\`\`\`

And a real flaw in what I shipped, worth naming because it's a direct consequence of the design choice: \`jobs_dead_lettered_total\` is a **counter**, so it only goes up. \`HighDLQDepth\` firing on \`jobs_dead_lettered_total > 10\` triggers once the process has ever dead-lettered eleven jobs and then stays firing forever. It measures cumulative dead-letters since worker start, not current backlog — which is not what the alert name promises. With DLX I'd have had \`rabbitmq_queue_messages\` for free, and that's a gauge that goes down when you drain. Getting an honest depth signal here means either a rate window over the counter or a periodic \`count(*) WHERE status = 'dead_lettered'\`. Losing a free gauge is a genuine ergonomic cost of moving the DLQ out of the broker, and it's still on my list.

The dedicated \`dlq\` queue does get used — not by RabbitMQ, but by \`on_failure\` forwarding a summary to a handler that owns notification:

\`\`\`python
# src/worker/callbacks.py
@celery_app.task(name="src.worker.tasks.base.handle_dead_letter", queue="dlq")
def handle_dead_letter(*, job_id: str, error: str) -> dict:
    """Process a dead-lettered job. This task runs on the DLQ and handles
    alerting, logging, and optional notification delivery."""
    logger.error("dead_letter_received", job_id=job_id, error=error)
    # ...
\`\`\`

## Takeaways

1. **Dead-lettering is a decision about where terminal state lives**, not a feature you switch on. Broker or application — pick deliberately.
2. **If your jobs are already rows, your DLQ is already a table.** Filtering, pagination, and audit history come free instead of being built on top of a FIFO queue.
3. **The broker's advantage is that it works when you don't.** DLX executes outside your code. Application-level dead-lettering inherits every failure mode your application has, its database included.
4. **The commit point goes after the work.** Marking a job before doing it converts crash recovery into silent loss.
5. **Distinguish the claim from the commitment.** \`running\` must not suppress a retry; only \`completed\` may.
6. **Be selective about what reaches the terminal state.** \`failed\` is a waypoint; \`dead_lettered\` is a destination. Conflating them turns your alert into noise, and a muted alert is worse than no alert.
7. **Name your residual window.** \`acks_late\` plus a post-work marker gets you at-least-once with a short duplicate window — not exactly-once. Say so before someone asks.

The version of this post I didn't write is the one explaining \`x-dead-letter-exchange\`. That post exists, many times over, and it describes a fine pattern. This one is about the fork: the broker offered to handle my failures, and I said no on purpose, for reasons I can defend and at a cost I can name.

---

*The implementation is in [malav-250/distributed-task-queue](https://github.com/malav-250/distributed-task-queue) — failure hooks in \`src/worker/tasks/base.py\`, queue topology in \`src/worker/celery_app.py\`, replay path in \`src/services/job_service.py\`. Architecture and decision log on the [case study page](/projects/distributed-task-queue).*`,
  },
  {
    slug: "cost-of-three-azs",
    title: "The cost of three AZs",
    subtitle:
      "What multi-AZ resilience actually costs per month on AWS — and when two zones is the honest right answer.",
    excerpt:
      "Most cloud tutorials spread workloads across two AZs and stop. Three AZs gets you stronger failover but costs measurably more — usually NAT Gateways, not what you'd expect. Here's the real monthly bill, line by line.",
    publishedAt: "2026-06-08",
    readingTime: "8 min read",
    tags: ["Cloud", "AWS", "Cost Engineering", "Infrastructure"],
    content: `## Why this matters

When I was building the [Resilient Cloud Deployment Platform](/projects/cloud-native-app), I made an architectural decision early on: deploy across **three** availability zones, not two. The reasoning is in the case study (capacity preservation under AZ failure: 67% vs 50%). What I didn't include there is the money side.

"Three AZs is more resilient" is the easy headline. The honest version is: three AZs is more resilient **and costs about 35% more per month for a small workload**. Whether that markup is worth it depends on what you're protecting against. This post is the actual cost teardown — line by line, with real AWS pricing — so you can make the call for your own system.

## The decision frame

There are three configurations worth comparing for a typical FastAPI/Spring Boot app behind an ALB:

1. **Single AZ** — one EC2, no resilience. Fine for personal projects. Won't survive a routine AWS maintenance event. Excluded from this comparison.
2. **Two AZs** — the AWS Well-Architected starter pattern. Loses 50% capacity if an AZ fails.
3. **Three AZs** — loses 33% capacity if an AZ fails. The pattern production teams ship.

I'll model both 2-AZ and 3-AZ for the same workload: a small FastAPI app behind an ALB, with a Multi-AZ RDS, and outbound internet access via NAT Gateways. The instance types are real (small enough to actually use for a portfolio-scale app), and all prices are AWS's published US-East-1 rates.

## The line items

### EC2 instances

The app tier runs an Auto Scaling Group with one EC2 per AZ.

| Instance | Hourly | Monthly (730h) |
|---|---|---|
| t3.small | $0.0208 | **$15.18** |

*All hourly rates in this post are AWS published on-demand rates for us-east-1, verified against the AWS Price List API on 9 September 2026.*

- **2 AZ:** 2 × $15.18 = **$30.36/mo**
- **3 AZ:** 3 × $15.18 = **$45.54/mo**
- Difference: **+$15.18/mo** for the extra zone.

This is the obvious cost. It's also the smallest.

### Application Load Balancer

The ALB is what most people overlook. It's billed per hour **plus** per LCU (Load Balancer Capacity Unit), which measures actual traffic.

| Item | Cost |
|---|---|
| ALB hour | $0.0225/hr × 730 = **$16.43/mo** |
| LCUs | ~$0.008/LCU-hour; ignored at portfolio traffic |

The ALB cost is identical in both setups — one ALB spans all enabled subnets. Adding a third AZ to the ALB is free.

- **2 AZ ALB:** $16.43/mo
- **3 AZ ALB:** $16.43/mo
- Difference: **$0**

### NAT Gateway — the sneaky one

Every app instance in a private subnet needs outbound internet access (for pulling Docker images, calling SendGrid, etc.). That goes through a NAT Gateway. **AWS charges per NAT Gateway** — hourly fee + per-GB data processing.

| Item | Cost |
|---|---|
| NAT Gateway hour | $0.045/hr × 730 = **$32.85/mo per gateway** |
| Data processed | $0.045/GB |

Here's the choice that hits the bill hardest:

**Option A — one shared NAT** (cheap, fragile):
Put one NAT Gateway in AZ-a. Route the private subnets in AZ-b and AZ-c through it. Cost: **$32.85/mo total**.
**Problem:** if AZ-a fails, app instances in AZ-b and AZ-c lose outbound internet. Your "multi-AZ" deployment is no longer resilient — it has a single point of failure in AZ-a.

**Option B — one NAT per AZ** (the right answer):
A NAT Gateway in each AZ, with each private subnet routing through its own AZ's NAT. Real isolation.

- **2 AZ:** 2 × $32.85 = **$65.70/mo**
- **3 AZ:** 3 × $32.85 = **$98.55/mo**
- Difference: **+$32.85/mo** just for the third NAT.

This is the biggest line-item gap between the two configurations. It catches everyone the first time.

### RDS Multi-AZ

RDS Multi-AZ uses **two AZs**: a primary in one, a synchronous standby in another. It doesn't matter how many AZs your app tier uses — RDS Multi-AZ is two AZs regardless.

| Item | Cost |
|---|---|
| db.t3.micro single-AZ | $0.018/hr × 730 = $13.14/mo |
| db.t3.micro Multi-AZ | 2× = **$26.28/mo** |

- **2 AZ:** $26.28/mo
- **3 AZ:** $26.28/mo
- Difference: **$0**

The 2× is not an approximation — AWS lists db.t3.micro Multi-AZ at exactly $0.036/hr against $0.018/hr single-AZ.

(If you want database failover across three AZs you reach for Aurora, where Multi-AZ is more nuanced. Out of scope here.)

### Cross-AZ data transfer

Inter-AZ traffic isn't free, and the fraction of it that crosses a boundary is easy to get backwards. With cross-zone load balancing across N zones, the ALB spreads requests evenly over every registered target — so a request lands on a target in a *different* AZ **(N−1)/N** of the time, not 1/N. At two zones that's 50%. At three it's **67%**, not 33%.

| Item | Cost |
|---|---|
| Inter-AZ traffic | $0.01/GB inbound + $0.01/GB outbound |

Both directions are metered: AWS bills a \`DataTransfer-Regional-Bytes\` line item for the send *and* the receive, so the effective rate is $0.02/GB of cross-zone traffic.

For a portfolio-scale app pushing ~100GB/month from the ALB to its targets:

- **2 AZ:** 100GB × ½ × $0.02 = **~$1.00/mo**
- **3 AZ:** 100GB × ⅔ × $0.02 = **~$1.33/mo**
- Difference: **+$0.33/mo**

Note which way that goes: three zones costs *more* here, not less, because a larger share of traffic crosses a boundary. Getting the ratio backwards inverts the sign of this line item — one reason I now write the fraction out rather than trusting my memory of it.

Negligible for hobby traffic. Not negligible if you're moving terabytes — but if you're moving terabytes, your conversation is no longer "2 vs 3 AZs."

## The bill

Putting it all together:

| Line item | 2 AZ | 3 AZ |
|---|---|---|
| EC2 instances | $30.36 | $45.54 |
| ALB | $16.43 | $16.43 |
| NAT Gateways (one per AZ) | $65.70 | $98.55 |
| RDS Multi-AZ (db.t3.micro) | $26.28 | $26.28 |
| Cross-AZ data transfer | $1.00 | $1.33 |
| **Total** | **~$140** | **~$188** |
| **Difference** | — | **+$48/mo (+35%)** |

*us-east-1, verified 9 September 2026.*

For a one-developer portfolio app, that's about $580/year for one extra zone of resilience.
For a 10× larger startup workload, multiply all line items proportionally — the difference scales close to linearly until the numbers get big enough that you reach for Reserved Instances or Savings Plans, which work in either configuration.

## When 2 AZs is the right call

Don't assume more is better. Two AZs is genuinely the right answer when:

- You're cost-constrained and not running production traffic
- Your customers are willing to tolerate degraded capacity during the rare AZ outage (a few hours per year)
- You can absorb the failure with auto-scaling — if AZ-a goes down, the ASG can spin up extra instances in AZ-b to cover the load (assuming there's capacity available, which is itself not guaranteed during a regional event)
- You're running a stateful workload where adding a third AZ creates more coordination overhead than it's worth

If you're a solo founder or a student project, **start with 2 AZs**. Spend the saved $48/month on a domain, a logging service, or genuinely useful Cloudflare features. Move to 3 AZs when your uptime SLA actually demands it.

## When 3 AZs is the right call

The pattern flips when you have any of:

- **A real SLA** (99.9% or higher) — math: an AZ failure consumes a significant slice of your annual error budget on 2-AZ; 3 AZs gives you headroom
- **Stateful systems with quorum requirements** — etcd, ZooKeeper, Kafka, Cassandra — 3 AZs is the minimum for losing one zone without losing quorum
- **Compliance-heavy workloads** (HIPAA, FedRAMP, PCI) — auditors specifically look for multi-AZ topology
- **Stateless app tiers where the cost difference is < 5% of your total bill** — if you're already paying $5k/month for RDS, the extra $33 for a third NAT Gateway is not the conversation

## The hidden costs nobody mentions

If you're building this from scratch, three more invisible costs to budget for:

1. **CloudWatch logs and metrics** scale with the number of instances. Tripling app instances doesn't triple log costs if you're already at the free tier, but it does push you over the line sooner. Unlike every other figure in this post, I can't give you an AWS rate for this — it depends entirely on your log volume and retention. My own rough allowance at small scale is $5-15/month, which is an estimate from my bills, not a published price. Work it out from your own ingestion.
2. **VPC endpoints** (for S3, DynamoDB, etc.) are billed per AZ. If you've enabled gateway endpoints (free) you're fine. If you've enabled interface endpoints ($0.01/hr, so $7.30/month per endpoint per AZ), each AZ counts separately.
3. **Engineer time during AZ failover testing.** This is the cost nobody puts in their spreadsheet. The first AZ outage you experience teaches you whether your "multi-AZ" topology actually works. Budget half a day per quarter to terminate instances in one AZ and watch what breaks.

## The framing I use now

When I'm designing a new system, I ask three questions in order:

1. **Does this system need to survive an AZ outage at all?** For internal tools used by 10 employees: probably not. For anything customer-facing: yes.
2. **Does it carry state?** If yes, the AZ count is partly chosen by the state system (etcd/ZooKeeper/Kafka want 3). If no, the AZ count is a pure cost-vs-capacity-during-failure trade.
3. **Can the team operate it in production?** Three AZs means three subnets, three NAT gateways, three sets of routes, three of everything. If you don't have someone who has actually debugged a multi-AZ network issue under stress, your three-AZ deployment is more theoretical than real.

## Takeaways

- **The cost difference between 2 and 3 AZs is ~35% per month** for a small workload — driven mostly by NAT Gateways, not EC2 instances.
- **The bill goes up roughly linearly with AZ count**, until you hit RI/Savings Plan territory.
- **One shared NAT Gateway is a single point of failure** — if you're paying for "multi-AZ" but routing all egress through one NAT, you're paying for an illusion. Always one NAT per AZ in production.
- **Cross-zone traffic is (N−1)/N of your requests, not 1/N.** More zones means a *larger* share crosses a boundary. Get it backwards and this line item moves the wrong direction.
- **Date your prices.** AWS rates drift. When I re-verified this post against the AWS Price List API, db.t3.micro had gone from $0.017/hr to $0.018/hr since I first wrote it — which moved the Multi-AZ line from $24.82 to $26.28 and the monthly totals by about a dollar and a half. Not enough to change the conclusion; enough to make the bill wrong. A bill is a snapshot; say when you took it.
- **Two AZs is honest engineering** for small workloads, students, and personal projects. Three AZs is honest engineering for anything with a real SLA.

The right answer is whichever one you can defend with numbers. Either is fine; the wrong move is paying for three AZs and shipping the topology of one.

---

*The 3-AZ topology I built lives in [malav-250/cloud-tf-aws-infra](https://github.com/malav-250/cloud-tf-aws-infra) and is described in the [case study](/projects/cloud-native-app). Previous post: [Dead-lettering without a Dead Letter Exchange](/blog/dead-letter-routing).*`,
  },
  {
    slug: "architectural-hallucination",
    title: "When the code is real and the description isn't",
    subtitle:
      "I published a post explaining an architecture I hadn't built, linked to the repo that contradicts it, and nothing caught it for four months. Here's why nothing could.",
    excerpt:
      "Package hallucination fails closed — the import errors and you find out. I hit a different category: every component I named was real, the code I'd written was real, and the prose described a system I hadn't built. Two greps found it. Nothing else in the pipeline could have.",
    publishedAt: "2026-09-18",
    readingTime: "12 min read",
    tags: ["Engineering Practice", "Verification", "AI-Assisted Development", "Postmortem"],
    content: `\`\`\`bash
$ grep -rn "x-dead-letter-exchange" src/
$ grep -rn "pika" src/ requirements/
$
\`\`\`

Two commands, no output.

The post I was checking had been live on this site for four months. It explained, in some detail, how I'd used RabbitMQ's Dead Letter Exchange to route failed jobs in my task queue: the queue arguments that enable it, the \`x-death\` header RabbitMQ stamps on a dead-lettered message, a \`pika\` script that declared the topology at startup, an inspection loop built on \`basic_get\`. It linked to the repository at the bottom.

The repository doesn't use a Dead Letter Exchange. It never did.

The code was real. It ran, it passed its tests, it deployed, it processed jobs. What was wrong was the *description*. And I want to be precise about that category, because it isn't the one the literature covers.

## 01 — What the post claimed, and what the repo does

Every identifier the post named, checked against the repo it pointed readers to. The left column is a grep against the pre-rewrite post text, recovered from git rather than from memory; the right is a grep against \`src/\`, \`tests/\`, \`requirements/\` and \`monitoring/\` in the linked repo.

| Identifier | Occurrences in the post | Occurrences in the repo |
|---|---|---|
| \`pika\` | 2 | **0** |
| \`declare_topology\` | 1 | **0** |
| \`x-dead-letter-exchange\` | 2 | **0** |
| \`x-dead-letter-routing-key\` | 1 | **0** |
| \`x-death\` | 3 | **0** |
| \`inspect_dlq\` | 2 | **0** |
| \`replay_dlq\` | 1 | **0** |
| \`seen_recently\` | 2 | **0** |
| \`mark_seen\` | 2 | **0** |
| \`transform_image\` | 1 | **0** |
| \`DeadLetterAware\` | 2 | **0** |
| \`basic_get\` | 2 | **0** |
| \`basic_nack\` | 1 | **0** |
| \`rabbitmq_queue_messages\` | 1 | **0** |

Fourteen identifiers. Zero hits. \`pika\` isn't a dependency of the project at all — the repo uses Celery and kombu.

What the repo actually does is dead-letter in the application rather than the broker. A Celery failure hook classifies the exception, writes a terminal status to Postgres, increments a counter, and forwards a summary to a dedicated queue. The identifiers for *that* are all greppable: the failure hook, the completion hook, the six-state job enum with its \`DEAD_LETTERED\` member, the dead-letter counter, the queue's consumer task. The broker is never told that anything failed.

So it isn't that I described a system vaguely and got details wrong. I described a **different, specific, coherent system** — one that a reasonable engineer might have built for this problem, that I did not build.

## 02 — This is not the hallucination that gets written about

Nearly all the published work on this concerns **things that don't exist**. The canonical study is Spracklen et al., a distinguished-paper winner at USENIX Security 2025: 16 models, 576,000 generated code samples across Python and JavaScript, which between them referenced about 2.23 million packages. Of those, 440,445 — **19.7%** — didn't exist, including 205,474 distinct fabricated package names.

Two things about that number before I lean on it. First, the 19.7% is a share of *package references*, not of the 576,000 samples; those are different denominators and the distinction gets flattened constantly in secondary coverage. Second, and more importantly, the aggregate hides a wide split: the paper puts commercial models at 5.2% and open-source models at 21.7%. If you use a commercial assistant, 5.2% is your number, and citing 19.7% at you would overstate your exposure by about four times. I'm flagging that because quoting the headline figure alone would be technically accurate and materially misleading — which is one of the failure modes I get to later in this post, and it would be poor form to commit it on the way there.

Now the difference that matters. A hallucinated package **fails closed**:

\`\`\`
$ pip install requsts
ERROR: Could not find a version that satisfies the requirement requsts
\`\`\`

The runtime is the check. You find out in seconds, whether or not you were paying attention. The whole class is dangerous mainly because attackers can register the fabricated names — the failure itself is loud.

Mine **failed open**. Every component I named was real. RabbitMQ genuinely has Dead Letter Exchanges. \`x-death\` is a real header with exactly the semantics I described. \`pika\` is a real, widely used library, and \`basic_get\` is a real method on its channel objects. Each sentence was true about RabbitMQ. The paragraph was false about *me*.

There is no runtime for that. Nothing executes a blog post. The claim and the artifact live in different files, in different languages, in different repositories, and nothing in any toolchain relates one to the other.

That's the category: **not a fabricated component, but a fabricated relationship between real components and a real artifact.** Referential hallucination has a natural enforcement mechanism. Descriptive hallucination has none.

## 03 — Why every layer missed it

This is the part I find genuinely interesting, because no layer failed through negligence. Each one was working correctly and was structurally incapable of catching this.

**Type checkers and linters.** They operate on the syntax tree. My claims lived inside a template literal in \`src/data/blog.ts\` — a \`string\` in a typed array of post objects. To TypeScript, a fabricated paragraph and a true paragraph are the same type, the same shape, equally valid. The hallucination type-checked cleanly, because there is nothing about it that *is* a type error.

**Tests.** Tests verify code against code. The linked repo has a test suite with unit coverage for idempotency, the rate limiter, the circuit breaker and the job service, plus integration tests for the retry-and-dead-letter path. Those tests exercise the real behavior. Not one of them has anything to say about a paragraph on a different site describing that behavior wrongly, because no assertion in any framework I know of takes a claim and an artifact and checks correspondence. That isn't a gap in coverage; it's outside what tests are.

**CI.** CI built the site. The site built fine, because the site *was* fine. Adding a false sentence to a data file is, to every tool in the pipeline, indistinguishable from adding a true one. Both are valid TypeScript. Both prerender. Both ship.

**AI review.** This is the trap, and it's worth being precise about why. Asking a model to review prose that a model produced doesn't give you an independent check — it gives you a second sample from a similar distribution. The text was generated because it was plausible; a reviewer asked "is this accurate?" without access to the repository can only assess plausibility again. It will approve, confidently, for exactly the reason the text exists. The requirement here is not a smarter reviewer. It's a reviewer with the artifact open. Independence, not capability.

**Me.** This is the admission that matters, and it's the reason I think this is worth writing up rather than quietly fixing.

I read that post. Not skimmed — read, more than once, before publishing and afterwards. It was coherent. It was technically correct about RabbitMQ. It matched my own mental model of what a good dead-letter-routing post contains, because it contained the things such a post contains. And I did not notice, for four months, that it described someone else's architecture.

Broken code looks broken. It throws, it fails to compile, the indentation is wrong, the shape is off — you develop an eye for the silhouette of something wrong before you've read it. **Plausible prose has no such silhouette. It looks finished.** There is no visual signature for "this sentence is about a system you didn't build," because the sentence is well-formed, internally consistent, and externally accurate. It's wrong only *relative to an artifact that wasn't in front of me.*

Reading more carefully would not have helped. That's the uncomfortable part. Careful reading is a check on coherence, and the text was coherent. The only thing that catches this is a mechanical comparison against the artifact, and I wasn't running one, because I didn't know it was a thing you were supposed to run.

For what it's worth, the habit gap seems to be widespread rather than personal. New Relic's 2026 State of AI Coding report found that 62% of technology leaders say their teams ship AI-generated code without line-by-line manual verification, and 78% report more production incidents once it ships. That's a self-reported survey of 200 U.S. decision-makers, so treat it as evidence about perception and practice rather than a measurement of incident rates — but the shape matches: the verification step is the one being skipped, and people know they're skipping it.

## 04 — The rule, and what it costs

One rule, and it is not clever:

> **Every identifier in a claim must be greppable in the artifact the claim describes.**

If I write a function name, a setting, a header, a library, a class — it has to be findable in the thing I'm pointing at. Cite the file and line while drafting, not afterwards.

The cost of running it on the post above was fourteen greps and well under a minute. That's the entire intervention. Four months of a false claim on the front of my portfolio, against about fifty seconds of shell.

Why it works when careful reading didn't: it replaces a judgment with a lookup. "Is this accurate?" is a judgment, it requires a model of the system, and my model of the system was the thing that had drifted. "Does this string appear in this repository?" is a lookup. It has no opinion, it doesn't share the generator's assumptions, and it can't be talked into agreeing.

The underrated half is that it works in the other direction too. Grepping for what the repo *does* contain handed me the post I should have written — the completion-gated status transition, the failure hook, the six-state enum, the counter that only goes up. The real design turned out to be more interesting than the fabricated one, because it had a real trade-off in it: dead-lettering in the application makes the queue a SQL table you can filter, and gives up the broker's guarantee that dead-lettering still happens when your application is down. The invented version had no trade-off, which in hindsight was the tell. Fabricated architectures tend to be suspiciously clean.

And the rule's real form isn't the grep, it's the precondition: **if the artifact isn't open, the sentence doesn't get written.** The grep is just how you notice you broke that.

## 05 — The second instance

One case is an anecdote. I audited the other post on this site the same day, and it failed the same way in a different artifact class.

That post prices out a two-AZ against a three-AZ AWS deployment. Two defects:

**An inverted ratio.** It said roughly 1/N of traffic crosses an availability-zone boundary. With cross-zone load balancing over N zones, a request lands on an out-of-zone target **(N−1)/N** of the time. At two zones that's 50% — which is what 1/N also gives, so half the cases in the post were accidentally right, and that's precisely why it survived four months of me re-reading it. At three zones the real figure is 67%, not 33%. The published line item didn't follow from the post's own stated model in either direction.

**Unsourced prices.** Seven AWS rates, none of them sourced in-page, in a post whose entire credibility is the bill. Re-checked against the AWS Price List API, six were still exact. One had drifted: \`db.t3.micro\` from $0.017/hr to $0.018/hr.

Same root cause, different artifact. There's no repository to grep here, so the rule generalizes rather than transferring: every figure traces to a primary source, and a post carrying prices states its verification date in the body, next to the numbers, where someone comparing them to their own bill will see it.

The arithmetic error is the more interesting variant, because there's no artifact at all — just a derivation. What caught it was recomputing rather than re-reading. Same principle: a mechanical check instead of a judgment.

Worth being honest about the size of it. Correcting both moved the monthly totals by about two dollars and left the conclusion — three zones costs roughly 35% more — exactly intact. The errors were immaterial to the argument. I fixed them anyway, and not out of tidiness: a reader who spot-checks one number and finds it wrong has no reason to trust the other six. The credibility of a bill is not the average accuracy of its line items.

## 06 — The part I'd rather not include

The fabricated mechanism wasn't only in the blog post. The same claim had reached my portfolio case study and my résumé.

Three artifacts, and the direction of the drift is the thing to notice: it was never toward claiming less. Each restatement had a little more room to round up, and took it. What the repo does is a status transition in a failure hook. The case study called it an explicit dead-letter exchange. Nothing in that chain pushed back.

The mechanism is mundane once you see it. Each artifact was written from the previous artifact rather than from the source. The post fed the case study; the case study fed the résumé line. I was copying from a description of my work instead of from my work, three times, and a copy of a copy of a description drifts the way you'd expect — toward the version that reads best.

So the root cause isn't really "hallucination," which puts it conveniently outside me. It's **producing specific technical claims without the source of truth open.** Post one was drafted without the repo cloned locally. Post two's prices were written without AWS's pricing data to hand. The case study and the résumé line were written from the post. In every case the input that would have caught the error simply wasn't in the room, and nothing in my process required it to be.

That's a workflow defect, not a character defect, which is the only reason it's fixable.

## 07 — What this doesn't solve

Greppability catches fabricated identifiers. That's a narrow win and I'd rather define its edges than let it look like a general answer.

**It doesn't catch a real identifier describing behavior it doesn't have.** If I write "\`task_acks_late\` guarantees exactly-once delivery," the grep succeeds — \`task_acks_late\` is right there in the Celery config — and the sentence is still false. The identifier exists; the claim about it doesn't. This is the failure mode grep is *weakest* against, and it's arguably the more dangerous one, because it passes the check and comes back with a file and a line number attached. A citation is evidence that a name exists, not that a sentence about it is true.

**It doesn't catch prose that's true but misleading about scale or context.** Every word accurate, the impression wrong. There's an example inside this post: the 19.7% package-hallucination figure is real, sourced, and correctly quoted, and citing it alone would have overstated the risk from a commercial coding assistant by roughly four times. Greppability has nothing to say about that, because nothing is fabricated. Only reading the source with an eye for what it actually claims catches it.

**It doesn't work on claims with no artifact.** Uptime, latency percentiles, "we saw a 40% reduction," "it handled 10,000 jobs." There's no string to grep, because the claim is about an event rather than a thing. The best substitute I've found is to state the measurement method next to the number, so a reader can judge what it supports — which is why the corrected dead-letter post now says its harness counted duplicate executions and therefore *cannot* certify that nothing was dropped. That's weaker than a grep. It's mostly just refusing to round an unmeasured thing up.

**It doesn't work on systems I can't read.** A closed-source dependency, the internals of a managed service, a vendor's claim about their own product. The rule needs read access to the artifact. Where I don't have it, the most I can do is attribute and date the claim, and say plainly that it's an attribution rather than a verification.

And the boundary that contains all of these: the rule checks **correspondence, not quality.** It would not have stopped me writing a well-sourced, fully greppable post about an architecture that was a bad idea. Every identifier would have checked out. Whether the design was any good is a separate question, and grep has no view on it.

## Takeaways

1. **Package hallucination fails closed; architectural hallucination fails open.** One is caught by the runtime. The other has no runtime, and therefore no check unless you build one.
2. **Every verification layer we have compares code to code.** Type checkers, tests, CI — all of them. Nothing in a standard pipeline compares a *claim* to code.
3. **A model reviewing generated prose isn't an independent check.** It shares the distribution that produced the text. The requirement is access to the artifact, not more capability.
4. **Plausible prose has no silhouette.** Broken code looks broken; a false sentence looks finished. Careful reading checks coherence, and coherence was never the problem.
5. **One rule: every identifier in a claim must be greppable in the artifact it describes.** Cite file and line as you draft. If the artifact isn't open, don't write the sentence.
6. **Know the edge.** It catches invented names. It misses true names with false claims attached, accurate numbers that mislead about scale, claims with no artifact, and anything you can't read.
7. **The root cause was a missing input, not a lapse in care.** Everything downstream followed from drafting without the source of truth open.

The structural claim, and the only one I'd defend hard: **fluent text about an artifact is unverified by default.** We have decades of accumulated habit for checking code against code, and essentially none for checking claims against code. The second habit is far cheaper than the first. I just didn't have it, and for four months it cost me the front page of my own portfolio.

---

*The corrected post is [Dead-lettering without a Dead Letter Exchange](/blog/dead-letter-routing) — it now describes the architecture that exists, including what it gives up. The second instance is [The cost of three AZs](/blog/cost-of-three-azs). The repository under discussion throughout is [malav-250/distributed-task-queue](https://github.com/malav-250/distributed-task-queue); the dead-letter path is in \`src/worker/tasks/base.py\`.*`,
  },
  {
    slug: "a-lease-that-expires-is-not-a-lock",
    title: "A lease that expires is not a lock",
    subtitle:
      "Lease ownership, stale workers, and fencing in an event-sourced agent runtime.",
    excerpt:
      "A lease grants time-bounded authority. It does not stop a stalled worker from continuing to execute, because a process is not something a lease system can revoke. I built the fencing path for scheduled tasks around that distinction \u2014 exclusive commitment, not exclusive execution \u2014 and this is where the guarantee holds and exactly where it stops.",
    publishedAt: "2026-12-22",
    readingTime: "13 min read",
    tags: ["Distributed Systems", "Concurrency", "SQLite", "Python", "Backend"],
    content: `## The mental model that breaks

A mutex coordinates access to a critical section. When cooperating threads use the same mutex correctly, only one can hold it at a time. If the holder never releases it, other callers may remain blocked.

A lease looks similar, with a timer added. You acquire ownership for thirty seconds, renew it while working, and allow another worker to take over if the ownership expires.

The difference becomes important when a worker pauses rather than dies.

A lease can expire while the original worker is still alive. When that worker resumes, it may continue executing code even though another worker has acquired ownership. Expiry changes authority, not execution.

That distinction shaped the fencing mechanism in [my agent operations platform](/projects/agent-operations-platform). This article explains the failure I reproduced, the transactional boundary used to reject stale workers, and the external effects that remain outside that guarantee.

## The stale-worker sequence

The failure has five steps and no bugs in it. Every component behaves as documented.

1. **Worker A acquires time-bounded ownership** of a task. The store records an owner and an expiry.
2. **Worker A stops making progress.** A garbage-collection pause, a VM migration, a blocked event loop, an \`fsync\` on a loaded disk, a container throttled by its CPU quota. A does not know it has stopped.
3. **The expiry passes.** Nothing is delivered to A. Expiry is a comparison against a timestamp made by whoever asks next; it is not an interrupt.
4. **Worker B acquires replacement ownership.** From B's point of view this is correct: the previous owner's window elapsed, the task is claimable, B takes it.
5. **Worker A resumes.** It has no idea time passed. It finishes its work and writes its result.

\`\`\`mermaid
sequenceDiagram
  autonumber
  participant A as Worker A
  participant R as Protected resource
  participant B as Worker B
  A->>R: acquire ownership (expires at T)
  Note over A: process pauses —<br/>GC, VM freeze, blocked loop
  Note over R: T passes. Ownership lapses.<br/>Nothing is sent to A.
  B->>R: acquire ownership
  R-->>B: granted, replacement owner
  Note over A: A resumes, still believing<br/>it owns the resource
  A->>R: write
  B->>R: write
  Note over R: With no ownership check at the write,<br/>both land
\`\`\`

*Conceptual. This is the general shape of the failure, not a recording of a specific run.*

Step 5 is the one people argue about, so it is worth being precise. After the window elapses, worker A is no longer authorised to act on that task. It is still capable of acting on it. Both statements are true at once, and a design that conflates them is unsafe.

Martin Kleppmann describes the same failure in [How to do distributed locking](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html) (8 Feb 2016), using a garbage-collection pause as the stall: a client that pauses past its lease expiry, and does not realise it has expired, can resume and make an unsafe change. He also rules out the obvious patch of re-checking expiry immediately before the write, because the pause can land between the check and the write, and because the write itself can be delayed in the network.

## Why heartbeats help, and why they aren't the answer

Heartbeats are not a mistake. A renewal loop is how a long-running job legitimately keeps ownership past its initial window without the system having to guess a duration large enough for the worst case, and a failed renewal is the earliest, cheapest signal that a worker has lost its claim. In the platform, \`LeaseManager._heartbeat_loop\` renews on an interval and logs \`lease.lost\` when renewal is refused; on the scheduler path, \`Worker._renew_until_done\` extends the live claim while a handler runs and sets a flag the moment renewal fails.

What a heartbeat does not do is enforce anything at the resource. **In this implementation the renewal loop is an asyncio task on the same event loop as the handler**, so a stall that blocks the loop also blocks the renewal — which is exactly the condition the controlled experiment below reproduces. That coupling is a property of this design, not of heartbeats in general: a renewal running in its own thread or process would not share it.

Renewal failure is also not a single diagnosis. It can mean the loop did not get to run in time, but it can equally mean another worker took the task over, that the store was briefly unreachable, or that the clock moved. What the loop reports is that this worker no longer holds the claim, not why.

Detection is usually late relative to the write it would need to prevent: the loop learns on its next tick, after the window has closed and possibly after the handler has already done something. Detection is a liveness mechanism — it reduces wasted work and makes loss observable. It is not the safety mechanism, and the implementation says so where it lives:

\`\`\`python
# src/aiadp/runtime/worker.py — _renew_until_done
# On the first renewal that fails, the claim is gone: flag it and
# ask the handler to stop. Requesting cancellation is a courtesy to
# reduce wasted work -- it is not what makes the system correct,
# and it is not proof that execution stopped.
\`\`\`

When renewal fails, the worker calls \`work.cancel()\`. That *requests* cancellation: \`CancelledError\` is delivered to the task at the next opportunity the event loop has to deliver it. It is a request, not a kill, and it fails to stop work in three distinct ways.

- A handler can catch or suppress \`CancelledError\` and run to completion anyway.
- Synchronous blocking code inside the handler delays delivery until it returns, because until then there is no opportunity to deliver.
- Cancelling a coroutine that is waiting on a remote call ends the local wait, not the remote operation. A request the other side has already accepted may still be processed there.

## What the original implementation actually did

Before the fencing work, this project had a \`LeaseManager\` and a \`Worker\`, and the connection between them was weaker than the documentation claimed. The record is in the repository rather than in my memory of it: the \`Worker\` docstring at v0.1.0 carries the correction in place.

\`\`\`python
# src/aiadp/runtime/worker.py
# Historical note: a previous version of this docstring said \`run_once()\`
# acquired a lease named \`"scheduler:{worker_id}"\`. It never did. That
# string existed only in the documentation; \`run_once()\` went straight
# from an unprotected \`take_due()\` to an unconditional state write.
\`\`\`

So the first version of the problem was not subtle: there was no ownership check at the write at all. The more interesting defect was in the lease store itself — **heartbeat could resurrect an expired lease.** If nobody else had taken the resource, a stalled owner could come back, renew, and silently reclaim authority it had already lost. The fix is a single predicate, and the comment beside it explains why:

\`\`\`python
# src/aiadp/storage/sqlite/lease_store.py
# \`lease_until > ?\` is the correction: expiry is terminal for
# an acquisition. Without this predicate the original owner
# could heartbeat a lapsed lease back to life whenever nobody
# else had reclaimed it, which is not what a lease means.
\`\`\`

That predicate lives in the generic lease store, which is a separate subsystem from the scheduler fencing described below. It closes a way of *regaining* authority, which is a different defect from acting without it.

I verified the stale-worker behaviour with a controlled local experiment before changing anything, and it is worth being exact about what that experiment was. It used the **real** \`SQLiteLeaseStore\` and \`LeaseManager\`, unmodified. It did **not** use the canonical \`Worker\`, and it was not a deployment of anything. The protected operation was a synthetic \`effects\` table — an \`INSERT\` standing in for a side effect — chosen because "did the effect commit" is then directly observable. The stall was a blocking \`time.sleep()\` on the event loop — a controlled simulation of an event-loop stall. An \`await asyncio.sleep()\` would not have worked, because the heartbeat task would have kept renewing happily.

The recorded run, one controlled local experiment on 21 December 2026 and not a performance measurement of anything, produced this ordering:

- Worker A acquired the lease and began its protected operation.
- A blocked past expiry.
- A resumed; the lease had lapsed.
- Worker B acquired the lease legitimately.
- B committed its effect.
- **A committed its effect too**, with its dead lease id attached.
- The \`lease.lost\` warning was logged roughly half a second *after* A's write had already landed.

Two workers, two effects, one resource. The lease store had a defect of its own at the time — the resurrection bug above — but that is not what produced this result, and fixing it would not have prevented it. Expiry and reclamation both behaved the way a lease should: A's window lapsed, and B acquired legitimately. The failure is that the protected operation was never asked whether the caller still owned anything, and that gap stays open under perfectly correct lease-expiry behaviour as long as enforcement lives anywhere other than the resource.

## The fix is not a better lease. It's a check at the resource.

Kleppmann's explanation of fencing tokens emphasizes where the check must happen. The scheme itself is simple: every write carries a number that increases with each new acquisition, and writes whose number has gone backwards are rejected. The part worth stating plainly is who does the rejecting — in his words, it "requires the storage server to take an active role in checking tokens."

A fencing token held by the client protects nothing on its own. The guarantee exists only if the resource being protected evaluates it.

\`\`\`mermaid
flowchart TB
  subgraph caller["Checked at the caller"]
    C1["do I still<br/>own this?"] --> C2["gap: pause, GC,<br/>network delay"]
    C2 --> C3["write lands<br/>unconditionally"]
  end
  subgraph res["Checked at the resource"]
    R1["one statement:<br/>predicate + mutation"] --> R2{"claim_id<br/>claimed_by<br/>claim_generation<br/>status<br/>claim_expires_at"}
    R2 -->|all match| R3["1 row updated — accepted"]
    R2 -->|any mismatch| R4["0 rows updated:<br/>refused, named reason"]
  end
  caller ~~~ res
\`\`\`

*Conceptual. The lower box is the shape the released implementation takes.*

In this platform the increasing number is \`claim_generation\`, an integer column on the task row. It increments on every new acquisition, is **preserved** by renewal, and is not reset by release or by restart.

Preserving it across renewal keeps one acquisition's identity stable while its window is extended, so a later commit can be matched against the acquisition that started the work. That is this protocol's choice rather than a universal rule — a protocol that issues a new token on renewal can be correct too, provided every holder of the superseded token is then treated as superseded.

Not resetting on release is about ordering. The generation is the monotonic record of how many acquisitions a task has had, and resetting it would allow the same number to be issued twice within one database's lifetime, which makes "newer than" meaningless. A reset would not by itself resurrect an old claim here — the commit predicate also checks \`claim_id\`, a fresh identity minted per acquisition, along with the owner, the expiry and the current status — but it would remove the ordering the rest of the design reasons about.

## The implementation

Scheduled-task authority lives in the scheduler's own SQLite database, in the same table as the task state it protects. That co-location is the design, not an accident of file layout: the predicate and the mutation have to be in one transaction against one database, and SQLite's WAL documentation is explicit that this does not extend across files — "Transactions that involve changes against multiple ATTACHed databases are atomic for each individual database, but are not atomic across all databases as a set."

Claiming is one \`BEGIN IMMEDIATE\` transaction that selects due, unclaimed-or-expired tasks and takes ownership of them in the same transaction. \`BEGIN IMMEDIATE\` matters here: SQLite's transaction documentation says it "causes the database connection to start a new write immediately, without waiting for a write statement", so the transaction is a writer from its first statement rather than upgrading partway through and risking \`SQLITE_BUSY\` mid-sequence. And since SQLite "supports multiple simultaneous read transactions … but only one simultaneous write transaction", two workers claiming at once are serialised rather than racing.

The commit is the interesting half. This is the released statement, from \`_commit_sync\`:

\`\`\`python
# src/aiadp/storage/sqlite/scheduler_store.py
cur = con.execute(
    f"""UPDATE scheduled_tasks
        SET {claim_set}
            status = ?, next_attempt_at = ?,
            retry_count = ?, last_error = ?
        WHERE task_id = ? AND claim_id = ? AND claimed_by = ?
          AND claim_generation = ? AND status = ?
          AND claim_expires_at > ?""",
    (status, next_attempt_at, retry_count, last_error,
     claim.task_id, claim.claim_id, claim.owner_id,
     claim.generation, ScheduledTaskStatus.PENDING.value, now_iso),
)
\`\`\`

\`claim_set\` is not caller data. It is one of two fixed literals chosen by a boolean argument: empty, or the clause that nulls \`claim_id\`, \`claimed_by\` and \`claim_expires_at\` when the transition also releases the claim. \`claim_generation\` is deliberately not among the columns it clears.

Five conditions beyond the task identity, each refusing a different mistake:

| Predicate | What it refuses |
|---|---|
| \`claim_id = ?\` | a write authorised by a different acquisition of the same task |
| \`claimed_by = ?\` | a write from a worker that is not the recorded owner |
| \`claim_generation = ?\` | a write from an older acquisition after someone newer took over |
| \`status = ?\` | a move out of a state the task is no longer in |
| \`claim_expires_at > ?\` | a write from an acquisition whose window had elapsed as of the supplied timestamp |

There is no separate ownership check anywhere above this. \`cur.rowcount\` is how the predicate reports itself: one affected row means every ownership and state condition matched, zero means at least one did not and nothing in the row changed.

An affected row is not by itself a durable commitment. \`_commit_sync\` runs \`COMMIT\` before it returns an accepted result, and an exception anywhere on that path rolls the transaction back and propagates instead of reporting success — so a protected transition has happened only when the predicate matched **and** the surrounding transaction committed. Those are two separate facts, and conflating them is how a design ends up trusting a write that never landed.

When \`rowcount\` is zero, \`_diagnose\` runs **inside the same transaction** and names the reason against the state the write was actually refused against — \`claim_expired\`, \`claim_lost\`, \`illegal_transition\`, or \`no_such_task\`. A rejection is never reported as a success.

\`\`\`mermaid
sequenceDiagram
  autonumber
  participant W as Worker
  participant DB as scheduled_tasks (SQLite, WAL)
  W->>DB: claim_due(owner) — BEGIN IMMEDIATE
  Note over DB: SELECT due rows + UPDATE claim fields<br/>in one transaction
  DB-->>W: TaskClaim(claim_id, generation=N, expires_at)
  Note over W: handler runs, and renew_claim<br/>extends expiry with the<br/>generation unchanged
  W->>DB: commit_transition(claim) — BEGIN IMMEDIATE
  Note over DB: UPDATE … WHERE task_id AND claim_id<br/>AND claimed_by AND claim_generation<br/>AND status AND claim_expires_at > now
  alt rowcount = 1
    DB-->>W: accepted
  else rowcount = 0
    Note over DB: _diagnose, same transaction
    DB-->>W: refused — claim_expired / claim_lost /<br/>illegal_transition / no_such_task
  end
\`\`\`

Two details are easy to miss. First, **\`take_due()\` is not an authorisation path.** It returns due tasks to operators and dashboards and grants nothing: those rows carry no claim, and \`claim_due\` is the only supported way to obtain one.

\`TaskClaim\` is a frozen dataclass, not an unforgeable capability — any code in the process can construct one. That is acceptable because the object is not the authority. The authority is the ownership record persisted on the task row together with the conditional predicate that compares a presented claim against it, so a fabricated claim simply fails to match and is refused like any other stale one. This is cooperative coordination inside a trusted runtime. It is not a defence against malicious code that can write to the database directly.

Scoped to a single task with overlapping valid ownership windows, then: two callers of \`take_due()\` can see the same row, and exactly one caller of \`claim_due()\` ends up holding the live claim for it.

Second, **the generic \`LeaseManager\` is not the authority here.** A \`Worker\` accepts one optionally, to coordinate *other* named resources a handler might touch. It does not decide which worker gets which task and has no say in whether a commit is accepted. Its own module docstring draws the line: it "is **not** the authority for scheduled-task state: the scheduler database owns task ownership and fencing generations, in the same transaction as the writes they authorize." Putting the authority there would have reintroduced the original defect in a tidier package — two databases, two transactions, one gap.

## What the experiment shows

[Experiment 1](https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/experiments/01_expired_claims_and_stale_workers.py) runs the sequence on a temporary SQLite database with an injectable clock, so it is fast and never touches the system clock. Section A is the fencing argument end to end:

\`\`\`text
1. worker-A claims the task : generation=1
2. worker-A stalls; its claim expires (clock advanced 11s)
3. nobody has reclaimed yet : row_generation=1  (still A's)
4. worker-A tries to commit : accepted=False  reason=claim_expired
   task status unchanged    : pending
5. worker-B claims the task : generation=2  (newer than A's 1)
6. worker-A retries commit  : accepted=False  reason=claim_lost
7. worker-B commits         : accepted=True
\`\`\`

Step 4 is the one I care about. A's commit is refused **before any replacement exists** — the row still carries A's own generation, and the refusal comes from \`claim_expires_at > ?\` alone. A scheme that only compared generations would have accepted that write, because at that instant nothing had moved. Expiry has to be terminal on its own.

B then claims at generation 2, A's retry is refused for a different and now-accurate reason (\`claim_lost\`), and B's commit lands. The regression suite pins each of these separately rather than as one happy path:

\`\`\`text
tests/test_phase3_fencing.py
  test_S01_stale_completion_rejected_before_anyone_reclaims
  test_S02_stale_completion_rejected_after_B_reclaims
  test_S06_fence_match_does_not_authorize_illegal_transition
\`\`\`

The last one is worth reading: it checks that a *valid, live* claim still cannot move a task that is already terminal.

The most revealing result comes from Section C of the same experiment, because it shows the limitation rather than the feature:

\`\`\`text
external effects performed  : 2
    - worker-A POSTed to an external API
    - worker-B POSTed to an external API
task-state commits accepted : A=False  B=True
\`\`\`

The two "POSTed to an external API" lines are the experiment's own labels for a synthetic effect — a recorded marker, not a request to any live service. Two such effects occurred. One protected task-state transition was accepted. The fence did its job, and the second effect still happened.

## What fencing does not protect

This is the boundary of the guarantee, and a reader who takes the design without it will build something unsafe.

**The fence covers one row, in one SQLite database, in one transaction.** An HTTP POST, an email, a payment, a file write, a message to another system — none of them are inside that transaction, and none of them are rolled back when the commit is refused. One regression test makes this concrete with a handler that deliberately swallows \`CancelledError\`:

\`\`\`text
tests/test_phase3_fencing.py
  test_W04_noncooperative_work_still_has_its_write_rejected
\`\`\`

The handler keeps running to completion, and the database still refuses its write. Both halves of that sentence are the point.

**An expired worker is not prevented from executing code.** Nothing in this design can do that, and no amount of lease tuning changes it.

**The usual mitigations are general engineering techniques, not features of this project.** An idempotency key at the receiver, so a repeated effect collapses — though that holds only as far as the receiver's own deduplication contract goes, including how long it remembers a key and what it treats as the same request. A fencing token carried into the downstream service, which works only if that service checks it. Writing the effect and its record in one atomic persistence step, so there is no window between them. These are the right tools. **This platform implements none of them for arbitrary endpoints**, and the experiment's own output says so rather than hiding it.

**Expiry is compared against a sampled timestamp, not against the instant of commitment.** This narrows the guarantee, so it is worth tracing exactly. \`DurableScheduler.complete\` and \`fail\` call \`self.now()\` first and pass the result down as \`now_iso\`. \`commit_transition\` then acquires an in-process \`asyncio.Lock\`, hands off to a worker thread, opens the SQLite connection, sets \`busy_timeout=5000\`, and issues \`BEGIN IMMEDIATE\` — which may wait up to five seconds for the database write lock. Only then does the conditional \`UPDATE\` run, with \`COMMIT\` after it. The string compared against \`claim_expires_at\` was read before all of that waiting, so a claim that is live at sampling and expires during the wait can still commit.

What covers that window is the rest of the predicate rather than the clock. If another worker has reclaimed the task meanwhile, \`claim_id\` and \`claim_generation\` no longer match and the write is refused as \`claim_lost\`. The case the time comparison alone would miss is the one where nobody else has taken over — so there is no competing writer.

Two further clock caveats. Time comes from \`datetime.now(timezone.utc)\` through an injectable clock, so a backward wall-clock adjustment can make an elapsed claim compare as live; nothing in the implementation detects or compensates for that, and no monotonic source is consulted anywhere on this path. And generations are monotonic per task within one database file — restoring an older copy of that file is outside the model.

There is no distributed consensus here, no multi-node deployment story, and no claim of exactly-once execution or universal at-least-once delivery. What is claimed is narrower and checkable: **protected task-state commitment**.

## Where this generalises

The principle is not about SQLite. It is: *the authority check belongs in the same atomic operation as the write it authorises, at the resource being protected.*

That is why a conditional update is the natural shape. A compare-and-set — an update whose \`WHERE\` clause carries the ownership or version the caller believes it holds, applied as one operation the resource evaluates — puts the predicate and the mutation somewhere they cannot be separated. The resource is the only participant that can see the true current state at the instant of the write. It is also why re-checking "is the lock still mine?" immediately before a write is a smaller race rather than a fix.

A conditional write is not automatically a fencing mechanism, though. It is fencing only if its predicate encodes the ownership contract you actually care about: the acquisition's identity and its ordering, not merely "has this row changed since I read it." A compare-and-set on a content version will reject a concurrent edit while happily accepting a stale owner who read recently.

None of which means leases are broken. A lease is the right primitive for what it actually does: bounding authority in time so a dead holder cannot block the system forever, and giving a live holder a cheap way to signal it is still there. The failure is not in leases. It is in borrowing the word *lock* and inheriting an exclusion guarantee that was never granted.

## Exclusive execution versus exclusive commitment

**Exclusive execution** means preventing multiple workers from executing the same protected work concurrently.

**Exclusive commitment** means enforcing which ownership claim may commit a protected state transition.

A time-bounded lease alone does not establish either guarantee. In this implementation the scheduler enforces the second, through a conditional SQLite update that checks the claim identity, the owner, the generation, the expiry and the current task state.

A stale worker may continue executing. It may even perform an external side effect. What it cannot do, under the scheduler's stated transaction and clock assumptions, is use a superseded claim — or one already expired as of the timestamp its commit is evaluated against — to commit a protected task-state transition.

That is a narrower guarantee than exclusive execution, but it is one the implementation and the regression tests demonstrate.

The lesson is not to avoid leases. It is to enforce ownership at the resource where correctness matters.

---

The implementation is public and the experiment is runnable — [agent-operations-platform v0.1.0](https://github.com/malav-250/agent-operations-platform/tree/v0.1.0), MIT licensed, standard library only:

- The fencing path: [\`scheduler_store.py\`](https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/src/aiadp/storage/sqlite/scheduler_store.py#L308-L375) and [\`scheduler.py\`](https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/src/aiadp/infrastructure/scheduler.py)
- The worker: [\`worker.py\`](https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/src/aiadp/runtime/worker.py)
- The regression tests: [\`test_phase3_fencing.py\`](https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/tests/test_phase3_fencing.py)
- The experiment above: [Experiment 1](https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/experiments/01_expired_claims_and_stale_workers.py)
- What is deliberately *not* wired together: [\`docs/architecture.md\`](https://github.com/malav-250/agent-operations-platform/blob/v0.1.0/docs/architecture.md)

The project's own case study is [here](/projects/agent-operations-platform).`,
  },
];
