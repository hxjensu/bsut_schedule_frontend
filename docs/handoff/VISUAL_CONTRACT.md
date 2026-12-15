# Visual and interaction preservation contract

The task is to finish the existing product. Preserve its recognizable typography, color, density, composition and transitions. Do not introduce a new dashboard kit, React runtime, component library, generic card grid or unrelated redesign. Improve a specific defect with evidence and the smallest suitable change.

## 1. Authoritative implementation

Read these before changing UI:

- `app/assets/stylesheets/application.css`: imports, public tokens, reset, footer flex behavior, overlay ownership.
- `app/assets/stylesheets/components/_admin_workspace.css`: shared admin shell, audit view, schedule workspace and responsive behavior.
- `_admin_teachers.css`, `_admin_workload.css`, `_teacher_workspace.css`, `_admin_notice.css`: adjacent page patterns. Notice is partial and must not be treated as an accepted print reference.
- `app/views/layouts/application.html.erb` and `admin.html.erb`: page shell and asset loading.
- Shared partials under `app/views/shared/`, current admin views and their presenters.
- `app/javascript/controllers/`: actual interaction patterns and cleanup conventions.

The design concept at `evidence/design/admin-workbench-concept.png` is historical visual direction. It is not proof of current behavior. Preserve implemented interaction quality even when a concept image omits errors, mobile states or real content.

## 2. Concrete tokens and composition

| Token/source | Baseline value | Purpose |
| --- | --- | --- |
| `--ink` | `#151311` | Primary text/line identity |
| `--velvet` | `#4B262F` | Public primary accent |
| `--almond` | `#EED3BA` | Soft selection/transition accent |
| `--paper` | `#FFFFFF` | Main surfaces |
| `--line` | `rgba(21,19,17,.9)` | Strong editorial rules |
| `--line-soft` | `rgba(21,19,17,.28)` | Secondary dividers |
| `--danger` | `#B4392F` | Errors |
| `--font-display` | Unbounded, Arial Black, sans-serif | Headings/display |
| `--font-ui` | Manrope, Arial, Helvetica, sans-serif | Dense readable interface |
| `.admin-body --admin-sidebar` | `#121a20` | Dark persistent admin navigation |
| `.admin-body --admin-panel` | `#f7f6f3` | Warm admin work surface |
| `.admin-body --admin-muted` | `#6d6a66` | Secondary admin copy |
| Admin active accent | Existing `#8f1f36` rules | Active navigation/identity |

These are actual values, not an invitation to duplicate hex strings everywhere. Reuse tokens; add a semantic token only when a new meaning needs one. Existing hardcoded component colors are baseline technical debt, not a reason to recolor all pages during a feature task. Check contrast in the rendered state, particularly faint small text, disabled controls and selected/error states.

Desktop admin shell uses a 224px sidebar and a `minmax(0, 1fr)` work area; below 980px the sidebar is 184px; below 680px it becomes compact horizontal navigation. Follow existing breakpoints unless the content demonstrably needs a different threshold. A table or timetable may scroll inside its own named region, but the whole page should not overflow horizontally. Use `min-width: 0` on grid/flex children where truncation or internal scrolling is intended.

Preserve the public full-height flex shell: `main` grows, `.site-footer` stays after content and at the bottom on short pages, `.floor-scope` is `display: contents`. Do not fix one page's footer using global fixed positioning or another scroll listener. `modal-open` and `overlay-open` have distinct ownership; follow current z-index and scroll-lock contracts.

Use real content density: meaningful table columns, a clear workspace selection context, a focused editor/inspector, and one primary action per local task. Do not replace real rows with decorative metrics. Keep the selected faculty/semester/group/teacher visible so a mutation's destination is obvious.

## 3. Component and asset rules

Each new component stylesheet is scoped to its own page/component root. The shared shell owns navigation/header/footer styles. A page stylesheet must not reach into other pages. Print rules are also global CSS unless explicitly scoped; isolate Notice printing with a page body class or an equivalent selector supported by the project's target browsers.

Propshaft imports must follow the existing `@import url("components/_name.css");` form. The current asset pipeline rewrites `url(...)` to fingerprints; a bare string import was a real previous 404. `application.css` loads shared rules before dependent page rules. Do not conceal a missing import with an inline `<style>` block.

Production assets are built artifacts. After CSS/JS changes, build the image normally, or explicitly copy source and precompile in the current container for a labeled temporary verification. Then confirm the browser loaded the new fingerprinted CSS and controller modules. HTML 200 alone is insufficient.

Stimulus controllers own their listeners/timers/observers and remove them on disconnect. Turbo navigation can reconnect a controller repeatedly; avoid duplicate handlers, repeated submissions and stale DOM references. Persistent selection belongs in the URL or authoritative server state as appropriate. Do not share access tokens or private resource caches through JavaScript globals.

## 4. Interaction checklist for every new workspace

1. Initial state tells the user what to choose. A required parent choice disables/explains dependent choices.
2. Large entity sets use bounded search with enough context to distinguish duplicate names. Keep stable IDs; changing a parent clears invalid dependent IDs.
3. Search, selection, filters and pagination preserve valid URL context and work after reload/back/forward. A page number resets when its filter changes.
4. Forms have associated labels, Russian hints, field-specific errors and preserved safe inputs after validation. A secret/password is not reflected back.
5. Pending submission has a clear state; completion comes from the server. Prevent accidental repeated clicks without claiming idempotency.
6. Keyboard users can reach every action. Drag-and-drop has an explicit select-destination/apply equivalent. Focus indication stays visible. Dialogs focus an appropriate control, close with Escape where appropriate, and restore focus to their opener.
7. Empty, failed, forbidden, not-found, stale and partial-success states differ. “Нет данных” is only for a successful empty response. A safe error offers an appropriate retry or return action.
8. Touch controls have adequate spacing and usable targets. Long Russian names wrap/truncate intentionally without hiding the identifying context.
9. Errors and state changes do not rely only on color; use text, semantic status/alert where appropriate, and visible labels.
10. Reduced-motion preference removes unnecessary transitions while preserving navigation. Do not introduce autoplay or decorative motion into dense admin work.

Example copy style: `Не удалось загрузить извещение. Повторить`, `Преподаватель сохранён, аудитория не назначена`, `Занятие изменилось. Обновите расписание и повторите действие`. Translate known safe error categories; do not expose raw SQL, English exception text or serialized credentials.

## 5. Required rendered evidence

For each affected page, capture at least desktop 1280x900, tablet around 768x1024 and mobile 390x844; also check narrow 320px behavior for essential controls. Inspect keyboard flow and reduced motion. The exact widths are check scenarios, not CSS breakpoints to hard-code. Compare both the changed page and a neighboring page sharing its CSS/shell.

Record route and selected context without secrets, viewport, role, date, source revision and how it reached the container. Check console and network for failed assets, CSP violations, Turbo errors and stale source. Keep raw browser auth state/traces outside Git. Screenshots committed as evidence must be inspected for sensitive data; use disposable/non-sensitive visible data and never include passwords or tokens.

For Notice, additionally verify print preview/PDF on short, empty and multipage reports: Cyrillic fonts, teacher/semester/period headings, complete rows, repeating table headers, sensible page breaks, no clipped columns, no navigation/buttons, and no blank first/last page. Test print after narrow-screen layout because responsive rules can remain active under print media. Print another page to prove Notice rules did not hide unrelated content.

If a tool cannot open a browser or print preview, mark that acceptance item unverified and retain the feature as partial. Do not claim visual preservation from source inspection alone.
