# Continuation progress

Handoff date: 2026-09-07. This capture does not finish AdminNotice. Use `git log` for the containing initial commit ID rather than a self-referential hash requiring repeated amendments.

## Starting point

Next: **B00**, then **B01a**. Writing a task card does not implement that task. Current session-store verification corrected historical claims: live CookieStore, not server-side token storage.

| Task | Status | Dependency/evidence |
| --- | --- | --- |
| Handoff and baseline capture | Prepared; final checks in HANDOFF_REVIEW.md | Guide, cards, prompts, evidence |
| B00 baseline/tooling/runtime | Partially accepted: tooling complete; image reconciliation blocked externally | Host checks green; Docker Hub metadata timeout leaves committed image unbuilt |
| B01 Notice | Partial source; not accepted | Exact teacher route, identity, report/print checks |
| B02 schedule | Core create/edit/conflict/delete flow verified; broader parity remains | Transfers, swaps, multi-group and special-period scenarios |
| B03 teacher/workload | Targeted search and workspace frame deployed; reconciliation pending | Copied reviews and baseline |
| B04 resources | Planned | Cascading-delete prerequisite |
| B05 calendar | Planned | Period-parent scope, per-action permissions |
| B06 accounts | Planned | Transactions/effective-state validation |
| B07 React retirement | Blocked on required parity | Do not delete React |
| P01 resilience/session | Existing primitives; hardening planned | Server-side storage still needed |
| P02 observability | Local overlay running with healthy Prometheus, Loki, Fluentd and Grafana; dashboards provisioned; super-admin sidebar links open each service in a new tab | Multi-worker traffic and alert-firing rehearsal; production retention/destination decisions |
| P03 Outbox | Transactional lease claims, indexed reclaim path, Compose relay, dual Redis Stream/PubSub publication and development Redis AOF verified | Stream consumer groups, replay/idempotency and crash-window rehearsal |
| P04 workers/batches | Media sanitizer relay uses bounded batches, stale-claim recovery and capped concurrency; dispatcher has bounded queue/thread limits | Restart/cancellation/worker-crash rehearsal and comparative throughput evidence; preserve Excel |
| P05/P06/P07 experiments | P05 isolated Solr profile and initial fixture benchmark recorded; no production routing | Larger anonymized dataset, PostgreSQL comparison and adopt/defer evidence |
| P08 CQRS | Planned | API-only DB access, consistency contract |
| P09 HA | Planned isolated rehearsal | Production topology/RPO/RTO/owner unresolved |

## Decisions to ask at the relevant task

Do not ask everything at startup. Prepare concrete options and continue independent work.

- Accounts: self-disable/demotion and last-active-super-admin protection.
- Calendar: intended reservation-update roles, resolving current route/policy mismatch.
- Notice: assigned-but-unscheduled workload should retain configured-empty meaning; clarify only if business expectations conflict with assignment-based discovery.
- Graph: RDF/SPARQL interoperability requirement versus graph-shaped recommendation exploration.
- Production: failure domains, RPO/RTO, backup/restore owner, retention/audit access, alerts, TLS/network exposure and operating cost.

## Append after every bounded batch

```text
Date/task/implementer/reviewer:
Status: source-written | verified | accepted | partial | blocked | deferred
Files and revision:
Result/checks/evidence path:
Correction cycle: 0 / 1 / 2 / 3
Open findings and blocked dependents:
Cleanup/rollback:
Next task:
```

Do not erase unresolved findings to make the ledger green.

## 2026-09-08 — B00 tooling reconciliation

Status: **accepted for the tooling sub-batch; runtime-image reconciliation remains unverified**.

- DeepSeek implementer added Brakeman and `rubocop-rails-omakase` to the development group. Its first edit included an unauthorized explanatory comment/blank line and was rejected; correction cycle 1 reduced the change to the exact two requested lines.
- Bundler resolved Brakeman 8.0.6 and `rubocop-rails-omakase` 1.1.0 without unrelated dependency upgrades. Docker now sets `BUNDLE_WITHOUT=development` before installation so production images omit development tooling.
- DeepSeek configured the existing compact-array convention as an enforced RuboCop rule. The orchestrator applied safe RuboCop layout corrections, inspected every hunk, and confirmed no expression/control-flow change.
- Independent review verdict: ACCEPTED. No blocking findings; lockfile additions were complete across existing platforms, Docker grouping was correct, and code changes were formatting-only.
- Verification: `bundle check`; 136 host Ruby files syntax-clean; Rails Zeitwerk and routes passed with non-secret placeholder dependency URLs; RuboCop inspected 139 files with zero offenses; Brakeman scanned Rails 8.1.3.1 with zero warnings/errors; Importmap audit found no vulnerable packages; `git diff --check` clean.
- Runtime limitation: normal `docker compose build schedule_web` failed resolving `ruby:3.4.2` metadata from Docker Hub with a context deadline. It failed before dependency installation and did not alter the existing image/container. Do not claim this revision is running until a normal build succeeds.
- Rollback: revert the B00 commit. No database/application mutations or service replacement occurred.

Next independent application task: B01a. Its API and Rails changes require a separate writer/reviewer batch. B00's image-build limitation also remains available for retry when Docker registry access is restored.

## 2026-09-08 — B01a authoritative Notice contract

Status: **source accepted; live end-to-end and print verification remain in B01b**.

- The API working tree now defines authenticated staff `GET /admin/teachers/:id`, validates positive Notice identity parameters, returns explicit teacher/semester 404 responses, and discovers relevant group semesters from the union of teaching assignments and scheduled event teachers. The union preserves additional event-only teachers while adding assigned teachers whose timetable has not been placed yet.
- Rails clears an unresolved teacher selection, distinguishes a deleted teacher from a transient dependency failure in Russian, and never renders a report without an authoritative selected teacher.
- The Notice gateway validates the top-level report, teacher/semester/period identity, date/time fields, rendered row fields, and the bounded JSON:API structures used by teacher and semester lookup. It performs shallow allowlisted normalization, so malformed/cyclic relationships and injected `attributes.id` values cannot crash the page or replace resource identity.
- Correction cycle 1 restored event-only teacher membership and bounded JSON:API normalization after review. Correction cycle 2 protected the resource ID from attribute overwrite. Independent source-review verdict: ACCEPTED.
- Verification: all changed Ruby files passed syntax checks; Hanami routes expose `GET /admin/teachers/:id`; Rails Zeitwerk passed; changed Rails files passed RuboCop; Brakeman 8.0.6 reported zero warnings; `git diff --check` passed. Manual runner checks proved malformed nested JSON:API shapes are rejected, report identity mismatch is rejected, injected attribute IDs are ignored, and a missing teacher suppresses the report request without a nil crash.
- Runtime limitation: current Compose containers still use the previous images. B01b must build/reconcile runtime source and perform authenticated browser and print checks. API RuboCop is unavailable because that repository does not include it in its bundle.
- API dependency files are in the already-dirty `apps/api_geteway` repository and must be committed there with care for unrelated work: `config/routes.rb`, `lib/api_geteway/queries/teacher_notice.rb`, `slices/admin/actions/teachers/show.rb`, `slices/admin/actions/teachers/notice.rb`, `slices/admin/contracts/teachers/show_contract.rb`, `slices/admin/contracts/teachers/notice_contract.rb`, and the `show` addition in `slices/admin/repos/teacher_repo.rb`.
- Rollback: revert the Rails B01a commit and the bounded API hunks/files listed above. No database or user-data mutation was made.

Next: B01b workspace embedding and scoped print verification.

## 2026-09-08 — B01b navigation and print source

Status: **source reviewed; rendered acceptance pending**.

- Workload and Notice now receive active sidebar states. The selected teacher workspace links to Notice with teacher and semester context preserved; a 12px gap separates this action from semester choices.
- A static Notice body class scopes sidebar/shell print changes. A named A4 page applies only to Notice. Mobile card styles apply only to screens; print retains table headers, avoids row splitting where possible, and removes the horizontal scroll container.
- Independent source review accepted the change with a minor spacing refinement, applied afterward. Rails Zeitwerk, controller RuboCop and whitespace checks passed.
- Runtime evidence: Docker build failed because the Docker Desktop Linux engine pipe was absent. Browser bootstrap reported no available browser; discovery returned an empty list. No rendered, responsive, Cyrillic-font or multipage print success is claimed.
- Next: restore local runtime, build the API and Rails source, then verify authenticated Notice loaded/empty/error states, contextual navigation, mobile layout and multipage printing. B01 and React retirement remain incomplete.

## 2026-09-08 — B02a swap authorization prerequisite

Status: **independent source review accepted; runtime verification pending**.

- API `authorization/scope_resolver.rb` now resolves separate source and target event owner groups for swap creation. The existing authorizer requires permission over both groups before the action writes either transfer.
- Review correction 1: the authorizer passes the action into multi-owner resolution, and swap resolution applies only to `:create`. Injecting swap fields into deletion must not replace transfer ownership with event ownership. Missing/malformed IDs resolve to an empty owner group before any database lookup.
- Review refinement 2: require decimal digits before conversion for a strict ID format. The reviewer retracted an initial claim of an underscore conversion mismatch after checking the installed Ruby; this is input hardening, not a demonstrated bypass fix.
- Ruby syntax and whitespace checks passed. Hanami still loads the swap route. No tests or data mutations were added. These changes remain in the already-dirty API repository; preserve its unrelated changes.
- Docker engine remains unavailable. Pending runtime scenarios: allowed pair, unauthorized source, unauthorized target, forged swap fields on transfer deletion, missing/malformed IDs, and unchanged transfer/Outbox rows after rejection. This is only the swap subtask; membership and batch-deletion prerequisites remain open.

## 2026-09-08 — B02a batch deletion source and runtime recovery

Status: **bounded source review accepted; runtime and concurrency verification pending**.

- API `slices/admin/actions/schedule_events/destroy.rb` authorizes every loaded batch member before the first delete or notification. Forbidden siblings leave the transaction through the existing authorization exception, log permission denial, and return 403. Independent reviewer accepted this narrow change.
- Syntax and whitespace checks passed. No live mutation was attempted. Batch membership is still fetched before the transaction and ownership is not locked; concurrent reassignment/membership changes remain a separate unresolved risk.
- Docker Desktop now responds. Existing database, MinIO, Redis and API containers were started without resetting storage. The normal API/Rails image build failed at Docker Hub Ruby 3.4.2 metadata with a context deadline. The Rails `/up` probe returned 502; service state is not application-health proof. New source has not been deployed.
- Next: resolve image retrieval and Rails health, then verify the reviewed authorization changes with scoped disposable data and no writes on denial. Continue teacher-membership validation and concurrency work before declaring B02a complete.

## 2026-09-09 — B02 administrator creation and editing recovery

Status: **verified in the running Rails application; broader B02 parity remains open**.

- Rails commits `73a155f`, `a55a3d9`, `f19a202` preserve selected-cell context through workload assignment, preselect requested groups in workload creation, and expose incomplete workload choices directly from an empty timetable cell.
- Browser evidence: opening workload creation with `groups[]=787` showed `МК-2` checked; the form created a controlled requirement and returned `Записи нагрузки созданы.`. The temporary stream was deleted by exact ID afterward. The cell-first inspector then displayed `Выберите нагрузку...` and direct `Назначить` links carrying the Saturday slot context.
- Existing event 27 in populated group-semester 787 opened its editor, moved to a free Tuesday slot, returned `Занятие изменено.`, and read back after reload. The row was restored to its original slot with a narrowly scoped compensating SQL update because legacy events occupy the original room/time combination; unrelated rows were not deleted.
- `curl --noproxy '*' http://localhost:3000/up` returned 200. The running Rails container was updated by explicit source copy and restart because normal Docker Hub image retrieval remains unreliable.
- Guide: `docs/handoff/ADMINISTRATOR_GUIDE.md` documents the Russian administrator workflow, conflict handling, and safe retry procedure without credentials.
- Remaining B02 work: transfer/swap/cancel semantics, period/date integration, runtime verification of API scope prerequisites and other parity modes.

## 2026-09-09 � B02 period-scoped schedule creation

Status: **source implemented; runtime selector verified, special-period placement remains bounded follow-up**.

- Rails commit 3cb7f0f adds a period switch to the schedule builder, reads each group-semester's configured period ranges, preserves period in URLs and placement redirects, and requests period-scoped grids.
- API commit 9117909 extends schedule recommendations with a validated period kind and forces the matching week type for lecture weeks, credit weeks and exam sessions. Ordinary semester recommendations retain existing parity behavior.
- Browser evidence: group-semester 788 displayed ������� ������� and configured ���������� ������; selecting the latter preserved period=lecture_week and loaded the period-scoped grid. Group 787 correctly showed special periods disabled because dates are not configured.
- Remaining follow-up: run a disposable special-period placement with configured dates and read back the resulting week type; keep existing dirty API changes separate.


## 2026-09-09 � B05 period configuration entry point

Status: **verified in the running Rails application**.

- Rails commit ea3ae63 adds dmin/operations, exposes the existing calendar navigation item, loads group-semester periods, and provides date forms for all four period kinds.
- Saves use the existing Hanami POST /admin/student_group_semesters/:id/periods contract through the Rails gateway; invalid period kinds are rejected before the request.
- Browser verification opened /admin/operations with four period cards and Russian ������, �����, ��������� ������ controls. /up returned 200 after runtime source copy/restart.
- The schedule guide now points administrators to this workspace before selecting a special schedule period.


- Browser save verification: reopened group-semester 788 with existing lecture-week dates, submitted them unchanged, and API returned 200 with an audit record and upserted period row. Operations page now renders the Russian ������ �������. notice after redirect.

- **Visible period ranges (2026-09-09):** Rails commit e4fcd5f now renders each available period tab with its configured `start_date — end_date`; unavailable special periods show `Даты периода не заданы`. This lets an administrator confirm the target calendar range directly in the schedule builder before creating or editing a lesson.

- **Catalog-backed period settings (2026-09-09):** Rails commit e7ad7c1 loads faculty and semester catalogs for `Календарь`, replacing routine manual ID entry with Russian selectors. Numeric fields remain only as a degraded fallback when a catalog request fails. Browser verification selected `Факультет управления процессами перевозок` and `1 семестр · 2026/2027`, then loaded group options and all four period cards.

- **Period-to-schedule navigation (2026-09-09):** Rails commit 7bad8f0 adds `Открыть расписание группы` to the configured group period page, preserving semester, faculty and group-semester context. The action appears only after a concrete group is selected.

- **Cross-faculty workload assignment recovery (2026-09-09):** Rails commit ef63dc9 preserves a requested department id when it comes from a selected requirement, even when that teaching department is owned by a different faculty than the student group. The API still authorizes the department and requirement; Rails no longer drops the context before loading the assignment panel. Browser verification reopened requirement 1758 for group-semester 787 and showed `03 · Назначение`, teacher choices, room search and `Период: Лекционная неделя` instead of `Выберите учебный контекст`.

- **Edit-period context (2026-09-09):** Rails commit 9759813 adds the selected period to the existing-lesson edit form and validates it in the update redirect context. Successful and rejected edits now return to the same period tab instead of silently falling back to the ordinary semester view. Runtime `/up` returned 200 after deployment; the edit form source was checked for the hidden period field.

- **Edit context hardening (2026-09-09):** Rails commit 9759813 carries the active period through the PATCH form and update redirect. This closes a context-loss path for conflict and validation responses; a saved or rejected edit remains in the same period scope. The current seeded group has older rows outside its configured calendar window, so a fresh edit mutation still requires a date-valid disposable event.

- **Explicit ordinary-period grid request (2026-09-09):** Rails commit da06d3c now sends `period=semester` for the normal schedule grid instead of relying on an omitted query parameter. Special periods continue to send their explicit kind, making the grid contract deterministic across reloads and edits.

- **API period guard (2026-09-09):** API commit 03664b3 rejects direct special-period grid and recommendation requests with `422 {errors: {period: ["period dates are not configured"]}}` unless the group-semester has non-null dates for that period. Ordinary `semester` requests remain valid. The API container was restarted and `hanami routes` confirmed both schedule endpoints are loaded.

- **Actionable period failure state (2026-09-09):** Rails commit 9486b06 maps the API's `period_not_configured` response to Russian `Период не настроен` with instructions to use `Календарь`, for both grid loading and slot recommendations. A stale direct URL now explains the correction instead of showing a generic outage.

- **Authoritative grid check (2026-09-09):** direct API authentication and `GET /admin/student_group_semesters/787/schedule?period=semester` returned HTTP 200 with five rows; the same endpoint with `period=lecture_week` returned zero rows as expected for the configured period data. An Async Rails `HttpClient` probe also received HTTP 200 and a non-empty body, so the seeded lesson visibility issue is not caused by the API period query contract. A full browser read-back remains pending because the local login throttle was reached during repeated probes.

- **Resilience log correlation (2026-09-09):** Rails commit 63b149a adds the current request ID to structured `upstream_failure` events. Gateway key and exception class remain bounded fields; credentials, URLs and response bodies are not logged. This makes the existing JSON stdout stream ready for later Fluentd/Loki/Grafana correlation.

- **API request-id hardening (2026-09-09):** API commit a71c2c5 validates incoming `X-Request-Id` values before propagating them: printable bounded IDs up to 128 bytes are preserved, malformed or oversized values receive a fresh UUID. Access, error and authorization logs remain correlated without allowing log-control characters or unbounded request-id fields.

- **Readiness correlation (2026-09-09):** Rails /readyz now includes the request's generated `request_id` alongside Redis and breaker state. Probe output can be joined to structured request/upstream logs without trusting an operator to infer which health response was observed.

- **Breaker half-open probe (2026-09-09):** Rails commit 5376016 adds a Redis-coordinated cooldown state and single half-open probe. Concurrent callers continue to fail fast while the probe runs; success clears the marker, failure restarts the cooldown, and Redis outages retain the existing availability fail-open behavior.
- **Breaker runtime rehearsal (2026-09-09):** An isolated Rails runner key reached  irst=false, second=false while open, admitted exactly one probe after the 15-second cooldown (probe_one=true, probe_two=false), then cleared on success (cleared=true). The key was deleted by the rehearsal and /readyz remained HTTP 200 after restart.
- **Breaker marker compatibility (2026-09-09):** Rails commit b082e24 treats malformed or legacy open-marker values as an open circuit with a fresh cooldown, preventing corrupted Redis state from escaping through the readiness guard as a 500. Ruby syntax and live /up returned 200 after restart.

- **Prometheus metrics surface (2026-09-09):** Rails commits pending add GET /metrics in Prometheus text format. Request counters and duration sums use bounded controller/action/status labels; query strings and request IDs never become labels. Metrics are in-process per Falcon worker and therefore are suitable for local visibility, not yet a cross-worker durable aggregate. Runtime /metrics returned HTTP 200 after the container directory was copied and restart; /up returned HTTP 200.
- **Breaker metrics gauge (2026-09-09):** Rails /metrics now exposes schedule_web_breaker_open{key=...} for every declared upstream key, using bounded labels and 0/1 gauge values. This makes circuit state directly scrapeable without putting request IDs into time-series labels.
- **Observability overlay rehearsal (2026-09-09):** Compose configuration validation passed. A runtime up attempt began pulling pinned Grafana/Loki/Prometheus images but did not complete within the local command window; no observability containers were started and no credentials were persisted. Treat collector runtime, dashboard provisioning and outage behavior as unverified until a complete pull/start cycle is available.

- **Manual-test queue (2026-09-09):** commit 6478cf6 records the requested corrections: vertical schedule selectors, direct cell editor replacing recommendations, targeted admin updates, Notice parity, Calendar styling, return navigation and admin observability. 7cf13f6 immediately disables the broken drag/drop handlers and labels the schedule grid �������������� �������� ���������; direct create/edit/delete wiring was completed in subsequent commits.

- **Direct cell editor (2026-09-09):** Rails commit e11d434 adds a period-aware POST /admin/schedule/events operation and side-panel editor for a selected complete workload. Drag handlers remain disabled. Runtime route loading, assets precompile, and /up returned 200 after deployment. Recommendation rendering and API calls were subsequently removed; direct workload selection is the only placement path.

- **Selector refresh (2026-09-09):** Rails commit 104a91c wraps the calendar faculty/semester/group-semester context in a Turbo frame and adds a Stimulus auto-submit controller. Selecting both faculty and semester now refreshes only the group-semester selector; runtime assets precompiled and /up returned 200.

- **Direct editor parity (2026-09-09):** Rails commit 9663c4f adds status and room fields to event editing, preserves the same event on PATCH, and adds an explicit DELETE action with context-preserving redirect. Commit 5106a86 disables recommendation API calls and score-based placement; empty cells now offer workload selection and direct editor placement only. Runtime routes and /up returned 200 after deployment.

- **Targeted entity search (2026-09-09):** Rails commit 228a225 wires the existing debounced Stimulus search controller to teacher and room fields. Queries begin at the configured three-character threshold and target Turbo Frames ( eacher-results, oom-results) so result regions can update without a full page reload.

- **Notice workspace parity (2026-09-09):** Rails commit d1868c8 adds the frontend-style in-place notice frame and debounced teacher search. Teacher, semester, and period links now refresh the notice workspace without a full document navigation; the existing API report remains capable of rendering an empty table state for teachers without lessons.

- **Calendar in-place mutations (2026-09-09):** Rails commit 7037ce0 wraps period configuration in a Turbo Frame so saving a period refreshes the calendar workspace rather than navigating the whole document. /up returned 200 after deployment.

- **Schedule mutation frame (2026-09-09):** Rails commit e27d07c wraps the selected schedule workspace in schedule-workspace and removes  urbo: false from create, edit, and delete forms. Redirect responses now replace only the timetable/inspector frame while preserving the surrounding admin document.

- **Workload mutation frame (2026-09-09):** Rails commit cbe148e wraps the workload context, creation and assignment workspace in workload-workspace, extending targeted no-reload behavior to workload creation and teacher/room assignment redirects. /up returned 200 after deployment.

- **Admin observability dashboard (2026-09-09):** Rails commit fd473b9 adds a super-admin-only Мониторинг navigation item at /admin/observability. The page renders request counters, duration aggregates, and circuit-breaker states from the same bounded in-process metrics source used by /metrics. Assets and the view were deployed; /up and route loading returned 200.

- **Teacher workspace frame (2026-09-09):** Rails commit 4550b0c wraps teacher search, context selection, and constraint updates in  eachers-workspace, extending targeted mutation behavior to the teacher administration page.

- **Assignment visibility (2026-09-09):** Rails commit ba07415 renders the authoritative teacher and room assignment inside the direct cell editor and links back to the context-preserving assignment workspace for changes. The load presenter now exposes the room label alongside its ID.

- **Direct create scope hardening (2026-09-09):** API commit 6591c25 validates submitted teacher-on-kafedra IDs against the workload's teaching assignments and enforces EventLimits::MAX_TEACHERS before inserting the event or Outbox notification. The API container was restarted and Hanami routes loaded successfully.

- **Direct placement conflict guard (2026-09-09):** API commit 3e0f2d4 now verifies the workload and room exist and checks room, group, and assigned-teacher occupancy under the direct create path before writing the event or Outbox notification. Conflicts return 409; invalid identities return 422. Hanami routes loaded after restart.

- **Edit room validation (2026-09-09):** API commit 6ef8a47 maps a nonexistent room in schedule-event PATCH to a structured 422 before any update or notification. The original event remains unchanged on invalid room input; Hanami routes loaded after restart.

- **Batch deletion clarification (2026-09-09):** Rails commit e04c972 labels the delete action as removing all linked groups and adds a Russian Turbo confirmation prompt. The administrator guide now documents the batch scope explicitly.

- **Direct placement idempotency (2026-09-09):** API commit d3cd665 rejects a repeated workload/day/time/week placement with 409 before any schedule or Outbox write. This prevents duplicate lessons when an administrator resubmits after an uncertain response.




- **Create failure states (2026-09-09):** Rails commit ebbdbc6 maps direct-create session expiry to the normal sign-in return path and maps API conflicts/duplicates to Ячейка уже занята или это занятие уже создано. Other validation failures retain the workload/teacher/room guidance and cell context.

- **Delete session handling (2026-09-09):** Rails commit 1788045 routes expired API sessions through the normal sign-in return flow before deleting a schedule batch, matching create and edit behavior.

- **Delete error messages (2026-09-09):** Rails commit ab564d5 maps forbidden and concurrent-delete outcomes to actionable Russian messages while retaining the schedule context.

- **Authenticated schedule read (2026-09-09):** A direct PowerShell WebRequest session signed in with the seeded administrator account, received the expected 303 redirect to /admin/schedule, and then loaded /admin/schedule with HTTP 200. The rendered response contained the schedule context frame, vertically stacked selector markup, and no legacy recommendation placement form. A second context-navigation probe remains limited to selector-link parsing, so mutation read-back still requires the full browser acceptance pass.

- **Inspector wording (2026-09-09):** Rails commit c31ccf5 replaces the last recommendation labels in the empty-cell inspector with Занятие and Новое занятие, matching the recommendation-free workflow.

- **Observability authorization (2026-09-09):** Rails commit f1cf7f5 enforces the super-admin role in Admin::ObservabilityController; direct URL access now follows the same restriction as sidebar navigation.

- **Period deletion authorization (2026-09-09):** API commit 78126f7 authorizes `DELETE /admin/student_group_semester_periods/:id` as the period resource with the explicit `delete: FACULTY` policy. Ownership resolves through the period's parent group-semester, so a faculty-scoped administrator can delete only periods in the permitted faculty; the previous parent-update authorization path is removed. Ruby syntax passed, Hanami routes loaded, and the API container restarted.

- **Calendar period deletion UI (2026-09-09):** Rails commit ea41de1 adds a confirmed `Удалить период` action to each configured period card, a targeted DELETE gateway call, and context-preserving feedback. The Rails container exposes the route and `/up` remains HTTP 200. API commit 78126f7 supplies the scoped period-resource authorization.

- **First reference dictionary workspace (2026-09-09):** Rails commit 652e413 adds `Справочники → Должности` with bounded API-backed list, create, inline update, delete confirmation, Turbo-frame refresh and mapped permission/conflict feedback. Commit 14d35d7 fixes active navigation matching. The unauthenticated route correctly redirects to sign-in; after deployment the route table loads and `/up` returns 200. The administrator guide documents dependency-aware deletion.

- **Reference write boundary (2026-09-09):** API policy inspection showed posts writes use the secure global default. Rails commit 5647728 therefore restricts the `Справочники` navigation and `/admin/posts` controller to `super_admin`, preventing scoped administrators from reaching a page whose mutations would be rejected upstream. The guide now states this access boundary.

- **Second reference dictionary (2026-09-09):** Rails commit a5227ad extends the explicit reference workspace to `Учёные звания`, preserving fixed API methods, super-admin authorization, inline CRUD, dependency-aware deletion and Turbo-frame updates. Both resource route sets load in the running Rails container and `/up` returns 200.

- **Third reference dictionary (2026-09-09):** Rails commit b97b71c adds `Учёные степени` to the same explicit super-admin workspace. The gateway uses fixed academic-degree methods and the UI keeps resource-specific routes, labels and dependency warnings. The running container loads the route and `/up` returns 200; the guide now covers all three migrated teacher-reference dictionaries.

- **Activity-type reference dictionary (2026-09-09):** Rails commit ae591ad adds `Виды занятий` with the API's optional short-name contract, fixed CRUD gateway methods, super-admin access, dependency-aware deletion and the same Turbo-frame workspace. The route loads in the running container and `/up` returns 200.

- **Building-type reference dictionary (2026-09-09):** Rails commits 316bdba and e96a8e6 add `Типы зданий` with fixed CRUD gateway methods, explicit routes, super-admin access and the same Turbo-frame editor. The initial definition syntax issue was corrected before the final deployment; the container route loads and `/up` returns 200.

- **Dependent building workspace (2026-09-09):** Rails commit a6707ad adds `Здания` with an authoritative `Тип здания` selector, number field, CRUD operations, scoped session/error handling and Turbo-frame refreshes. It is linked beside `Типы зданий`; the route loads in the running container and `/up` returns 200. The guide records the parent-first workflow for later room administration.

- **Room reference workspace (2026-09-09):** Rails commit c1ece2e adds `Аудитории` with authoritative building and room-type selectors, number/name fields, CRUD operations, dependency-aware deletion and Turbo-frame updates. It is linked from the building workspace; the route loads in the running container and `/up` returns 200. The guide records the building/type prerequisite before assigning rooms to lessons.

- **Room-type reference workspace (2026-09-09):** Rails commit 6c11504 adds `Типы аудиторий` with an authoritative `Вид занятия` selector, CRUD operations, dependency-aware deletion and Turbo-frame updates. It is linked from the room workspace; the route loads in the running container and `/up` returns 200. The administrator guide now documents the complete type → room → lesson-assignment hierarchy.

- **Reference pagination (2026-09-09):** Rails commit bb7e0d0 makes dictionary reads honor page/per-page parameters and adds frame-local `Назад`/`Дальше` navigation to posts, academic catalogs, activity types, building types, buildings, room types and rooms. Lists now use 50-row pages instead of silently stopping at the first 100 records. Syntax checks passed, the container restarted, and `/up` returned 200.

- **Room-reservation update authorization (2026-09-09):** API commit 38863b3 adds `update: SCHEDULE` to the room-reservation policy and exposes the existing PATCH affordance. Conflict checks in the update action remain active for room/date/time changes. Hanami routes load after restart, including GET/POST/PATCH/DELETE reservation routes.

- **Room-reservation workspace (2026-09-09):** Rails commit 1c53348 adds `Календарь → Бронирования аудиторий` with room/time-slot selectors, teacher ID, date and purpose fields, date/room filters, inline PATCH editing, DELETE confirmation and conflict/session feedback. Reads and writes use the API reservation contract; the route loads in the container and `/up` returns 200. API update authorization is supplied by commit 38863b3.

- **Reservation teacher search (2026-09-09):** Rails commit 6c9db91 adds the existing teacher search gateway to `Бронирования аудиторий`. Queries of three or more characters return a teacher selector inside the workspace; a numeric ID remains available when no search result is loaded. `/up` returned 200 after deployment.

- **Holiday calendar workspace (2026-09-09):** Rails commit 6e52c0e adds `Календарь → Нерабочие дни` with date/name creation, paginated API reads, explicit deletion confirmation and conflict/session feedback. The page is linked from period settings and uses the calendar Turbo frame; route loading and `/up` returned 200.

- **Weekday-transfer workspace (2026-09-09):** Rails commit 6905198 adds `Календарь → Переносы дней недели` with date, target weekday, optional group and reason fields, paginated reads, create/delete semantics and duplicate/conflict feedback. The page is linked from the holiday calendar and uses the calendar Turbo frame; route loading and `/up` returned 200.

- **Calendar session redirect hardening (2026-09-09):** Rails commit fbbaa21 returns immediately after expired-session redirects in reservations, holidays and weekday-transfer index actions. This prevents a second render after the sign-in redirect; syntax checks passed and `/up` returned 200.

- **Student-group creation workspace (2026-09-09):** Rails commit 0e99f0a adds a super-admin `Учебные группы` page with an authoritative speciality selector, admission date, student count, semester duration and an explicit auto-provision checkbox. The API create operation provisions semester rows atomically when selected; the route loads in the running container and `/up` returns 200.

- **Group-semester readback (2026-09-09):** Rails commit 99ab070 adds the authoritative `Семестры группы` view linked from each group. It reads `/admin/student_groups/:id/semesters`, displays group-semester IDs and student counts, and links each row into Calendar. Route loading and `/up` returned 200.

- **Group-semester inline editing (2026-09-09):** Rails commit 172f0a1 adds PATCH editing for generated `students_now` and `duration` values in the group-semester readback. It preserves group context on redirect and uses the API's existing authorization/validation contract; route loading and `/up` returned 200.

- **Group-calendar context preservation (2026-09-09):** Rails commit f57afec updates each group-semester Calendar link to carry group-semester, semester and faculty relationship IDs. Opening Calendar from readback now reloads the correct group selector instead of losing context; `/up` returned 200 after deployment.

- **Student-group pagination (2026-09-09):** Rails commit 9c64c08 adds frame-local `Назад`/`Дальше` navigation to the 50-row student-group catalog. The group-semester readback links remain available on every page; `/up` returned 200 after deployment.

- **Schedule workload drag-and-drop restored (2026-09-09):** incomplete workload rows are draggable again and timetable cells route a drop through the same `schedule-workspace` editor used by the `+` control. The production assets were rebuilt and the running container restarted. A headless Chromium interaction against group-semester 787 observed 43 draggable workloads, 30 drop targets, a `selected_load` frame request, the populated new-lesson inspector and no console errors. The click path remains the keyboard/touch fallback; dropping opens the editor and does not bypass the validated create operation.

- **Cross-screen Turbo navigation (2026-09-09):** Rails commit `373aff7` marks schedule-to-workload assignment links, teacher-to-Notice, Calendar-to-Schedule and related screen transitions with `data-turbo-frame="_top"`. Assignment forms opened with a timetable cell context use the same target so a successful workload save can redirect back to the complete schedule document. Browser verification followed `Назначить` into `/admin/workload` and confirmed no `Content missing`, no console errors, preserved slot context and `_top` on the assignment form.

- **Notice teacher identity endpoint (2026-09-09):** API commit `603d5a1` adds the authorized `GET /admin/teachers/:id` action, positive-ID contract and repository lookup required by the Rails Notice gateway. The route/action/contract are now present in API source; unrelated API working-tree changes remain unstaged. Runtime Notice search and report selection had already been verified against the deployed endpoint.

- **Administrator guide refresh (2026-09-09):** Rails commit `7ff8370` updates `ADMINISTRATOR_GUIDE.md` to describe restored drag-and-drop, its direct-editor fallback, and the full-page boundary for cross-screen actions while keeping local Turbo updates documented.

- **Observability overlay (2026-09-09):** Root commit `59cdcaf` adds a Compose profile under `deploy/observability/` for Prometheus scraping Rails `/metrics`, Loki storage, Fluentd Docker-log/Forward collection and provisioned Grafana data sources/dashboard. `docker compose ... --profile observability config --quiet` and dashboard JSON parsing passed. Image pull/start and Docker Desktop log-directory access remain deployment-specific runtime checks; no credentials were added.

- **Subject reference workspace (2026-09-09):** Rails commit `737f243` adds `Справочники → Дисциплины` using the API's `subject` body envelope and existing authorized CRUD routes. The page supports paginated list, create, inline update, dependency-aware delete feedback and Turbo-frame refresh. Browser verification loaded `/admin/subjects` with HTTP 200, the Russian heading and 50 subject form rows without console errors.

- **Time and week dictionaries (2026-09-09):** Rails commit `6000330` adds `Справочники → Временные слоты` and `Типы недели` with explicit API envelopes, CRUD routes, time/code fields and dependency-aware deletion behavior. Browser verification loaded both pages with HTTP 200, Russian headings, the expected form controls and no console errors; Rails boot and `/up` remained healthy.

- **Dictionary navigation (2026-09-09):** Rails commit `fac3d92` exposes `Временные слоты` and `Типы недели` in the shared `Справочники` switcher. Browser verification found both links from `/admin/subjects` and no console errors.

- **Monitoring audit stream (2026-09-09):** Rails commit `5eb5d8a` loads the existing authorized audit-log operation into `Мониторинг`, renders the latest redacted actions in a readable table and links each row to the full audit inspector. Session-expiry handling follows the existing protected-page flow. Browser verification loaded the page with HTTP 200, 12 audit rows and no console errors.

- **Super-admin account inventory (2026-09-09):** Rails commit `1721ee5` adds `Учётные записи` as a protected, read-only workspace backed by `GET /auth/accounts`. The page shows safe identity and authorization metadata only (email, role, status, linked teacher ID and scopes), with pagination and no credential fields. Browser verification returned HTTP 200, the Russian heading and 10 account rows without console errors; unrelated student-group and teacher-gateway edits remain unstaged.

- **Observability runtime hardening (2026-09-09):** Root commit `12cde3d` pins the overlay to the locally verified Prometheus `v3.3.0` and Grafana `11.6.0` images and clears inherited proxy variables inside observability containers. The internal Docker network is added to `NO_PROXY`; Loki, Prometheus and Grafana were recreated successfully. Runtime checks returned Prometheus `200 Ready`, Loki `200 ready`, Grafana API health `database: ok`, and Prometheus scraped Rails `/metrics` without proxy errors.

- **Observability health checks (2026-09-09):** The Compose overlay now reports readiness for Prometheus, Loki and Grafana and starts Grafana only after both data sources are healthy. Recreated services reached `healthy`; direct HTTP probes returned `200` for `/−/ready`, `/ready` and `/api/health` respectively.

- **Live schedule edit verification (2026-09-09):** Using Chrome against the running containers, an existing lesson opened its editor from the grid (`event=169`). A valid move and status change persisted through `PATCH /admin/schedule/events/169`; the returned Turbo frame contained the lesson with the updated values and no `Content missing`. A conflicting room/day/time move produced the API's `409` response and did not overwrite the existing lesson. The test lesson was returned to `scheduled` at its valid edited cell after verification.

- **In-frame schedule feedback (2026-09-09):** Rails commit `4da079a` renders schedule create/edit/delete success and conflict flashes inside `schedule-workspace` when the request targets that frame. Chrome verification showed `Занятие изменено.` after a valid update and `Ячейка уже занята. Изменения не сохранены.` after a conflicting move, with the editor values preserved and no page reload or `Content missing`.

- **Schedule creation read-back fix (2026-09-09):** Rails commit `421efbd` keeps the API's custom week-type catalog visible but defaults new lessons to the stable `both` (`Каждую неделю`) code. The schedule grid filters out arbitrary catalog codes, so this prevents a successfully created lesson from disappearing from the grid. Chrome created an assigned `Иностранный язык` lesson and displayed `Занятие создано.`; the verification event was then deleted through the authorized Rails DELETE flow and confirmed absent in PostgreSQL.

- **Workload frame feedback (2026-09-09):** Rails commit `32bea9e` renders assignment success and error messages inside `workload-workspace` for frame-targeted mutations. Chrome verified `Назначение нагрузки сохранено.` without a full reload or `Content missing`; the assignment editor remained in the same workspace.

- **Subgroup-aware workload and schedule controls (2026-09-09):** Rails now carries the API's existing `split_strategy` (`TOGETHER`/`SEPARATE`) when creating workload requirements and adds a `Подгруппа` selector to schedule create/edit forms. Separate workloads expose subgroup 1 and 2; all values are passed through the existing contracts and authorized API event operations. Source syntax, Zeitwerk loading and the running `/up` endpoint passed after asset deployment.

- **Search focus retention (2026-09-09):** `entity_search_controller.js` now remembers the active field and selection before its debounced Turbo request and restores focus without scrolling after the frame replacement. The compiled production asset contains the new controller and Rails asset precompilation completed successfully.

- **API subgroup policy alignment (2026-09-09):** API commit `502c3b7` makes an explicit workload `split_strategy` authoritative for placement recommendations: `TOGETHER` yields subgroup `0`, `SEPARATE` yields subgroups `1` and `2`; legacy requirements without a strategy keep the existing laboratory-size fallback. Ruby syntax checks passed and the changed source was copied into the running API container, which restarted cleanly.

- **Workload editing and multi-assignment (2026-09-09):** Rails commit `3caf19a` adds an in-place workload editor backed by the API PATCH/DELETE requirement operations, preserves the existing requirement identity on update, and exposes multiple teacher and room selections. Schedule creation now sends the selected teacher set and room set; API commit `21141fb` validates and attaches additional event rooms. Existing unrelated working-tree changes remain unstaged.

- **Teacher card navigation (2026-09-09):** Teacher search results now target `_top` when a result is selected, so a link inside the `teacher-results` frame opens the selected teacher workspace instead of attempting to render the full admin document into the nested search frame.

- **Outbox lease claims (2026-09-12):** API commit `eaf0482` makes relay claims transactional and lease-aware. A claim now records its owner atomically, ignores unexpired leases, reclaims expired work after 60 seconds, and conditionally acknowledges or retries only rows still owned by that relay instance. Relay worker IDs include a random suffix so a restarted process cannot overwrite a later claim. Existing Redis publication and payload format remain unchanged; full broker durability and consumer acknowledgements remain tracked under P03.

- **Standalone relay boot (2026-09-12):** API commit `cf92f1a` fixes `bin/outbox_relay` to resolve the repository from the Admin Hanami slice. A real boot smoke check reached PostgreSQL and executed the transactional `FOR UPDATE SKIP LOCKED` claim path; the temporary smoke lease was released afterward. This validates relay wiring and claim SQL, while Redis durable-stream delivery remains a separate P03 item.

- **Compose Outbox worker (2026-09-12):** Root commit `abc5de6` adds a dedicated `outbox_relay` service using the API image, PostgreSQL and Redis dependencies, restart policy and a source mount for the development stack. The service booted and published pending schedule/file events, conditionally acknowledging each leased row. Redis Pub/Sub remains the compatible transport until the durable-stream consumer work in P03 is completed.

- **Outbox relay health (2026-09-12):** Root commit `dcdace6` adds a Compose health check for the relay process. After recreation, `outbox_relay` reported `healthy`; a dead PID 1 now becomes visible to Compose and the monitoring layer instead of silently leaving pending events behind.

- **Outbox startup ordering (2026-09-12):** Root commit `fc40323` makes the relay wait for the PostgreSQL health check before starting. Recreating the service showed `postgres Healthy` before relay startup, and the relay reached `healthy` without the transient database-resolution loop seen during the earlier outage.

- **API process health (2026-09-12):** Root commit `5907cf8` adds a TCP health check to `api_geteway` on port 2300. The service now reports `healthy` when Puma is listening, while endpoint-level authorization and application checks remain separate from the process probe.

- **Outbox lease index (2026-09-12):** API commit `521c3df` adds the composite `event_outbox_claim_idx` index over status, availability and lease timestamp. The migration was applied to the development database and the relay claim query continues to use the indexed, lease-aware path.

- **Workload assignment access (2026-09-12):** Rails commit `153dedd` keeps the assignment action visible for all workload-managing administrator roles, including an unassigned row, and allows the Rails operation to create the first teacher assignment before attaching rooms. The running `schedule_web` image was rebuilt and `/up` returned HTTP 200 after restart.
- **Outbox stream publication (2026-09-12):** API commit `1abcc72` appends each leased event to `OUTBOX_STREAM_KEY` (`schedule:event_outbox`) before the compatible Redis Pub/Sub notification and only then acknowledges the database row. The stream consumer group, replay/idempotency policy and Redis persistence settings remain follow-up work.
- **Stream consumer foundation (2026-09-12):** API commit `1b02fc7` adds a bounded `StreamConsumer` adapter for creating consumer groups, reading batches, explicit acknowledgements and pending-message inspection. It is intentionally not wired to a domain mutation until each consumer has an idempotency and transaction contract.
- **Pending message recovery (2026-09-12):** API commit `7fde5bf` adds idle-threshold `claim_pending` support to the Stream consumer adapter, allowing replacement workers to reclaim abandoned deliveries before processing new messages.
- **Bounded worker baseline (2026-09-12):** Existing `Media::SanitizerRelay` processes configurable batches in joined concurrency slices, while `Background::Dispatcher` caps threads and queue length with visible saturation logging. This is the P04 ordinary-worker baseline; Ractors remain deferred until a measured CPU bottleneck exists.
- **Redis Stream API compatibility (2026-09-12):** API commit `468ec03` corrects redis-rb 5 command signatures for `XADD` and `XREADGROUP`. An isolated stream/group smoke run read and acknowledged one message, verified no pending entries, and deleted only its temporary stream.
- **Outbox stream inspection (2026-09-12):** API commit `6b71c23` adds the read-only `bin/outbox_stream_inspect` command, reporting stream length and consumer-group delivery state as JSON without acknowledging or deleting events.
- **Empty stream inspection (2026-09-12):** API commit `7103f46` treats a not-yet-created Redis Stream as an empty diagnostic result, so fresh deployments do not turn a read-only health check into an error.
- **Redis Outbox persistence (2026-09-12):** Root commit `daccfe2` enables Redis AOF (`appendfsync everysec`) on the mounted development data volume and recreates Redis plus the relay. This makes the stream durability policy explicit; production persistence and recovery measurements remain deployment work.
- **Outbox Stream retention (2026-09-12):** API commit `8a6f580` and root commit `a1ad2a5` add configurable approximate Stream trimming via `OUTBOX_STREAM_MAXLEN=100000`. The database Outbox remains the authoritative retry/audit history; Stream retention must exceed the consumer replay window.
- **Solr evaluation profile (2026-09-12):** Root commit `d9c37a7` adds an opt-in `search-experiment` Compose profile with Solr 9, a `schedule_experiment` collection, persistent storage and a health check. It is intentionally isolated from PostgreSQL-backed administrator searches until benchmarking is complete.
- **Solr query set (2026-09-12):** `SOLR_EVALUATION_QUERIES.yml` defines Russian teacher, subject and room cases for exact, morphology, abbreviation, transliteration, punctuation, typo and empty-result behavior, plus fixed ranking, latency and authorization measurement rules.
- **Solr benchmark runner (2026-09-12):** Root commit `2a08514` adds `scripts/solr_benchmark.rb`, which performs warm-up requests, repeated top-five queries and p50/p95 latency measurement against the opt-in collection. The output is JSON and keeps the query-set version alongside results for PostgreSQL comparison.
- **Solr runtime smoke (2026-09-12):** The `solr` profile is now healthy. Root commit `5292356` makes the benchmark locate its query file from the workspace root or the nested Rails repository; a one-iteration run completed against the empty collection and returned latency samples without changing administrator routing.
- **Solr fixture benchmark (2026-09-12):** Root commit `a6fe3f5` adds an anonymized fixture and configurable `SOLR_QUERY_FIELD`; a two-iteration run against `name_txt` returned teacher and subject IDs with measured p50/p95 latency. The fixture is for local evaluation only.
- **Solr query escaping (2026-09-12):** Root commit `3b702da` escapes Solr reserved characters before constructing fielded queries, covering punctuation and typo cases in the fixed Russian query set without changing production search behavior.
- **Initial Solr report (2026-09-12):** Root commit `e791128` records a 20-iteration benchmark (two warm-up requests) against the six-document anonymized fixture, including per-query p50/p95 latency and returned IDs. This is a smoke baseline, not an adoption decision.
- **Observability overlay runtime (2026-09-12):** The combined Compose stack started Prometheus, Loki, Fluentd and Grafana; all four containers reported healthy after startup. Grafana remains protected by its login form and uses the provisioned Prometheus/Loki data sources.
- **Outbox Grafana panel (2026-09-12):** Root commit `69f72b3` adds a provisioned Loki panel filtered to `outbox_relay` messages, making relay publishes, retries and failures visible beside the existing request and breaker panels.
- **Platform health sweep (2026-09-12):** The running stack returned HTTP 200 from Rails `/up`, Prometheus `/-/ready`, Loki `/ready`, Grafana `/api/health` and Solr `/solr/admin/info/system`. This confirms process availability; dashboard data quality and alert firing still require representative traffic.
- **Graph recommendation baseline (2026-09-12):** `GRAPH_RECOMMENDATION_PROTOTYPE.sql` provides a bounded PostgreSQL query that ranks observed subject-to-teacher and subject-to-room relationships for a workload requirement. A read-only execution against the live schema completed successfully for existing requirement `1`, returning teacher `1` and ranked rooms `3` and `4`. It is advisory only; API authorization, availability and conflict validation remain mandatory.
- **Protobuf compatibility candidate (2026-09-12):** `schemas/protobuf/schedule_change.proto` mirrors the existing schedule-change envelope with stable numeric IDs, an explicit change enum, event ID and timestamp. It is a comparison artifact only; Avro and JSON remain active until cross-language compatibility and performance measurements are complete.
- **Outbox consumer idempotency boundary (2026-09-12):** API commit `acb7992` adds the `event_consumptions` table and `EventConsumptionRepo#claim_once`, keyed by `(consumer, event_id)`. A consumer can record the key in the same transaction as its domain mutation and skip duplicate redeliveries; commit `5212369` aligns the rescue path with ROM's unique-constraint exception. A domain-specific consumer and replay policy remain intentionally separate work.
- **Transactional stream processing helper (2026-09-12):** API commit `35eb982` adds `StreamConsumer#process`, which couples idempotency claiming, a caller-owned transaction and post-commit acknowledgement. Commit `0550dcb` rejects Redis's unbounded `block: 0` mode so empty-stream polls remain bounded. A two-message duplicate smoke stream handled one event, acknowledged both deliveries and left no pending messages; temporary stream and database rows were removed.
- **Schedule edit regression fix (2026-09-12):** A live update of event `180` exposed `select_map` calls on ROM relations in the event-teacher and event-room repositories, causing HTTP 500 before validation. API changes now materialize the relation and map IDs explicitly. The running browser updated the event to `modified`, reloaded it with the same event ID and persisted status, then restored the original `scheduled` state; the API container was rebuilt and remained healthy.
- **Notice report runtime verification (2026-09-12):** The authenticated Rails workspace selected teacher `1157` and semester `9`, rendered the configured period range and an 18-row report table with date, hours, group, activity and room columns, and exposed the print action. This confirms the notice contract and table path against the current API without changing schedule data.

- **Student-group CRUD contract alignment (2026-09-12):** API commit `b5221db` accepts `speciality_id` in the existing student-group update contract, matching the Rails inline editor. Rails commit `77cced9` adds update/delete routes and corrects success/failure feedback for group mutations. The Rails image was rebuilt, assets precompiled, and `/up` returned `200`; dependent-delete behavior remains API-authoritative.

- **One-off schedule duplicate guard (2026-09-12):** API commit `c0ebd04` includes `specific_date` and the concrete `week_type_id` in the direct-create duplicate comparison. Recurring events retain the previous `nil` date behavior, while separate one-off dates for the same workload, subgroup and time slot no longer collide incorrectly. API syntax checks passed and the rebuilt container started successfully.

- **Calendar full-page boundary (2026-09-12):** Rails commit `4b6b391` marks the `Нерабочие дни` link from the nested period workspace with `data-turbo-frame="_top"`, preventing a complete calendar document from being rendered into the inner frame. Rails assets were precompiled and the rebuilt service started successfully.

- **Schedule shell frame boundary (2026-09-12):** Rails commit `fe31246` targets group tabs, period tabs, event selection, workload selection and retry links at the parent `schedule-shell` frame. Cell `+`, create, edit and delete forms remain local to `schedule-workspace`; context-changing links no longer attempt to render a full schedule document into that inner frame. Assets were precompiled and the rebuilt service started successfully.

- **Schedule retry frame boundary (2026-09-12):** Rails commit `5fda225` applies the same parent-frame target to schedule-level, grid and builder retry links. Degraded-state reloads therefore replace `schedule-shell` consistently instead of producing nested-frame `Content missing` responses. Assets were precompiled and the rebuilt service started successfully.

- **Administrative refresh-session revocation (2026-09-12):** API commits `550e14d`, `edea299` and `a9e8080` pass the authenticated actor into account-safety guards and revoke all refresh tokens after a successful account update. A live probe inserted one disposable refresh token for an active scheduler, performed an authorized same-role account update, received `401` when the token was exchanged, and removed the temporary Redis key. The API container remained healthy. Access JWT revocation is still bounded by its configured short expiry.

- **Outbox pending-delivery recovery (2026-09-12):** API commit `d9098d7` adds `StreamConsumer#process_pending`, which reads a bounded `XPENDING` window, handles redis-rb `entry_id` records, claims abandoned deliveries with an idle threshold, records consumer deduplication in the caller's transaction and acknowledges only after commit. A disposable Redis stream smoke run processed one pending delivery and left zero pending entries; the temporary stream was deleted.

- **Outbox recovery bounds (2026-09-12):** API commit `3fcd5aa` bounds pending inspection to 1–1000 entries and rejects negative idle thresholds. The recovery smoke run processed one pending delivery, verified both guards and left zero pending entries after deleting its temporary stream.

- **Atomic refresh rotation (2026-09-12):** API commit `0146c44` replaces refresh-token read-then-delete with Redis `GETDEL`, preventing concurrent requests from consuming one single-use token twice. A live Redis-backed smoke run accepted the first rotation and rejected the second, then removed its temporary token and index.

- **Dated special-period placement (2026-09-12):** Rails commits `88027e1` and `bd3bc82` add a bounded `Дата занятия` field to special-period create/edit forms and preserve it through the API gateway. API commits `3486057`, `973e9a7` and `2738109` resolve the weekday before conflict checks and reject dates outside the configured lecture, credit or exam range for both create and update. Rails and API containers were rebuilt and reported healthy.

- **Search focus preservation (2026-09-12):** Rails commit `d80cbb3` marks public and administrator search inputs as Turbo-permanent with stable IDs. Debounced result updates can replace only their result frame while preserving the active input node, value and caret.

- **Subgroup placement invariant (2026-09-12):** API commit `846b4c3` validates `subgroup_number` against the workload's `TOGETHER` or `SEPARATE` split strategy on both create and update. Direct clients can no longer place a whole-group workload into a subgroup or a split workload into subgroup zero; the mutation returns 422 before conflict checks or persistence.

- **Special-week date requirement (2026-09-12):** API commit `19771d9` requires an in-range `specific_date` whenever the selected week type is `lecture_week`, `credit_week` or `exam_session`. Recurring semester events keep their existing date-optional behavior.

- **Current runtime acceptance (2026-09-12):** The deployed `schedule_web` and `api_geteway` containers both report healthy. Rails `/readyz`, Prometheus `/-/ready`, Loki `/ready` and Grafana `/api/health` each returned HTTP 200 after the latest rebuilds.

- **Occurrence transfer editor (2026-09-12):** Rails commits `192f387` and `bb5217b` add the `Изменить отдельную дату` inspector form, gateway route and session-expiry handling. Administrators can move or cancel one occurrence through the existing API transfer contract while preserving the recurring template and schedule context. Atomic two-event swap remains a separate follow-up.

- **Atomic occurrence swap editor (2026-09-12):** Rails commits `4994864` and `4f344d6` add a target-lesson selector and source/target date fields backed by the API's transactional swap endpoint. Both event owners and conflict rules remain API-authoritative; a rejected swap leaves both occurrences unchanged.

- **Calendar navigation and managed accounts (2026-09-12):** Rails commit `e3b2e11` makes calendar resource links and the period selector document-level Turbo navigations, and marks periods, holidays, weekday transfers and room reservations as one active Calendar section. It adds account create/update routes and a Russian administrator form with generated temporary passwords. API commit `07a64e5` allows super administrators to manage all accounts and permits scoped department administrators to provision or update teacher accounts only; existing role/scope/password contracts remain authoritative. Runtime health remained green after the change.

- **Core schedule journey verified (2026-09-13):** An authenticated super administrator selected faculty `5`, semester `1` and group-semester `105`, then placed unassigned workload `8584` into an empty cell as event `184`. The event was updated to a different day, time and `modified` status, reloaded with the same ID and saved values, then deleted through the normal editor. A controlled conflict check created temporary events `185` and `186` in two different cells; moving `185` onto `186` returned `Ячейка уже занята. Изменения не сохранены.`, and a reload confirmed `185` remained in its original cell. Both temporary events were deleted through the UI and confirmed absent; the workload list returned to 34 entries. This verifies the primary create → edit → reload → conflict preservation → cleanup workflow without retaining test records.
