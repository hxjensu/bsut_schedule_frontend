# Schedule builder review

Date: 2026-09-06
Verdict: accepted after two review/fix cycles.

## Delivered behavior

Rails now owns the first scheduling workbench slice: semester, faculty and group context selection; searchable faculty navigation; a bounded multi-group workload; a week grid with existing events; event inspection; keyboard/click placement entry; HTML drag-and-drop handoff; signed recommendation placement forms; and Russian unavailable states for each independent upstream region.

The API recommendation authorization boundary now resolves owners from the requested `student_group_semester_id` and its curriculum streams. Recommendation preview authorization uses the resolved scope, while `schedule_events#from_recommendation` retains its all-owner recheck for the signed placement payload. The gateway treats only the documented domain-empty codes (`not_found`, `no_remaining_hours`, `slot_unavailable`) as an empty recommendation result; malformed responses and infrastructure failures remain visible failures.

## Review corrections

1. Scoped faculty and kafedra administrators were initially denied recommendation previews because the resolver looked for a nonexistent `load_requirement_id`. It now resolves the requested group-semester's curriculum-stream owners.
2. Independent load, grid, week-type and recommendation failures no longer render as ordinary empty data. The presenter exposes failure state and the view provides a local retry state for the affected panel.
3. A valid no-load group returns API `404/not_found`; the gateway now maps that documented domain result to an empty recommendation list without weakening handling of unrelated 404 responses.
4. Responsive grid tracks use `minmax(0, ...)`; the 1180px and 760px breakpoints avoid overflow bands, and the mobile inspector is ordered before the large timetable.
5. An inspector with a selected cell is blocked when its grid/week context failed, so placement controls cannot be offered without the corresponding timetable context.

## Evidence

- Ruby syntax checks passed for the changed API resolver, Rails gateway, presenter, controller and workspace operation.
- `bundle exec rails zeitwerk:check` passed in the running Rails container.
- Live super-admin browser walkthrough confirmed real API semesters, faculties, groups, load rows, events, event inspection and the normal empty recommendation state for an unavailable slot.
- Browser console reported zero errors and warnings after the final render.
- Document and body widths matched the viewport at 1280, 974, 761 and 390 px.
- Final mobile rendering was inspected from a captured screenshot during QA; the temporary screenshot artifact was removed after review.
- No placement mutation was accepted during verification; schedule data remained unchanged.

## Non-blocking follow-up

Placement token signing is currently in the presenter. It is protected by a purpose, a ten-minute expiry, CSRF and authoritative API reauthorization; a future cleanup may move it behind an injected codec/service for a stricter pure-presenter boundary.

## Build limitation

Docker Registry metadata remained unreachable, including through the supplied process-only proxy, so a clean base-image build could not be repeated. The existing healthy containers were updated from the workspace, assets were clobbered/precompiled inside Rails, and Rails/API services were restarted for live verification. A clean Compose build remains required once registry access returns.
