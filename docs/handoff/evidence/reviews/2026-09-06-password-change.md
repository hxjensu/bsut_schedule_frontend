# Password-change migration review

Date: 2026-09-06
Verdict: accepted after one correction.

## Reviewed scope

The independent review covered the Rails password-change contract, gateway, operation, controllers, session credential/token storage, forced-rotation routing, rate limit, Russian view and styles. The reviewer checked session fixation, local redirect safety, secret handling, malformed upstream responses and temporary dependency failures.

## Correction applied

`Session::Credentials.from_tokens` now rejects a non-Hash upstream response before accessing token keys. This turns malformed responses into a controlled unavailable state rather than an unexpected exception.

## Verification evidence

- `bundle check`, Ruby syntax, `rails zeitwerk:check`, Docker image build and asset precompile passed.
- A disposable scheduler account was forced through login, guarded navigation, mismatch validation, successful change, continuation and logout.
- The former password was rejected and the replacement credential was accepted.
- Desktop 1440×900 and mobile 390×844 Playwright walkthroughs passed; the validation alert received focus and no horizontal overflow was present.
- The successful state produced no browser console errors or warnings. Disposable database rows and Redis refresh tokens were removed afterward.

## Existing follow-ups outside this batch

- Existing access tokens remain valid until their short expiry after a password change; refresh tokens are revoked.
- Refresh coordination is per request rather than cross-request.
- Breaker storage/semaphore work is outside the upstream deadline and half-open behavior is not atomic.
- Authenticated room caching and authorization failures need a separate policy pass before shared authenticated caching is expanded.
