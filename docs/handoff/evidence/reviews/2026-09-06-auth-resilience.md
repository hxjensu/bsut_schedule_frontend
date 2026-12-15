# Auth resilience foundation review

Date: 2026-09-06. Reviewer: independent `review_resilience_batch` agent. Verdict: accepted after one correction; live runtime verification pending. This is not approval of full migration completion.

## Changed files

- `apps/schedule_web/app/lib/gateways/auth_gateway.rb`: sign-in, refresh and logout pass through uncached resilience calls with one attempt; existing result interface preserved; upstream throttling maps to service unavailable.
- `apps/schedule_web/app/lib/resilience/call.rb`: complete gateway registry, settings passed to breaker/cache, configurable retry attempts, one deadline around upstream attempts/backoff, safe error-class logging.
- `apps/schedule_web/config/initializers/redis.rb`: remove arbitrary exception messages from Redis failure logs.
- Full migration plan and runtime/platform roadmap saved under `docs`.

## Review correction

Attempt 1 found that an outer `Async::TimeoutError` could be rescued by RetryPolicy, permitting a new attempt after the deadline had fired. Corrected with `Call::DeadlineExceeded < StandardError`, explicitly passed to Async's timeout boundary and rescued as `:timeout`. Installed Async 2.42.0/2.44.1 signatures support the custom exception argument. Reviewer re-read the corrected code and found no remaining introduced blocker.

## Verification performed

- `bundle check`: dependencies satisfied for the local Rails bundle.
- `ruby -c` on all three changed Ruby files: syntax OK.
- `bundle exec rails zeitwerk:check`: application eager loading passed, repeated after the deadline correction. Used development configuration with local placeholder API/Redis endpoints; no production secrets required.
- Reviewer inspected callers, error/result compatibility, cache disabling, no retry of auth mutations, gateway registry coverage and roadmap claims.
- No tests were written. No production service or database was modified.
- Docker Compose inspection failed inside and outside the sandbox because Docker Desktop's Linux engine pipe is absent. No live outage, Redis-state, browser or Compose deployment success is claimed.

## Existing follow-ups retained in the migration scope

1. The total deadline covers upstream attempts and backoff only. Breaker/cache Redis work is outside that boundary; Redis semaphore acquisition is outside its own timeout. Bound pool waits and distinguish request budgets from upstream budgets.
2. Breaker state changes are non-atomic and have no coordinated half-open probe. Concurrent late success can erase a newer failure state. Implement and verify coherent cross-process transitions.
3. Session refresh clears the local session on temporary upstream failure. Preserve recoverable state while continuing to deny protected requests until authentication is valid.
4. Admin room gateway authorization failures count as breaker failures, and stale authorized data can survive permission changes. Rework authenticated read/cache policy before extending admin data access.
5. Runtime gates: actual auth success/invalid credentials/rate limit, stalled/refused upstream, open-breaker rejection without outbound HTTP, recovery, no token caching or duplicate refresh, local logout during upstream failure, and request-level latency including Redis degradation.

Next implementation: complete endpoint/contract/permission mapping for the missing staff flows, then password rotation and role-scoped workspace entry, with these foundation follow-ups addressed before adding shared authenticated caching.
