# Admin workload batch review

Date: 2026-09-07
Verdict: accepted after one correction cycle

## Delivered

- Added the Rails faculty and department workload workspace with URL-addressable semester, faculty, department, group and activity context.
- Added bounded workload search, 30-row display pagination, explicit unavailable and empty states, and responsive table cards.
- Added transactional per-group load creation, department-scoped teacher selection, bounded server-side room search, and teacher/room assignment editing.
- Routed private reads through uncached circuit breakers and writes through a single-attempt breaker.
- Added exact `kafedra_id` filtering for teacher memberships and escaped room search across room and building identifiers.

## Review corrections

The first review rejected the batch because multi-group creation stopped at the first
failure and lost safe retry state, number-only rooms appeared unassigned, and a committed
teacher change could be hidden when the subsequent room request returned `401` or `403`.
The correction attempts every selected group, returns structured succeeded/failed IDs,
reopens the editor with only valid failed groups selected, renders room name and number
fallbacks, and represents every post-teacher room failure as a partial commit while still
clearing expired sessions and preserving the safe return path. The reviewer accepted the
corrected implementation.

## Verification

- Ruby syntax passed for all changed API and Rails files; Rails `zeitwerk:check`, route generation and locale parsing passed.
- Live API reads confirmed department-filtered teacher memberships and bounded room search.
- A live browser walkthrough created a disposable group workload, assigned a department teacher and searched room, confirmed both in the refreshed table, and removed the disposable load. The group returned to its original empty state.
- Search reduced a 132-row department load to 12 matching rows; pagination rendered 30 of 132 rows across five pages.
- Desktop at 1280×900 and mobile at 390×844 passed without document overflow after correcting the mobile table layout. The browser console reported no errors or warnings.
- No test files were added, following the project instruction.
