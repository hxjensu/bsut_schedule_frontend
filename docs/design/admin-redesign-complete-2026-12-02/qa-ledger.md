# Admin redesign validation

## Design reference and scope

- Concept: `schedule-concept.png`, generated for a 1440 × 1050 desktop admin screen.
- React routes: the existing `AdminRouter` mounts all admin pages in the React app. This pass replaces the shared visual system while keeping page-specific workflows and table data models.
- Palette: wine, ivory, blush, almond, and neutral gray. No new product name was added.

## Comparison ledger

| Area | Concept | Implementation evidence | Result |
|---|---|---|---|
| Navigation | Full-height wine rail; selected row uses a pale fill and keeps its icon visible | `admin-redesign-system.css` styles the sidebar and selected icon; `AdminApp` still renders the route icon in each navigation link | Source matches; admin screenshot unavailable |
| Compact navigation | Desktop rail can collapse to an icon strip to give the work area more room | `AdminApp` exposes a keyboard-operable toggle and preserves the choice in tab-scoped session storage; `admin-redesign-system.css` keeps icon and active states visible | Build output includes control and styles; interaction not browser-tested |
| Page heading | Large editorial title without a large heading card | Shared H1 and page-header rules use a serif title on the canvas | Source matches; admin screenshot unavailable |
| Workload | Searchable draggable list immediately left of the schedule | `LoadPanel` stays the first workbench item; desktop grid assigns it to `load` at column 1 | Source matches; drag interaction not visually exercised |
| Timetable | Existing group rows and lesson-period columns, weekday chosen above the grid | Existing semantic schedule table retains this structure and its accessible region name; new styles keep the horizontal table and sticky headers | Data format preserved; admin screenshot unavailable |
| Inspector | Lesson details beside the grid when selected | Wide workbench allocates an inspector column only when a lesson is selected; narrower layouts place it below the table | Source matches; admin screenshot unavailable |
| Responsive and keyboard use | Desktop priority with graceful narrow layout | Breakpoints keep navigation usable and stack the context/workbench; table wrapper remains keyboard focusable | Source checked; narrow admin screenshot unavailable |
| Nested searches | Search input should read as one control within its card or toolbar | Scoped input resets prevent the global field style from drawing a second border inside workload and teacher search wrappers | Build passed; rendered authenticated view unavailable |
| Workload idle state | Keep the context-selection instruction close to its content | The no-context prompt is content-sized and remains beside the independent semester/faculty sections | Source and build verified; authenticated render unavailable |

## Render check

- Browser Use was attempted at the local URL. Its isolated browser returned `ERR_CONNECTION_REFUSED` for `127.0.0.1`.
- Playwright Chromium was then launched locally at 1440 × 1050. `/admin/schedule` redirected to `/?auth=1`; no authenticated admin session was available. The resulting login screenshot was inspected with `view_image`, but it does not show the redesigned admin screen.
- The concept image was inspected with `view_image`. An authenticated, rendered admin comparison remains outstanding; no claim of screenshot-level fidelity is made.

## Accessibility review

- The `a11y-audit` scanner reported 282 raw findings. Manual triage found substantial parser noise: it treats CSS files as rendered pages, misses native labels that wrap their inputs, treats implicit `alert`/`status` live regions as missing attributes, and scans separate React route components as if they rendered together.
- The three period-context radio groups now expose explicit radiogroup names. Contrast checks found no failing foreground/background text pair in the new theme; one white-on-white blank choice marker was a scanner false positive because the marker contains no text.
- Keyboard interaction still requires an authenticated rendered review; the scanner output is not presented as a WCAG pass.

## Copy and intentional deviation

- No visible copy was added or changed in this design-system pass.
- The concept contains a decorative building crest. The implementation keeps the existing calendar mark, which names the schedule route without introducing a product logo.
- No gradients, color glows, non-state badges, or decorative edge stripes were added. Motion remains tied to navigation/loading and respects `prefers-reduced-motion`.

## Workbench v4 pass — 2026-12-02

- Design targets: `/home/xjensu/.codex/generated_images/01a23222-b3b1-70c0-8232-e43cdfe2c5a9/exec-a4356f3e-05da-4d03-899b-523a3afe80dd.png` (schedule) and `/home/xjensu/.codex/generated_images/01a23222-b3b1-70c0-8232-e43cdfe2c5a9/exec-d9c3a5e5-90df-4fa9-842b-3209198c441a.png` (data table). Both were inspected with `view_image`.
- `frontend/src/admin-workbench-v4.css`, imported last by `frontend/src/main.tsx`, reworks the full React shell, navigation, page titles, actions, context panels, forms, tables, workload rail, reference cards, teacher panels, Excel upload/history, and monitoring tables. Existing labels and record data remain code rendered; the generated sample names and records are not implemented.
- The workload stays a visible, sticky left panel beside the existing group-by-row schedule grid on desktop. The inspector keeps its existing conditional third column on wide screens; narrow layouts stack.
- Calendar/week settings, room reservations, and both transfer surfaces now receive route-specific panel, selection, and table styling. Schedule cells, load drag handles, selected lessons, drop targets, and empty cells have distinct states; range-fill and pagination glyphs use Lucide icons without changing their handlers.
- At 1440 × 1100, the comparison target emphasizes navigation, selectors, action buttons, load cards, timetable density, and edit status. Browser navigation at the same desktop viewport still redirects `/admin/schedule` to `/?auth=1`; its latest screenshot shows only the login dialog, not the application. Browser Use's isolated browser could not connect to the local host. Render-level comparison, drag operation, and data-page interaction therefore remain unverified.
- `npm run lint`, `npm run typecheck`, `npm run build`, Docker image build, container health, and CSS asset delivery passed. `npm test` is unavailable because the frontend package has no `test` script; Rails tests report 1 run, 3 assertions, 0 failures.

## Workbench full visual redesign — 2026-12-02

- New concept references: `/home/xjensu/.codex/generated_images/01a23222-b3b1-70c0-8232-e43cdfe2c5a9/exec-873af6fe-5a30-4cd6-b081-ac3dfbb786c5.png` (schedule), `exec-dc05854f-80cc-4d97-9304-468b26bb6464.png` (teacher directory), `exec-ce91fb5a-463b-452e-bc2f-e04b0d81486d.png` (references), `exec-5b0b9d15-86bd-4b84-8700-8b7395b20061.png` (Excel import), and `exec-6d99abb0-849f-4336-9b61-1ac0b5557a13.png` (calendar). Concepts retain the approved wine/cream palette and existing table/data shapes.
- The React shell now uses a full-height wine navigation rail, text-first active state with icons retained, compact top bar, and flatter shared surfaces. Decorative brand/calendar mark and heading icon tiles are removed; no product name is added. The schedule retains the workload as its own left rail, existing timetable table, drag handles, multi-selection, range fill, and lesson inspector.
- `admin-workbench-v4.css` was replaced by one shared `admin-workbench.css` system instead of adding another cascade layer. Existing route components and data contracts remain the source of truth across the 24 React admin route branches.
- Modern Web Guidance reviewed layout, responsive table, accessibility, navigation, loading, and interaction patterns. Its source modernization scan found one `[...array].sort()` case, which remains because this project explicitly targets ES2022 and `toSorted()` is unavailable in its configured TypeScript library.
- Static security review found no React `dangerouslySetInnerHTML` sink. The only indexed `innerHTML` writes are in the old Stimulus day-planner controller; the current schedule ERB template mounts the React root and JSON bootstrap only. No new API, auth, CSRF, or mutation surface was added. The local route remains protected by the existing same-origin CSP and auth redirect.
- `npm run lint`, `npm run typecheck`, and `npm run build` pass. Host-side Rails testing is unavailable because Ruby `3.4.7` is not installed; container-side `bundle exec rails test` passes (1 run, 3 assertions, no failures).
- Docker image `milk-web:admin-workbench-v4-local` was rebuilt and the service is healthy. The latest fingerprinted CSS, `admin-343f7778.css`, returns HTTP 200 from the local stack.
- Authenticated visual review remains outstanding: Playwright reaches `/admin/schedule`, which redirects to `/?auth=1`; the latest screenshot shows the login dialog only. The app screenshot comparison, interaction journey, and 1280×900 / 1440×1000 viewport checks remain unverified.

## Workbench visual correction — 2026-12-02

- The shared React system in `frontend/src/admin-workbench.css` now uses the existing charcoal-green, wine, almond, and warm-neutral palette. It resets page-title typography, control sizing, navigation state, panel hierarchy, table surfaces, and action feedback across the admin routes.
- Schedule-specific rules target the actual `.lesson-tile` element used by `App.tsx`; workload cards remain a dedicated left rail. A selected lesson gets an inspector column from 1280px desktop width, with the timetable retaining local horizontal scrolling.
- Buttons have distinct primary/secondary icon colors and hover/press feedback. Reduced-motion mode removes spatial and loading animations while preserving focus, status text, and color transitions; forced-colors focus indicators are explicit.
- Current frontend checks pass: lint, typecheck, and production build. The Docker Rails suite passes (1 run, 3 assertions). Container `milk-web:admin-workbench-v4-local` is healthy; the current CSS asset `admin-3a5eb6c0.css` returns HTTP 200.
- The admin render is still not visually verified in Playwright: `/admin/schedule` redirects to `/?auth=1`. Existing screenshots predate this CSS revision. An authenticated browser session is needed to compare the actual updated UI and exercise drag/drop in the rendered page.

## Reference catalog workspace — 2026-12-02

- The reference catalog keeps its independent category disclosures and edit-in-context behavior, but record cards now render as a single-column, keyboard-scannable list. The edit workspace remains beside the list on desktop and follows it on narrower layouts.
- Modern Web Guidance was checked for responsive tables and accessibility. The records remain semantic articles with their existing names, descriptions, and edit controls; no table semantics or data contracts were changed.
- `npm run lint`, `npm run typecheck`, `npm run build`, and `git diff --check` pass. Docker Rails tests pass (1 run, 3 assertions). The rebuilt container is healthy and `admin-7e7c09e1.css` returns HTTP 200.
- Authenticated screenshot comparison remains outstanding; both local and remote browser limitations are recorded above.

## Overview journal detail layout — 2026-12-02

- The activity journal now uses the full content width when no row is selected. Selecting “Сведения” opens the existing detail inspector alongside the table on desktop; at narrower widths it follows the table. The inspector's empty placeholder is removed from the accessibility tree while inactive, and the section name reflects whether details are present.
- This preserves the existing route-based selection, table columns, and event data. No mutation or API behavior changed.
- `npm run lint`, `npm run typecheck`, `npm run build`, and `git diff --check` pass. Docker Rails tests pass (1 run, 3 assertions). The container is healthy and current asset `admin-f5eb27cb.css` returns HTTP 200.
- An authenticated render and keyboard journey remain outstanding because the available local browser session has no admin login.
