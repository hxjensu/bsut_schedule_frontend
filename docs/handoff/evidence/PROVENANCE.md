# Evidence provenance

Preparation/capture: 2026-09-07; handoff finalization resumed 2026-09-08 after interruption. These artifacts document the migration baseline, not completion of the remaining tasks.

## Visual artifacts

| File under `design/` | Source / capture | What it proves |
| --- | --- | --- |
| `admin-workbench-concept.png` | Copied from root `docs/design/2026-09-06-admin-workbench-concept.png` | Historical concept only; sample data and controls are not runtime evidence. |
| `public-home-desktop.png` | Signed-out `http://localhost:3000/`, Playwright CLI session `handoff`, 1280x900 | Actual rendered home state, typography and shell. |
| `public-home-mobile.png` | Same signed-out route/session, 390x844 | Actual narrow home layout. |
| `workload-main-desktop.png` | Authenticated super-admin, `http://127.0.0.1:3000/admin/workload`, 1280x900 viewport; screenshot of `main` element | Actual initial workload context-selection surface; account sidebar excluded. No mutation or loaded-table claim. |
| `admin-shell-top-desktop.png` | Same workload page/viewport; direct screenshot crop x=0,y=0,width=1280,height=700 | Actual shell/navigation and initial workspace; bottom account details intentionally outside the capture. Not a full-page screenshot. |

The images were inspected visually. No DOM rewrite was used to manufacture state. No auth-state exports or raw snapshots are included. Public-page console check reported zero messages/errors/warnings for that capture; this is not an all-page regression pass. The workload active-navigation gap remains documented. Notice print has not been verified.

The runtime used an existing image with temporary source updates from earlier migration work. Image ID: `sha256:a30c7b6d1b57d837477534798a0b029f6857688f66356ed7c1529e3fa3156806` (`milk_schedule-schedule_web`). No image rebuild or application source update was performed to create these screenshots.

SHA-256 comparisons at capture:

| Source | Host/container comparison |
| --- | --- |
| `app/assets/stylesheets/application.css` | Both `58c7397dbc4db0eb4f5973eb40884763033815fc47e1a5165e98e2553e29c80b` |
| `app/assets/stylesheets/components/_admin_workload.css` | Both `23ab5c100ee5b0f1beb479e3f1fa104c88867829a01047ab3b5d185b9894ef02` |
| `app/lib/operations/admin/load_notice_workspace.rb` | Host `575d7d03f398e086d20d904a50b8e212745d61870d46afa435dc6111d66dd0fb`; container `7dc8fba28761ea4ac108f50fe3e011fa8136d8edde1490658daf40c658a7aa76` — mismatch, explicitly unverified host Notice behavior. |

These comparisons cover only the named files. They do not prove that the entire image equals the committed tree or that all precompiled assets match current source. B00 must reconcile the complete runtime before validating new features.

## Historical review copies

Eight reports under `reviews/` were copied from root `docs/agent-reviews/`. Their dates, accepted scope and caveats remain historical. Trailing terminal newline representation was normalized during copying; substantive report text was preserved. Original source paths/internal references may refer to the workspace root. Current BASELINE.md overrides inaccurate historical assumptions, particularly server-side token storage and broad Complete labels.

## Verification during handoff preparation

- Host Ruby syntax: 136 Ruby files under app/config/lib, zero failures.
- Existing runtime Rails Zeitwerk eager-loading check: passed.
- Existing runtime Rails routes: generated successfully.
- Existing runtime session store: `ActionDispatch::Session::CookieStore`, confirmed by Rails runner.
- Main handoff/README relative-link and fenced-block checks passed before final review additions.
- No new test files, business mutations, migrations, service rebuilds or data cleanup were performed for this documentation packet.

Final reviewer and staged-commit checks are recorded in [HANDOFF_REVIEW.md](../HANDOFF_REVIEW.md). The broad migration goal remains incomplete.
