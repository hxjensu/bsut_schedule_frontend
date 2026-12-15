# Application implementation task cards

This is the ordered migration backlog. Complete small sub-batches, not this entire file in one change. Every card inherits the execution/review/verification rules in the main guide. Each accepted sub-batch needs an entry in `PROGRESS.md` identifying exact files, actual API contract, runtime source, scenarios, cleanup and reviewer verdict. “API available” is never equivalent to “Rails flow complete.”

## Shared acceptance contract

For every mutation: demonstrate valid success and authoritative read-back, invalid input with preserved safe state, forbidden/out-of-scope direct request with no mutation, duplicate/unknown-result behavior, expired session routing, and cleanup of agent-owned data. For every read: demonstrate loaded/empty/unavailable and invalid identity/context, pagination/search bounds and no private caching. For every UI: run the visual contract on changed/shared pages. Run only checks relevant to the batch; no new tests or test files.

Rollback means reverting the batch's source/config and, where applicable, undoing only its own disposable data. It does not mean deleting arbitrary database records or reversing migrations blindly. Expand/contract database changes must preserve old code compatibility during transition. A committed business mutation may require an explicit compensating command, not a source revert.

## B00 — Reconcile the baseline and operational commands

**Prerequisites:** read guide, baseline and operations runbook. **Sources:** Gemfile/lock, Dockerfile, `.github/workflows/ci.yml`, `bin/`, Rails routes, active initializers, root Compose, copied historical reviews.

1. Capture each repository status and current branch/HEAD. Locate applicable `AGENTS.md` instructions. Preserve untracked/dirty work owned by others.
2. Resolve source/container differences. Prefer a normal build/recreate of only the affected service. If network prevents it, record a temporary explicit file-copy/precompile procedure and inspect actual files inside the container.
3. Run baseline Ruby syntax, Rails route loading, Zeitwerk, locale parsing and asset loading checks. Do not interpret a successful check of an old container as a host-source check.
4. Reconcile stock CI scripts with actual dependencies. Decide whether to add compatible pinned development tooling or remove obsolete invocations. Inspect `bin/setup`, server wrappers and `.rubocop.yml` references before claiming a runnable clean checkout. Keep the no-new-tests constraint.
5. Record missing infrastructure configuration and local prerequisites without copying `.env.local`, credentials, proxy URLs or browser state.
6. Capture representative rendered baseline screenshots with provenance. Record unfinished Notice separately. Do not overwrite source to match a stale container.

**Accept:** documented reproducible start/check commands, honest baseline gaps, no unrelated reset, and a reviewer can distinguish host source from runtime. **Likely mistake:** updating every dependency at once to fix a scaffold script. **Rollback:** only the small tooling/docs batch; preserve running data.

## B01 — Finish AdminNotice before adding another workspace

**Prerequisite:** B00. **Rails sources:** `app/lib/gateways/admin/notice_gateway.rb`, `operations/admin/load_notice_workspace.rb`, `presenters/admin/notice_workspace.rb`, `controllers/admin/notice/show_controller.rb`, `views/admin/notice/show/show.html.erb`, `_admin_notice.css`, `print_controller.js`, navigation policy/base controller. **Reference:** React `AdminNotice.tsx`, including embedded-teacher mode. **API:** routes; `slices/admin/contracts/teachers/notice_contract.rb`; `slices/admin/repos/teacher_notice_repo.rb`; `lib/api_geteway/queries/teacher_notice.rb`; existing teachers index/serializer/authorization.

**Verified contract snapshot:** `GET /admin/teachers/:teacher_id/notice?semester_id=...&period=...`; kinds `semester`, `lecture_week`, `credit_week`, `exam_session`; response is plain `{meta, rows}`, not JSON:API. Rows include date, weekday, time-slot start/end, call number, groups, activity name, subject name and rooms. The metadata identifies teacher and period boundaries. `GET /admin/teachers/:id` is currently absent.

Split the work:

### B01a — Authoritative identity and report normalization

1. Implement an explicit teacher read endpoint in the API if the existing contracts offer no exact authorized lookup. Reuse the staff read policy and serializer; return 404 for absent identity. Do not bypass through SQL in Rails or scan a truncated list. A new endpoint must have route/action/validation/authorization/serialization evidence before the gateway uses it.
2. Validate positive teacher/semester IDs. Resolve a failed or wrong-identity lookup to nil and a typed failure; never leave the requested ID selected after failure. Update presenter predicates so an ID string cannot conceal failed identity data.
3. Request the report only after teacher and semester are valid. A request for a nonexistent teacher currently can produce a report with `teacher: nil`; make existence behavior explicit in the API and gateway.
4. Validate top-level JSON and all metadata/row fields actually rendered. Reject mismatched teacher/semester/period identity. Preserve a successful empty report as empty. Treat malformed, forbidden and unavailable responses separately.
5. Inspect period discovery: currently group-semesters are discovered from scheduled `event_teachers`, which can mislabel a teacher with assigned but unscheduled workload as having no configured period. Derive relevant groups from authoritative assignment/load relationships, or obtain a deliberate product decision. Do not turn configured-but-empty into unconfigured.

**Accept:** a real selected teacher for each period; invalid/deleted teacher and wrong semester; teacher with load but no events; no-period and configured-empty cases; malformed response; 401/403/outage; no nil crash; Russian actionable states. Use read-only examples where possible.

### B01b — Workspace, embedding and print

1. Preserve searchable teacher choice and semester/period links. Refresh/back/forward keep selection. Clear dependent state when context changes.
2. Add active navigation for workload/Notice through the existing helper/policy. Do not create a second nav implementation.
3. Support the teacher-context use case from the planner without requiring the user to find the same teacher again. A contextual link or reusable server-rendered region is acceptable if it preserves behavior and does not duplicate report logic. Do not introduce an iframe solely to emulate React embedding.
4. Scope print styles to Notice. Restore table/table-row/table-cell display for print if mobile CSS changes it; keep repeating headers and sensible row/page breaks. Print controls/sidebar must disappear only for the intended printed page.
5. Precompile assets and inspect the actual browser/print result, including multipage content and Cyrillic fonts.

**Accept:** the full visual/print checklist, correct route context, useful empty/error print behavior, and no regression on another admin page. **Common mistakes:** count page200 as completion; `window.print()` without print layout checks; show a selection while its teacher lookup failed. **Rollback:** Rails source batch plus compatible API endpoint rollback if unused elsewhere; no data migration expected.

## B02 — Complete the schedule workspace in bounded slices

**Sources:** React `AdminSchedule.tsx`, `workspace/Inspector.tsx`, `SemesterRail.tsx`, `EntityPicker.tsx`, `schedule/`; Rails schedule workspace gateway/load/presenter, signed recommendation and placement operation, views and Stimulus; API `contracts/schedule_events/`, `event_transfers/`, `schedule_recommendations/`, scheduling policies, actions and repositories.

### Active administrator acceptance task — create and edit a lesson

This is the current blocking user journey and takes priority over the remaining migration cards. In the running Rails application, an administrator must be able to select a semester and group, create or select a workload, assign its teacher and room, choose an empty timetable cell, place a lesson, open that exact lesson from the grid, edit its day, time and week, reload the page and see the saved lesson in its new cell. A rejected conflict, validation failure or upstream failure must leave the existing lesson unchanged and keep enough context to correct the request.

Use the older `apps/schedule` project only as an interaction reference: its cell-driven editor makes the distinction between a new and existing lesson explicit and keeps teacher/room selection close to the editor. Do not port its direct model writes, deletion-and-recreation behavior or database assumptions. The current Rails UI must submit typed operations to the Hanami API; the API must authorize affected records and make the schedule mutation and Outbox record atomic.

**Required proof:** walk the rendered browser flow with a real authenticated administrator; capture the resulting event ID and read it back after reload; verify a conflicting edit is rejected without moving the original lesson; verify that workload and selection context survive normal navigation. Do not create disposable user records merely to produce a screenshot—use the controlled mutation procedure and exact cleanup described in the current runbook when fresh data is necessary.

**Verified API families:**

| Intent | Current endpoint family | Important distinction |
| --- | --- | --- |
| Read/create/update/delete recurring events | `/admin/schedule_events` and `/:id` | Inspect body root and deletion scope; “event” versus entire batch matters. |
| Recommendation | `POST /admin/schedule_recommendations` | Candidate suggestion is not a reservation or authorization proof. |
| Placement | `POST /admin/schedule_events/from_recommendation` | Required nested `recommendation`; API must revalidate every submitted ID. |
| Move an occurrence | `POST /admin/schedule_events/:id/transfers` | Separate from editing the recurrence itself. |
| Transfer history / undo | `GET /admin/schedule_events/:id/transfers`, `DELETE /admin/event_transfers/:id` | Undo must preserve unrelated occurrences. |
| Swap occurrences | `POST /admin/schedule_events/:id/swap` | Both source and target must be authorized and conflict checked. |
| Inspect batch | `GET /admin/schedule_events/:id/batch` | Never infer batch scope from one visible group. |
| Teachers / rooms | `/admin/event_teachers`, `/admin/event_rooms` | Check existing max counts, uniqueness and owner permissions. |
| Group grid | `GET /admin/student_group_semesters/:id/schedule` | Group-semester ID is distinct from student-group ID. |
| Room grid / occupancy | `/admin/rooms/:room_id/schedule`, `/occupancy` | Use actual date/week semantics; do not compute availability from visible cells alone. |

Do not invent `/admin/workload/cells` or `/admin/curriculum/bulk` because an old design document mentions them; they are not current routes.

### B02a — Close API scope holes before exposing more schedule commands

Read-only handoff review found these source-level risks; reproduce with disposable scoped data before correction and verify zero writes after rejection:

- `actions/schedule_events/swap.rb` authorizes through the source route ID; target ownership must also be checked before swapping.
- Direct event create and from-recommendation paths need explicit existence, duplicate, scope and `EventLimits::MAX_TEACHERS` checks for every submitted teacher membership. Do not rely only on the load requirement scope or on the separate event-teacher endpoint's checks.
- Batch deletion must resolve and authorize every affected event/group before deleting; one authorized row must not grant permission to delete other departments' batch members.

Keep scheduler/super-admin intended access. For scoped admins verify allowed-in-scope, one unauthorized member among many, moved ownership and forged direct requests. Roll back the entire command including Outbox rows on any failure. Record sources in `slices/admin/authorization/scope_resolver.rb` and the actual operation/transaction boundary. Do not attempt to fix these holes only by hiding Rails buttons.

### B02b — Read/selection/context parity

1. Inventory every visible React action and state. Build a row-by-row parity table: entry, selected entities, request, resulting data, errors, current Rails equivalent.
2. Preserve multi-group selection, focus group, semester and faculty context in URLs. Resolve group-semester IDs authoritatively; never derive one from group ID or course number.
3. Normalize schedule events once for the grid/inspector, including subgroup, recurrence, cancelled/one-off/transferred markers and batch membership. Reuse existing date-resolved API behavior.
4. Ensure large selectors search/page server-side. Invalidate old selected room/teacher when the new context makes it invalid. Prevent late async search results from overwriting a newer query.

**Accept:** reload/back/forward, multiple selected groups, duplicate labels, empty semester, invalid context, mobile/keyboard inspector, no hidden stale data. No mutations needed in this slice.

### B02c — Direct creation and editing

The React `schedule/OccurrenceEditor.tsx` currently edits a full event by deleting and recreating it; deletion can remove its batch. **Do not copy this behavior.** Use/design an atomic API batch update/replace operation that preserves the old schedule on rejection or failure. Additional room/teacher updates must join that transaction or report exact partial state.

1. Read create/update contracts and action behavior field by field; write the exact body envelope into the batch note. Do not assume PATCH replaces all fields.
2. Use a typed form operation. Submit verified IDs, subgroup/date/recurrence choices and only fields allowed by the use case.
3. Validate conflicts in the API transaction. Re-read authoritative data after success; return current conflicts in Russian without losing valid editor input.
4. Address concurrent edits. Prefer the existing version mechanism if present; otherwise design a minimal explicit optimistic concurrency contract rather than silently implementing last-write-wins. Record the decision before adding schema.
5. Recommendation signatures must bind intended context and have an appropriate lifetime. The API still checks current room/teacher/load constraints; an old suggestion can become invalid.

**Accept:** simple event; valid/invalid subgroup; several groups; missing/out-of-scope membership; capacity/time/teacher conflict; stale editor; expired session; unknown-result handling; read-back and cleanup. Do not claim conflict safety from the grid alone.

### B02d — Move, swap, cancel/delete and undo

1. Distinguish recurring-template edits from one calendar occurrence. Make the action's scope visible before submission in Russian.
2. Add an accessible destination picker plus optional drag-and-drop enhancement. Dragging submits the same operation as keyboard selection; do not maintain a separate JS persistence path.
3. Use transfer/swap endpoints and validate source/target dates, both owners and both conflicts. Swaps are atomic API commands, never two independent move requests.
4. Inspect actual cancellation semantics and contracts. If cancellation is represented by a transfer/event flag, use that contract; do not invent a DELETE meaning. Distinguish deleting one record and deleting its batch.
5. Provide transfer history/undo where React supports it. Re-read after rejection/success, keep focus/context and display partial/unknown results honestly.

**Accept:** move out/back, occupied destination, swap with unauthorized target, cancelled instance without deleting series, entire-batch confirmation, transfer undo, multi-group/subgroup boundaries and no leftover disposable rows. If a needed semantic is absent in API, implement that prerequisite as a separate reviewed batch.

### B02e — Period/date integration

Use group-semester periods and `GET /admin/calendar/week_parity`; inspect the existing scheduler's date rules. Do not calculate parity by naive ISO week modulo two or create a client-side semester resolver. Academic year, term, weekday transfers, holidays and specific dates affect visibility. Verify semester boundary, year boundary, each special period, outside-period dates, transferred weekday and frozen/past-date restrictions actually supported by the API. Keep public dates and admin date semantics consistent.

**Rollback for B02:** small source reversions; for temporary events/transfers record exact IDs and reverse in dependency order through authorized API commands. Do not delete a user's schedule to restore a clean screenshot.

## B03 — Reverify teachers and workload, close remaining parity gaps

**Prerequisites:** B00; independent of most B02 UI, but depends on the same API authorization corrections if it uses affected writes. **Sources:** copied teacher/workload reviews, current Rails teacher/workload layers, React `AdminTeachers.tsx`, `teacherConstraints.ts`, `AdminWorkload.tsx`, API teacher-membership migration/policies and group-load/assignment actions.

1. Repeat the previously pending post-correction profile and department mutations against disposable/approved data. Check inherited constraints, individual overrides, toggle races, department removal scope and conflicts. Do not reapply the existing membership migration blindly; inspect migration status.
2. Prove the migration `20260907095000_harden_teacher_kafedra_memberships.rb` works on a fresh disposable database and an upgrade fixture through manual commands when needed. It is already applied to the current running databases; that is not fresh-install proof.
3. Compare workload view behavior to React, especially activity column toggles/matrix versus row filtering, group selection, filters and partial success. Explicitly record any deliberately different UX for review.
4. Fix incomplete teacher-membership pagination and distinguish a failed lookup from an empty department. Bound upstream queries; 30-row display pagination does not limit loading all rows into Rails memory.
5. Preserve the accepted structured outcomes: all selected groups attempted, succeeded/failed IDs, retry selection containing only valid failed groups, and teacher-committed/room-failed state with correct session expiry handling.
6. For ambiguous write failures, read back or implement idempotency before replay. A list called `failed_ids` is not automatically safe to retry after a transport timeout.

**Accept:** current teacher mutation evidence, no lost valid retry state, large membership collection, failed dependency message, exact room number/name fallback, per-group atomicity and verified cleanup. **Rollback:** narrow source fix; preserve existing successful assignments and user data.

## B04 — Reference resources, one dependency group at a time

**Sources:** React `AdminResourcePage.tsx` contains the actual resource configuration and dedicated panels; API `config/routes.rb`, matching `slices/admin/contracts/<resource>/`, actions/repos/serializers, authorization policy. The table below is a UI field snapshot, not a replacement for API required/null/range rules.

| Resource path | Body root | UI fields / dependency |
| --- | --- | --- |
| `faculties` | `faculty` | name, short_name |
| `semesters` | `semester` | start_year, end_year, number; dependent schedules make deletion sensitive |
| `teachers` | `teacher` | last_name, first_name, middle_name, post_id, academic_degree_id, academic_title_id; reuse dedicated teacher editor |
| `posts` | `post` | name, short_name |
| `academic_degrees` | `academic_degree` | name, short_name |
| `academic_titles` | `academic_title` | name, short_name |
| `teacher_on_kafedras` | `teacher_on_kafedra` | teacher_id, kafedra_id, pochasovoy; reuse membership behavior |
| `rooms` | `room` | building_id, room_type_id, number, name |
| `buildings` | `building` | building_type_id, number |
| `building_types` | `building_type` | name, short_name |
| `room_types` | `room_type` | name, activity_type_id |
| `aviability_types` | `aviability_type` | name; preserve existing API spelling |
| `room_avialabilities` | `room_avialability` | room_id, aviability_type_id, name, number; preserve spelling |
| `subjects` | `subject` | name; search uses disciplines endpoint |
| `activity_types` | `activity_type` | name |
| `time_slots` | `time_slot` | call_number, start_time, end_time |
| `week_types` | `week_type` | name, code; code is business behavior, not cosmetic text |
| `holidays` | `holiday` | holiday_date, name; no update route in current API |
| `weekday_transfers` | `weekday_transfer` | transfer_date, follows_weekday, optional student_group_id/reason; no update route |

Dedicated additional flows: faculty -> kafedras, specialities, student groups, group semesters/periods and room reservations. The 19-row table is not the whole application. Do not omit these because a generic configuration lacks them.

### B04a — Low-dependency dictionaries

Before enabling any destructive resource action, inspect the actual foreign-key deletion rules and repository delete implementation. Current faculty/kafedra/speciality/group, subject/stream, and time-slot/week-type/room/event relationships include cascading deletes. A simple `repo.delete`/204 can remove whole scheduling trees. Classify every resource as protected when in use or deliberately cascading with an explicit reviewed domain command. Prefer restrictive constraints plus mapped 409 in-use errors for operational references. Prepare a compatible migration and preserve existing rows; do not silently change all FKs. Keep unsafe delete controls unavailable until the backend prerequisite is accepted. Verify rejected deletion causes zero dependent-row loss.

Implement one real dictionary (for example posts), then a second comparable one before extracting a small static resource definition shared by truly identical behavior. An allowlisted definition may specify label, body root, fields, permitted actions and gateway key. Do not use user input in `constantize`, `send`, file paths or arbitrary API URLs. No universal form engine, dynamic schema compiler, repository interface hierarchy or plugin system is needed.

Start with posts/academic titles/degrees/activity types/building types/equipment types; respect each policy. Validate uniqueness and dependency-delete errors. Keep create/update field differences explicit. Search and pagination must match the API; a client-side search over one page is not complete search.

### B04b — Dependent resources and teacher reuse

Then implement buildings, room types, rooms, room equipment, subjects and faculty/kafedra structure. Searchable parent selectors need identity context and reset rules. Reuse teacher profile/department UI rather than adding a conflicting second editor. Validate reassignment from old to new scope. Keep current misspelled wire names while showing proper Russian labels.

### B04c — Specialities, groups and semesters

Inspect dedicated React components and routes: `/admin/faculties/:faculty_id/specialities`, `/groups`; `/admin/student_groups`; `GET/POST /admin/student_groups/:id/semesters`; `POST /admin/student_groups/:id/generate_semesters`; `PATCH/DELETE /admin/student_group_semesters/:id`. Record exact route parameter names from source; do not confuse group IDs and group-semester IDs.

Show generated-semester scope/preview and preserve existing records. Inspect API transaction, uniqueness and repeat-call behavior before exposing bulk generation. Course display is derived from the actual admission/semester model, not a new frontend calendar formula. If generation is not idempotent, address that API prerequisite before enabling a repeatable button.

### B04d — Time and calendar dictionaries

Time slots require valid ordering and a clear local time interpretation. Week-type codes drive scheduling (`even`, `odd`, `both`, `lecture_week`, `credit_week`, `exam_session` are current UI hints); read the actual policy before permitting changes. Holiday/weekday-transfer edit is absent; offer supported create/delete behavior instead of a fake PATCH. Reference-data deletion must explain dependency conflicts without exposing raw SQL.

**Accept per resource:** row in parity ledger identifying list/search/create/update/delete support, required role and exact envelope, valid mutation/read-back, invalid/duplicate/dependent-delete handling, out-of-scope rejection, dependent-selector reset, large dataset behavior and UI checks. **Rollback:** source changes; delete only newly created unreferenced disposable rows through the API in reverse dependency order.

## B05 — Calendar operations, periods and room reservations

**Sources:** React `AdminOperations.tsx`, dedicated room reservation panels, API contracts/actions/repos for `student_group_semester_periods`, `holidays`, `weekday_transfers`, `room_reservations`, `calendar/week_parity`, semester generation. **Dependencies:** appropriate B02 scope fixes and B04 entity selectors.

1. Inventory every operation, not only navigation labels. Record preview, confirmation, affected entities, irreversible consequences, API transaction and resulting state.
2. Fix the current period-delete authorization prerequisite: the destroy action authorizes `student_group_semesters:update` with a period-row ID. Resolve period -> parent group-semester -> owner and authorize the period resource instead. Verify allowed deletion, cross-scope 403, missing period 404 and zero mutation on denial. Group periods use `GET/POST/PATCH /admin/student_group_semesters/:id/periods` with `{period: {period_kind, start_date, end_date}}` and `DELETE /admin/student_group_semester_periods/:id`. Carry parent and period-row IDs separately. Check date uniqueness and whether upsert replaces or merges. Do not send an absent period as explicit deletion.
3. Implement date validation with the project's local date convention. Preserve date-only strings through browser/Ruby/SQL; avoid JavaScript UTC conversions that shift a date in Moscow. Distinguish timetable local time from UTC event timestamps/logs.
4. Use API week parity and existing calendar rules for holidays/weekday transfers/frozen dates. If a desired “freeze” operation is not present, record that gap and define its backend semantics first; never simulate it only with a disabled input.
5. Room reservations use existing index/create/update/destroy routes and their separate permission/scope rules. Check collisions with both reservations and teaching events, update ownership and time/date boundaries.
6. After calendar changes, invalidate/re-read affected schedule/projection caches through the authoritative design. Do not show a success banner over a stale schedule.

Calendar permissions are per action: group periods are faculty structural writes; transfers/reservations are schedule writes; holidays are global writes. Do not use one page-wide `can_write` flag. Reservation PATCH exists but its policy currently omits update, falling back to global; explicitly decide whether schedule writers should update and align API/UI. Include teacher/room/occupancy modes, exact-date grids, roomless creation, additional teacher/room assignment, two-date occurrence selection and partial-aware bulk day move/cancel in the final parity inventory. Group/teacher/room grids are JSON:API, occupancy is a plain document; use separate validated shapes.

**Accept:** overlap rejection, special period boundaries, empty/unconfigured distinction, leap/year/semester edge dates, scoped direct requests, repeat submission, affected schedule/Notice/public read-back and cleanup. **Rollback:** API-supported compensating changes after checking current state; preserve an audit trail rather than erasing history.

## B06 — Super-admin account management

**Sources:** React `AdminAccounts.tsx`, `apps/api_geteway/slices/authentication/{contracts,operations,actions}/accounts/`, password policy/session operations and admin authorization. **Verified routes:** `GET/POST /auth/accounts`, `PATCH/DELETE /auth/accounts/:id`; not `/admin/accounts` upstream. Rails may use `/admin/accounts` as its own UI route if explicit.

### B06a — Account integrity prerequisites

Account creation plus scope insertion and account update plus scope replacement now run inside one API repository transaction (`bd8e87d`). The effective post-update state (existing values merged with supplied fields) is validated, and the HTTP update action passes the authenticated actor into the lockout guard (`550e14d`). Session-revocation behavior remains open acceptance work.

Current role rules: super_admin/scheduler global without scopes; faculty_admin requires faculty scopes; kafedra_admin requires kafedra scopes; each scope identifies exactly one owner; teacher requires teacher_id and no admin scopes; student currently has no supported teacher-cabinet identity behavior. Admin roles may optionally link a teacher where API permits. Reject duplicate teacher linkage with a mapped safe conflict instead of a 500. Keep status allowlist active/disabled. The API validates the effective role/scope/teacher combination, rejects self-disable/demotion and removal of the last active super-admin with safe 422 errors, and revokes all refresh sessions after a successful account update (`edea299`). Already issued access JWTs remain valid until their short expiry.

Verify the HTTP self-disable/role-demotion and last-active-super-admin responses against the running API, including that the account row and scopes remain unchanged after rejection. Existing self-delete protection is not sufficient proof for session behavior. Obtain a product decision if policy is unresolved; do not implement irreversible lockout accidentally. Transactional updates must keep old state on any validation/scope failure.

### B06b — Rails account workspace

1. Enforce super-admin UI guard and API authorization. Scoped admins, schedulers, teachers and signed-out users cannot read or mutate accounts through direct requests.
2. Build bounded account search/list and role-aware fields. Hide/clear obsolete scopes when role changes and validate again server-side.
3. Treat generated initial credentials as one-time confidential output. The API may generate a password if omitted; do not log it, include it in URLs, persist it in a flash cookie/session, screenshot it, or return it on later reads. Design a no-store immediate response/short-lived server-side retrieval compatible with current session storage; inspect how React handles it before choosing.
4. Send a plaintext password only through the authorized password field over the service's secured transport; `password_digest` is a stored hash field, never a browser form field or a place to paste plaintext. Use the existing API password policy and forced-rotation flow.
5. Verify disabling/changing a role/password invalidates or restricts existing sessions as intended. If token revocation semantics are missing, implement the API prerequisite; do not assume a hidden menu invalidates a token.

**Accept:** each role's valid/invalid effective state, duplicate teacher/email, failure rollback, all unauthorized roles, safe one-time credentials, old session behavior, lockout policy and cleanup without deleting the working admin. **Rollback:** source + deliberate account compensation; never restore an old password hash from a log.

## B07 — Public revalidation, complete parity and React retirement

**Prerequisites:** B01–B06 accepted, plus any unresolved shared backend security/data-integrity defects. **Sources:** full React `App.tsx`/public/admin entry points, all Rails routes, root Compose/nginx configuration, prior migration specs.

1. Create a final parity ledger with every React route, dialog and action. Include public home/contacts/cookies/auth; room/teacher search/detail; faculty/course/group/period selection; schedules/week/day/subgroup/transfers; guide; password; teacher cabinet; overview; schedule; teachers; workload; Notice; every reference resource; calendar; accounts; exports/links/uploads if reachable. API map capabilities remain owned by their service; do not silently remove a consumer or infer a new maps redesign.
2. Verify public date-resolved API behavior. The deprecated public semester picker must not become the source of truth again. Fix bounded teacher-find lookup if current data can exceed its cap.
3. Run cross-page signed-out/signed-in/expired/password-rotation and role-boundary checks, keyboard/mobile/reduced-motion, failed upstream/stale public data, no-store private data and actual assets.
4. Inspect all references to React host/port, `ADMIN_PANEL_URL`, navigation links, Compose dependencies and deployment docs. Prepare a retirement diff only when every required row has current evidence and review acceptance.
5. Preserve a recoverable React source revision/export and restore instructions. Remove the Compose service/links in a coherent transition; then remove only the explicitly intended frontend repository path after verifying its independent Git state and archived recovery source. Never run recursive deletion on a computed unverified Windows path.

**Accept:** no required flow still points to React, clean startup of the remaining stack, working links/assets/auth, reviewer-approved parity ledger, and rollback can restore the prior frontend. **Blocked rule:** one missing required flow blocks retirement but need not block independent P-series work. **Rollback:** restore service routing and source from the preserved revision without touching data volumes.


## Manual-test correction queue ? 2026-09-09

These findings are now the next implementation order. Keep the Russian UI and current visual system.

1. **Schedule context layout:** stack semester, faculty and group selectors vertically on all desktop and mobile widths.
2. **Direct cell editor:** disable recommendation-driven placement in the administrator UI. Clicking `+` must open a side-panel editor with workload selection, teacher, room, status, week type and save/delete actions. Drag-and-drop must use the same explicit server mutation or remain visibly disabled until it does.
3. **Partial updates:** replace full-page navigation for teacher/room search and administrator mutations with Turbo-frame/stream or equivalent targeted updates that preserve scroll position. Apply the pattern globally to the admin shell.
4. **Existing lesson editor:** show the same complete fields and update the existing event in place; deletion must be an explicit authorized operation with conflict-safe feedback.
5. **Notice parity:** port the React `apps/frontend` teacher/semester/period selection, empty-state behavior and report table structure into Rails, including teachers with zero lessons.
6. **Calendar visual system:** style `/admin/operations` with the same admin tokens, responsive cards, focus states and mutation feedback as the schedule workspace.
7. **Return navigation:** add a safe `????????? ?? ???????` action that returns to the page captured before entering the admin panel.
8. **Admin observability:** expose readable logs/metrics/audit summaries inside an authorized administrator operations view; keep raw credentials, tokens and high-cardinality identifiers out of labels and rendered output.

Acceptance for this queue is a fresh runtime walkthrough, not source inspection: select context, create/assign workload, open an empty cell, save a direct lesson, edit/delete it, search teacher/room without scroll loss, open Notice for a teacher with and without lessons, configure Calendar, and return to the prior page.

- **Selector dependency correction (2026-09-09):** when semester and faculty are selected, refresh the group-semester choices automatically in place; preserve the current page position and do not require Enter/search.

- **Direct placement integrity follow-up (2026-09-09):** API direct create now validates assigned teacher membership, room existence, group/room/teacher occupancy, duplicate cell submissions, and maximum teacher count before the transaction. Keep browser proof and controlled conflict/read-back verification as the remaining acceptance task.

- **New runtime regressions (2026-09-09):** after restoring and verifying schedule creation, reproduce and repair unavailable `Справочники` and `Извещение` routes in the running administrator panel. Verify sidebar access, authorization, upstream responses, Turbo-frame rendering and useful Russian empty/error states for each page. Treat an HTTP 200 shell without usable content as a failure.
