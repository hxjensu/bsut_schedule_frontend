import { useMemo, useState, type FormEvent } from "react"
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Printer, Search } from "lucide-react"
import type { AggregateScheduleBootstrap } from "./types"
import { AdminPageHeading } from "./AdminPageHeading"
import { formatGroupLabel } from "./groupDisplay"
import { useAdminNavigationBusy } from "./adminNavigation"

const days = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"]
const weekLabels: Record<string, string> = { both: "Каждую неделю", even: "Под чертой", odd: "Над чертой" }
const findingLabels: Record<string, string> = {
  TEACHER_CLASH: "Преподаватель ведёт два занятия одновременно", ROOM_CLASH: "Аудитория занята двумя занятиями",
  ROOM_RESERVED: "Аудитория зарезервирована", ROOM_CAPACITY: "Вместимость аудитории недостаточна",
  ROOM_NOT_ASSIGNED: "Аудитория не назначена для нагрузки", GROUP_CLASH: "У группы два занятия одновременно",
  TEACHER_UNAVAILABLE: "Занятие попадает на недоступное время преподавателя"
}

export function AggregateSchedulePage({ bootstrap }: { bootstrap: AggregateScheduleBootstrap }) {
  const [groupQuery, setGroupQuery] = useState("")
  const [entityQuery, setEntityQuery] = useState("")
  const [busy, setBusy] = useAdminNavigationBusy()
  const selectedFacultyId = bootstrap.context.scope === "faculty" ? bootstrap.context.scopeId : bootstrap.context.facultyId || 0
  const needsKafedraFaculty = bootstrap.context.scope === "kafedra" && !selectedFacultyId
  const entities = bootstrap.context.scope === "faculty" || needsKafedraFaculty ? bootstrap.faculties : bootstrap.departments
  const visibleEntities = useMemo(() => entities.filter((entity) => entity.label.toLocaleLowerCase("ru").includes(entityQuery.trim().toLocaleLowerCase("ru"))), [entities, entityQuery])
  const visibleGroups = useMemo(() => bootstrap.groups.filter((group) => formatGroupLabel(group.label).toLocaleLowerCase("ru").includes(groupQuery.trim().toLocaleLowerCase("ru"))), [bootstrap.groups, groupQuery])

  const urlFor = (patch: Partial<AggregateScheduleBootstrap["context"]> = {}) => {
    const context = { ...bootstrap.context, ...patch }
    const url = new URL(bootstrap.urls.index, window.location.href)
    url.search = ""
    url.searchParams.set("scope", context.scope)
    url.searchParams.set("scope_id", String(context.scopeId || 0))
    if (context.facultyId) url.searchParams.set("faculty_id", String(context.facultyId))
    url.searchParams.set("date", context.date)
    url.searchParams.set("view", context.view)
    if (context.semesterId) url.searchParams.set("semester_id", String(context.semesterId))
    return `${url.pathname}${url.search}`
  }
  const changeScopeUrl = (scope: AggregateScheduleBootstrap["context"]["scope"]) => {
    const scopeId = scope === "university" ? 0 : scope === "faculty" ? selectedFacultyId : 0
    return urlFor({ scope, scopeId, facultyId: scope === "faculty" ? scopeId : selectedFacultyId || null })
  }
  const submit = (event: FormEvent<HTMLFormElement>) => { if (!event.currentTarget.reportValidity()) return; setBusy(true) }
  const entityUrl = (id: number) => needsKafedraFaculty ? urlFor({ scopeId: 0, facultyId: id }) : urlFor({ scopeId: id, facultyId: bootstrap.context.scope === "faculty" ? id : selectedFacultyId })
  const dateLabel = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long" }).format(new Date(`${bootstrap.context.date}T12:00:00`))

  return <div className="aggregate-react-page" aria-busy={busy}>
    {busy && <div className="system-progress" role="status" aria-live="polite"><span /><span className="visually-hidden">Обновляем расписание</span></div>}
    <AdminPageHeading className="system-page-heading" title="Сводное расписание" description={bootstrap.scopeLabel} actions={<button className="button button-secondary" type="button" onClick={() => window.print()}><Printer size={17} />Печать {bootstrap.context.view === "week" ? "сеток" : "даты"}</button>} />

    {bootstrap.feedback.alert && <p className="system-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}
    <section className="aggregate-controls" aria-label="Параметры сводного расписания">
      <nav className="aggregate-scope-tabs" aria-label="Область расписания">{bootstrap.scopeOptions.map((option) => <a key={option.value} href={changeScopeUrl(option.value as AggregateScheduleBootstrap["context"]["scope"])} aria-current={bootstrap.context.scope === option.value ? "page" : undefined} className={bootstrap.context.scope === option.value ? "is-active" : ""}><span className="aggregate-tab-icon"><CalendarDays size={16} /></span>{option.label}</a>)}</nav>
      <nav className="aggregate-view-tabs" aria-label="Вид расписания"><a href={urlFor({ view: "date" })} aria-current={bootstrap.context.view === "date" ? "page" : undefined}>По дате</a><a href={urlFor({ view: "week" })} aria-current={bootstrap.context.view === "week" ? "page" : undefined}>Недельные сетки</a></nav>
      {bootstrap.context.view === "date" ? <div className="aggregate-date-controls"><nav className="aggregate-date-nav" aria-label="Переключение даты"><a href={urlFor({ date: shiftDate(bootstrap.context.date, -1) })} aria-label="Предыдущий день"><ChevronLeft size={18} /></a><a className="aggregate-today" href={urlFor({ date: localIsoDate(new Date()) })}>Сегодня</a><a href={urlFor({ date: shiftDate(bootstrap.context.date, 1) })} aria-label="Следующий день"><ChevronRight size={18} /></a></nav><form action={bootstrap.urls.index} method="get" onSubmit={submit}><AggregateHiddenContext bootstrap={bootstrap} /><input type="hidden" name="view" value="date" /><label htmlFor="aggregate-date">Дата</label><input id="aggregate-date" type="date" name="date" value={bootstrap.context.date} required /><button className="button button-primary" disabled={busy}>Показать</button></form></div>
        : <form className="aggregate-semester-picker" action={bootstrap.urls.index} method="get" onSubmit={submit}><AggregateHiddenContext bootstrap={bootstrap} /><input type="hidden" name="view" value="week" /><fieldset><legend>Учебный семестр</legend><div>{bootstrap.semesters.map((semester) => <label className={`aggregate-semester-card${bootstrap.context.semesterId === semester.id ? " is-selected" : ""}`} key={semester.id}><input type="radio" name="semester_id" value={semester.id} defaultChecked={bootstrap.context.semesterId === semester.id} required /><span>{semester.label}</span></label>)}</div></fieldset>{bootstrap.state.semestersFailed && <p className="system-feedback is-error" role="alert">Не удалось загрузить список семестров. <a href={window.location.href}>Повторить</a></p>}{!bootstrap.state.semestersFailed && !bootstrap.semesters.length && <p className="aggregate-semester-empty" role="status">Нет доступных учебных семестров.</p>}<button className="button button-primary" disabled={busy || bootstrap.semesters.length === 0}>Показать сетки</button></form>}
    </section>

    {bootstrap.context.scope !== "university" && <details className="aggregate-entity-picker" open={bootstrap.context.scope === "kafedra" && !bootstrap.context.scopeId}>
      <summary><span><strong>{bootstrap.context.scope === "faculty" ? "Факультет" : "Кафедра"}</strong><small>{bootstrap.scopeLabel}</small></span><span className="aggregate-picker-toggle">Выбрать<ChevronDown size={16} /></span></summary>
      {bootstrap.context.scope === "kafedra" && <p className="aggregate-parent-faculty">Факультет: <strong>{bootstrap.faculties.find((faculty) => faculty.id === selectedFacultyId)?.label || "выберите факультет ниже"}</strong></p>}
      {((bootstrap.context.scope === "faculty" && bootstrap.state.facultiesFailed) || (bootstrap.context.scope === "kafedra" && (needsKafedraFaculty ? bootstrap.state.facultiesFailed : bootstrap.state.departmentsFailed))) ? <p className="system-feedback is-error" role="alert">Не удалось загрузить варианты. <a href={window.location.href}>Повторить</a></p> : <><label className="system-search aggregate-entity-search"><Search size={16} /><span className="visually-hidden">Поиск области</span><input type="search" value={entityQuery} onChange={(event) => setEntityQuery(event.target.value)} placeholder={`Найти ${needsKafedraFaculty ? "факультет" : bootstrap.context.scope === "faculty" ? "факультет" : "кафедру"}`} /></label><div className="aggregate-entity-grid">{visibleEntities.map((entity) => <a key={entity.id} href={entityUrl(entity.id)} aria-current={!needsKafedraFaculty && entity.id === bootstrap.context.scopeId ? "true" : undefined} className={!needsKafedraFaculty && entity.id === bootstrap.context.scopeId ? "is-selected" : ""}>{entity.label}<span>{!needsKafedraFaculty && entity.id === bootstrap.context.scopeId ? "Выбрано" : "Открыть"}</span></a>)}{visibleEntities.length === 0 && <p>{entities.length ? "Совпадений нет." : "Нет доступных вариантов."}</p>}</div></>}
    </details>}

    {bootstrap.context.view === "date" ? <DateSchedule bootstrap={bootstrap} dateLabel={dateLabel} /> : <WeekSchedule bootstrap={bootstrap} query={groupQuery} onQueryChange={setGroupQuery} groups={visibleGroups} />}
  </div>
}

function AggregateHiddenContext({ bootstrap }: { bootstrap: AggregateScheduleBootstrap }) {
  return <><input type="hidden" name="scope" value={bootstrap.context.scope} /><input type="hidden" name="scope_id" value={bootstrap.context.scopeId} />{bootstrap.context.facultyId && <input type="hidden" name="faculty_id" value={bootstrap.context.facultyId} />}</>
}

function DateSchedule({ bootstrap, dateLabel }: { bootstrap: AggregateScheduleBootstrap; dateLabel: string }) {
  return <section className="aggregate-report" aria-labelledby="aggregate-report-title"><header><div><span className="system-eyebrow">{dateLabel}</span><h2 id="aggregate-report-title">{bootstrap.scopeLabel}</h2></div><span className="aggregate-count">{bootstrap.occurrences.length} занятий</span></header>{bootstrap.state.scheduleFailed ? <div className="system-state" role="alert"><strong>Расписание не загрузилось</strong><p>Данные не изменены. Повторите запрос.</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div> : bootstrap.state.empty ? <div className="system-state"><strong>На выбранную дату занятий нет</strong><p>Выберите другую дату или область расписания.</p></div> : <div className="aggregate-date-table-wrap" role="region" aria-label="Расписание на выбранную дату" tabIndex={0}><table className="aggregate-date-table"><caption className="visually-hidden">Расписание {bootstrap.scopeLabel} на {dateLabel}</caption><thead><tr>{["Время", "Группа", "Дисциплина", "Вид", "Преподаватель", "Аудитория", "Изменение"].map((title) => <th scope="col" key={title}>{title}</th>)}</tr></thead><tbody>{bootstrap.occurrences.map((entry, index) => <tr key={`${entry.time}-${entry.group}-${index}`} className={`${entry.state === "cancelled" ? "is-cancelled" : ""} ${["moved_in", "holiday_makeup"].includes(entry.state) ? "is-transferred" : ""}`}><th scope="row">{entry.time}</th><td>{formatGroupLabel(entry.group)}</td><td><strong>{entry.subject}</strong></td><td>{entry.activity}</td><td>{entry.teacher}</td><td>{entry.room}</td><td>{entry.change || "—"}</td></tr>)}</tbody></table></div>}</section>
}

function WeekSchedule({ bootstrap, query, onQueryChange, groups: groupRows }: { bootstrap: AggregateScheduleBootstrap; query: string; onQueryChange: (query: string) => void; groups: AggregateScheduleBootstrap["groups"] }) {
  const groups = groupRows.map((group) => ({ ...group, label: formatGroupLabel(group.label) }))
  return <section className="aggregate-report aggregate-week-report" aria-labelledby="aggregate-report-title"><header><div><span className="system-eyebrow">РЕГУЛЯРНОЕ РАСПИСАНИЕ</span><h2 id="aggregate-report-title">{bootstrap.scopeLabel}</h2><p>{bootstrap.semesters.find((semester) => semester.id === bootstrap.context.semesterId)?.label || "Учебный семестр"}</p></div><div className="aggregate-report-actions"><span className="aggregate-count">{bootstrap.groups.length} учебных групп</span>{bootstrap.urls.generation && <a className="button button-primary" href={bootstrap.urls.generation}>Составить расписание<ChevronRight size={16} /></a>}</div></header>
    <p className="aggregate-week-note">Показаны повторяющиеся занятия. Переносы и занятия специальных периодов доступны в режиме «По дате».</p>
    {bootstrap.state.analysisFailed ? <p className="system-feedback is-error" role="alert">Не удалось проверить конфликты регулярного расписания.</p> : bootstrap.analysisErrorCount > 0 ? <div className="aggregate-conflicts" role="status"><strong>Найдено конфликтов: {bootstrap.analysisErrorCount}. Занятия отмечены красным.</strong><details><summary>Список конфликтов</summary><ul>{bootstrap.findings.map((finding, index) => <li key={`${finding.code}-${index}`}><strong>{findingLabels[finding.code] || "Конфликт расписания"}</strong><span>{finding.lessons.join("; ")}</span></li>)}</ul></details></div> : <p className="aggregate-clear-state" role="status">Ошибок в регулярной сетке не найдено.</p>}
    {bootstrap.state.weekGridFailed ? <div className="system-state" role="alert"><strong>Недельные сетки не загрузились</strong><p>Повторите запрос позже.</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div> : bootstrap.state.weekEmpty ? <div className="system-state"><strong>Регулярных занятий нет</strong><p>Для выбранной области и семестра сетки не найдены.</p></div> : <><label className="system-search aggregate-group-search"><Search size={16} /><span className="visually-hidden">Поиск учебной группы</span><input type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Найти учебную группу" /></label>{groups.length === 0 ? <p className="aggregate-no-groups">Группы не найдены.</p> : <div className="aggregate-week-groups">{groups.map((group) => <section className="aggregate-week-group" key={group.label}><header><h3>{group.label}</h3><span>{group.events.length} занятий</span></header><div className="aggregate-week-table-wrap" role="region" aria-label={`Недельная сетка ${group.label}`} tabIndex={0}><table className="builder-table aggregate-week-table"><caption className="visually-hidden">Повторяющееся расписание группы {group.label}</caption><thead><tr><th scope="col">Время</th>{days.map((day) => <th scope="col" key={day}>{day}</th>)}</tr></thead><tbody>{bootstrap.slots.map((slot) => <tr key={slot.id}><th scope="row"><span>{slot.number}</span>{[slot.start, slot.end].filter(Boolean).join("–")}</th>{days.map((_, dayIndex) => { const cellEvents = group.events.filter((event) => event.day === dayIndex + 1 && event.time_slot_id === slot.id).sort((a, b) => ["both", "even", "odd"].indexOf(a.week) - ["both", "even", "odd"].indexOf(b.week)); return <td key={`${slot.id}-${dayIndex}`} className={`${cellEvents.length ? "has-events" : ""} ${cellEvents.some((event) => event.conflict) ? "has-conflicts" : ""}`}>{cellEvents.map((event) => <article key={event.id} className={`aggregate-event week-${event.week}${event.status === "cancelled" ? " is-cancelled" : ""}${event.conflict ? " is-conflict" : ""}`} aria-label={event.conflict ? `Конфликт расписания · ${event.subject}` : undefined}>{event.conflict && <em className="aggregate-event-conflict">Ошибка</em>}<em className="aggregate-event-week">{weekLabels[event.week] || weekLabels.both}</em><strong>{event.subject}</strong><span>{event.activity}{event.subgroup > 0 ? ` · П/гр. ${event.subgroup}` : ""}</span><small>{event.room}{event.teacher ? ` · ${event.teacher}` : ""}</small></article>)}</td>})}</tr>)}</tbody></table></div></section>)}</div>}</>}
  </section>
}

function shiftDate(value: string, amount: number) {
  const date = new Date(`${value}T12:00:00`)
  date.setDate(date.getDate() + amount)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function localIsoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}
