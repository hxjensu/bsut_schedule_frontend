# Schedule Web implementation handoff

Prepared 2026-09-07. Documentation and agent communication are English. Every user-facing interface, validation message, accessible label, and empty state is Russian.

This is an executable continuation guide for one implementer and one independent reviewer. It records decisions and exposes unfinished work; it does not certify that the complete application or infrastructure is production ready. Read the actual source before editing. A model can follow this process to reduce errors, but this document cannot transfer another model's capabilities or guarantee equivalent judgment.

## 1. Start here

Read these files in order, then load only the task and source files needed for the next batch:

1. This guide: responsibilities, architecture, Ruby conventions, error handling, execution protocol.
2. [BASELINE.md](BASELINE.md): what exists, what was verified, and what remains uncertain.
3. [VISUAL_CONTRACT.md](VISUAL_CONTRACT.md): the design that must survive migration.
4. [IMPLEMENTATION_TASKS.md](IMPLEMENTATION_TASKS.md): ordered application tasks with acceptance criteria.
5. [PLATFORM_TASKS.md](PLATFORM_TASKS.md): resilience, observability, durable processing, experiments, database availability.
6. [OPERATIONS.md](OPERATIONS.md): Windows commands, runtime/source consistency, safe verification and Git.
7. [PROGRESS.md](PROGRESS.md): current task, review cycles, blockers and evidence.

Use [IMPLEMENTER_PROMPT.md](IMPLEMENTER_PROMPT.md) and [REVIEWER_PROMPT.md](REVIEWER_PROMPT.md) to start the two agents. Do not ask the reviewer to implement the same feature concurrently. One writer owns a batch; the reviewer reads its exact diff and evidence. Reviewer acceptance is scoped to that batch and version.

The initial B00/B01 reconciliation is complete. Start from the earliest incomplete item in `PLATFORM_TASKS.md` or `IMPLEMENTATION_TASKS.md`; current scheduling and Notice workflows have live verification evidence. Do not restart accepted authentication or workload work, and do not jump directly to microservices or database replication.

## 2. Fixed user decisions

- Continue the full React-to-Rails migration in `apps/schedule_web`, preserve its existing visual implementation, and retain the API as the owner of business data.
- Ruby request handling and supported I/O concurrency use Fibers. CPU-heavy Ruby processing may use bounded Ractors in workers after compatibility and performance checks. A Ractor is not a durable job queue.
- Keep the completed Excel migration worker intact. Do not rewrite its processing pipeline to demonstrate a pattern.
- Do not add tests or test files. Use syntax checks, framework checks, targeted live requests, manual/browser walkthroughs, and independent review. Do not delete existing tests in sibling repositories.
- Work in the existing Windows/PowerShell workspace. Secrets already configured locally remain outside version control and documentation.
- Implement small coherent batches. Correct reviewer findings at most three times per batch; then record remaining defects and continue only work that does not depend on them. Three failures do not turn a defect into acceptance.
- Rehearse infrastructure locally in isolated resources first. The production environment, operational owners, recovery objectives, retention policy and alert destinations are later decisions; they do not block independent local work.
- Do not remove `apps/frontend` until every required flow has current Rails parity evidence and review acceptance. Preserve independent Git repositories and unrelated worktree changes.
- The requested initial commit captured the `schedule_web` baseline and this handoff on local `main`. Later commits implement and verify the Notice workflow, observability overlay and scheduling edits; inspect current Git history and runtime state instead of relying on this dated baseline. No remote is configured at preparation time.

## 3. Repository ownership

Assume the workspace path is `C:\Users\Asus\Desktop\milk_schedule`, but resolve it at startup; do not hard-code this path into application code.

| Directory | Responsibility | Agent boundary |
| --- | --- | --- |
| `apps/schedule_web` | Rails 8, ERB, Hotwire/Stimulus, Falcon, user session, HTTP gateways, presentation, resilience | Primary repository. No direct business SQL. |
| `apps/api_geteway` | Hanami API, ROM/Sequel, PostgreSQL business state, authorization, scheduling rules, audit and Outbox | Change only when the current task needs an API capability or contract correction. Separate Git status/diff/commit. Keep the existing spelling. |
| `apps/frontend` | Existing React admin/public behavior and migration reference | Read to inventory behavior. Do not port React implementation mechanics or erase it early. |
| Root Compose/config and `schemas/avro` | Cross-service runtime and event contracts | Separate parent repository. Infrastructure tasks may need coordinated changes. |
| Excel/media workers | Existing processing services | Preserve Excel work; inspect integration boundaries before any change. |

The initial nested commit cannot reproduce the entire multi-repository workspace by itself. Root Compose, the API's uncommitted changes and database contents are separate dependencies. Record their status; never imply a nested commit included them. The historical evidence bundled under `evidence/` is a dated snapshot of previous reports, not a substitute for current source or runtime.

## 4. Architecture and request lifecycle

```mermaid
flowchart LR
  Browser[Browser: Russian HTML and Stimulus] --> Controller[Rails controller]
  Controller --> Contract[Input contract]
  Controller --> Operation[Use-case operation]
  Operation --> Gateway[API gateway]
  Gateway --> Resilience[Timeout / retry / breaker / optional cache]
  Resilience --> HTTP[async-http client]
  HTTP --> API[Hanami authorization + business operation]
  API --> Database[(PostgreSQL)]
  Operation --> Presenter[Pure presenter]
  Presenter --> ERB[ERB view]
  ERB --> Browser
```

This diagram shows dependency responsibility, not a claim that every existing action already uses a separate contract. For a new mutation, follow the full boundary. Avoid an abstract base class solely to make a diagram look uniform.

**Controller:** owns HTTP parameters, permitted input, current session access, redirect/render/status and locale messages. It calls the operation once, maps its result, and creates a presenter for a rendered workspace. It must not build SQL, decode JSON:API, calculate schedule conflicts, or call HTTP directly. A `before_action` redirect must halt dependent work. A normal successful mutation redirects with `303 See Other` to a safe internal GET URL. Validation rendering normally uses `422`; conflict handling uses the API's explicit failure and refreshes relevant state.

**Contract:** turns untrusted form strings into typed values and reports field errors. Strong parameters only allow fields; they do not prove the fields are valid. Keep create/update differences and optional/null semantics explicit. An empty string is not automatically zero. A valid integer is not automatically an authorized identifier. API contracts and authorization remain authoritative even if the UI validates first.

**Operation:** owns one user intention, such as placing a recommendation or loading a Notice workspace. It coordinates gateways, dependencies, and explicit partial outcomes. It returns data/results without rendering HTML. Independent I/O may run concurrently; writes with dependencies must stay ordered. An operation that starts a child task must join it before returning. Do not store request data on shared singleton objects.

**Gateway:** knows verified paths, HTTP verbs, request envelopes, response status and response normalization. Every outbound call passes through `Resilience::Call` and `Gateways::HttpClient`. Gateways do not decide user-facing wording. Private reads normally use `cacheable: false`. Mutations use `cacheable: false, attempts: 1` unless an end-to-end idempotency contract has been implemented and reviewed. A network failure after a write is an unknown outcome; it is not proof that the write did not commit.

**Entity:** a small typed domain/presentation value when useful. It receives normalized hashes, not raw JSON:API documents or controllers. Do not add entities for every hash if they provide no invariant or clarity.

**Policy:** pure decisions such as visible actions, navigation, or which controls a role can use. API authorization checks the real write. Hiding a button is not access control. Do not recreate the full database scope engine in Rails.

**Presenter:** accepts operation outcomes and already loaded data. It formats labels, links, dates, selected rows, permissions and state predicates. It performs no network I/O. Views should not unwrap monads, traverse JSON:API relationships, query a container, or rescue exceptions.

**ERB and Stimulus:** ERB renders server-authoritative state with escaped values and real form/link semantics. Stimulus adds interaction: search affordances, dialog behavior, selection and keyboard-equivalent drag actions. Keep data persistence and authorization in server operations. Do not move a use case into a giant controller or JavaScript file because the page is complicated; divide by independent behavior with explicit inputs.

On the API side, follow the existing slice: route -> action -> contract/authorization -> operation/query -> repository/relation -> serializer. Domain transactions belong there. Rails cannot make two API requests atomic by surrounding them with a local Ruby block. If a teacher update and room update must become all-or-nothing, create an API command with one transaction; until then preserve the existing explicit partial-commit UI.

## 5. Concrete Ruby and dry-rb conventions

These examples teach local syntax. They are illustrative fragments, not files to paste without inspecting a neighboring implementation and the locked dependency version.

```ruby
# frozen_string_literal: true

module Operations
  module Admin
    class LoadExample
      include Dry::Monads[:result]

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.example"])
        @gateway = gateway
      end

      def call(access_token:, id:)
        return Failure(:invalid_request) unless id.is_a?(Integer) && id.positive?

        result = @gateway.find(access_token:, id:)
        return result if result.failure?

        outcome = result.value! # Only safe after the failure guard.
        Success(outcome)
      end
    end
  end
end
```

- `module` gives a namespace; `class` defines behavior and instances. Match both to the filesystem path.
- `@gateway` is instance state. Do not put `@access_token` on a reused gateway; pass it to each method.
- `access_token:` is a required keyword argument. `access_token: nil` is optional. Ruby 3.4's `access_token:` at a call site forwards the local variable of that name; it does not obtain a token magically.
- A symbol such as `:invalid_request` is a stable machine value. Translate it through an explicit allowlist into a Russian UI message.
- `Success(value)` and `Failure(reason)` are different branches of a result. `value!` raises on failure. `result.failure` returns the failure payload; it may be a structured value, not always a symbol.
- `Data.define(:a, :b)` is a concise immutable value container for the fields themselves; nested arrays/hashes are not automatically deeply immutable or Ractor-shareable. Existing resilience outcomes use keyword `Struct` classes. Preserve those APIs.
- `&.` skips a method call when its receiver is nil; it does not validate a wrong-shaped hash or string. `to_i` can silently turn invalid input into `0`; use contracts at boundaries.
- `Hash#fetch` raises for missing keys and is suitable after a validated required contract. `dig` returns nil on a missing branch but can still fail on an incompatible container. Do not use either as a substitute for validating arbitrary upstream JSON.
- `freeze` on a hash is shallow. Use explicit shareable values only at a Ractor boundary; do not deep-freeze live Rails session or framework objects.
- `rescue` should catch the errors this boundary can classify. A broad rescue around a whole controller hides coding bugs. Preserve exception visibility through safe operational logs, while returning a controlled UI failure.
- The repository includes `dry-operation`, but many current operations use plain `call` plus `Dry::Monads`. Do not invent its DSL or migrate every operation just to use the dependency. Read installed documentation/source before using a new API.

Example typed form contract:

```ruby
class SelectionContract < Dry::Validation::Contract
  params do
    required(:teacher_id).filled(:integer, gt?: 0)
    required(:semester_id).filled(:integer, gt?: 0)
    required(:period).filled(:string, included_in?: %w[semester lecture_week credit_week exam_session])
  end
end
```

Keep Rails `ActionController::Parameters` conversion narrow (`permit(...).to_h`) before calling a contract. Never pass `to_unsafe_h` or accept an arbitrary model name, method name, URL or database column from the browser. Contract success does not prove that a teacher exists or that the semester belongs to the selected context; the operation/API must check those relationships.

## 6. Autoloading and dependency registration

`app/lib` is a Rails autoload **root**. Thus `app/lib/gateways/admin/notice_gateway.rb` defines `Gateways::Admin::NoticeGateway`. It does not define `Lib::Gateways` or `App::Lib`. A direct `app/gateways` directory would itself become a root and change the expected namespace; do not introduce it.

Controllers use the existing path convention: `app/controllers/admin/notice/show_controller.rb` defines `Admin::Notice::ShowController`; its view is `app/views/admin/notice/show/show.html.erb`. Follow neighboring route and template resolution instead of guessing conventional names that differ from this repository.

Add gateways to `config/initializers/container.rb` with lazy registration, matching the existing syntax. Initializers must not eagerly instantiate reloadable `app/lib` classes before the autoloader is ready. Use the established lazy block or `config.to_prepare` pattern where needed. Do not add manual requires for every app class to conceal a wrong namespace. Run `bin/rails zeitwerk:check` after path/constant changes.

Add each upstream action key to `Resilience::Call::KNOWN_KEYS`, even before that gateway is exercised, so readiness diagnostics can enumerate it. This registry is not an authorization list. Keep breaker keys bounded and stable; do not use user IDs or raw URLs as breaker names.

## 7. HTTP and JSON:API boundaries

Read `app/lib/gateways/http_client.rb`, `base_gateway.rb`, `json_api.rb`, the relevant API route, action, contract and serializer before implementing a gateway. The custom HTTP client returns `Response(status:, body:)`, closes its underlying response, and turns upstream 5xx/transport failures into resilience errors. Do not assume it behaves like Faraday, fetch, or Net::HTTP.

The API often returns JSON:API, but not universally. Notice returns `{meta, rows}`. A JSON:API collection might look like this schematic data:

```json
{
  "data": [{
    "type": "teachers", "id": "17",
    "attributes": {"last_name": "Иванов"},
    "relationships": {"post": {"data": {"type": "posts", "id": "2"}}}
  }],
  "included": [{"type": "posts", "id": "2", "attributes": {"name": "Доцент"}}]
}
```

`Gateways::JsonApi.collection` flattens singular included relationships into hashes; it currently skips to-many relationship references. It is not a full schema validator or a safe general recursive graph loader. If a flow needs a to-many relation, implement a bounded explicit normalization and validate it. Prevent cycles/depth explosions in untrusted included relationships. Use stable `(type, id)` identity; do not merge objects based only on a coincidentally equal numeric ID.

At an upstream boundary, validate the top-level object, `data`/`rows` type, required identity fields, collections and relevant metadata. Handle JSON `null`, arrays where objects are expected, malformed JSON, wrong resource identity, missing relationships and non-JSON error bodies. Normalize once; do not repeatedly parse in presenters and ERB.

Caching round-trips hashes through JSON, so symbol keys can become strings. Existing public presenters/gateways normalize that boundary. Do not use `row[:id]` blindly on a cache hit. A cacheable resilience block must return a JSON-round-trippable plain value, not an HTTP response, entity object or token. Existing uncached admin calls can return the HTTP response inside `Outcome::Fresh`, then map its status and parse outside the resilience block. Preserve their actual return contract; the former README's blanket rule about every block was too broad.

Map status explicitly: `401` session expiry; `403` forbidden; `404` not found only if the route/resource was verified; `409` conflict where the API returns it; `422` validation; 5xx/timeout/invalid response unavailable. Check actual gateway conventions before adding another failure vocabulary. Do not report a 404 from a nonexistent endpoint as an empty teacher list.

`BaseGateway#query_string` currently uses `URI.encode_www_form`. Scalar maps work; arrays and nested filters need deliberate encoding that the actual API parser accepts. Never assume Rails `groups[]`, JSON arrays and comma-separated strings are interchangeable. Encode user search text; do not concatenate it into query strings or SQL.

## 8. Sessions, permissions and safety of writes

Browser JavaScript must never receive access/refresh tokens through localStorage, HTML attributes, URLs, logs or a shared data cache. Follow `Session::TokenStore`, `Session::Credentials`, `Session::Refresh`, `Current` and `ApplicationController`. **Actual baseline:** TokenStore writes token payloads into Rails session, and a live runner confirmed `ActionDispatch::Session::CookieStore`. The browser carries encrypted/signed session contents; this is not an opaque identifier pointing to server-side tokens. Historical plans claiming server-side storage are inaccurate. P01 must design and migrate to opaque server-side credential storage before relying on cross-request refresh leases or server-side session revocation. Preserve cookie flags, rotation, expiry, logout and a deliberate old-cookie migration/sign-out policy.

Required-password-change accounts must reach the password page before other protected work. The API's authoritative account state after refresh matters; a previously rendered page or stale role claim must not grant writes. `Current.refresh_result` only coalesces within one request; it is not proof of a process-wide or Redis-backed refresh lock. Cross-request refresh races are a later hardening task.

Admin responses use `Cache-Control: no-store, private`. Keep CSRF protection on forms, and use same-origin internal return paths. Never allow a browser-controlled `return_to` to become an external redirect. The active CSP lives in `config/initializers/security_headers.rb`; the similarly named scaffold file is commented. Do not disable CSP with `unsafe-inline` to make a new interaction work. A future security review should assess the current session-derived nonce fallback; its presence alone is not proof of a fresh nonce per response.

API authorization source: `apps/api_geteway/slices/admin/authorization/policy.rb` and associated action guards/scoped resolvers. Staff reads intentionally have broad visibility. Writes depend on role, operation, and actual entity scope. Do not add a blanket faculty read filter because the account is a faculty admin; that changes current product behavior. Teacher self-service must resolve its linked identity on the server and cannot accept another teacher's ID as authority. Student account creation existing in the API does not prove student cabinet UI exists.

For scope-changing writes, validate both the current and new owner. Multi-group events can involve several faculty/department owners. Check every load requirement/group/teacher membership/room reference required by the command. Account creation/scope replacement is transactional, and account updates reject self-lockout and removal of the last active super-admin; preserve those guards. Existing access JWTs remain valid until expiry after an account status/role change, while refresh rotation rechecks account status. Never trust signed recommendation payloads as authorization: signatures protect client tampering, while the API must revalidate current feasibility and permissions.

Always distinguish:

| Outcome | Required behavior |
| --- | --- |
| Rejected before mutation | Keep valid form fields, show specific safe error, correct and resubmit. |
| Whole command committed | Re-read authoritative state, show success, clear only the submitted editor. |
| One of several independent commands failed | Report succeeded/failed IDs, preserve retry context for failed items only. |
| Teacher committed, room failed | Show partial success, retain the committed teacher, report room failure and reauthentication if needed. |
| Timeout/disconnection after sending a write | Treat result as unknown, read back or use an idempotency key; do not automatically replay. |

Transactions, unique constraints and idempotency belong in the API/database, not in a disabled button. A disabled button improves UX but does not prevent duplicate requests from another tab, retry or process.

## 9. Concurrency and capacity

Falcon serves requests using Fibers and async-aware I/O. A Fiber is cooperatively scheduled execution: it gives other work a chance when it reaches a supported yielding operation. It does not make arbitrary CPU work parallel. Independent reads can overlap; dependent reads must wait for their prerequisites. Keep fan-out bounded, preserve result keys, apply total time budgets, and join/cancel children correctly when a parent fails.

Use existing `Async::Task` and async HTTP/Redis clients. Do not introduce unexamined blocking clients into the request path. Scheduler support depends on the concrete operation/driver; ordinary file operations and native extensions are not automatically nonblocking merely because code is inside a Fiber. Measure file I/O behavior and move blocking/CPU-heavy work to a worker when needed. See [Ruby Fiber scheduler](https://docs.ruby-lang.org/en/3.4/Fiber/Scheduler.html).

A Ractor can run isolated CPU work in parallel, subject to sharing and library constraints. Use a bounded worker-owned pool, immutable/plain inputs, explicit results, deadlines and failure handling. Do not send Rails controllers, open DB/Redis/HTTP connections or mutable framework objects to it. Durable work needs persistence, acknowledgement and retry outside the Ractor. Compare with process workers if a native dependency is incompatible. See [Ruby 3.4 Ractor](https://docs.ruby-lang.org/en/3.4/Ractor.html).

Do not replace API Puma or database pools as an incidental Rails change. Fiber count, worker processes, HTTP/Redis pools, API concurrency and DB connections must be sized together. Ten thousand waiting Fibers can still exhaust memory or downstream connections. Benchmark a realistic bounded scenario before tuning.

## 10. How to execute one task

1. Read `PROGRESS.md`, then the selected task card and exact source files. Capture all involved repository statuses before changing anything.
2. Write a short batch intention: task/subtask ID, user-visible result, files likely touched, route/contract evidence, dependent work and checks. Explain material assumptions. Ask only for genuinely missing product/operational decisions; continue independent work while waiting.
3. Read both frontend behavior and current API. Record verb/path, role, body envelope, required fields, success/error shapes, pagination and mutation atomicity. If the endpoint is missing, write that fact and implement the API prerequisite first. Do not guess.
4. Implement a narrow vertical slice through the existing layers. A single working resource is preferable to 19 half-implemented generic screens. Extract shared behavior only after two concrete uses show the same contract.
5. Verify the exact changed version with relevant syntax/framework checks and live/manual scenarios. Record what ran, result, source/container identity, screen sizes, role, data cleanup and limitations. A page returning 200 is not proof of working assets, authorization or writes.
6. Ask the independent reviewer to inspect the exact batch. Give scope, diff, contract evidence, checks, screenshots and known gaps. The reviewer must look for counterexamples rather than accept the implementer's summary.
7. Fix findings within scope and rerun only affected checks. Increment the correction-cycle counter after each submitted correction set, not after every edited line. At cycle three, preserve unresolved findings and dependent blocks explicitly.
8. Update progress with `accepted`, `partial`, `blocked` or `deferred` and evidence references. Commit only the owned changes in each affected repository when authorized by the ongoing implementation task; never include unrelated files. Report the actual repository and commit IDs.

Do not use `complete` as shorthand for source written, syntax passed, one screenshot, or historical reviewer acceptance. Each task has multiple acceptance dimensions. Unavailable Docker/network/credentials mean the relevant check is unverified; they do not justify inventing results or repeatedly asking to perform actions already authorized.

## 11. Anticipated agent mistakes and corrections

| Tempting shortcut | Required correction |
| --- | --- |
| “REST resources must have a show route.” | Check `config/routes.rb`; most API resources do not. Notice is a report endpoint with a `{meta, rows}` response, not a conventional resource show route. |
| “A cached response is the same shape as a fresh response.” | Check JSON key normalization and stale timestamp rendering. |
| “The UI denied access, so the operation is secure.” | Send a direct out-of-scope API request with an appropriate disposable account and prove rejection/no mutation. |
| “All POST calls are writes and all GETs can use replicas.” | Route by operation semantics; authorization reads and freshly written state require stronger consistency. |
| “An empty array makes errors easier to render.” | Preserve unavailable/forbidden/not-found separately from a successful empty result. |
| “Rescue StandardError and return success to keep the page alive.” | Return a typed failure, log a safe error class/correlation, and surface partial state. |
| “Ractor.new means the job will finish after restart.” | Persist a job/event and acknowledge after durable completion. |
| “Outbox plus Redis PUBLISH gives exactly-once delivery.” | Pub/Sub is not durable acknowledgement; design replay and idempotent consumers. |
| “Just convert the React JSX to ERB.” | Port behavior and information hierarchy; use server state and small Stimulus controllers. |
| “Replace this visual with a standard dashboard kit.” | Extend current tokens, shell, typography and interaction patterns. |
| “Run a generic CRUD generator for every table.” | Inventory real user actions, dependencies and permission tiers; use explicit configurations with allowlists. |
| “A build failure means restart is equivalent.” | Compare host/container source and precompiled assets; report the mismatch. |
| “A foreign key ID can be inferred from a label.” | Submit stable verified IDs, scope selectors and reset dependent choices. |
| “The old report says Complete, so no further check is needed.” | Read its scope/date and repeat checks affected by later changes. |

If the next step cannot be justified in plain English with a concrete outcome and a way to check it, narrow the task before adding code.
