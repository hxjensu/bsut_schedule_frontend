# Teacher self-service review

Date: 2026-09-06
Verdict: accepted after two review/fix cycles.

## Delivered behavior

Rails now provides a private teacher cabinet with URL-addressable schedule, workload and department sections. Semester selection uses visible links, the schedule groups real recurring events by weekday, the workload exposes assigned, completed and remaining hours, and department membership shows employment type. Each region has an explicit empty or unavailable state, authenticated responses are private and non-cacheable, and teacher login and the public account dialog both link to the cabinet.

The API now exposes `GET /admin/me/semesters`. It derives `teacher_id` exclusively from the verified JWT, joins semesters through the caller's teaching assignments, and remains a read-only self-service capability. The existing schedule, load and department endpoints continue to enforce the same identity boundary.

## Review corrections

1. Normal `scheduled` events are no longer styled as changes; only manual, modified, cancelled or transferred events receive the marker.
2. The Rails gateway validates successful profile, JSON:API collection, included relationship and workload shapes. Malformed `200` responses degrade to `:upstream_unavailable` instead of raising a view error.
3. Invalid numeric workload values fall back to zero at the presentation boundary.
4. Teachers now have a visible cabinet link in the signed-in public account dialog.
5. “Today” and its day highlight apply only when the selected semester is the current academic semester.

## Evidence

- Ruby syntax checks passed for all added API and Rails Ruby files; the teacher locale parsed successfully.
- Hanami registered `/admin/me/semesters`, and its repository returned only semester IDs `1`, `2` and `8` for linked teacher `1`.
- Rails `zeitwerk:check` passed in the running container after the final changes.
- Live teacher API requests returned `200` with three scoped semesters, two schedule rows and one workload row. The same teacher received `403` from the full admin semester endpoint and from a schedule write attempt.
- Malformed successful profile and workload payloads mapped to `:upstream_unavailable`; an invalid decimal mapped to `0.0`.
- Browser walkthroughs covered schedule, workload and departments at 1280×900 and 390×844. Document width matched viewport width in every case, Russian labels and semantic headings/table structure were present, and no application console errors occurred.
- The temporary local verification password was restored; a final BCrypt comparison confirmed it was inactive.

## Build limitation

Docker Registry metadata remained unreachable, so a clean base-image build could not be repeated. The existing healthy API and Rails containers were updated from the workspace, Rails assets were precompiled, both services were restarted, and their live health checks passed.
