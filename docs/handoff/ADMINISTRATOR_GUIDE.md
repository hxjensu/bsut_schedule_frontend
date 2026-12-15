# Administrator Guide: Workload and Schedule

This guide describes the current Rails administrator panel in `apps/schedule_web`. The interface is Russian; the explanations below use English with the exact Russian labels shown in the product.

## Contents

- [Quick start](#quick-start-first-timetable-entry)
- [Sign-in and navigation](#first-sign-in-and-password-change)
- [Reference data](#maintain-positions)
- [Workload](#create-workload)
- [Teacher and room assignments](#assign-a-teacher-and-room)
- [Create, edit and remove lessons](#place-a-lesson-from-the-timetable)
- [Periods and teacher notices](#choose-the-schedule-period)
- [Troubleshooting](#troubleshooting-the-scheduling-workflow)
- [Monitoring and operations](#monitor-the-administrator-service)

## Quick start: first timetable entry

1. Sign in and complete the password-change screen if it appears.
2. Open `Нагрузка`, select `Семестр`, `Факультет` and `Кафедра`, then create a workload row with a subject, activity type, group-semester, total hours and hours per event.
3. Open `Назначить` for that row, select at least one teacher and one room, and save the assignment.
4. Open `Расписание`, select the same semester, faculty and group-semester, and choose the required period.
5. Click an empty cell (or drag the incomplete workload onto it), choose the workload in the cell editor, review subgroup, week type and status, then press `Создать занятие`.
6. Reload the timetable and confirm the saved lesson. Use the same cell editor to edit or delete it later.

## First sign-in and password change

If the seeded or newly created account is marked `must_change_password`, sign in and complete the password form before opening any administrator page. The application intentionally redirects protected pages to the password screen until the change succeeds. After saving the new password, return through the stored administrator path; do not keep retrying the original mutation while the password state is pending.
## Access and navigation

1. Open the Rails application and sign in with an administrator account that has the required faculty or department scope.
2. Use the left navigation:
   - `Обзор` — administrator dashboard.
   - `Расписание` — timetable builder and lesson placement.
   - `Нагрузка` — workload creation, teacher assignment and room assignment.
   - `Преподаватели` — teacher records and memberships.
   - `Справочники` — controlled reference data for the главному администратору. The first migrated dictionary is `Должности`.
   - `Календарь` — period date configuration in `Операции`.
3. A schedule is identified by a semester, faculty and **group-semester**. A group-semester is the academic instance of a group for one semester; it is not the same identifier as the permanent student group.

If a selector is empty, first choose `Семестр`, then `Факультет`, then one or more groups, and press `Открыть расписание`. Keep the selected `МК-2`-style group label visible in the `Выбранные группы` bar before editing the grid.

## Maintain positions

Open `Справочники` → `Дисциплины`, `Должности`, `Учёные звания`, `Учёные степени`, `Виды занятий`, `Типы зданий`, `Здания`, `Типы аудиторий`, `Временные слоты` or `Типы недели` to maintain the names used by teacher profiles, workload records and room metadata. Configure `Дисциплины` before creating workload rows so subject search can return the authoritative record. Configure `Временные слоты` with valid start/end times and optional pair numbers; these slots define the columns used by the schedule builder. Configure `Типы недели` with the stable business code used by scheduling (`odd`, `even`, `both`, `lecture_week`, `credit_week` or `exam_session`), then keep that code unchanged after lessons reference it. Configure `Типы зданий` before adding a building, then configure `Типы аудиторий` by selecting an existing `Вид занятия`. On `Здания`, choose the parent type and enter the building number; on `Аудитории`, choose both the building and room type, then enter its number or name. The selectors are populated from authoritative catalogs. The corresponding `Добавить ...` action creates a row; `Виды занятий` does not require a short name. Edit the fields inline and press `Сохранить`; the row is updated in place. `Удалить` always asks for confirmation, and the API may reject deletion when existing teachers, workload records, buildings, rooms or schedule events reference the value. Treat that response as a dependency warning and update those records before trying again. Keep time slots and week-type codes stable once events exist; changing a referenced code or deleting a referenced slot can make an existing timetable unreadable. The workspace refreshes in its Turbo frame, so the surrounding admin page and scroll position remain stable.

## Create workload

Workload is the source data from which lessons can be placed. Create it before trying to add a lesson to a timetable cell.

1. Open `Нагрузка` and choose the correct `Семестр`, `Факультет` and `Кафедра`.
2. Press `+ Создать запись`.
3. In `Дисциплина`, type at least three characters and press `Найти`.
4. Select the exact subject radio button from the result list. Similar subject names are separate records.
5. Confirm the `Учебные группы` checkboxes. When the page was opened from a selected schedule group, that group is preselected automatically. Select additional groups only when the same workload should be created for all of them.
6. Select one `Вид занятия`, such as `лекция`, `практич./семин.` or `лабораторные`.
7. Enter `Часы всего` and `Часы за занятие`. Use positive values and keep the total consistent with the institution's workload rules.
8. Press `Создать запись нагрузки`.
9. Confirm the Russian status message `Записи нагрузки созданы.`. The new row should appear in the workload list with remaining hours.

The operation creates the stream and its requirement for each selected group in one API operation. If a multi-group operation partially succeeds, use the retry selection shown by the page; do not blindly resubmit every group.

## Assign a teacher and room

A workload row is ready for placement only after its teacher and room are assigned.

1. In `Нагрузка`, locate the row. Use the workload search if the list is long.
2. Press `Назначить` on an incomplete row. If the row is complete, press `Выбрать` when you want to use it in the timetable.
3. In the assignment panel, select a teacher under `Преподаватель`.
4. Search rooms in `Аудитория` by room number, name or building and press `Найти`.
5. Select one result under `Найденные аудитории`.
6. Press `Сохранить назначение`.
7. Confirm `Назначение нагрузки сохранено.`.

When the assignment was opened from a timetable cell, the panel preserves that cell's day, group and time. After a successful save, the application returns to the same cell with the workload selected. This is the preferred path for creating a lesson because it avoids losing the intended slot.

If the teacher or room becomes invalid while the form is open, the API rejects the write. The existing assignment remains intact; correct the selected value and submit again. A teaching department may belong to a different faculty than the student group; keep the department supplied by the workload row and let the API validate it.

## Place a lesson from the timetable

1. Open `Расписание` and choose `Семестр`, `Факультет`, and `Группа`. These selectors are intentionally stacked vertically so the active scope is clear on narrow screens.
2. Click an empty timetable cell, or drag an incomplete workload row onto an empty cell. Drag and drop opens the same cell inspector as the `+` control; it does not bypass the validated create operation. The cell inspector remains the keyboard and touch fallback.
3. Choose a complete workload from `Выбрать`. The inspector then opens `Редактор занятия` in the side panel. It carries the selected workload, teacher assignment, room assignment, day, time slot, week type, and status into one atomic create request.
4. Review `День`, `Время`, `Тип недели`, and `Статус`, then press `Создать занятие`. The page returns to the same semester, faculty, group, period, and cell context without a full-page navigation from the form itself.
5. If the workload is incomplete, use `Открыть назначение нагрузки` to assign the teacher and room first, then return to the same cell. The API validates the workload, teacher, room, group and time constraints before persisting the event.

## Edit or remove a lesson

1. Click an existing lesson in the grid to open the same inspector.
2. Review the stored calendar date when it is shown for a special-period lesson, then change День, Время, Тип недели or Статус. The same panel also exposes the assigned `Преподаватели` and `Аудитории` checkboxes; select one or several of each, then press Сохранить. The first selected room is the primary room and the rest are additional rooms.
   If a completed workload is not listed in the cell picker, use `Изменить назначения нагрузки` in this editor. It opens the full workload assignment panel for the event's department and requirement while preserving the current timetable cell.
3. The PATCH updates the existing event in place and returns to the same period and group context. It does not delete and recreate the lesson.
4. Use Удалить занятие для связанных групп only when the event batch should be removed. Confirm the prompt. The API authorizes every affected batch member and returns to the same schedule context.
5. To change or cancel one occurrence of a recurring lesson, expand `Изменить отдельную дату`, enter the исходную дату, choose `Перенести` with a new date, optionally choose a new time slot or room ID, or choose `Отменить`, then submit. This creates an occurrence-level transfer without changing the recurring template; the API rechecks the selected room and slot.
6. To exchange two occurrences atomically, expand `Обменять с другим занятием`, select the target lesson from the current grid, enter both occurrence dates, and submit `Обменять занятия`. The API validates both event owners and rejects the swap if either side is unauthorized or conflicts.

The direct editor is the only placement path. Recommendation requests and score-based placement are disabled. If no complete workload is available, assign its teacher and room from `Открыть назначение нагрузки` first.

## Edit workload without losing assignment access

`Редактировать нагрузку` changes the workload definition: subject, activity type, group split strategy, total hours and hours per event. It does not remove existing teacher or room assignments. After saving the workload, use `Назначить преподавателей и аудитории` in the editor (or `Изменить` in the workload row) to reopen the assignment panel. That panel supports several teachers and rooms and keeps the selected semester, faculty, department and groups. A schedule event can then narrow those workload assignments to the people and rooms needed for that particular subgroup.

Links that move between administrator screens, such as `Назначить`, `Извещение преподавателю`, and Calendar-to-Schedule actions, open the destination as a full page. Filters, selectors, editors, and saves within one screen continue to refresh only their local Turbo workspace. If a browser shows `Content missing`, reload the current page once and use the screen action again; the destination should load as a complete page.

## Troubleshooting the scheduling workflow

- **The group grid does not open:** select a semester, then a faculty, tick the group-semester checkbox and press `Открыть расписание`. The group identifier must belong to the selected semester and faculty; an old bookmarked group URL can therefore show an empty state.
- **A workload is missing from the cell picker:** the picker hides completed workloads because they have no remaining hours. Click an existing lesson and use `Изменить назначения нагрузки`, or open `Нагрузка` and use `Изменить назначение` in the row.
- **Teachers or rooms appear unchanged:** make sure the assignment form was submitted with at least one checked teacher or room. Search results update only the room-results area; the rest of the page and the input focus remain in place. A workload may have several teachers and rooms, while each schedule event chooses the subset used by that subgroup.
- **Drag and drop does not place a lesson:** first confirm that the workload has a teacher and at least one room. Dragging is a shortcut to the same validated cell editor; click `+` in the destination cell and choose the workload when drag-and-drop is unavailable.
- **A save reports a conflict:** the API checks group, teacher and room occupancy under a placement lock. Keep the entered values, choose another day, time, week type, subgroup, teacher or room, and submit again. The existing lesson is not deleted during an edit failure.
- **The API rejects a subgroup:** `Вся группа` workloads cannot be saved as subgroup 1 or 2, and `Подгруппы` workloads must use subgroup 1 or 2. Return to `Подгруппа` in the cell editor and choose a value matching `Разделение группы`.
- **The API rejects a special-period date:** choose a date inside the configured `Лекционная неделя`, `Зачётная неделя` or `Экзаменационная сессия` range. The date is checked again by the API, so changing browser markup cannot bypass the period boundary.
- **Search interrupts typing:** wait until the input reaches its minimum length. The automatic request is debounced and restores focus after the results fragment is replaced; continue typing in the same field without pressing Enter.
- **The timetable jumps to the top:** use the screen-local editor and avoid opening a destination link inside a nested Turbo frame. Assignment and cross-screen links are intentionally marked as full-page navigation and preserve their context in the URL.
## Choose the schedule period

The period switch below the group tabs controls which timetable is displayed and where new lessons are created. It contains `Учебный семестр`, `Лекционная неделя`, `Зачётная неделя` and `Экзаменационная сессия`.

1. Open `Календарь`. Choose the visible `Факультет`, `Семестр` and `Группа-семестр` selectors, press `Открыть`, then configure the period dates before using a special period. A special period is available only when both its start and end dates exist.
2. After saving, use `Открыть расписание группы` or open `Расписание`, then click the required period in `Период расписания`.
3. Confirm that the active period is highlighted and that its configured `start_date — end_date` range is shown on the tab. The URL retains the period kind, so reload and browser back/forward preserve it.
4. Create the lesson from that grid with the direct cell editor. For a special period, fill `Дата занятия`; the field is limited to the configured period range. The selected period and date are submitted with the create request, so a lecture-week lesson remains in the lecture-week timetable instead of being written into the ordinary semester grid.
5. If you open `Назначить` from a cell, the workload page keeps the same period and displays it as `Период: Лекционная неделя` (or the selected equivalent) above the assignment controls. Confirm this label before saving a teacher or room.

To remove a configured period, use `Удалить период` on its calendar card and confirm the warning. This removes only that group-semester period row; the group and its lessons remain. The schedule then falls back to the ordinary week rules for that date range.

Undated special periods are shown as disabled with `Даты периода не заданы`. Configure their dates first; do not use a direct URL to bypass this state. If an old bookmark still opens an unconfigured period, the page shows `Период не настроен` and directs you back to `Календарь`.

## Edit an existing lesson

1. Click the lesson card in the timetable. The inspector opens with the lesson subject, activity, teacher, room and week type.
2. The `Изменить занятие` editor contains `День`, `Время`, `Тип недели`, `Статус`, and the assigned room.
3. Choose the new values and press `Сохранить`.
4. Confirm `Занятие изменено.`.
5. Reload the page and verify the lesson is in the new cell. The reload must remain on the same `Период расписания` tab; if a conflict occurs, the original lesson and period context remain available for correction.

Editing updates the existing lesson through the API. It does not delete and recreate the event, so the event identity and related batch data are preserved. If the destination is occupied or a teacher/room conflict exists, the page shows an error such as `Ячейка уже занята. Изменения не сохранены.` and the original lesson remains in its old cell. Correct the form values and retry.

The editor can also be used for a no-op save. The API treats unchanged values as a successful no-op rather than reporting a false conflict.

## Generate a teacher notice

1. Open `Извещение`.
2. Start typing a teacher name. After three characters, the result area searches automatically; choosing a teacher does not reload the whole document.
3. Choose `Семестр`, then choose `Учебный семестр`, `Лекционная неделя`, `Зачётная неделя`, or `Экзаменационная сессия`.
4. Press `Показать извещение`. The report table contains date, hours, group/stream, activity type, and room. A teacher with no lessons still receives a valid empty report state, including the configured period range when available.
5. Use `Печать` when the table has rows. Changing teacher, semester, or period refreshes only the notice workspace.
## Selecting multiple groups

Use the group checkboxes in the context panel to load several group-semesters. `Фокусная группа` controls the grid currently shown; the other selected groups remain part of the request context. Always check the group label in `Выбранные группы` before placing or editing a lesson.

Do not substitute a student-group ID for a group-semester ID. If the same label appears more than once, use the semester and faculty context to identify the correct row.

## Common problems

### `Для этого времени подходящих размещений нет.`

The selected workload has no currently valid teacher/room placement for that cell. Open `Открыть назначение нагрузки`, verify both assignments, or choose another cell. If the page was opened without a workload, use the workload choices listed in the cell inspector.

### The workload row still says `Назначить`

At least one required assignment is missing. Open the row's assignment panel and verify both a teacher and a room. A teacher alone is not enough for placement.

### The save returns to the workload page

This means the form did not carry a complete schedule-cell context. Return through the timetable's `Назначить` link so `slot_day`, `slot_group` and `slot_time` are included, then save again.

### The lesson moves visually but disappears after reload

Treat the operation as unsuccessful until the authoritative reload shows it. Inspect the Russian error banner and reopen the original event. Do not create a replacement lesson manually; this can duplicate workload hours.

### A conflict is reported

The API rejects the mutation and preserves the prior record. Check the destination cell, room occupancy, teacher availability and week type. Existing legacy data may occupy a room/time combination even when another group is being viewed; choose a free destination instead of deleting unrelated lessons.

### Session expired

Sign in again. The panel stores the intended return path and should send you back to the workload or schedule context after authentication. Never paste session cookies or tokens into support messages.

## Safe operating procedure

For every mutation, verify the Russian success message, reload the affected page, and confirm the authoritative row or lesson. If a request times out, first reload and inspect whether the mutation succeeded before submitting again. This prevents duplicate workload or lesson records.

When reporting a problem, include the semester, faculty, group-semester label, subject, activity, selected day/time, and the exact Russian error text. Do not include passwords, proxy credentials, cookies or bearer tokens.











All schedule create, edit, delete, period and selector actions are submitted through targeted Turbo Frames. The surrounding admin page and scroll position remain stable while the authoritative schedule workspace is replaced.

## Monitor the administrator service

Super administrators can open Мониторинг in the sidebar. The page shows readable request counters, average response durations, circuit-breaker state and the latest audit actions with time, action, object, user and IP. Use `Открыть полный журнал действий` when filtering by entity or opening redacted before/after snapshots. The values are process-local and useful for immediate diagnosis; Prometheus and Grafana remain the durable aggregation path for multi-worker deployments. To start that local aggregation path, follow [the observability overlay runbook](../../../deploy/observability/README.md) from the repository root. It provisions Prometheus, Loki, Fluentd and Grafana without putting credentials in the repository.

For a local operator session, copy `deploy/observability/.env.example` to `deploy/observability/.env.local`, set a long random `GF_SECURITY_ADMIN_PASSWORD`, then run `docker compose -f docker-compose.yml -f deploy/observability/docker-compose.observability.yml --profile observability up -d prometheus loki fluentd grafana`. Open Grafana at `http://localhost:3001` with username `admin` and the password stored in that local file. Grafana requires its configured administrator credentials; anonymous access and self-sign-up are disabled. Prometheus is available at `http://localhost:9090`, and Loki health is exposed at `http://localhost:3100/ready`; these local operator endpoints do not have a separate login in this development overlay. Stop only the overlay with the same Compose files and `stop prometheus loki fluentd grafana`; keep the named data volumes when preserving history.

The administrator sidebar and the `Мониторинг и журналы` header now include a `Сервисы мониторинга` launcher for super administrators. Use `Grafana` for the provisioned dashboard, `Prometheus` for metric queries, and `Loki` for log and readiness inspection; each opens in a new tab so the current admin screen and its form state remain intact. The links default to the local Compose ports above and can be changed per deployment with `OBSERVABILITY_GRAFANA_URL`, `OBSERVABILITY_PROMETHEUS_URL`, and `OBSERVABILITY_LOKI_URL`. Values that are not absolute HTTP(S) URLs are ignored, and the links are never shown to scoped administrators. Follow the [observability runbook](../../../../deploy/observability/README.md) when starting the local stack.

Rails validates the upstream deadline relationships at boot: timeout values must be finite, the total timeout must cover both connect and read timeouts, and stale-cache retention must be at least the fresh-cache TTL. If startup rejects these settings, correct the environment values before diagnosing administrator requests; do not weaken the validation to make a container start.

When `ScheduleWebDown` appears in Prometheus, verify the Rails `/metrics` endpoint and the `schedule_web` container before retrying writes. When `ScheduleWebCircuitBreakerOpen` appears, open `Мониторинг` in Rails to identify the failing upstream key, then use Grafana for the cross-worker timeline and Loki for correlated logs. The first alert requires two minutes of failed scrapes; the breaker alert requires five minutes of continuous open state.

The direct cell editor displays the currently assigned teacher and room before creation. Use Изменить преподавателя или аудиторию to change either value; the workload page keeps the selected semester, faculty, group, period, day, and time when it returns.


## End-to-end operating checklist

Use this sequence for a new timetable entry:

1. Open `Календарь` and select `Факультет`, `Семестр`, and `Группа-семестр`. Configure dates for any special period before opening its schedule.
2. Open `Нагрузка` with the same semester and faculty. Create the workload row if it does not exist.
3. Assign a teacher and a room. Room and teacher searches start automatically after three characters; the result area updates without moving the page or stealing focus from the search field. If you click another control while a result is loading, focus remains on that control.
4. Open `Расписание`, select the same group-semester, and choose the required period tab.
5. Click the empty cell, choose `Выбрать` for the workload, and review the direct editor. If an assignment is missing, use `Открыть назначение нагрузки` and return through the preserved cell context.
6. Review the displayed teacher and room, then select day, time, week type, and status. Press `Создать занятие` once.
7. Confirm the success message and read the lesson back in the grid. The API rejects duplicate cells, occupied rooms, occupied groups, occupied teachers, invalid rooms, and unassigned teachers.
8. Click the saved lesson to edit it. Use `Сохранить` and verify the same lesson appears in its new cell after reload.
9. If the entire linked batch must be removed, use `Удалить занятие для связанных групп` and confirm the prompt.

Every mutation replaces only its workspace through a Turbo Frame. If a request result is uncertain, reload the current context before submitting again; never retry blindly.

## Monitoring and support

Super administrators can open `Мониторинг` to inspect circuit-breaker states, request counts, and response-duration aggregates. Use the circuit state to distinguish a fast-failing unavailable dependency from a validation or authorization error. The page is process-local; Prometheus/Grafana provide cross-worker history.

When escalating a problem, include the exact Russian message, semester, faculty, group-semester, period, workload subject, day, and time. Do not include passwords, bearer tokens, cookies, proxy credentials, or raw request headers.

Only super_admin accounts can open Мониторинг; direct URL access is blocked for scoped administrators as well as hidden from their sidebar.


Reference lists load 50 rows at a time. Use `Дальше` and `Назад` below a table when a catalog is larger than one page; the navigation stays inside the workspace frame and keeps the surrounding admin page in place.

## Reserve a room

Open `Календарь` → `Бронирования аудиторий` when a room must be held for a specific date and time slot. Choose the room and time slot, enter the teacher ID, date and optional purpose, then press `Забронировать`. A conflict returns `Комната уже занята на эту дату и время.` and leaves the existing reservation unchanged. Use the filter by room or date range to locate a reservation. Edit the room, date, slot, teacher or purpose inline and press `Сохранить`; the API rechecks occupancy while excluding the current row. Use `Удалить` only after confirming the reservation is no longer needed.

When creating a reservation, search for the teacher with at least three characters and select the returned name. If the upstream search is unavailable or returns no match, the form exposes a numeric `ID преподавателя` fallback; use it only when the authoritative teacher ID is known.

## Configure non-working days

Open `Календарь` → `Нерабочие дни` and add the date with its holiday name. The calendar treats these dates as university-wide non-working days. Duplicate dates are rejected without changing the existing row. Delete a date only when the institutional calendar has changed; this action is available to the главному администратору and is confirmed explicitly.

## Configure weekday transfers

Open `Календарь` → `Переносы дней недели` for a date whose timetable should follow another weekday. Select the date and the weekday it follows. Leave `ID группы` empty for a university-wide transfer, or provide a student-group ID for a scoped transfer; add the reason for audit clarity. Transfers are create/delete-only because the API has no update route. Remove an incorrect transfer and create the corrected row. Duplicate-date conflicts leave the existing calendar unchanged.

## Create a student group and its semesters

Open `Справочники` → `Учебные группы`. Select the authoritative `Специальность`, enter the admission date, student count and semester duration, then leave `Создать семестры автоматически` enabled when the group should immediately become available in schedule selectors. Submit `Создать группу` and confirm the success message. The API provisions the semester rows in the same operation; if it rejects the request, no partial group should remain. The current workspace lists the new group and its ID; use that group-semester context in `Календарь` and `Расписание` after the catalog refreshes.

After creating a group, press `Семестры группы #...` in the list. Confirm that the API-created group-semester rows and IDs are present. Open `Календарь` from the relevant row to configure period dates; use the same group-semester ID when choosing the schedule context. An empty list means auto-provisioning was disabled or failed and must be corrected before placing lessons.

The group list also supports inline editing of the speciality and admission date. Press `Сохранить` on the edited row; the group identity and its existing group-semester rows are preserved. `Удалить` is available only when the API permits removal of dependent records; a dependency error leaves the group and all semesters unchanged.

In `Семестры группы`, edit `students_now` or `duration` directly and press `Сохранить`. The PATCH keeps the existing group-semester identity and returns to the same group list. Do not delete and recreate a row just to correct these values; preserving the identity keeps workload and schedule references intact.

The `Календарь` link in the group-semester readback preserves the group-semester, semester and faculty context automatically. Use that link instead of copying an ID manually; the Calendar selector will open on the same group.

The student-group catalog shows 50 rows per page. Use `Дальше` and `Назад` below the list to find older groups; open `Семестры группы #...` from the page containing the target group.

## Review account inventory

Главный администратор can open `Учётные записи` from the admin sidebar to review the account inventory returned by the authorization service. The page is intentionally read-only: it shows email, role, status, linked teacher ID and scopes, while passwords, password digests, tokens and other secrets are never rendered. Use `Мониторинг` and the full audit journal to investigate account changes. Account creation, credential rotation and disabling remain API-owned work until a transactional management operation is exposed; do not edit account data by changing HTML or issuing ad-hoc requests.

Use the account filters to narrow the inventory by email, role, or active/disabled status. Filtering is server-side and page-bounded, so the browser does not load or expose credentials for accounts outside the current result. The filter controls and pagination update only the accounts workspace and keep the surrounding admin shell intact; active filters are preserved when changing pages.

The API rejects disabling or demoting the account currently performing the request, and it rejects removing the last active `super_admin`. Keep a second active super-admin available before changing administrator roles or status. These checks are enforced server-side and still apply to direct API requests; changing a hidden control in the browser cannot bypass them.

Role changes are checked against the complete resulting account. `faculty_admin` must have faculty scopes, `kafedra_admin` must have kafedra scopes, `teacher` must have a linked teacher and no administrator scopes, and global roles must not retain scopes. If the form changes only the role, the existing scopes are still evaluated; submit the intended scope set together with the role when changing ownership.

Disabling an account or changing its role revokes all refresh sessions after the administrative update, so those sessions cannot mint new access tokens. Refresh rotation is atomic and single-use even when two browser tabs refresh concurrently. Already issued access JWTs are stateless and remain usable until their configured short expiry; this is a documented limitation of the current token design. For urgent removal of access, disable the account and wait for the access-token TTL before treating the account as fully disconnected.

## Open the observability stack

The administrator page `Мониторинг` shows the current Rails process counters and audit stream. For retained metrics and logs, start the overlay from the repository root with:

```powershell
docker compose -f docker-compose.yml -f deploy/observability/docker-compose.observability.yml --profile observability up -d
```

Open Prometheus at `http://localhost:9090` to inspect Rails request metrics, Grafana at `http://localhost:3001` for the provisioned dashboard, and Loki at `http://localhost:3100/ready` for readiness. Rails exposes `http://localhost:3000/readyz` separately: HTTP 200 means Redis is reachable and the process reports ready; HTTP 503 means remove it from rotation while keeping the process available for diagnosis. `/up` is only a liveness check. Wait until Prometheus, Loki and Grafana report `healthy` before opening the dashboard. The overlay deliberately clears proxy variables inside its containers so Docker-network traffic stays internal. Stop it with the same Compose files and `--profile observability down`; this does not remove the named data volumes.

## Start the local background workers

From the repository root, start the normal stack with `docker compose up -d`. The `outbox_relay` service publishes queued schedule and file notifications to Redis; `excel_processor` handles imported workbooks and `media_sanitizer` scans uploaded files. Check `docker compose ps` before diagnosing an admin save: `db` should be healthy, `schedule_web` should be healthy, and `outbox_relay` should be healthy. Restart a failed service after its dependency is healthy; do not delete volumes or reset the database. The API does not expose a `/up` route, so a `404` there is a routing response rather than proof that the API process is down; use the service status and an authenticated API request instead.

The media worker processes bounded batches. Its optional settings are `MEDIA_SANITIZER_POLL_INTERVAL` (positive seconds), `MEDIA_SANITIZER_BATCH_SIZE` (1–1000), `MEDIA_SANITIZER_CONCURRENCY` (1–32), `MEDIA_SANITIZER_SCAN_TIMEOUT` (positive seconds) and `MEDIA_SANITIZER_MAX_ATTEMPTS` (1–20). Invalid values stop the worker at boot before it claims records; tune them only after measuring throughput and request latency. The Excel worker remains a separate process and is not changed by these settings.

When editing an existing lesson, the editor preserves the current teacher and room assignment and lets you change day, time, week type and status. Saving a free cell updates the same lesson identity; it does not delete and recreate it. If the API detects an occupied room, group or teacher, the update is rejected with a conflict and the previous lesson remains intact. Choose another free cell or correct the workload assignment, then submit again. A successful update stays inside the schedule workspace and the lesson can be read back immediately from the grid.

Schedule mutations show their result inside the schedule workspace. A successful save displays `Занятие изменено.` or `Занятие создано.` while keeping the grid and scroll context. A rejected conflict displays `Ячейка уже занята. Изменения не сохранены.` and leaves the editor's previous values intact; correct the selected day, time or workload assignment before trying again.

When creating a lesson, the week-type selector defaults to `Каждую неделю` when that authoritative `both` code exists. Custom catalog week types remain available for explicit selection, but they may be excluded from the standard weekly grid until their API visibility rules are configured. After pressing `Создать занятие`, confirm `Занятие создано.` and read the lesson back in the grid before leaving the page.

Workload assignment results appear inside the assignment workspace. After choosing a teacher and room, `Сохранить назначение` shows `Назначение нагрузки сохранено.` without replacing the whole page. Validation or authorization errors remain in the same workspace and the selected assignment is preserved.

Each workload row also has `Редактировать нагрузку`. This opens the same data section used for creation with the current activity type, total hours, hours per lesson and subgroup strategy filled in. Save keeps the workload requirement identity; `Удалить нагрузку и связанные занятия` invokes the authorized API cascade and should be used only after confirming that its assignments and lessons can be removed.

The assignment editor accepts multiple teachers and rooms. Select all teachers and rooms that may participate in the workload, then save. When placing a lesson, the schedule editor lets you keep the complete teacher set and room set or narrow the selection for the particular subgroup; subgroup 1 and subgroup 2 can therefore have independent lesson assignments. The first selected room is the event's primary room and remaining rooms are attached as additional event rooms.

### Subgroups

When creating a workload, choose `Разделение группы`: `Вся группа` stores `TOGETHER`, while `Подгруппы` stores `SEPARATE` in the API workload requirement. Use `Подгруппы` when the workload must be scheduled independently for the first and second subgroup. After selecting that workload in the schedule cell editor, the `Подгруппа` selector exposes `Вся группа`, `Подгруппа 1`, and `Подгруппа 2`; the chosen `subgroup_number` is sent with the create or update operation and is checked by the API's group, teacher, room, and slot-conflict rules.

Search fields submit automatically after the minimum input length. The search controller restores focus and the caret after a Turbo-frame response, so continuing to type does not require clicking the field again.

While editing a workload, use the `Дисциплина` search field to find another subject. The current subject remains selected until a different result is chosen and saved. The API resolves the selected subject to a curriculum stream for the same group-semester and department; a subject that is not available for that group is rejected without changing the workload. The `Изменить` assignment link and `Редактировать нагрузку` link leave the surrounding Turbo frame so their complete workspace opens reliably.

When a schedule cell is open, selecting a workload from the left `Нагрузка` list keeps the chosen day, group and time in the workspace. The right-hand editor then opens immediately for that exact cell; choose the teacher, room, subgroup, week type and status before submitting `Создать занятие`.

## Platform operations: Outbox stream

The API relay keeps the administrator interface responsive by publishing committed changes in the background. Each event is first appended to the Redis Stream `schedule:event_outbox`, then sent through Redis Pub/Sub for live updates. A database row is acknowledged only after both steps succeed. If the relay stops, leased rows become available again after the lease timeout.

A future domain consumer should use `APIGeteway::Outbox::StreamConsumer`. Create or reuse a consumer group with `ensure_group`, then call `process(consumption_repo:, transaction:)` with a bounded handler. The adapter extracts the stable `event_id`, calls `Admin::Repos::EventConsumptionRepo#claim_once(consumer:, event_id:)` inside the supplied transaction, skips duplicate redeliveries, and acknowledges only after the transaction block returns successfully. If the handler raises, the message stays pending for retry. A consumer restart must inspect `pending` messages and use `claim_pending` after an idle threshold before reading new entries so a crash does not lose work.

Operators can confirm the relay with `docker compose ps outbox_relay` and inspect `docker compose logs --tail=100 outbox_relay`. Do not delete the stream or truncate the `event_outbox` table to clear a backlog. Preserve pending events for replay and investigate repeated failures before changing retention or Redis persistence settings.

Rows that exhausted the relay retry budget have status `failed` and require an explicit operator replay. From `apps/api_geteway`, provide only the UUIDs that have been reviewed:

```powershell
docker compose exec api_geteway bundle exec ruby bin/outbox_requeue_failed --confirm EVENT_UUID_1 EVENT_UUID_2
```

The command resets only those terminal rows to `pending`, clears their retry lease and makes them immediately claimable. It does not touch pending or published rows, and it refuses an empty list or a missing `--confirm` flag. Review the original error and consumer idempotency before replaying a poison event; the command is not a way to bypass authorization or recreate business data.

For a read-only stream summary, run `docker compose exec outbox_relay bundle exec ruby bin/outbox_stream_inspect`. The command prints JSON with stream length, whether the configured consumer group exists, pending count and its last delivered ID. It never acknowledges, deletes or reclaims messages. Set `OUTBOX_STREAM_GROUP` when inspecting a different consumer group.

Before starting a domain consumer, initialize its configured group once with `docker compose exec api_geteway bundle exec ruby bin/outbox_stream_group_init`. Group creation is idempotent; an existing group is reported as `created: false`. Set `OUTBOX_STREAM_KEY`, `OUTBOX_STREAM_GROUP`, `OUTBOX_STREAM_CONSUMER` and `OUTBOX_STREAM_START_ID` for an isolated consumer. Use `0-0` to make the group eligible to receive the retained stream history, or a specific stream ID only when the consumer's replay boundary has been reviewed.

## Known limitations and escalation

The direct schedule editor is the supported placement path. Recommendation and graph prototypes are advisory experiments and must not be used to bypass the editor's authorization, availability or conflict checks. Solr is an opt-in benchmark service; administrator searches continue to use PostgreSQL until the recorded query set, freshness, authorization and latency review is accepted.

Escalate a problem to an operator when the same mutation fails after a reload with the original values intact, when `schedule_web` or `api_geteway` is unhealthy, or when the Outbox inspection shows a growing pending count. Include the page, scope (semester, faculty and group-semester), action, timestamp and exact Russian error. Never include passwords, bearer tokens, cookies, proxy credentials or raw private payloads.

## Running the Solr experiment

Start the isolated profile with `docker compose --profile search-experiment up -d solr`. Load only anonymized records into the `schedule_experiment` collection; `docs/solr_sample_documents.json` is a tiny local fixture. From the repository root, run `ruby scripts/solr_benchmark.rb`; the bundled fixture defaults to its `name_txt` field. Set `SOLR_QUERY_FIELD`, `SOLR_ITERATIONS` and `SOLR_WARMUP` only when changing the collection schema or sample counts, or set `SOLR_URL` for another local collection. The benchmark artifact records the selected field and p50/p95 results. The current interpretation and defer decision are recorded in `docs/SOLR_EVALUATION_REPORT.md`. Save the JSON output with the query-set version and compare the same queries against PostgreSQL. Do not route administrator searches to Solr until authorization filtering, update/delete behavior, freshness, p95 latency and fallback behavior have been reviewed.
