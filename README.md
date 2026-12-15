# schedule_web

Rails 8 + ERB/Hotwire frontend for milk_schedule, served by Falcon on port 3000. It calls the Hanami API in `apps/api_geteway` and owns no business database. The Russian public site and several admin/teacher workspaces exist; remaining React flows are being migrated from the independent `apps/frontend` repository.

Start with the [implementation handoff](docs/handoff/DEEPSEEK_IMPLEMENTATION_GUIDE.md), [baseline](docs/handoff/BASELINE.md), [application tasks](docs/handoff/IMPLEMENTATION_TASKS.md), [platform roadmap](docs/handoff/PLATFORM_TASKS.md), [visual contract](docs/handoff/VISUAL_CONTRACT.md) and [Windows runbook](docs/handoff/OPERATIONS.md). The [progress ledger](docs/handoff/PROGRESS.md) is the continuation entry point. Copy-ready [implementer](docs/handoff/IMPLEMENTER_PROMPT.md) and [reviewer](docs/handoff/REVIEWER_PROMPT.md) prompts are included.

## Architecture

Controllers handle HTTP/session boundaries and call contracts/operations. Operations coordinate API gateways. Gateways use `Resilience::Call` and `Gateways::HttpClient` with async HTTP; pure presenters format results for ERB. Policies handle UI decisions; API authorization remains authoritative. Business transactions, repositories and migrations remain in the API.

Namespaced layers live under `app/lib/{gateways,operations,contracts,entities,policies,presenters,resilience,session}`. `app/lib` is an autoload root: `app/lib/gateways/foo.rb` defines `Gateways::Foo`. Register dependencies lazily and run Zeitwerk after namespace changes. Preserve Fiber-isolated request state under Falcon.

Public cached calls return plain JSON-round-trippable data with explicit fresh/stale outcomes. Private reads normally disable caching; mutations also use one attempt. Uncached admin gateways may map an HTTP response after the resilience call. Presenters must not perform I/O. Current token payloads live in Rails encrypted CookieStore; opaque server-side storage is planned hardening, not implemented baseline behavior.

## Visual and runtime conventions

UI is Russian; documentation/agent communication is English. Preserve Unbounded/Manrope typography, public ink/velvet/almond tokens, dark admin sidebar and component-scoped CSS. CSS imports follow `@import url("components/_name.css");` so the current Propshaft pipeline fingerprints them correctly.

Production assets are compiled into the image. Build/recreate is the normal update path; restart alone does not apply host files or compile CSS/JS. Previous runtime checks used selected file copies because image metadata requests timed out. Read the baseline/runbook before claiming which version is running.

From the workspace root, after local configuration and build-context exclusions are inspected:

```powershell
docker compose build schedule_web
docker compose up -d --no-deps schedule_web
docker compose exec -T schedule_web bin/rails zeitwerk:check
```

`/up` is liveness; `/readyz` reports readiness/dependency state. API/Redis URLs and settings live in `config/initializers/settings.rb`; production also needs `SECRET_KEY_BASE`. Active CSP/security headers are in `config/initializers/security_headers.rb`. Real env values, decryption keys and browser state remain outside Git and Docker build context.

## Status and verification

AdminNotice is unfinished, full schedule/resource/calendar/account parity remains, and infrastructure experiments are planned. The handoff lists API authorization/data-integrity prerequisites before further mutations. Initial source capture is not production-readiness certification. The reviewed B00 batch added and passed the CI scanners/linter on the host; a reproducible image build remains blocked by Docker Hub metadata timeout.

Do not add tests/test files under the current user instruction. Use syntax/framework checks, controlled live/browser verification and independent review. Preserve Excel, unrelated worktree changes, independent repositories and data volumes. Retire React only after the parity gate.
