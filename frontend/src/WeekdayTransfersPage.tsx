import { useState, type DragEvent } from "react"
import { ArrowLeft, ArrowRight, CalendarDays, Check, Plus, Search } from "lucide-react"
import { CalendarTabs } from "./CalendarTabs"
import type { WeekdayTransfersBootstrap } from "./types"
import { navigateAdmin } from "./adminNavigation"
import { AdminPageHeading } from "./AdminPageHeading"
import { formatGroupLabel } from "./groupDisplay"

const weekdayLabels = ["", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"]
const weekdayShort = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]
const monthLabels = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" })
const russianDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" })

function dateAtNoon(value: string) {
  return new Date(`${value}T12:00:00`)
}

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ""
}

export default function WeekdayTransfersPage({ bootstrap }: { bootstrap: WeekdayTransfersBootstrap }) {
  const [semesterQuery, setSemesterQuery] = useState("")
  const [facultyQuery, setFacultyQuery] = useState("")
  const [groupQuery, setGroupQuery] = useState("")
  const [sourceDate, setSourceDate] = useState(bootstrap.context.sourceDate)
  const [targetDate, setTargetDate] = useState(bootstrap.context.targetDate)
  const [draggedDate, setDraggedDate] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [pendingLabel, setPendingLabel] = useState("Загружаем данные")
  const [filter, setFilter] = useState("")
  const monthDate = dateAtNoon(bootstrap.context.month)
  const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1, 12)
  first.setDate(first.getDate() - ((first.getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(first)
    date.setDate(first.getDate() + index)
    return date
  })
  const semesters = bootstrap.semesters.filter((item) => `${item.title} ${item.detail}`.toLocaleLowerCase().includes(semesterQuery.trim().toLocaleLowerCase()))
  const faculties = bootstrap.faculties.filter((item) => `${item.title} ${item.detail ?? ""}`.toLocaleLowerCase().includes(facultyQuery.trim().toLocaleLowerCase()))
  const groups = bootstrap.groups.filter((item) => formatGroupLabel(item.title).toLocaleLowerCase().includes(groupQuery.trim().toLocaleLowerCase()))
  const filteredTransfers = bootstrap.transfers.filter((item) => `${item.transferDate} ${weekdayLabels[item.followsWeekday] ?? ""} ${formatGroupLabel(item.groupLabel)} ${item.reason ?? ""}`.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()))
  const selectedGroup = bootstrap.groups.find((group) => group.groupSemesterId === bootstrap.context.groupSemesterId)
  const today = isoDate(new Date())

  const urlFor = (overrides: Record<string, string | number | null | undefined> = {}) => {
    const url = new URL(bootstrap.urls.index, window.location.origin)
    const defaults: Record<string, string | number | null | undefined> = {
      mode: "days",
      semester_id: bootstrap.context.semesterId,
      faculty_id: bootstrap.context.facultyId,
      group_semester_id: bootstrap.context.groupSemesterId,
      month: bootstrap.context.month,
      day_source: bootstrap.context.sourceDate,
      day_target: bootstrap.context.targetDate,
      page: bootstrap.pageNumber
    }
    for (const [key, value] of Object.entries({ ...defaults, ...overrides })) {
      if (value === null || value === undefined || value === "") url.searchParams.delete(key)
      else url.searchParams.set(key, String(value))
    }
    return `${url.pathname}${url.search}`
  }

  const navigateContext = (values: { semesterId?: number | null; facultyId?: number | null; groupSemesterId?: number | null }) => {
    setPendingLabel("Загружаем расписание")
    setPending(true)
    navigateAdmin(urlFor({
      semester_id: values.semesterId === undefined ? bootstrap.context.semesterId : values.semesterId,
      faculty_id: values.facultyId === undefined ? bootstrap.context.facultyId : values.facultyId,
      group_semester_id: values.groupSemesterId === undefined ? bootstrap.context.groupSemesterId : values.groupSemesterId,
      day_source: null,
      day_target: null,
      page: 1
    }))
  }

  const chooseDate = (value: string) => {
    if (!sourceDate || targetDate) {
      setSourceDate(value)
      setTargetDate(null)
    } else if (sourceDate === value) {
      setSourceDate(null)
      setTargetDate(null)
    } else {
      setTargetDate(value)
    }
  }

  const previewUrl = () => urlFor({
    month: bootstrap.context.month,
    day_source: sourceDate,
    day_target: targetDate
  })
  const previewMatchesSelection = bootstrap.context.sourceDate === sourceDate && bootstrap.context.targetDate === targetDate

  const submitPreview = () => {
    setPendingLabel("Загружаем занятия")
    setPending(true)
    navigateAdmin(previewUrl())
  }

  const changeMonth = (amount: number) => {
    const next = new Date(monthDate)
    next.setMonth(next.getMonth() + amount, 1)
    setPendingLabel("Загружаем календарь")
    setPending(true)
    navigateAdmin(urlFor({ month: isoDate(next) }))
  }

  const handleDateDrop = (event: DragEvent<HTMLButtonElement>, destination: string) => {
    event.preventDefault()
    const source = event.dataTransfer.getData("text/plain") || draggedDate
    setSourceDate(source)
    setTargetDate(destination)
    setDraggedDate(null)
  }

  const modes = new URL(bootstrap.navigation.find((item) => item.key === "transfers")?.path || bootstrap.urls.index, window.location.origin)
  modes.searchParams.delete("mode")
  modes.searchParams.delete("page")
  const lessonTransfersUrl = `${modes.pathname}${modes.search}`

  return <div className="weekday-transfer-react" aria-busy={pending}>
    <AdminPageHeading className="system-page-heading" title="Переносы дней" description={selectedGroup ? formatGroupLabel(selectedGroup.title) : "Календарь исключений для учебных групп"} actions={pending && <span className="inline-pending" role="status"><span className="button-spinner" aria-hidden="true" />{pendingLabel}</span>} />
    <div className="transfer-page-modes" aria-label="Виды переносов">
      <a className="button button-primary" href={urlFor()}>Переносы дней</a>
      <a className="button button-secondary" href={lessonTransfersUrl}>Переносы занятий</a>
    </div>
    <CalendarTabs tabs={bootstrap.calendarTabs} />

    {bootstrap.feedback.notice && <p className="system-feedback is-success" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="system-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}

    <section className="weekday-context-panel system-card" aria-label="Выбор учебной группы" aria-busy={pending}>
      <header className="weekday-panel-heading"><div><h2>Учебный контекст</h2><p>Семестр, факультет и группа</p></div></header>
      <div className="weekday-context-grid">
        <fieldset className="weekday-choice-section">
          <legend>Семестр</legend>
          <label className="weekday-search"><Search size={15} aria-hidden="true" /><span className="visually-hidden">Поиск семестра</span><input type="search" value={semesterQuery} onChange={(event) => setSemesterQuery(event.target.value)} placeholder="Найти семестр" /></label>
          {bootstrap.state.semestersFailed ? <div className="system-state" role="alert"><p>Не удалось загрузить список семестров.</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div> : <div className="weekday-choice-list" role="radiogroup" aria-label="Семестр">
            {semesters.map((semester) => <label className={`choice-card${semester.id === bootstrap.context.semesterId ? " is-selected" : ""}`} key={semester.id}>
              <input type="radio" name="weekday-semester" checked={semester.id === bootstrap.context.semesterId} onChange={() => navigateContext({ semesterId: semester.id, groupSemesterId: null })} />
              <span className="choice-mark" aria-hidden="true">{semester.id === bootstrap.context.semesterId && <Check size={14} />}</span><span className="choice-card-copy"><strong>{semester.title}</strong><small>{semester.detail}</small></span>
            </label>)}
            {!semesters.length && <p className="section-empty">Семестры не найдены.</p>}
          </div>}
        </fieldset>
        <fieldset className="weekday-choice-section">
          <legend>Факультет</legend>
          <label className="weekday-search"><Search size={15} aria-hidden="true" /><span className="visually-hidden">Поиск факультета</span><input type="search" value={facultyQuery} onChange={(event) => setFacultyQuery(event.target.value)} placeholder="Найти факультет" /></label>
          {bootstrap.state.facultiesFailed ? <div className="system-state" role="alert"><p>Не удалось загрузить список факультетов.</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div> : <div className="weekday-choice-list" role="radiogroup" aria-label="Факультет">
            {faculties.map((faculty) => <label className={`choice-card${faculty.id === bootstrap.context.facultyId ? " is-selected" : ""}`} key={faculty.id}>
              <input type="radio" name="weekday-faculty" checked={faculty.id === bootstrap.context.facultyId} onChange={() => navigateContext({ facultyId: faculty.id, groupSemesterId: null })} />
              <span className="choice-mark" aria-hidden="true">{faculty.id === bootstrap.context.facultyId && <Check size={14} />}</span><span className="choice-card-copy"><strong>{faculty.title}</strong>{faculty.detail && <small>{faculty.detail}</small>}</span>
            </label>)}
            {!faculties.length && <p className="section-empty">Факультеты не найдены.</p>}
          </div>}
        </fieldset>
        <fieldset className="weekday-choice-section weekday-choice-section--groups">
          <legend>Группа</legend>
          {bootstrap.state.groupsFailed ? <div className="system-state" role="alert"><p>Не удалось загрузить группы.</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div> : <>
            <label className="weekday-search"><Search size={15} aria-hidden="true" /><span className="visually-hidden">Поиск группы</span><input type="search" value={groupQuery} onChange={(event) => setGroupQuery(event.target.value)} placeholder="Найти группу" /></label>
            <div className="weekday-choice-list" role="radiogroup" aria-label="Группа">
              {groups.map((group) => <label className={`choice-card${group.groupSemesterId === bootstrap.context.groupSemesterId ? " is-selected" : ""}`} key={group.groupSemesterId}>
                <input type="radio" name="weekday-group" checked={group.groupSemesterId === bootstrap.context.groupSemesterId} onChange={() => navigateContext({ groupSemesterId: group.groupSemesterId })} />
                <span className="choice-mark" aria-hidden="true">{group.groupSemesterId === bootstrap.context.groupSemesterId && <Check size={14} />}</span><span className="choice-card-copy"><strong>{formatGroupLabel(group.title)}</strong></span>
              </label>)}
              {!groups.length && <p className="section-empty">{bootstrap.context.semesterId && bootstrap.context.facultyId ? "Для выбранного факультета группы не найдены." : "Выберите семестр и факультет."}</p>}
            </div>
          </>}
        </fieldset>
      </div>
    </section>

    <section className="weekday-calendar-panel system-card" aria-labelledby="weekday-calendar-title">
      <header className="weekday-panel-heading"><div><h2 id="weekday-calendar-title">Перенос занятий на другую дату</h2><p>{selectedGroup ? `Группа ${formatGroupLabel(selectedGroup.title)}` : "Сначала выберите группу"}</p></div></header>
      {!selectedGroup ? <p className="system-state">Выберите семестр, факультет и группу, чтобы открыть календарь переноса.</p> : <div className="weekday-calendar-layout">
        <div className="weekday-month-calendar">
          <header className="weekday-month-heading"><button className="icon-button" type="button" onClick={() => changeMonth(-1)} aria-label="Предыдущий месяц"><ArrowLeft size={17} /></button><strong>{monthLabels.format(monthDate)}</strong><button className="icon-button" type="button" onClick={() => changeMonth(1)} aria-label="Следующий месяц"><ArrowRight size={17} /></button></header>
          <div className="weekday-day-names" aria-hidden="true">{weekdayShort.map((day) => <span key={day}>{day}</span>)}</div>
          <div className="weekday-date-grid">
            {cells.map((date) => {
              const value = isoDate(date)
              const classes = ["weekday-date", date.getMonth() !== monthDate.getMonth() ? "is-outside" : "", value === today ? "is-today" : "", value === sourceDate ? "is-source" : "", value === targetDate ? "is-target" : ""].filter(Boolean).join(" ")
              return <button type="button" className={classes} key={value} draggable onClick={() => chooseDate(value)} onDragStart={(event) => { setDraggedDate(value); event.dataTransfer.setData("text/plain", value) }} onDragEnd={() => setDraggedDate(null)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDateDrop(event, value)} aria-label={`${russianDate.format(date)}${value === sourceDate ? ", исходная дата" : ""}${value === targetDate ? ", дата переноса" : ""}`} aria-pressed={value === sourceDate || value === targetDate}>{date.getDate()}</button>
            })}
          </div>
          <div className="weekday-date-legend"><span><i className="is-source" />Исходная дата</span><span><i className="is-target" />Дата переноса</span></div>
        </div>
        <div className="weekday-preview-panel">
          <p className="weekday-date-summary"><CalendarDays size={17} aria-hidden="true" />{sourceDate && targetDate ? `${russianDate.format(dateAtNoon(sourceDate))} → ${russianDate.format(dateAtNoon(targetDate))}` : "Выберите исходную дату и дату переноса"}</p>
          <div className="weekday-date-fields"><label>Откуда<input type="date" value={sourceDate ?? ""} onChange={(event) => setSourceDate(event.target.value || null)} /></label><label>Куда<input type="date" value={targetDate ?? ""} onChange={(event) => setTargetDate(event.target.value || null)} /></label></div>
          <button className="button button-primary" type="button" onClick={submitPreview} disabled={!sourceDate || !targetDate || sourceDate === targetDate || pending}><Search size={16} aria-hidden="true" />Показать занятия</button>
          {sourceDate && targetDate && sourceDate === targetDate && <p className="system-feedback is-error" role="alert">Выберите разные даты.</p>}
          {bootstrap.state.previewFailed && previewMatchesSelection && <p className="system-feedback is-error" role="alert">Не удалось загрузить занятия на исходную дату. Повторите запрос.</p>}
          {bootstrap.state.previewLoaded && previewMatchesSelection && <div className="weekday-preview-results" aria-live="polite">
            <h3>Найдено занятий: {bootstrap.dayEvents.length}</h3>
            {!bootstrap.dayEvents.length ? <p>На исходную дату нет занятий для переноса.</p> : bootstrap.dayEvents.length > 30 ? <p className="system-feedback is-error" role="alert">Более 30 занятий. Перенесите их частями во вкладке «Переносы занятий».</p> : <>
              <ol>{bootstrap.dayEvents.map((event) => <li key={event.id}><time>{event.time || "—"}</time><strong>{event.subject}</strong></li>)}</ol>
              <form action={bootstrap.urls.batch} method="post" className="weekday-batch-form" aria-busy={pending} onSubmit={() => { setPendingLabel("Переносим занятия"); setPending(true) }}>
                <input type="hidden" name="authenticity_token" value={csrfToken()} />
                <input type="hidden" name="mode" value="days" />
                <input type="hidden" name="semester_id" value={bootstrap.context.semesterId ?? ""} />
                <input type="hidden" name="faculty_id" value={bootstrap.context.facultyId ?? ""} />
                <input type="hidden" name="group_semester_id" value={bootstrap.context.groupSemesterId ?? ""} />
                <input type="hidden" name="month" value={bootstrap.context.month} />
                <input type="hidden" name="day_source" value={sourceDate ?? ""} />
                <input type="hidden" name="day_target" value={targetDate ?? ""} />
                {bootstrap.dayEvents.map((event) => <span key={event.id}>
                  <input type="hidden" name="batch[moves][][event_id]" value={event.id} />
                  <input type="hidden" name="batch[moves][][source_date]" value={sourceDate ?? ""} />
                  <input type="hidden" name="batch[moves][][target_date]" value={targetDate ?? ""} />
                </span>)}
                <label>Причина переноса<input type="text" name="batch[reason]" maxLength={500} /></label>
                <button className="button button-primary" type="submit" disabled={pending}>{pending ? <span className="button-spinner" aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}{pending ? "Переносим занятия" : "Перенести занятия"}</button>
                <small>Система проверит занятость аудиторий, преподавателей и групп перед сохранением.</small>
              </form>
            </>}
          </div>}
        </div>
      </div>}
    </section>

    <details className="weekday-rule-panel system-card" open={Boolean(bootstrap.feedback.alert)}>
      <summary><span><Plus size={17} aria-hidden="true" />Добавить перенос дня недели</span></summary>
      {!bootstrap.context.studentGroupId ? <p className="system-state">Выберите группу, чтобы добавить перенос дня.</p> : <form action={bootstrap.urls.create} method="post" className="weekday-rule-form" aria-busy={pending} onSubmit={() => { setPendingLabel("Сохраняем перенос"); setPending(true) }}>
        <input type="hidden" name="authenticity_token" value={csrfToken()} />
        <input type="hidden" name="semester_id" value={bootstrap.context.semesterId ?? ""} />
        <input type="hidden" name="faculty_id" value={bootstrap.context.facultyId ?? ""} />
        <input type="hidden" name="group_semester_id" value={bootstrap.context.groupSemesterId ?? ""} />
        <input type="hidden" name="mode" value="days" />
        <input type="hidden" name="weekday_transfer[student_group_id]" value={bootstrap.context.studentGroupId} />
        <label>Дата переноса<input type="date" name="weekday_transfer[transfer_date]" defaultValue={bootstrap.draft.transferDate} required aria-invalid={Boolean(bootstrap.feedback.alert)} /></label>
        <fieldset><legend>Следует дню</legend><div className="weekday-rule-options">{weekdayLabels.slice(1).map((label, index) => <label className="choice-card" key={label}><input type="radio" name="weekday_transfer[follows_weekday]" value={index + 1} defaultChecked={bootstrap.draft.followsWeekday === index + 1} required /><span className="choice-mark" /><span className="choice-card-copy"><strong>{label}</strong></span></label>)}</div></fieldset>
        <label>Причина переноса<input type="text" name="weekday_transfer[reason]" defaultValue={bootstrap.draft.reason} maxLength={500} placeholder="Например, рабочая суббота" /></label>
        <button className="button button-primary" type="submit" disabled={pending}>{pending ? <span className="button-spinner" aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}{pending ? "Сохраняем перенос" : "Добавить перенос"}</button>
      </form>}
    </details>

    <section className="weekday-transfer-list system-card" aria-labelledby="weekday-transfer-list-title">
      <header className="weekday-panel-heading"><div><h2 id="weekday-transfer-list-title">Переносы по дням недели</h2><p>Правила для выбранных дат</p></div><span>{bootstrap.transfers.length}</span></header>
      {bootstrap.state.transfersFailed ? <div className="system-state" role="alert"><strong>Переносы не загрузились</strong><p>Повторите запрос, чтобы обновить список.</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div> : bootstrap.transfers.length === 0 ? <p className="system-state">Переносы дней пока не добавлены.</p> : <>
        <label className="weekday-search weekday-transfer-filter"><Search size={15} aria-hidden="true" /><span className="visually-hidden">Поиск переносов</span><input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Найти по дате, группе или причине" /></label>
        {filteredTransfers.length === 0 ? <p className="system-state">Поиск не дал результатов.</p> : <div className="table-scroll weekday-table-scroll" role="region" aria-label="Список переносов дней" tabIndex={0}><table className="weekday-transfer-table"><thead><tr><th scope="col">Дата</th><th scope="col">Следует дню</th><th scope="col">Группа</th><th scope="col">Причина</th><th scope="col">Действие</th></tr></thead><tbody>{filteredTransfers.map((transfer) => <tr key={transfer.id}><th scope="row">{transfer.transferDate}</th><td>{weekdayShort[transfer.followsWeekday - 1] ?? transfer.followsWeekday}</td><td>{formatGroupLabel(transfer.groupLabel)}</td><td>{transfer.reason || "—"}</td><td><form action={bootstrap.urls.destroyTemplate.replace("TRANSFER_ID", encodeURIComponent(String(transfer.id)))} method="post" aria-busy={pending} onSubmit={(event) => { if (!window.confirm("Удалить перенос этой даты?")) event.preventDefault(); else { setPendingLabel("Удаляем перенос"); setPending(true) } }}><input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="_method" value="delete" /><input type="hidden" name="mode" value="days" /><input type="hidden" name="semester_id" value={bootstrap.context.semesterId ?? ""} /><input type="hidden" name="faculty_id" value={bootstrap.context.facultyId ?? ""} /><input type="hidden" name="group_semester_id" value={bootstrap.context.groupSemesterId ?? ""} /><button className="button button-tertiary weekday-delete-button" type="submit" disabled={pending}>{pending ? <span className="button-spinner" aria-hidden="true" /> : "Удалить"}</button></form></td></tr>)}</tbody></table></div>}
        {(bootstrap.pageNumber > 1 || bootstrap.transfers.length === 50) && <nav className="table-pagination" aria-label="Страницы переносов">{bootstrap.pageNumber > 1 && <a className="button button-secondary" href={urlFor({ page: bootstrap.pageNumber - 1 })}>Назад</a>}<span>Страница {bootstrap.pageNumber}</span>{bootstrap.transfers.length === 50 && <a className="button button-secondary" href={urlFor({ page: bootstrap.pageNumber + 1 })}>Дальше</a>}</nav>}
      </>}
    </section>
  </div>
}
