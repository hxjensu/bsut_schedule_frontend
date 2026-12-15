import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react"
import {
  ArrowRight, CalendarClock, ChevronDown, CircleAlert, Search, Save, SlidersHorizontal
} from "lucide-react"
import type { PeriodSettingsBootstrap } from "./types"
import { CalendarTabs } from "./CalendarTabs"
import { navigateAdmin } from "./adminNavigation"
import { AdminPageHeading } from "./AdminPageHeading"
import { formatGroupLabel } from "./groupDisplay"
import { useAdminNavigationBusy } from "./adminNavigation"

const periodTypes = [
  ["semester", "Учебный семестр"],
  ["lecture_week", "Лекционная неделя"],
  ["credit_week", "Зачётная неделя"],
  ["exam_session", "Экзаменационная сессия"]
] as const

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

function Section({ title, count, initialOpen = false, children }: { title: string; count?: number; initialOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initialOpen)
  const id = `period-section-${title.toLocaleLowerCase("ru").replace(/[^\p{L}\p{N}]+/gu, "-")}`
  return <section className={`period-section${open ? " is-open" : ""}`}>
    <button className="period-section-toggle" type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
      <span><strong>{title}</strong>{count !== undefined && <small>{count}</small>}</span><ChevronDown size={18} aria-hidden="true" />
    </button>
    {open && <div id={id} className="period-section-content">{children}</div>}
  </section>
}

function dateText(value: string) {
  if (!value) return ""
  const [year, month, day] = value.split("-").map(Number)
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(new Date(year, month - 1, day))
}

export function PeriodSettingsPage({ bootstrap }: { bootstrap: PeriodSettingsBootstrap }) {
  const [busy, setBusy] = useAdminNavigationBusy()
  const [facultyQuery, setFacultyQuery] = useState("")
  const [groupQuery, setGroupQuery] = useState("")
  const [selectedPeriodGroupIds, setSelectedPeriodGroupIds] = useState<number[]>(() => bootstrap.context.bulkGroupIds.length
    ? bootstrap.context.bulkGroupIds
    : bootstrap.context.groupId > 0 ? [bootstrap.context.groupId] : [])
  const [bulkLimitError, setBulkLimitError] = useState("")

  useEffect(() => {
    const syncSelection = (event: Event) => {
      const context = (event as CustomEvent<{ context?: Partial<PeriodSettingsBootstrap["context"]> | null }>).detail?.context
      if (!context || !Array.isArray(context.bulkGroupIds) || typeof context.groupId !== "number") return
      setSelectedPeriodGroupIds(context.bulkGroupIds.length ? context.bulkGroupIds : context.groupId > 0 ? [context.groupId] : [])
    }
    window.addEventListener("admin:navigation-complete", syncSelection)
    return () => window.removeEventListener("admin:navigation-complete", syncSelection)
  }, [])

  const reloadContext = (facultyId: number | null, semesterId: number | null) => {
    if (semesterId !== bootstrap.context.semesterId || facultyId !== bootstrap.context.facultyId) setSelectedPeriodGroupIds([])
    const url = new URL(bootstrap.urls.index, window.location.origin)
    if (facultyId) url.searchParams.set("faculty_id", String(facultyId))
    if (semesterId) url.searchParams.set("semester_id", String(semesterId))
    setBusy(true)
    navigateAdmin(`${url.pathname}${url.search}`)
  }

  const visibleFaculties = useMemo(() => bootstrap.faculties.filter((faculty) => faculty.label.toLocaleLowerCase("ru").includes(facultyQuery.trim().toLocaleLowerCase("ru"))), [bootstrap.faculties, facultyQuery])
  const visibleGroups = useMemo(() => bootstrap.groups.filter((group) => `${formatGroupLabel(group.label, group.course)} ${group.course} курс`.toLocaleLowerCase("ru").includes(groupQuery.trim().toLocaleLowerCase("ru"))), [bootstrap.groups, groupQuery])
  const selectedGroup = bootstrap.groups.find((group) => group.id === bootstrap.context.groupId)

  const beginSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.reportValidity()) return
    setBusy(true)
  }
  const togglePeriodGroup = (id: number) => {
    setBulkLimitError("")
    if (selectedPeriodGroupIds.includes(id)) setSelectedPeriodGroupIds(selectedPeriodGroupIds.filter((value) => value !== id))
    else if (selectedPeriodGroupIds.length >= 300) setBulkLimitError("Можно выбрать не более 300 групп за одну операцию.")
    else setSelectedPeriodGroupIds([...selectedPeriodGroupIds, id])
  }
  const setFacultySelection = (checked: boolean) => {
    const matching = bootstrap.groups.map((group) => group.id)
    setBulkLimitError("")
    if (checked && matching.length > 300) {
      setBulkLimitError("За один раз можно выбрать не более 300 групп. Выберите группы по отдельности.")
      return
    }
    setSelectedPeriodGroupIds(checked ? matching : [])
  }

  const scheduleUrl = () => {
    const url = new URL(bootstrap.urls.schedule, window.location.origin)
    if (bootstrap.context.semesterId) url.searchParams.set("semester_id", String(bootstrap.context.semesterId))
    if (bootstrap.context.facultyId) url.searchParams.set("faculty_id", String(bootstrap.context.facultyId))
    if (bootstrap.context.groupId) {
      url.searchParams.append("groups[]", String(bootstrap.context.groupId))
      url.searchParams.set("focus_group", String(bootstrap.context.groupId))
    }
    return `${url.pathname}${url.search}`
  }

  return <div className="period-settings-page" aria-busy={busy}>
    {busy && <div className="calendar-progress" role="status"><span /><span className="visually-hidden">Обновляем контекст</span></div>}
    <AdminPageHeading className="system-page-heading period-page-heading" title="Периоды обучения" description="Настройте даты для курса или сразу для нескольких групп." actions={bootstrap.context.groupId > 0 && <a className="button button-secondary" href={scheduleUrl()}><ArrowRight size={17} />Открыть расписание группы</a>} />
    <CalendarTabs tabs={bootstrap.calendarTabs} />
    {bootstrap.feedback.notice && <p className="calendar-feedback" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="calendar-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}

    <form action={bootstrap.urls.index} method="get" className="period-context-form" onSubmit={beginSubmit}>
      <input type="hidden" name="semester_id" value={bootstrap.context.semesterId || ""} />
      <input type="hidden" name="faculty_id" value={bootstrap.context.facultyId || ""} />
      <input type="hidden" name="group_id" value={selectedPeriodGroupIds.length === 1 ? selectedPeriodGroupIds[0] : ""} />
      {selectedPeriodGroupIds.map((id) => <input type="hidden" name="groups[]" value={id} key={id} />)}

      <Section title="Факультет" count={bootstrap.faculties.length} initialOpen={!bootstrap.context.facultyId}>
        {bootstrap.state.facultiesFailed ? <div className="period-state is-error" role="alert"><CircleAlert size={19} /><span>Список факультетов временно недоступен.</span><a href={window.location.href}>Повторить</a></div>
          : <><label className="period-search"><Search size={16} /><span className="visually-hidden">Поиск факультета</span><input type="search" value={facultyQuery} onChange={(event) => setFacultyQuery(event.target.value)} placeholder="Найти факультет" /></label>
            <div className="period-choice-grid" role="radiogroup" aria-label="Факультет">
              {visibleFaculties.map((faculty) => <label className={`period-choice${bootstrap.context.facultyId === faculty.id ? " is-selected" : ""}`} key={faculty.id}><input type="radio" name="faculty_choice" value={faculty.id} checked={bootstrap.context.facultyId === faculty.id} onChange={() => reloadContext(faculty.id, bootstrap.context.semesterId)} /><span><strong>{faculty.label}</strong></span></label>)}
              {visibleFaculties.length === 0 && <p className="period-empty">Факультеты не найдены.</p>}
            </div></>}
      </Section>

      <Section title="Семестр" count={bootstrap.semesters.length} initialOpen={!bootstrap.context.semesterId}>
        {bootstrap.state.semestersFailed ? <div className="period-state is-error" role="alert"><CircleAlert size={19} /><span>Список семестров временно недоступен.</span><a href={window.location.href}>Повторить</a></div>
          : <div className="period-choice-grid" role="radiogroup" aria-label="Семестр">
            {bootstrap.semesters.map((semester) => <label className={`period-choice${bootstrap.context.semesterId === semester.id ? " is-selected" : ""}`} key={semester.id}><input type="radio" name="semester_choice" value={semester.id} checked={bootstrap.context.semesterId === semester.id} onChange={() => reloadContext(bootstrap.context.facultyId, semester.id)} /><span><strong>{semester.label}</strong></span></label>)}
            {bootstrap.semesters.length === 0 && <p className="period-empty">Нет доступных семестров.</p>}
          </div>}
      </Section>

      <Section title="Группы" count={selectedPeriodGroupIds.length} initialOpen={!bootstrap.context.groupId}>
        {!bootstrap.context.facultyId || !bootstrap.context.semesterId ? <p className="period-empty">Сначала выберите факультет и семестр.</p>
          : bootstrap.state.groupsFailed ? <div className="period-state is-error" role="alert"><CircleAlert size={19} /><span>Группы этого факультета временно недоступны.</span><a href={window.location.href}>Повторить</a></div>
            : <><label className="period-search"><Search size={16} /><span className="visually-hidden">Поиск группы</span><input type="search" value={groupQuery} onChange={(event) => setGroupQuery(event.target.value)} placeholder="Найти группу или курс" /></label>
              <div className="period-choice-grid" role="group" aria-label="Выбор одной или нескольких групп">
                <label className={`period-choice${bootstrap.groups.length > 0 && selectedPeriodGroupIds.length === bootstrap.groups.length ? " is-selected" : ""}`}><input type="checkbox" checked={bootstrap.groups.length > 0 && selectedPeriodGroupIds.length === bootstrap.groups.length} onChange={(event) => setFacultySelection(event.target.checked)} disabled={busy || bootstrap.groups.length === 0} /><span><strong>Весь факультет</strong><small>{bootstrap.groups.length} групп</small></span></label>
                {visibleGroups.map((group) => <label className={`period-choice${selectedPeriodGroupIds.includes(group.id) ? " is-selected" : ""}`} key={group.id}><input type="checkbox" checked={selectedPeriodGroupIds.includes(group.id)} onChange={() => togglePeriodGroup(group.id)} disabled={busy || (selectedPeriodGroupIds.length >= 300 && !selectedPeriodGroupIds.includes(group.id))} /><span><strong>{formatGroupLabel(group.label, group.course)}</strong></span></label>)}
                {visibleGroups.length === 0 && <p className="period-empty">Группы не найдены.</p>}
              </div></>}
      </Section>
      {bulkLimitError && <p className="calendar-form-error" role="alert">{bulkLimitError}</p>}
      <footer className="period-context-actions"><button className="button button-primary" type="submit" disabled={busy}><SlidersHorizontal size={17} />{busy ? "Обновляем…" : "Показать периоды"}</button><span>{selectedPeriodGroupIds.length ? `Выбрано групп: ${selectedPeriodGroupIds.length}.` : "Выберите группу или весь факультет."}</span></footer>
    </form>

    {bootstrap.context.semesterId && bootstrap.context.bulkGroupIds.length > 1 && <section className="period-bulk-panel" aria-labelledby="period-bulk-title">
      <header className="period-section-heading"><div><h2 id="period-bulk-title">Период для выбранных групп</h2></div><span className="period-selected-count">{bootstrap.context.bulkGroupIds.length} выбрано</span></header>
      <form action={bootstrap.urls.bulkCreate} method="post" className="period-bulk-form" onSubmit={beginSubmit}>
            <input type="hidden" name="authenticity_token" value={csrfToken()} />
            <input type="hidden" name="faculty_id" value={bootstrap.context.facultyId || ""} />
            <input type="hidden" name="semester_id" value={bootstrap.context.semesterId} />
            <input type="hidden" name="group_id" value={bootstrap.context.groupId || ""} />
            {bootstrap.context.bulkGroupIds.map((id) => <input type="hidden" name="bulk_group_ids[]" value={id} key={id} />)}
            {bootstrap.context.bulkGroupIds.map((id) => <input type="hidden" name="groups[]" value={id} key={id} />)}
            <div className="period-bulk-controls">
              <label>Вид периода<select name="period_kind" defaultValue="semester">{periodTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
              <label>Начало<input type="date" name="start_date" required readOnly={busy} /></label>
              <label>Конец<input type="date" name="end_date" required readOnly={busy} /></label>
              <button className="button button-primary" type="submit" disabled={busy}><Save size={16} />{busy ? "Сохраняем…" : `Сохранить для ${bootstrap.context.bulkGroupIds.length} групп`}</button>
            </div>
      </form>
    </section>}

    {bootstrap.context.groupId > 0 && <section className="period-editors-panel" aria-labelledby="period-editor-heading">
      <header className="period-section-heading"><div><h2 id="period-editor-heading">Периоды выбранной группы</h2><p>{selectedGroup ? formatGroupLabel(selectedGroup.label, selectedGroup.course) : "Группа"}</p></div><span className="period-selected-count">{bootstrap.periods.length} настроено</span></header>
      {bootstrap.state.periodsFailed ? <div className="period-state is-error" role="alert"><CircleAlert size={19} /><span>Периоды временно недоступны. Даты не изменены.</span><a href={window.location.href}>Повторить</a></div>
        : <div className="period-editor-grid">
          {periodTypes.map(([kind, label]) => {
            const saved = bootstrap.periods.find((period) => period.kind === kind)
            const draft = bootstrap.draft[kind]
            return <article className="period-editor-card" key={kind}>
              <header><span className="period-card-icon"><CalendarClock size={17} /></span><div><h3>{label}</h3><p>{saved ? `${dateText(saved.startDate)} — ${dateText(saved.endDate)}` : "Даты ещё не настроены"}</p></div></header>
              <form action={bootstrap.urls.create} method="post" onSubmit={beginSubmit}>
                <input type="hidden" name="authenticity_token" value={csrfToken()} />
                <input type="hidden" name="faculty_id" value={bootstrap.context.facultyId || ""} />
                <input type="hidden" name="semester_id" value={bootstrap.context.semesterId || ""} />
                <input type="hidden" name="group_id" value={bootstrap.context.groupId} />
                <input type="hidden" name="groups[]" value={bootstrap.context.groupId} />
                <input type="hidden" name="period_kind" value={kind} />
                <label>Начало<input type="date" name="start_date" defaultValue={draft?.start_date || saved?.startDate || ""} required readOnly={busy} /></label>
                <label>Конец<input type="date" name="end_date" defaultValue={draft?.end_date || saved?.endDate || ""} required aria-invalid={bootstrap.dateError && bootstrap.failedKind === kind || undefined} readOnly={busy} /></label>
                {bootstrap.formError && bootstrap.failedKind === kind && <p className="calendar-form-error" role="alert">{bootstrap.formError}</p>}
                <button className="button button-primary" type="submit" disabled={busy}><Save size={16} />{busy ? "Сохраняем…" : "Сохранить период"}</button>
              </form>
              {saved && <form action={bootstrap.urls.periodTemplate.replace("__id__", encodeURIComponent(String(saved.id)))} method="post" className="period-delete-form" onSubmit={(event) => { if (!window.confirm("Удалить настроенный период? Расписание за этот диапазон вернётся к обычным правилам недели.")) { event.preventDefault(); return } beginSubmit(event) }}>
                <input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="_method" value="delete" />
                <input type="hidden" name="faculty_id" value={bootstrap.context.facultyId || ""} /><input type="hidden" name="semester_id" value={bootstrap.context.semesterId || ""} /><input type="hidden" name="group_id" value={bootstrap.context.groupId} />
                <button className="button button-danger-quiet" type="submit" disabled={busy}>Удалить период</button>
              </form>}
            </article>
          })}
        </div>}
    </section>}
  </div>
}
