# Admin shell and audit overview review

Date: 2026-09-06
Verdict: accepted after one review/fix cycle.

## Delivered behavior

Rails now owns the staff layout and the super-admin overview. Authentication redirects a super-admin into Rails, the page requests real audit data through an uncached resilience gateway, and the journal supports entity filtering, pagination and a contextual detail inspector. Authenticated admin responses use `no-store, private`.

## Review corrections

1. The API had stored Hash snapshots as JSON strings inside JSONB. New writes now persist objects, and the Rails boundary safely parses existing string objects while rejecting arrays and scalars.
2. Recursive payload redaction now masks password, token, secret, digest, authorization, cookie, session, credential, API-key and private-key families before rendering.
3. Only `super_admin` accounts are sent to or shown the audit overview until role-appropriate Rails destinations exist.
4. The tablet sidebar keeps readable labels rather than requiring users to infer unfamiliar icons.

## Evidence

- `bundle check`, Ruby syntax and `rails zeitwerk:check` passed.
- Anonymous `/admin` redirects to authentication; the supplied super-admin account lands on `/admin` and receives real audit rows.
- Filtering by `rooms` returned the two matching live rows.
- A legacy snapshot event rendered its payload and seven changed fields.
- Desktop 1440×900, mobile 390×844 and tablet 768×900 were inspected. Mobile and tablet document width matched viewport width; browser console errors and warnings were zero after the final render.
- Independent re-review found no remaining blockers.

## Build limitation

Docker Registry metadata was unreachable, including through the provided process-only proxy, so a clean base-image build could not be repeated. The existing healthy container was updated from the workspace, assets were clobbered/precompiled inside it, both Rails/API services were restarted, and all live evidence above used that code. A clean Compose build remains required once registry access returns.
