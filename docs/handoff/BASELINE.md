# Baseline and evidence ledger

Prepared 2026-09-07. Paths beginning `apps/` are relative to the workspace root; ordinary `app/` and `config/` paths are relative to `schedule_web`.

## Meaning of status

`Present` means source exists. `Historically accepted` means a dated reviewer accepted a bounded batch. `Live verified` means a named scenario ran against a stated runtime. `Partial` means required behavior or evidence remains. `Planned` means no implementation claim. These labels may coexist. Historical screenshots/reviews are not evidence for newly changed source.

| Flow | Current evidence | Remaining qualification |
| --- | --- | --- |
| Public home, search, teacher/room detail, group picker, schedule, guide, dialogs | Rails source present; August migration work | Full current parity and cross-page regression pass required before React removal. |
| Authentication resilience and password change | Historically accepted 2026-09-06 | Shared-session refresh races and future resilience hardening are separate tasks. |
| Teacher self-service | Historically accepted 2026-09-06 | Own profile/semesters/departments/load/schedule, not an arbitrary teacher cabinet or student cabinet. |
| Admin overview/audit | Historically accepted 2026-09-06 | Audit coverage/durability and observability deployment remain separate. |
| Schedule builder | First selection/recommendation/placement slice accepted 2026-09-06 | Full edit/move/swap/cancel/transfers/periods and all group/subgroup semantics incomplete. |
| Teacher constraints | Accepted with corrections 2026-09-07 | Repeat post-correction inherited-state behavior when validating the next related batch. |
| Teacher profile/departments | Accepted source review 2026-09-07 | Membership migration applied in running dev/test databases; post-correction profile/department mutation walkthrough still needs current evidence. |
| Workload workspace | Accepted after one correction cycle 2026-09-07; live create/assignment/cleanup and desktop/mobile checks recorded | Dedicated workflow exists. Full matrix/column behavior, source bounds, membership pagination and general parity require reconciliation. |
| Notice | Partial, unreviewed application source | Initial empty page only. Selected teacher API route is missing, report identity/shape handling and print rendering unfinished. |
| Generic resources/calendar/accounts | Planned Rails flows | Inventory existing React behavior and actual API contracts before implementing. |
| Grafana/Fluentd/Loki/Prometheus | Planned | No Compose observability stack at baseline. |
| Outbox | API migration/repo/relay exist | Redis PUBLISH is current transport; durable consumption and producer atomicity not proven. |
| Solr/graph/Protobuf/CQRS/HA | Planned experiments or architecture | No claim of production implementation. Existing Avro and PostgreSQL remain authoritative. |

## Source and runtime differ

The workspace has independent nested repositories. `schedule_web` began this handoff with an unborn `master` branch and no tracked source; the requested commit establishes local `main`. The parent repository and API/frontend repositories have separate dirty state. Do not reset, clean or stage them to make this repository look clean.

Docker was recovered during the previous work. Image rebuilds encountered Docker Hub metadata timeouts, so selected source files were copied into running containers and services restarted. This does not make the images reproducible from the current host tree. In particular, the final Notice operation edit was not copied during the earlier walkthrough, and Notice CSS/JS was not precompiled for the last observed page. Before validating new work, follow [OPERATIONS.md](OPERATIONS.md) and record exactly which source and assets were used.

Runtime inventory at preparation: Rails 3000, React/nginx 4173, API 2300, PostgreSQL service **`db`** on 5432 (container name `postgres`), Redis 6379, MinIO 9000/9001, Excel and media workers. Compose service names and container names are not interchangeable. PostgreSQL image is `pgrouting/pgrouting:15-3.5-develop`; this mutable tag is an existing reproducibility concern, not a recommendation for new deployments. Preserve its existing extensions and data. No replica/failover topology exists in current Compose.

## Concrete known gaps to carry forward

1. `app/lib/gateways/admin/notice_gateway.rb#teacher` requests `GET /admin/teachers/:id`. Current API teachers routes have index/create/update/destroy, **no show**. Implement a verified explicit API read or another proven authoritative lookup. Do not scan only the first 100 teachers or treat a route 404 as a missing person.
2. `Operations::Admin::LoadNoticeWorkspace` retains a requested positive teacher ID when lookup fails: assigning only when the resolved ID is positive leaves the original value intact. Resolve to an explicit positive authorized ID or nil before requesting the report. Presenter must handle failed identity independently without nil dereferences.
3. Notice response normalization does not fully validate top-level JSON, nested metadata or identity/context. `JSON.parse("null")` can lead to a method error. Missing teacher/report metadata can become misleading output. Validate reported teacher, semester and period against the resolved request.
4. Notice print behavior has not been verified. The mobile table layout and globally imported print selectors can conflict with print output and other pages. Scope print rules to the Notice page and explicitly restore table semantics in print CSS.
5. `Admin::BaseController#admin_nav_active?` recognizes only overview, schedule and teachers. Workload and Notice links have no active-state match. Preserve a single clear active item when adding these flows.
6. Workload teacher membership lookup is bounded to a page of 100 without a complete pagination strategy. Workload view pagination slices an already loaded dataset; it does not itself bound upstream/database memory. Current activity controls filter rows; do not call them full column/matrix parity without checking React behavior. Failure-as-empty cases need scrutiny.
7. `Gateways::JsonApi` resolves singular included relationships and skips to-many references. It is not a complete validator; recursive relationship handling needs cycle/depth consideration for untrusted responses.
8. `Resilience::Breaker` uses separate Redis commands and cooldown expiry rather than a coordinated half-open probe. Late success can race with failures; simultaneous callers after expiry can stampede. Settings coerce numbers but do not enforce positive/range relationships. These are P01 work, not already solved.
9. `Current.refresh_result` is request-local. Do not assume it serializes refresh across tabs, requests, workers or instances.
10. The initial commit's CI invoked Brakeman and RuboCop without bundling them. B00 added both as development-only dependencies, locked them, kept them out of the production image, aligned RuboCop with the project's compact-array style, and passed the host scanners/lint. A reproducible Docker build remains unverified because Docker Hub base-image metadata timed out before dependency installation.
11. Active CSP is in `config/initializers/security_headers.rb`. Review current nonce generation when hardening security; do not assume the commented scaffold is authoritative.
12. Historical public teacher lookup scans at most five pages of 100. It can fail to find later records; an existing comment describing a five-teacher roster is historical, not a current dataset invariant.
13. Independent source audit found schedule swap target scope, all-members batch deletion scope and submitted teacher-membership checks incomplete. B02a is a backend prerequisite, including for already reachable placement behavior. These are source findings pending controlled runtime reproduction; the baseline is not certified secure.
14. Account/scopes create/update lack a single transaction, and PATCH does not revalidate all effective role/scope/teacher invariants. B06a must precede account UI exposure.
15. Catalog deletes can cascade through organizational/load/schedule data. B04 requires per-resource deletion policy and restrictive API/database behavior before enabling unsafe delete actions.
16. Period deletion authorizes using the period ID as a group-semester ID. B05 must correct parent-owner resolution. Calendar forms also require per-action permissions, including an explicit reservation-update policy decision.
17. Live `Rails.application.config.session_store.name` returned `ActionDispatch::Session::CookieStore`. TokenStore stores access/refresh payloads in that encrypted cookie session. Historical “server-side token storage” claims are inaccurate. P01 includes an explicit opaque-session migration; request-local refresh coalescing does not solve cross-request races today.

## Previously used disposable verification data

The accepted workload walkthrough used faculty 4 / semester 11 / department 2 / group-semester 858 to create and then delete a temporary load. A created requirement 3506 and teacher/room assignments were removed; the selected group returned to an empty load. These IDs are evidence, not permanent fixtures or instructions to overwrite existing records. Re-read current state and allocate new disposable data for future mutations. Do not assume that a group still empty today belongs to the agent.

Read-only workload evidence used faculty 1 / semester 1 / department 57: 132 rows, 30-row display pages, and 12 rows matching a discipline search. This verifies that scenario, not all pagination/data-shape combinations.

Temporary runtime credential helper files were removed after the previous walkthrough. Do not restore them into source control. Browser state and `.playwright-cli` traces may contain identities or tokens; keep them outside the commit.

## Evidence provenance

Historical review reports are copied verbatim into `evidence/reviews/` with their dates and scoped verdicts. Their internal root-relative links may refer to the original workspace and are historical references. The source documents remain in root `docs/agent-reviews/`. The former root migration plan contains time-dependent statements such as “no admin routes”; use this baseline plus current code for present status.

The design concept under `evidence/design/` is a reference image, not a rendered screenshot. The exact current visual implementation is the committed ERB/CSS/Stimulus source plus any explicitly identified rendered evidence. Future screenshots must state route, viewport, role, source revision and runtime/image identity. Never manufacture a successful screenshot for an unavailable page.

Root source references worth retaining in the same workspace:

- `docs/superpowers/plans/2026-09-06-rails-migration-and-architecture.md`
- `docs/architecture/2026-09-06-runtime-and-platform-roadmap.md`
- `docs/superpowers/specs/2026-08-08-schedule-home-redesign-design.md`
- `docs/superpowers/specs/2026-08-13-schedule-web-foundation-design.md`
- `docs/superpowers/specs/2026-07-31-date-resolved-schedule-design.md`

Use the committed handoff for current decisions; open those documents for detailed historical rationale. Source-derived route/field tables in the task cards are a snapshot, and must be checked again before implementation.
