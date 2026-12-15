import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, Check, CircleAlert, LoaderCircle, RotateCcw, TriangleAlert } from "lucide-react"
import type { ScheduleGenerationBootstrap } from "./types"
import { formatGroupLabel } from "./groupDisplay"

type Row = Record<string, unknown>
type Run = NonNullable<ScheduleGenerationBootstrap["run"]>
type Option = { key: string; label: string }
const ACTIVE = new Set(["queued", "processing", "solving", "validating"])
const statusLabels: Record<string, string> = {
  queued: "В очереди", processing: "Составление", solving: "Составление", validating: "Проверка",
  proposed: "Готово к проверке", published: "Опубликовано", completed: "Готово",
  failed: "Ошибка", infeasible: "Нет решения", cancelled: "Остановлено"
}
const phaseLabels: Record<string, string> = {
  preparing: "Подготовка модели расписания", presolving: "Анализ ограничений и упрощение модели",
  searching: "Поиск допустимых размещений", validating: "Проверка результата", complete: "Поиск завершён",
  proposed: "Черновик готов", infeasible: "Допустимое решение не найдено", failed: "Ошибка обработки", cancelled: "Составление остановлено"
}
const findingLabels: Record<string, string> = {
  TEACHER_UNAVAILABLE: "Преподаватель недоступен в это время", ROOM_RESERVED: "Аудитория зарезервирована",
  ROOM_CAPACITY: "В аудитории недостаточно мест", ROOM_NOT_ASSIGNED: "Аудитория не закреплена за нагрузкой",
  TEACHER_CLASH: "Преподаватель назначен на два занятия одновременно", GROUP_CLASH: "У группы два занятия одновременно",
  ROOM_CLASH: "Аудитория занята двумя занятиями одновременно", TEACHER_SOFT_PREFERENCE_NOT_MET: "Не удалось учесть мягкое пожелание преподавателя",
  PROFILE_TEXT_CONTRADICTION: "Пожелание противоречит ограничению в профиле преподавателя", AMBIGUOUS_PREFERENCE: "Пожелание требует уточнения",
  SUBGROUP_WORKLOAD_IMBALANCE: "Перенос подгруппы требует компенсирующего изменения часов",
  NO_FEASIBLE_PLACEMENTS: "Для занятия нет допустимых вариантов времени", INFEASIBLE_ASSIGNMENT_CORE: "Эти занятия нельзя разместить одновременно",
  UNPLACED_REQUIRED_LESSON: "Обязательное занятие не попало в черновик", UNSUPPORTED_ROOM_CAPABILITY: "Пожелание зависит от оборудования, которое пока нельзя проверить",
  UNSUPPORTED_PREFERENCE: "Формулировка требует уточнения администратором", MODEL_INFEASIBLE: "Не удалось построить модель расписания"
}
const days: Record<string, string> = {
  monday: "Понедельник", tuesday: "Вторник", wednesday: "Среда", thursday: "Четверг", friday: "Пятница", saturday: "Суббота"
}

const object = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {}
const list = (value: unknown): Row[] => Array.isArray(value) ? value.map(object) : []
const string = (value: unknown) => value == null ? "" : String(value)
const number = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0
const options = (value: unknown): Option[] => list(value).flatMap((item) => item.key == null ? [] : [{ key: string(item.key), label: string(item.label) }])
const route = (template: string, replacements: Record<string, unknown>) => Object.entries(replacements).reduce((url, [key, value]) => url.replaceAll(`__${key}__`, encodeURIComponent(string(value))), template)
const subgroupGroups = (row: Row) => Array.isArray(row.subgroup_balance_keys) ? row.subgroup_balance_keys.map(String) : []
function restorableKeys(run: Run | null) {
  if (!run || run.status !== "proposed") return []
  const findings = list(run.findings)
  if (findings.some((finding) => finding.severity === "error")) return []
  const placements = list(run.proposal)
  const conflicts = new Set(findings.flatMap((finding) => Array.isArray(finding.lessons) ? finding.lessons.map(String) : []))
  placements.forEach((placement) => {
    if (placement.action === "update_existing" && Array.isArray(placement.source_event_ids) && placement.source_event_ids.map(String).some((id) => conflicts.has(id))) conflicts.add(string(placement.key))
  })
  const valid = new Set(placements.filter((placement) => !conflicts.has(string(placement.key))).map((placement) => string(placement.key)))
  try {
    const saved = JSON.parse(sessionStorage.getItem(`schedule-generation-selection:${string(run.id)}`) || "null") as { revision?: unknown; keys?: unknown } | null
    return saved?.revision === string(run.revision) && Array.isArray(saved.keys) ? saved.keys.map(String).filter((key) => valid.has(key)) : []
  } catch { return [] }
}

function SubmissionFields({ token, method = "patch" }: { token: string; method?: "patch" | "post" }) {
  return <><input type="hidden" name="authenticity_token" value={token} />{method === "patch" && <input type="hidden" name="_method" value="patch" />}</>
}

function RoomChoice({ name, rooms, value }: {
  name: string; rooms: Row[]; value: string
}) {
  const [query, setQuery] = useState("")
  const choices = [{ key: "none", label: "Без аудитории" }, ...rooms.flatMap((room) => room.key == null ? [] : [{ key: string(room.key), label: string(room.label) }])]
  if (choices.length <= 5) return <label className="generation-field">Аудитория<select name={name} defaultValue={value || "none"}>
    {choices.map((room) => <option key={room.key} value={room.key}>{room.label}</option>)}
  </select></label>
  const normalizedQuery = query.trim().toLocaleLowerCase("ru")
  const filtered = choices.filter((room) => room.label.toLocaleLowerCase("ru").includes(normalizedQuery))
  return <fieldset className="generation-room-picker"><legend>Аудитория</legend>
    <label className="generation-field">Поиск по назначенным аудиториям<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="generation-room-picker__choices" role="radiogroup" aria-label="Назначенная аудитория">
      {filtered.map((room) => <label key={room.key} className="generation-room-choice"><input type="radio" name={name} value={room.key} defaultChecked={room.key === (value || "none")} /><span>{room.label}</span></label>)}
      {filtered.length === 0 && <p role="status">Аудитории не найдены.</p>}
    </div>
  </fieldset>
}

function EditSelect({ label, name, items, value, required = false }: { label: string; name: string; items: Option[]; value: unknown; required?: boolean }) {
  return <label className="generation-field">{label}<select name={name} defaultValue={string(value)} required={required}>
    {items.map((item) => <option value={item.key} key={item.key}>{item.label}</option>)}
  </select></label>
}

function GenerationEditors({ bootstrap, run, rows, editOptions }: { bootstrap: ScheduleGenerationBootstrap; run: Run; rows: Row[]; editOptions: Row }) {
  const proposalDraft = bootstrap.proposalDraft
  const proposal = proposalDraft ? rows.find((row) => string(row.key) === string(proposalDraft.key)) : null
  const existingDraft = bootstrap.existingEventDraft
  const existingOptions = list(editOptions.existing_events)
  const existingRow = existingDraft ? existingOptions.find((row) => string(row.event_id) === string(existingDraft.event_id) || (Array.isArray(row.source_event_ids) && row.source_event_ids.map(String).includes(string(existingDraft.event_id)))) : null
  const datedDraft = bootstrap.datedEventDraft
  const datedRow = datedDraft ? list(editOptions.dated_events).find((row) => string(row.event_id) === string(datedDraft.event_id) && string(row.source_date) === string(datedDraft.source_date)) : null
  const weekdays = options(editOptions.weekdays)
  const slots = options(editOptions.time_slots)
  const revision = string(run.revision)
  const existingRooms = [...list(existingRow?.eligible_rooms), ...list(existingRow?.current_room).filter(Boolean)]
    .filter((room, index, all) => all.findIndex((item) => string(item.key) === string(room.key)) === index)

  return <div className="generation-editors">
    {proposalDraft && proposal && <section className="generation-editor" aria-labelledby="generation-proposal-edit-title">
      <h2 id="generation-proposal-edit-title">Изменить занятие · {string(proposal.subject)} · {formatGroupLabel(string(proposal.group_label))}</h2>
      <form action={route(bootstrap.urls.proposalTemplate, { PROPOSAL_KEY: proposal.key })} method="post">
        <SubmissionFields token={bootstrap.csrfToken} /><input type="hidden" name="proposal_edit[revision]" value={revision} />
        <div className="generation-editor__fields">
          <EditSelect label="День недели" name="proposal_edit[weekday]" items={weekdays} value={proposalDraft.weekday} />
          <EditSelect label="Время" name="proposal_edit[slot]" items={slots} value={proposalDraft.slot} />
          <EditSelect label="Тип недели" name="proposal_edit[week_type]" items={options(object(editOptions.week_types_by_proposal)[string(proposal.key)])} value={proposalDraft.week_type} />
          <RoomChoice name="proposal_edit[room]" rooms={list(object(editOptions.rooms_by_requirement)[string(proposal.requirement)])} value={string(proposalDraft.room)} />
        </div>
        <button className="button button-primary" type="submit"><Check size={16} aria-hidden="true" />Сохранить и проверить конфликты</button>
      </form>
    </section>}

    {existingDraft && existingRow && <section className="generation-editor" aria-labelledby="generation-existing-edit-title">
      <h2 id="generation-existing-edit-title">Изменение занятия в черновике · {[existingRow.subject, formatGroupLabel(string(existingRow.group_label))].filter(Boolean).join(" · ")}</h2>
      <p>День, время, чётность и аудитория применятся только после публикации. Исходное расписание пока не меняется.</p>
      <form action={route(bootstrap.urls.existingEventTemplate, { EVENT_ID: existingRow.event_id })} method="post">
        <SubmissionFields token={bootstrap.csrfToken} /><input type="hidden" name="existing_edit[revision]" value={revision} />
        <div className="generation-editor__fields">
          <EditSelect label="День недели" name="existing_edit[weekday]" items={weekdays} value={existingDraft.weekday} />
          <EditSelect label="Время" name="existing_edit[slot]" items={slots} value={existingDraft.slot} />
          <EditSelect label="Тип недели" name="existing_edit[week_type]" items={options(existingRow.week_types)} value={existingDraft.week_type || existingRow.week_type} />
          {(Array.isArray(existingRow.subgroups) ? existingRow.subgroups : []).length > 1 ? <label className="generation-field">Подгруппа<select name="existing_edit[subgroup]" defaultValue={string(existingDraft.subgroup)}>{(Array.isArray(existingRow.subgroups) ? existingRow.subgroups : []).map((item) => {
            const value = string(typeof item === "object" ? object(item).value : item)
            return <option key={value} value={value}>{value === "0" ? "Вся группа" : `Подгруппа ${value}`}</option>
          })}</select></label> : <><input type="hidden" name="existing_edit[subgroup]" value={string((Array.isArray(existingRow.subgroups) && existingRow.subgroups[0]) || existingDraft.subgroup)} /><p className="generation-field-note">{number(existingDraft.subgroup) === 0 ? "Вся группа" : `Подгруппа ${string(existingDraft.subgroup)}`} · задано правилами нагрузки</p></>}
          <RoomChoice name="existing_edit[room]" rooms={existingRooms} value={string(existingDraft.room)} />
        </div>
        <button className="button button-primary" type="submit"><Check size={16} aria-hidden="true" />Сохранить изменение</button>
      </form>
    </section>}

    {datedDraft && datedRow && <section className="generation-editor" aria-labelledby="generation-dated-edit-title">
      <h2 id="generation-dated-edit-title">Изменить занятие на дату · {[datedRow.subject, formatGroupLabel(string(datedRow.group_label))].filter(Boolean).join(" · ")}</h2>
      <p>Изменение останется в черновике до публикации. Исходное расписание пока не меняется.</p>
      <form action={route(bootstrap.urls.datedEventTemplate, { EVENT_ID: datedRow.event_id })} method="post">
        <SubmissionFields token={bootstrap.csrfToken} /><input type="hidden" name="dated_edit[revision]" value={revision} /><input type="hidden" name="dated_edit[source_date]" value={string(datedRow.source_date)} />
        <div className="generation-editor__fields">
          <label className="generation-field">Новая дата<input type="date" name="dated_edit[new_date]" defaultValue={string(datedDraft.new_date)} required /></label>
          <EditSelect label="Время" name="dated_edit[slot]" items={slots} value={datedDraft.slot} />
          <RoomChoice name="dated_edit[room]" rooms={list(datedRow.eligible_rooms)} value={string(datedDraft.room)} />
          <label className="generation-field">Подгруппа<select name="dated_edit[subgroup]" defaultValue={string(datedDraft.subgroup)}>{(Array.isArray(datedRow.subgroups) ? datedRow.subgroups : []).map((item) => {
            const value = string(typeof item === "object" ? object(item).value : item)
            return <option key={value} value={value}>{value === "0" ? "Вся группа" : `Подгруппа ${value}`}</option>
          })}</select></label>
        </div>
        <button className="button button-primary" type="submit"><Check size={16} aria-hidden="true" />Сохранить и проверить конфликты</button>
      </form>
    </section>}
  </div>
}

export function ScheduleGenerationPage({ bootstrap, embedded = false }: { bootstrap: ScheduleGenerationBootstrap; embedded?: boolean }) {
  const Container = embedded ? "section" : "main"
  const [run, setRun] = useState<Run | null>(bootstrap.run)
  const [pollError, setPollError] = useState(false)
  const [selectedKeys, setSelectedKeys] = useState<string[]>(() => restorableKeys(bootstrap.run))
  const runId = string(run?.id || bootstrap.urls.progress.split("/").filter(Boolean).at(-2))
  const revision = string(run?.revision)
  const status = string(run?.status)
  const runSequence = number(run?.event_sequence)
  const runAvailable = bootstrap.run !== null
  const progress = object(run?.progress)
  const editOptions = object(run?.proposal_edit_options)
  const findings = list(run?.findings)
  const placements = list(run?.proposal)
  const errors = findings.some((finding) => string(finding.severity) === "error")
  const conflictedKeys = useMemo(() => {
    const values = new Set(findings.filter((finding) => finding.severity === "error").flatMap((finding) => Array.isArray(finding.lessons) ? finding.lessons.map(String) : []))
    placements.forEach((placement) => {
      if (placement.action === "update_existing" && Array.isArray(placement.source_event_ids) && placement.source_event_ids.map(String).some((id) => values.has(id))) values.add(string(placement.key))
    })
    return values
  }, [findings, placements])
  const unplacedUnits = findings.filter((finding) => finding.code === "UNPLACED_REQUIRED_LESSON").flatMap((finding) => list(finding.lesson_units))
  const publishable = placements.filter((placement) => !conflictedKeys.has(string(placement.key)))
  const storageKey = `schedule-generation-selection:${runId}`

  useEffect(() => {
    if (!runAvailable || !ACTIVE.has(status) || !bootstrap.urls.progress) return
    let disposed = false
    let timeout = 0
    let controller: AbortController | null = null
    let sequence = runSequence
    const poll = async () => {
      controller = new AbortController()
      try {
        const url = new URL(bootstrap.urls.progress, window.location.href)
        url.searchParams.set("after", String(sequence))
        const response = await fetch(url, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }, signal: controller.signal })
        if (disposed) return
        if (response.redirected) { window.location.assign(response.url); return }
        if (!response.ok) throw new Error("progress request failed")
        const update = object(await response.json())
        if (disposed) return
        if (update.changed) {
          const nextSequence = number(update.event_sequence)
          if (Number.isSafeInteger(nextSequence) && nextSequence > sequence) {
            sequence = nextSequence
            const nextStatus = string(update.status)
            setRun((current) => current ? { ...current, ...update, progress: object(update.progress), event_sequence: nextSequence } : current)
            setPollError(false)
            if (!ACTIVE.has(nextStatus)) {
              window.dispatchEvent(new CustomEvent("admin:navigate", {
                detail: {
                  href: window.location.href,
                  scroll: "current",
                  refresh: true,
                  preserveFocus: true
                }
              }))
              return
            }
          }
        }
      } catch {
        if (controller?.signal.aborted || disposed) return
        setPollError(true)
      } finally {
        if (!disposed) timeout = window.setTimeout(poll, 2000)
      }
    }
    void poll()
    return () => { disposed = true; window.clearTimeout(timeout); controller?.abort() }
  }, [bootstrap.urls.progress, runAvailable, run?.id, runSequence, status])

  useEffect(() => {
    if (!runId || !revision || status !== "proposed") return
    if (errors) { try { sessionStorage.removeItem(storageKey) } catch { /* Storage can be unavailable. */ }; return }
    try {
      if (selectedKeys.length) sessionStorage.setItem(storageKey, JSON.stringify({ revision, keys: selectedKeys }))
      else sessionStorage.removeItem(storageKey)
    } catch { /* Selection persistence is optional; publishing remains available. */ }
  }, [selectedKeys, runId, revision, status, errors, storageKey])

  const toggleSelection = (changed: Row, checked: boolean) => {
    const initial = subgroupGroups(changed)
    if (!initial.length) {
      const key = string(changed.key)
      setSelectedKeys((current) => checked ? [...new Set([...current, key])] : current.filter((item) => item !== key))
      return
    }
    const groups = new Set(initial)
    const keys = new Set([string(changed.key)])
    let expanded = true
    while (expanded) {
      expanded = false
      publishable.forEach((row) => {
        const rowGroups = subgroupGroups(row)
        if (keys.has(string(row.key)) || !rowGroups.some((group) => groups.has(group))) return
        keys.add(string(row.key))
        rowGroups.forEach((group) => { if (!groups.has(group)) { groups.add(group); expanded = true } })
      })
    }
    setSelectedKeys((current) => {
      const next = new Set(current)
      keys.forEach((key) => checked ? next.add(key) : next.delete(key))
      return [...next]
    })
  }

  const scope = run?.scope_type === "university" ? "весь университет" : "факультет"
  const active = ACTIVE.has(status)
  const phase = string(progress.phase || run?.phase)
  const placed = number(progress.placed)
  const total = number(progress.total)
  const idle = number(progress.solver_idle_seconds)
  const completeIncumbent = phase === "searching" && number(progress.solutions) > 0 && total > 0 && placed >= total
  const activity = completeIncumbent ? "Решатель улучшает качество полного варианта расписания" : phaseLabels[phase] || (status === "solving" ? "Решатель запускается" : "Подготовка расписания")
  const metrics = [
    progress.solutions !== undefined ? (number(progress.solutions) === 0 ? "Допустимых вариантов пока нет." : `Допустимых вариантов: ${number(progress.solutions)}.`) : null,
    progress.branches !== undefined && progress.conflicts !== undefined ? `Ветвей поиска: ${number(progress.branches)}; конфликтов поиска: ${number(progress.conflicts)}.` : null,
    number(progress.bound_updates) > 0 ? `Обновлений нижней границы качества: ${number(progress.bound_updates)}.` : null,
    progress.elapsed_seconds !== undefined ? `Прошло секунд: ${number(progress.elapsed_seconds).toFixed(1)}.` : null,
    progress.solver_idle_seconds !== undefined ? `Последнее обновление решателя: ${Math.max(0, idle).toFixed(1)} сек. назад.` : null,
    progress.best_objective !== undefined ? `Целевая оценка (меньше — лучше): ${string(progress.best_objective)}${progress.objective_bound !== undefined ? `; нижняя граница: ${string(progress.objective_bound)}` : ""}.` : null
  ].filter(Boolean)
  const editLink = (placement: Row) => {
    if (placement.action === "update_existing") return route(bootstrap.urls.editExistingEventPageTemplate, { EVENT_ID: Array.isArray(placement.source_event_ids) ? placement.source_event_ids[0] : "" })
    if (placement.action === "move_dated_occurrence") return route(bootstrap.urls.editDatedEventPageTemplate, { EVENT_ID: Array.isArray(placement.source_schedule_event_ids) ? placement.source_schedule_event_ids[0] : "", SOURCE_DATE: placement.source_date })
    return route(bootstrap.urls.editProposalPageTemplate, { PROPOSAL_KEY: placement.key })
  }

  return <Container className="schedule-generation-page" aria-labelledby="generation-page-title">
    <header className="schedule-generation-heading">
      <div><p className="schedule-generation-context">Расписание{bootstrap.semesterLabel ? ` · ${bootstrap.semesterLabel}` : ""}</p><h1 id="generation-page-title">Составление расписания</h1></div>
      <a className="button button-secondary" href={bootstrap.urls.close}><ArrowLeft size={16} aria-hidden="true" />К расписанию</a>
    </header>

    {bootstrap.feedback.alert && <p className="generation-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}
    {bootstrap.feedback.notice && <p className="generation-feedback is-notice" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.loadFailed || !run ? <section className="generation-state is-error" role="alert"><CircleAlert size={20} aria-hidden="true" /><div><strong>Не удалось загрузить черновик</strong><p>Составление не изменило опубликованное расписание. Повторите запрос.</p></div><a className="button button-secondary" href={window.location.href}><RotateCcw size={15} aria-hidden="true" />Повторить</a></section> : <>
      <section className="generation-run-panel" aria-labelledby="generation-run-title" aria-busy={active}>
        <header className="generation-run-heading"><div><p>Черновик расписания · {scope}</p><h2 id="generation-run-title">{statusLabels[status] || "Состояние неизвестно"}</h2></div>{active && <span className="generation-live"><LoaderCircle size={16} aria-hidden="true" />Выполняется</span>}</header>

        {active && <div className="generation-progress" role="status" aria-live="polite">
          <div className="generation-progress__activity"><LoaderCircle size={18} aria-hidden="true" /><div><strong>{activity}</strong><span>Размещено {placed} из {total} занятий. Обновления приходят автоматически.</span></div></div>
          {metrics.length > 0 && <p className="generation-progress__metrics">{metrics.join(" ")}</p>}
          {pollError && <p className="generation-poll-error" role="status">Не удалось обновить ход составления; повторяем запрос.</p>}
          {bootstrap.permissions.canEditDraft && <form action={bootstrap.urls.cancel} method="post" className="generation-cancel-form"><SubmissionFields token={bootstrap.csrfToken} method="post" /><button className="button button-secondary" type="submit">Остановить составление</button></form>}
        </div>}

        {status === "cancelled" && <div className="generation-state"><CircleAlert size={19} aria-hidden="true" /><div><strong>Составление остановлено</strong><p>Опубликованное расписание не изменилось.</p></div></div>}
        {status === "failed" && <p className="generation-message is-error" role="alert">Не удалось составить расписание: {({ NO_WORKLOAD_IN_SCOPE: "в выбранной области нет активной нагрузки", NO_TIME_SLOTS: "не настроено время учебных пар", SEMESTER_DATES_UNCONFIGURED: "для учебных групп не настроены даты семестра", UNASSIGNED_TEACHER: "для одного из занятий не назначен преподаватель", SCHEDULER_UNAVAILABLE: "сервис генерации временно недоступен" } as Record<string, string>)[string(run.error_code)] || "ошибка обработки"}.</p>}
        {status === "infeasible" && <><p className="generation-message is-error" role="alert">Для текущих ограничений не найдено допустимое расписание. Проверьте конфликты и исходную нагрузку.</p>{findings.length > 0 && <ul className="generation-infeasible-findings">{findings.map((finding, index) => <li key={`${string(finding.code)}-${index}`}><strong>{findingLabels[string(finding.code)] || "Требуется проверка расписания"}</strong><span>{string(finding.message) || "Проверьте ограничения и нагрузку, затем создайте черновик заново."}</span></li>)}</ul>}</>}

        {!active && status !== "failed" && status !== "infeasible" && status !== "cancelled" && <GenerationResults
          bootstrap={bootstrap} run={run} placements={placements} findings={findings} editOptions={editOptions} errors={errors}
          unplacedUnits={unplacedUnits} conflictedKeys={conflictedKeys} publishable={publishable} selectedKeys={selectedKeys}
          onToggle={toggleSelection} editLink={editLink} />}
        {!active && bootstrap.permissions.canEditDraft && <GenerationEditForms bootstrap={bootstrap} run={run} rows={placements} editOptions={editOptions} />}
      </section>
    </>}
  </Container>
}

function GenerationEditForms({ bootstrap, run, rows, editOptions }: { bootstrap: ScheduleGenerationBootstrap; run: Run; rows: Row[]; editOptions: Row }) {
  if (run.status !== "proposed") return null
  return <GenerationEditors bootstrap={bootstrap} run={run} rows={rows} editOptions={editOptions} />
}

function GenerationResults({ bootstrap, run, placements, findings, editOptions, errors, unplacedUnits, conflictedKeys, publishable, selectedKeys, onToggle, editLink }: {
  bootstrap: ScheduleGenerationBootstrap; run: Run; placements: Row[]; findings: Row[]; editOptions: Row; errors: boolean; unplacedUnits: Row[];
  conflictedKeys: Set<string>; publishable: Row[]; selectedKeys: string[]; onToggle: (row: Row, checked: boolean) => void; editLink: (row: Row) => string
}) {
  const status = string(run.status)
  const progress = object(run.progress)
  const publishedCount = number(progress.published_count)
  const unplacedOptions = object(editOptions.rooms_by_unplaced)
  const existingOptions = list(editOptions.existing_events)
  const datedOptions = list(editOptions.dated_events)
  const useSelection = status === "proposed" && bootstrap.permissions.canPublish
  const canEditDraft = bootstrap.permissions.canEditDraft
  const countLabel = errors ? "Исправьте все ошибки черновика, чтобы выбрать занятия для публикации." : `Выбрано занятий: ${selectedKeys.length}.`

  return <div className="generation-results">
    {(placements.length === 0 && publishedCount === 0 && status === "proposed") ? unplacedUnits.length > 0
      ? <p className="generation-message is-error" role="alert">Не удалось разместить {unplacedUnits.length} обязательных занятий. Назначьте время в форме ошибки ниже; публикация останется заблокированной до проверки всех занятий.</p>
      : <p className="generation-message" role="status">Новых занятий для публикации нет. Существующие занятия остались без изменений.</p>
      : <p className="generation-message" role="status">В черновике занятий: {placements.length}.{status === "published" ? " Все выбранные изменения опубликованы в основном расписании." : publishedCount > 0 ? ` Уже опубликовано изменений: ${publishedCount}. Новые занятия добавлены, а выбранные существующие занятия обновлены.` : " Это частный черновик; опубликованное расписание не менялось."}</p>}
    {unplacedUnits.length > 0 && <p className="generation-message is-error" role="alert">В черновике не хватает обязательных занятий: {unplacedUnits.length}. Выберите время в каждой карточке; публикация заблокирована до повторной проверки.</p>}

    {findings.length > 0 && <section className="generation-findings" aria-label="Проверка черновика">
      <h3>Замечания проверки</h3>
      {findings.map((finding, index) => {
        const units = finding.code === "UNPLACED_REQUIRED_LESSON" ? list(finding.lesson_units) : []
        const requirementKeys = Array.isArray(finding.sources) ? finding.sources.map(String) : []
        const matchingSplitEvents = finding.code === "SUBGROUP_WORKLOAD_IMBALANCE" ? existingOptions.filter((row) => Array.isArray(row.requirements) && row.requirements.map(String).some((key) => requirementKeys.includes(key)) && Array.isArray(row.subgroups) && row.subgroups.length > 1) : []
        const lessonKeys = Array.isArray(finding.lessons) ? finding.lessons.map(String) : []
        const linkedExisting = existingOptions.filter((row) => Array.isArray(row.source_event_ids) && row.source_event_ids.map(String).some((id) => lessonKeys.includes(id)))
        const linkedDated = datedOptions.filter((row) => lessonKeys.includes(string(row.lesson_key)))
        return <article className={`generation-finding${finding.severity === "review" ? " is-review" : " is-error"}`} key={`${string(finding.code)}-${index}`}>
          {finding.severity === "review" ? <TriangleAlert size={18} aria-hidden="true" /> : <CircleAlert size={18} aria-hidden="true" />}
          <div className="generation-finding__content"><strong>{findingLabels[string(finding.code)] || "Требуется проверка расписания"}</strong><p>{string(finding.message) || "Проверьте выделенные занятия и ограничения."}</p>
            {linkedExisting.map((row) => <a key={string(row.event_id)} href={editLink({ action: "update_existing", source_event_ids: [row.event_id] })}>Изменить «{[row.subject, formatGroupLabel(string(row.group_label))].filter(Boolean).join(" · ") || "занятие"}» в черновике</a>)}
            {linkedDated.map((row) => <a key={`${string(row.event_id)}-${string(row.source_date)}`} href={editLink({ action: "move_dated_occurrence", source_schedule_event_ids: [row.event_id], source_date: row.source_date })}>Изменить занятие на {string(row.source_date)} в черновике</a>)}
            {matchingSplitEvents.length > 0 && <><p>Чтобы сохранить часы обеих подгрупп, измените компенсирующие занятия этой нагрузки:</p>{matchingSplitEvents.map((row) => <a key={string(row.event_id)} href={editLink({ action: "update_existing", source_event_ids: [row.event_id] })}>Подгруппа · {[row.subject, formatGroupLabel(string(row.group_label))].filter(Boolean).join(" · ")}</a>)}</>}
            {units.map((unit, unitIndex) => <UnplacedLessonForm key={`${string(unit.requirement)}-${string(unit.ordinal)}-${string(unit.subgroup)}-${unitIndex}`} bootstrap={bootstrap} run={run} editOptions={editOptions} unit={unit} rooms={list(unplacedOptions[`${string(unit.requirement)}:${string(unit.ordinal)}:${string(unit.subgroup)}`])} />)}
            {placements.filter((row) => row.action === "update_existing" && lessonKeys.includes(string(row.key))).map((row) => <a key={string(row.key)} href={editLink(row)}>Изменить занятие в черновике</a>)}
          </div>
        </article>
      })}
    </section>}

    {placements.length > 0 && <form action={bootstrap.urls.publish} method="post" className="generation-publish-form">
      <SubmissionFields token={bootstrap.csrfToken} method="post" /><input type="hidden" name="revision" value={string(run.revision)} />
      {useSelection && <p>Отметьте занятия, которые готовы к публикации. Строки с конфликтами недоступны. Сначала исправьте все ошибки черновика; выбранные занятия дополнительно проверятся вместе с текущим расписанием.</p>}
      <div className="generation-table-wrap" role="region" aria-label="Предложенные занятия, прокручиваемая таблица" tabIndex={0}>
        <table className="generation-table"><caption className="visually-hidden">Черновик расписания: предложенные занятия</caption><thead><tr>
          {useSelection && <th scope="col">К публикации</th>}{canEditDraft && <th scope="col">Изменить</th>}
          <th scope="col">День</th><th scope="col">Время</th><th scope="col">Группа</th><th scope="col">Дисциплина</th><th scope="col">Преподаватели</th><th scope="col">Аудитория</th><th scope="col">Неделя</th>
        </tr></thead><tbody>{placements.map((placement) => {
          const key = string(placement.key)
          const conflicted = conflictedKeys.has(key)
          const teacherLabels = Array.isArray(placement.teacher_labels) ? placement.teacher_labels.map(String).join(", ") : Array.isArray(placement.teachers) ? placement.teachers.map(String).join(", ") : string(placement.teachers)
          return <tr className={conflicted ? "is-conflict" : ""} key={key}>
            {useSelection && <td>{conflicted ? <span className="generation-conflict-label">Конфликт</span> : <label className="generation-row-select"><input type="checkbox" name="accepted_keys[]" value={key} checked={selectedKeys.includes(key)} disabled={errors} onChange={(event) => onToggle(placement, event.target.checked)} /><span className="visually-hidden">Опубликовать: {[placement.subject, formatGroupLabel(string(placement.group_label)), days[string(placement.weekday)] || string(placement.weekday), placement.slot_label].filter(Boolean).join(", ")}{subgroupGroups(placement).length ? " · вместе с изменениями подгруппы этой нагрузки" : ""}</span></label>}</td>}{canEditDraft && <td><a className="button button-tertiary generation-edit-link" href={editLink(placement)}>Изменить</a></td>}
            <td>{days[string(placement.weekday)] || string(placement.weekday)}</td><td>{string(placement.slot_label)}</td><td>{formatGroupLabel(string(placement.group_label))}{number(placement.subgroup) > 0 ? ` · подгруппа ${number(placement.subgroup)}` : ""}</td>
            <td>{[placement.subject, placement.activity].filter(Boolean).map(String).join(" · ")}</td><td>{teacherLabels}</td><td>{string(placement.room_label) || "Не назначена"}</td><td>{({ both: "Каждую неделю", even: "Под чертой", odd: "Над чертой" } as Record<string, string>)[string(placement.week_type)] || string(placement.week_type)}</td>
          </tr>
        })}</tbody></table>
      </div>
      {useSelection && <div className="generation-publish-actions"><p role="status" aria-live="polite">{publishable.length === 0 ? "Исправьте ошибки в предложенных занятиях. После повторной проверки выбор для публикации станет доступен." : countLabel}</p><button className="button button-primary" type="submit" disabled={errors || selectedKeys.length === 0}><Check size={16} aria-hidden="true" />Опубликовать выбранные занятия</button></div>}
    </form>}
  </div>
}

function UnplacedLessonForm({ bootstrap, run, editOptions, unit, rooms }: { bootstrap: ScheduleGenerationBootstrap; run: Run; editOptions: Row; unit: Row; rooms: Row[] }) {
  const key = `${string(unit.requirement)}:${string(unit.ordinal)}:${string(unit.subgroup)}`
  const roomOptions = options(rooms).length ? options(rooms) : [{ key: "none", label: "Без аудитории" }]
  const action = route(bootstrap.urls.unplacedTemplate, { REQUIREMENT_KEY: unit.requirement, ORDINAL: unit.ordinal, SUBGROUP: unit.subgroup })
  return <form action={action} method="post" className="unplaced-lesson-form">
    <SubmissionFields token={bootstrap.csrfToken} /><input type="hidden" name="unplaced_edit[revision]" value={string(run.revision)} />
    <strong>{[formatGroupLabel(string(unit.group)), unit.subject, `занятие ${string(unit.ordinal)}`, number(unit.subgroup) > 0 ? `подгруппа ${string(unit.subgroup)}` : null].filter(Boolean).join(" · ")}</strong>
    <EditSelect label="День недели" name="unplaced_edit[weekday]" items={options(editOptions.weekdays)} value="monday" />
    <EditSelect label="Время" name="unplaced_edit[slot]" items={options(editOptions.time_slots)} value={""} />
    <EditSelect label="Тип недели" name="unplaced_edit[week_type]" items={options(object(editOptions.week_types_by_unplaced)[key])} value={options(object(editOptions.week_types_by_unplaced)[key])[0]?.key || ""} />
    <EditSelect label="Аудитория" name="unplaced_edit[room]" items={roomOptions} value={roomOptions[0]?.key || "none"} />
    <button className="button button-primary" type="submit"><Check size={15} aria-hidden="true" />Добавить в черновик</button>
  </form>
}
