# Platform implementation and experiment cards

These are **planned** changes, except where existing source is explicitly named. Do not install all components at once. Each card has a measurable outcome, isolated verification and rollback. Local rehearsal is authorized; production cutover waits for concrete environment/recovery/ownership decisions and a reviewable deployment package.

Default order: P01 resilience (can accompany application work), P02 observability, P03 durable Outbox, P04 bounded workers/batches, P05–P07 experiments, P08 CQRS/consistency, P09 database HA rehearsal and later deployment. Independent experiments may proceed when their shared prerequisites are accepted. Keep the existing Excel worker and Avro consumers functioning.

## P01 — Harden the existing circuit breaker and request runtime

**Read:** `app/lib/resilience/{call,breaker,retry_policy,stale_cache}.rb`, `gateways/http_client.rb`, `lib/schedule_web/`, settings/logging/rack-attack initializers, health controller, session refresh/token store, Falcon configuration. Inspect actual locked async versions before using APIs. A breaker already exists; this is a correctness and observability improvement, not a second competing implementation.

### Behavior to implement

Use a small explicit state machine per upstream operation group:

| State | Admission | Transition |
| --- | --- | --- |
| Closed | Permit within capacity; count configured failures | Open after threshold in a defined window |
| Open | Skip upstream immediately | After cooldown, atomically permit a bounded probe |
| Half-open | One or a small configured number of probes; other callers fail/degrade immediately | Probe success closes; failure reopens for cooldown |

Document whether the failure counter is consecutive failures or a sliding time window; current Redis INCR/EXPIRE behavior must not be described as a stronger statistical circuit. Use atomic Redis operations/Lua or an equivalent versioned lease so late success from an old generation cannot close a newer open circuit. A probe lease must expire if its process dies. Avoid a global lock around network I/O. Use bounded jitter so recovery does not synchronize every worker.

1. Characterize current admission, threshold, cooldown, retry and cache behavior using controlled local failures. Record elapsed times and outbound call counts, not just HTTP status.
2. Define error classification: transport/timeouts/5xx and invalid upstream contracts may count; ordinary validation/forbidden/not-found responses should not trip an availability circuit automatically. Keep upstream rate limits separate and respect their documented semantics.
3. Enforce connect/read/total deadlines. A total deadline includes retry sleeps and attempts; avoid multiplying retry budgets across layers. Authentication and all mutations stay single-attempt absent a proven idempotency contract. Circuit-open responses must return promptly.
4. Preserve public fresh/stale/failure outcomes. Stale reads show age and a Russian degraded banner; private writes never use stale success. Private read caching, if ever added, needs account/scope/context keys, invalidation and a reviewed security design.
5. Define Redis-outage behavior separately: availability circuits may fail open with bounded local limits, but missing server-side credentials must not grant access. Cache/rate-limit/refresh storage failures need explicit policies and visible metrics. No rescue path may fabricate an authenticated account.
6. Add settings bounds: positive timeouts/counts/pool sizes, valid TTL relationships, finite numeric values and safe maximums. Preserve boot-time validation and avoid leaking connection URLs in errors.
7. Audit readiness versus liveness. `/up` answers process life. `/readyz` reports relevant dependencies and breaker states; define which failures remove an instance from service. A public optional dependency outage should not automatically force restart loops for the whole app.
8. First replace the current encrypted-cookie token payload with an opaque session identifier and async-compatible server-side credential storage. Define TTL, fixation protection/session rotation, logout/revocation, cookie flags, Redis-outage failure, old-cookie migration and bounded storage. Do not select a blocking Redis session adapter without compatibility evidence. Then audit refresh concurrency across requests/processes: use a bounded server-side lease/version check if rotating refresh tokens require serialization. Never hold it indefinitely, and never clear newer credentials because an older request failed. Verify concurrent tabs and process death. CookieStore is the live baseline, not an already implemented server-side token store.
9. Review active CSP nonce behavior, session no-store headers and safe logging without weakening current protections.

**Accept:** forced outage opens the circuit; subsequent requests skip upstream within the fast-failure budget; cooldown admits bounded probes; concurrent callers and late responses preserve correct state; Redis down does not bypass auth; stale public banner has age; unauthorized/private content never crosses accounts; writes are not replayed. Confirm all declared breaker keys appear before first use. **Rollback:** compatible state-key version or cleanup of only new namespaced keys; previous client/config restored. Never FLUSHALL a shared Redis.

## P02 — JSON logging, metrics, audit and Grafana

**Chosen local direction:** stdout JSON -> Fluentd -> Loki -> Grafana; Prometheus -> Grafana for metrics. Fluentd is preferred for this Compose environment. Logplex remains an alternative only if the eventual hosting platform calls for it. Grafana's documented Fluentd output uses `fluent-plugin-grafana-loki`; build/pin a compatible collector image instead of deploying a mutable example tag. [Official integration](https://grafana.com/docs/loki/latest/send-data/fluentd/).

**Read:** Rails logging initializer/subscribers, API `lib/api_geteway/observability/`, audit listeners/repos/actions, root Compose, current service log output. Inspect one request's actual records, including framework logs, before designing a formatter.

### P02a — Event schema and safe collection

1. Define schema version, UTC timestamp, service, environment, severity, event, request/trace ID, route template, method, status, duration, safe error code and optional job/event IDs. Units must be explicit, for example `duration_ms`.
2. Configure the whole stdout formatter so one line is one JSON object. A JSON message wrapped in Rails tags/plain prefixes is not valid JSON lines. Account for boot logs and multiline errors without embedding secrets.
3. Generate/validate a bounded request ID at ingress and propagate it through Rails/API/worker events. An untrusted arbitrarily long header cannot become a log label or injected line. Do not confuse a request ID with a full distributed tracing system; add OpenTelemetry only through a separately verified integration if needed.
4. Redact recursively at source: password/digest, Authorization, cookies, access/refresh tokens, signed URLs, connection strings, raw query/body data and arbitrary exception messages. Log safe allowlisted fields, not “everything except a few keys.” Do not use names/emails or entity IDs as high-cardinality metric labels.
5. Collector buffers/retry/storage must be bounded with documented overflow behavior and dropped-record counts. Application requests must not synchronously wait for Loki. A Docker logging driver can block container startup or writes if misconfigured; verify the selected asynchronous/buffered configuration under collector outage. Do not grant the collector Docker control-socket access.

### P02b — Local stack and dashboards

**Current implementation:** Rails exposes `GET /metrics` in Prometheus text format. It records request counters, duration sums and breaker gauges by bounded controller/action/status labels; the collector intentionally excludes request IDs and query strings. Counters are process-local under Falcon, so a Prometheus scrape is a local signal rather than a durable cross-worker aggregate. Versioned Prometheus/Grafana datasource and dashboard provisioning now lives under `deploy/observability/`; Fluentd and Loki collector configuration, including a bounded 128 MiB file buffer and seven-day local retention profile, is also present there. The Compose overlay, pinned-image compatibility, retention rehearsal and collector outage behavior remain unaccepted until exercised.

Use a separate root Compose overlay with verified compatible pinned images/digests, named isolated storage, retention and health checks. Keep collector/Loki/Prometheus on internal networks. Bind Grafana to loopback on a free port such as 3001 because Rails owns 3000. Supply secrets through the local configuration mechanism, never a default committed admin password. Inspect compatibility/documentation at implementation time; this card intentionally does not invent current image versions.

Provision data sources and dashboards as source files. Minimum dashboards: request rate/errors/latency percentiles by bounded route; upstream latency/errors/circuit state; process/resource saturation; Outbox oldest age/retries/dead letters; worker throughput/failures; DB connections/locks/replication lag when available; collector buffer/drops and disk space. Bound label cardinality; request IDs belong in searchable log fields, not time-series labels.

Alert candidates: sustained error rate, latency threshold, prolonged open circuit, old unpublished Outbox events, repeated worker failures, buffer/disk near exhaustion, replication lag/leader instability. Thresholds require observed baseline and ownership. Rehearse alert rule firing locally; external delivery needs an actual configured destination and authorization, not a fabricated “notification sent” claim.

### P02c — Durable audit

Operational logs and business audit records serve different purposes. Inspect existing `audit_logs` writes and event listeners: committed sensitive mutations need a durable audit record coupled to the same transaction or a transactionally inserted audit event. A best-effort logger does not satisfy that requirement. Capture actor identity/scope, command, affected entity, safe before/after summary, outcome and correlation. Avoid password values even in audit snapshots.

Authorize audit reads and exports, restrict mutation/deletion of audit records, define retention and backup/restore. Append-only application behavior is not a tamper-proof guarantee against database administrators; state the protection actually implemented. Failed command attempts may need separate safe audit events without claiming the business transaction committed.

**Accept:** one request traced across actual service logs, valid JSON parsing, explicit secret-redaction rejection cases, metrics/dashboard populated by real traffic, collector outage/recovery with known loss/buffering behavior, retention rehearsal, safe audit committed/rollback behavior and an alert rule firing. Mark external delivery unverified until exercised. **Rollback:** disable overlay/routing, restore service stdout behavior, preserve audit data and buffers; never delete current app volumes.

## P03 — Make the existing Outbox durable end to end

**Current progress (2026-09-12):** The API relay now claims bounded batches with an expiring lease (`locked_at`/`locked_by`) inside a short transaction, appends each event to the configured Redis Stream and publishes through the existing Pub/Sub path, then acknowledges or retries only when the lease owner matches. A claim-path index covers `status`, `available_at` and `locked_at`; the relay is included in the development Compose stack with database/Redis startup ordering and a process health check. Development Redis now uses AOF with `appendfsync everysec`, and the relay applies a configurable approximate Stream cap (`OUTBOX_STREAM_MAXLEN`, default 100,000). The API also has a durable consumer-deduplication relation, bounded `StreamConsumer#process` and `#process_pending` adapters, and an explicit `bin/outbox_requeue_failed --confirm EVENT_ID ...` command that requeues only named terminal rows. Domain-specific consumer groups, poison-event handling, replay audit policy and measured crash-window rehearsal remain open work.
**Read:** API migration `20260614000001_create_event_outbox.rb`, `slices/admin/relations/event_outbox.rb`, `repos/event_outbox_repo.rb`, every producer, `lib/api_geteway/outbox/relay.rb`, `bin/outbox_relay`, event/Avro schemas and consumers. Current relay uses Redis `PUBLISH`; subscriber absence loses delivery. Preserve compatibility while adding durable processing. [Redis Pub/Sub delivery semantics](https://redis.io/docs/latest/develop/pubsub/).

### P03a — Transaction and event contract

Inventory producers and prove that business mutation plus Outbox insert use **the same database transaction/connection**. A callback after commit can fail before inserting an event. An independently committed Outbox row can announce a business write that rolled back. Use stable event ID, event type/schema version, aggregate ID/version, occurred_at and minimal safe payload. Define whether the consumer needs a snapshot or can reload current state; the latter can skip intermediate state and is unsuitable for some audit semantics.

Use an explicit state model (pending/leased/published or equivalent), attempts, available_at, lease owner/token/until and safe last error. Names/schema must follow the existing repository after inspection, not this prose literally. Index the claim path based on EXPLAIN and representative data; cap payload size and retention.

### P03b — Durable transport and relay

Choose a supported durable transport with acknowledgement/replay. Redis Streams is a candidate because Redis is already present, but Redis persistence/replication/trim policy must meet the required durability; do not equate an XADD response with disk-safe delivery without configuring and measuring it. Another broker is acceptable only with a written operational reason. Preserve Pub/Sub for noncritical live UI signals if needed, but do not let it be the sole critical path.

Claim a bounded batch in a short DB transaction, using row locks/`SKIP LOCKED` or another reviewed lease scheme. Commit the claim before network publish. Publish each stable event ID; acknowledge the Outbox row only after transport acceptance, conditional on the same lease token. If the worker dies, lease expiry permits retry. Keep database transactions short and do not hold row locks while waiting on a broker.

Crash windows to reason about:

| Crash point | Required recovery |
| --- | --- |
| Before business transaction commit | Neither business change nor event exists |
| After commit, before claim | Pending event remains discoverable |
| After claim, before publish | Lease expires and work is reclaimed |
| After publish, before Outbox acknowledgement | Duplicate delivery possible; same event ID is deduplicated |
| After consumer side effect, before broker ack | Consumer transaction/dedup record prevents repeated effect |
| Old lease holder finishes after a new claim | Conditional acknowledgement cannot steal/overwrite current ownership |

### P03c — Consumer semantics

Store a unique processed-event ID with the consumer's database side effect in one transaction. External side effects require their own idempotency/compensation contract; a local dedup row alone cannot make them exactly once. Respect per-aggregate versions/order where needed. `SKIP LOCKED` and parallel workers do not guarantee order. Ignore superseded projection updates deliberately or serialize the aggregate; record the choice.

Use exponential backoff with jitter, maximum attempts, dead-letter visibility and a controlled replay command. A poison event must not block the whole queue. Replays retain identity and audit operator intent. Support deletes/tombstones and schema evolution. Do not purge old pending events merely because retention elapsed.

**Accept:** all crash windows, duplicate delivery, concurrent claims, lease expiry, out-of-order aggregate updates, broker outage, poison event/replay, backlog recovery and unchanged existing consumers. Record counts and oldest age before/after. **Rollback:** stop new relay/consumers, preserve pending rows, restore compatible publication without duplicating destructive effects; never drop the Outbox to reset it.

## P04 — Bounded batches and CPU workers

Batch processing amortizes fixed SQL/network cost by handling several records together. Use it here for Outbox claims, search indexing, recommendation candidate recomputation, read-projection refresh and audit retention/export. It is not permission to load an entire semester into memory or wrap hours of work in one transaction.

1. Choose one concrete job with input IDs, output, idempotency key, owner, deadline and cancellation semantics. Persist its state before starting execution. The media sanitization relay now uses a bounded batch and transactional `FOR UPDATE SKIP LOCKED` claim for each file; use it as the baseline for measurement. Start with an ordinary bounded worker; introduce Ractors only for a measured Ruby CPU bottleneck.
2. Read pages by stable keyset cursor or claimed IDs. Define how concurrent inserts/updates affect the snapshot; OFFSET can skip/duplicate moving rows. Do not count display pagination as processing pagination.
3. Use configurable batch size/concurrency, finite queue length and backpressure. A full queue rejects/defer work visibly rather than allocating memory forever. Keep DB connections out of Ractor inputs and request handlers out of long CPU loops.
4. For Ractors, isolate a pure transformation over shareable/plain data; initialize compatible dependencies deliberately, bound workers, join results and handle worker death. Benchmark serialization/copying overhead and peak memory. Use process workers if library isolation fails.
5. Checkpoint only completed work; store per-item success/failure when partial completion is allowed. Cancellation stops claiming new work, finishes/rolls back the current unit predictably, and records resumable progress.
6. Separate processing outcome from progress display. Progress totals may change with source data; do not display fake 100% before durable completion.

**Accept:** restart midway and resume, duplicate request, one malformed record, cancellation, worker crash, bounded memory/DB lock duration, throughput and p95/p99 user-request impact. Compare at least two batch sizes and a serial baseline on the same data; do not optimize from intuition alone. **Rollback:** stop new job admission, drain/checkpoint active work, restore old consumer, keep job records for diagnosis. Excel worker remains unchanged.

## P05 — Solr evaluation

**Prerequisites:** query set and a relational baseline; P03/P04 before a production incremental index. Keep PostgreSQL authoritative. Solr offers analyzers/search/facets and needs an explicit reindex strategy when index-affecting schema changes occur. [Reference guide](https://solr.apache.org/guide/solr/latest/), [reindexing](https://solr.apache.org/guide/solr/latest/indexing-guide/reindexing.html).

**Current progress (2026-09-12):** Root Compose commit `d9c37a7` adds an isolated `search-experiment` profile (`solr:9-slim`, collection `schedule_experiment`, persistent `solr-data` volume and health check). The fixed UTF-8 Russian query set is `docs/handoff/SOLR_EVALUATION_QUERIES.yml`; the benchmark defaults to its `name_txt` field. [`docs/SOLR_EVALUATION_REPORT.md`](../../../../docs/SOLR_EVALUATION_REPORT.md) records the local results and defer decision. Start Solr only for the evaluation; PostgreSQL remains the authoritative search path until the quality/latency report supports adoption.

Run an isolated Solr instance and anonymized teacher/discipline/room data. Define a fixed query set with Russian morphology, punctuation, abbreviations, transliteration if required, duplicate names, building/room numbers, typo cases and empty results. Compare existing SQL full-text/trigram options before adopting another service. Choose a measurable relevance rubric (for example judged top-5 usefulness and known-item rank), p95 latency, index freshness, memory/disk footprint and operational effort.

Specify stable document IDs, field types, analyzers, facet fields and authorization filters. Do not let the browser select an arbitrary collection/query parser or bypass API visibility. Search result IDs must be revalidated where current state/permissions matter. Support deletes, version ordering and a complete rebuild into a new index followed by controlled switch. The production write path must not wait for Solr availability. Define fallback to current search when Solr fails and avoid indexing credentials/audit payloads by default.

**Accept:** reproducible dataset/query report, quality/cost comparison, delete/update/out-of-order behavior, reindex and outage fallback, explicit adopt/defer decision. Installing a container is not acceptance. **Rollback:** disable experimental route/consumer and remove only its isolated resources after preserving results; live relational data unchanged.

## P06 — Graph recommendations and SPARQL clarification

SPARQL queries RDF graphs; it is not a graph database built into PostgreSQL. Apache AGE provides a PostgreSQL property-graph extension using Cypher. If RDF/SPARQL interoperability is a hard requirement, evaluate an RDF store or relational mapping separately. [W3C SPARQL](https://www.w3.org/TR/sparql11-query/), [Apache AGE](https://age.apache.org/overview/).

The initial project experiment is explainable candidate discovery: teacher -> qualification -> discipline; group -> workload; room -> equipment; entity -> availability. The PostgreSQL-only baseline query is `docs/handoff/GRAPH_RECOMMENDATION_PROTOTYPE.sql`; it ranks observed subject-to-teacher/room relationships without introducing a new database. [`docs/GRAPH_RECOMMENDATION_EVALUATION.md`](../../../../docs/GRAPH_RECOMMENDATION_EVALUATION.md) records the validated baseline and defer decision. Use the same anonymized inputs and constraints for relational SQL and a graph prototype. Keep hard scheduling constraints, scope authorization and final placement validation in the API. A graph traversal can suggest a teacher/room; it is not a timetable optimizer or a reservation lock.

1. State a concrete query relational code finds difficult and the output explanation a user needs. Define node/edge identities and update/delete behavior before choosing a graph engine.
2. Verify AGE compatibility with **the current PostgreSQL 15/PostGIS/pgRouting image and native dependencies** in an isolated build/volume. Never install an unreviewed extension into the live database or replace its image to make an example work.
3. Build the relational baseline and graph equivalent, including a candidate's reason, forbidden/outdated entities and no-candidate state. Compare query runtime, data synchronization/rebuild cost and explanation quality.
4. Keep graph data a rebuildable projection, fed by durable events if adopted. Handle stale/deleted relationships and version ordering. A candidate may be stale by placement time; the API rejects it safely.

**Accept:** identical inputs/rules, explained outputs, feasibility revalidation, measured tradeoffs and explicit adopt/defer decision. If SPARQL is still requested, ask whether RDF interoperability or merely graph-shaped recommendations is the actual need. **Rollback:** disable the isolated projection/extension environment; do not migrate authoritative scheduling data into it.

## P07 — Protobuf comparison with existing Avro

The isolated candidate and current defer decision are recorded in [`docs/PROTOBUF_EVALUATION_REPORT.md`](../../../../docs/PROTOBUF_EVALUATION_REPORT.md). Avro remains the active event format until a pinned compiler/runtime matrix and compatibility benchmark are available.

**Read:** root `schemas/avro`, API Avro producer/consumer code, worker languages/runtime versions. Do not replace browser JSON or existing events without a compatibility migration. Protobuf is serialization, not transport, authorization, encryption or durable delivery. Reserve removed field numbers/names and model presence deliberately. [Language guide](https://protobuf.dev/programming-guides/proto3/), [compatibility practices](https://protobuf.dev/best-practices/dos-donts/).

Use one isolated versioned schedule-change envelope. Illustrative syntax only:

```proto
syntax = "proto3";
package milk.schedule.v1;

message ScheduleChanged {
  string event_id = 1;
  string aggregate_id = 2;
  uint64 aggregate_version = 3;
  optional string reason = 4;
  reserved 5;
  reserved "legacy_payload";
}
```

Do not treat these fields as the final production schema. Specify timestamp/date/timezone representation, enum unknown values, numeric bounds, absence versus empty/default, repeated-field limits and unknown-field preservation. Never reuse a tag with different meaning. Pin compiler/generated-code/runtime versions compatible with Ruby and Python, and record generation commands/licensing.

Compare equivalent Avro and Protobuf payloads for encoded size, encode/decode time, memory, schema evolution and developer/operations cost. The initial compatibility candidate is `schemas/protobuf/schedule_change.proto`, mirroring the existing schedule-change envelope with stable numeric IDs and an explicit change enum. Manually exercise old writer/new reader and new writer/old reader, missing/unknown fields, corrupt/oversized input and non-ASCII strings. Keep stable event IDs independent of serialization. If adopting, add a format/version envelope and dual-reader rollout before changing producers; retain a rollback route for queued old events.

**Accept:** reproducible comparison and compatibility table with adopt/defer decision, not “smaller once.” **Rollback:** remove the isolated experiment or disable the new writer while old readers remain compatible; preserve existing schemas/consumers.

## P08 — CQRS, read routing and read-your-writes

The current single-primary decision and required consistency/failover gates are recorded in [`docs/CQRS_READ_ROUTING_DECISION.md`](../../../../docs/CQRS_READ_ROUTING_DECISION.md). No replica or shard is enabled in the local stack.

CQRS separates commands that change state from queries that read it; it can start on one database. Replicas copy the same data. Shards partition different data. Do not create read/write “shards” to implement CQRS. Start with explicit API command/query responsibilities and only add projections when a measured read need justifies them. [CQRS guidance](https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs).

1. Inventory queries and classify consistency: authorization/account/session and constraint checks use primary; eligible reporting/search queries may tolerate replica/projection lag. Select by semantics, not GET versus POST alone (recommendation POST can be a read; a GET may be authorization critical).
2. Keep all transactions and mutation-dependent reads on the writable primary. Configure separate API connection pools and a central explicit routing policy. Rails continues calling the API and never chooses a database host itself.
3. After a successful write, record a trusted server-side consistency marker tied to the account/session and relevant context. Baseline: pin affected reads to primary for a bounded period, with an explicit limitation that TTL is not proof of replica catch-up. Stronger design: a WAL replay marker/LSN gate, with timeline/promotion handling and a bounded wait/fallback to primary. Do not accept a browser-supplied arbitrary LSN as authority.
4. Invalidate/bypass stale Rails/API/search/projection caches for relevant reads. A primary DB query behind a stale cache still violates read-your-writes. Distinguish projection lag from replica lag.
5. Health/lag-aware routing falls back to primary only within its capacity; add admission limits. Never send a write to a read-only replica and then automatically replay it on an uncertain outcome.

**Accept:** write then immediate read in same session, another session's documented behavior, delayed replica, stale cache/projection, authorization change, replica loss and promotion marker reset. Record actual consistency guarantee and limits. **Rollback:** route all operations to primary, clear only new consistency markers safely, retain compatible pools/schema. Defer true sharding until scale measurements and cross-shard transaction/partition design justify it.

## P09 — PostgreSQL availability and recovery rehearsal

**Required decisions before production:** topology/failure domains, named operational owner, backup location/encryption/restore access, acceptable data loss (RPO), recovery time (RTO), synchronous/asynchronous tradeoff, maintenance window and monitoring/alert ownership. Prepare an isolated local rehearsal while these remain open. Containers on one laptop demonstrate behavior, not host-level availability.

PostgreSQL streaming replication is asynchronous by default; synchronous commit settings trade latency/availability for stronger replication acknowledgement. A standby's receipt, durable flush and replay visibility are different states. [PostgreSQL 15 standby/replication](https://www.postgresql.org/docs/15/warm-standby.html).

Use a supported HA manager with leader election and fencing (evaluate Patroni or a managed equivalent against actual deployment), a quorum store in independent failure domains, and stable writer/reader routing. Do not write a custom “promote if ping fails” script. A network partition can leave two writable primaries without fencing. Verify the chosen tool/version's official documentation before configuring it.

1. Back up a disposable representative database with required extensions; restore into a new isolated volume and verify schema/row counts/application queries. A backup file existing is not restore evidence.
2. Build a separate Compose project/overlay with unique ports/networks/volumes and explicit replica bootstrap paths. Never reuse current `postgres-data`, `minio-data` or Redis bind storage. Check resolved paths and volume names before initialization.
3. Configure least-privilege replication credentials, WAL retention/slots and bounded disk monitoring. A disconnected replica can retain WAL until disk exhaustion; document slot recovery and rebootstrap.
4. Add health-aware routing, pool recycling after promotion and former-primary rejoin via the supported manager. Only one leader may accept writes. Configure quorum/fencing and recovery behavior before a failure rehearsal.
5. Exercise replica loss, primary loss, quorum loss, network partition, lagging replica promotion policy, old-primary return and restore from backup. Record acknowledged writes and what survived, measured RPO/RTO and any unavailability.
6. Verify P08 consistency markers/caches survive or reset correctly across timeline changes. Do not compare replay markers across unrelated timelines blindly.
7. Prepare a production migration/runbook only after the local rehearsal is accepted: prerequisites, inventory, backups, verification, routing cutover, rollback criteria, operator commands and recovery ownership. Ask for unresolved deployment decisions using this concrete package.

**Accept locally:** repeatable restore and failure matrix, one-writer enforcement, read-only replica, bounded WAL storage, measured results and clean rejoin. **Accept production only after:** approved actual topology/objectives, tested backups, deployed monitoring, executed cutover and verification evidence. **Rollback:** stop admission as needed, restore known writer routing only after fencing other writers, preserve WAL/backups; never promote a stale node casually or reset current volumes.
