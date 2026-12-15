import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  ArrowRight, BookOpen, CalendarDays, Check, Clock3, GraduationCap, Users,
  Plus, Search, Trash2, UserRound, X
} from "lucide-react"
import type { TeachersBootstrap } from "./types"
import { formatGroupLabel } from "./groupDisplay"
import { useAdminNavigationBusy } from "./adminNavigation"

type QueryValues = Record<string, string | number | null | undefined>

function csrfToken() { return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "" }

function teacherUrl(bootstrap: TeachersBootstrap, overrides: QueryValues = {}) {
  const params = new URLSearchParams()
  const values = {
    q: bootstrap.context.query, department_q: bootstrap.context.departmentQuery,
    teacher_id: bootstrap.context.teacherId, semester_id: bootstrap.context.semesterId,
    week_type_id: bootstrap.context.weekTypeId, teacher_tab: bootstrap.context.tab === "load" ? "load" : null,
    ...overrides
  }
  Object.entries(values).forEach(([key, value]) => { if (value != null && value !== "") params.set(key, String(value)) })
  return `${bootstrap.urls.teachers}?${params.toString()}`
}

function hiddenContext(bootstrap: TeachersBootstrap, overrides: QueryValues = {}) {
  const values = {
    q: bootstrap.context.query, department_q: bootstrap.context.departmentQuery,
    teacher_id: bootstrap.context.teacherId, semester_id: bootstrap.context.semesterId,
    week_type_id: bootstrap.context.weekTypeId, teacher_tab: bootstrap.context.tab === "load" ? "load" : null,
    ...overrides
  }
  return Object.entries(values).flatMap(([name, value]) => value == null || value === "" ? [] : <input key={name} type="hidden" name={name} value={value} />)
}

export function TeachersPage({ bootstrap }: { bootstrap: TeachersBootstrap }) {
  const [busy, setBusy] = useAdminNavigationBusy()
  const submit = (event: FormEvent<HTMLFormElement>) => { if (event.currentTarget.reportValidity()) setBusy(true) }
  const navigate = () => setBusy(true)

  return <div className="teachers-react" aria-busy={busy}>
    {busy && <div className="workload-progress" role="status" aria-live="polite"><span className="workload-progress__bar" /><span className="visually-hidden">Загрузка данных преподавателя</span></div>}
    {bootstrap.feedback.notice && <p className="feedback feedback-success" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="feedback feedback-error" role="alert">{bootstrap.feedback.alert}</p>}
    <header className="teachers-heading"><div className="teachers-heading__identity"><span className="admin-page-heading__mark" aria-hidden="true"><Users size={24} strokeWidth={1.8} /></span><h1>Преподаватели</h1></div>{bootstrap.permissions.editable && <a className="button button-primary" href={teacherUrl(bootstrap, { new_teacher: 1, teacher_id: null })} onClick={navigate}><Plus size={17} aria-hidden="true" />Создать преподавателя</a>}</header>
    {!bootstrap.permissions.editable && <p className="teachers-search-hint" role="status">Просмотр данных преподавателей без права редактирования. Пожелания доступны для проверки.</p>}

    <div className="teachers-workbench">
      <aside className="teachers-directory" aria-label="Поиск и выбор преподавателя">
        <form className="teachers-search" action={bootstrap.urls.teachers} method="get" onSubmit={submit}>
          <label htmlFor="teacher-query"><Search size={16} aria-hidden="true" /><span className="visually-hidden">Поиск преподавателя</span></label>
          <input id="teacher-query" name="q" type="search" minLength={3} maxLength={120} autoComplete="off" defaultValue={bootstrap.context.query} placeholder="Фамилия или имя" />
          <button type="submit" className="button button-primary" aria-label="Найти преподавателя"><Search size={15} aria-hidden="true" /></button>
        </form>
        <p className="teachers-search-hint">Введите не менее трёх букв.</p>
        {bootstrap.state.searchFailed ? <State title="Поиск преподавателей недоступен" detail="Повторите загрузку списка." href={window.location.href} onClick={navigate} /> : bootstrap.state.searchReady ? <>
          <header className="teachers-directory-heading"><h2>Результаты поиска</h2><span>{bootstrap.teachers.length}</span></header>
          <div className="teachers-directory-list">{bootstrap.teachers.map((teacher) => <a key={teacher.id} href={teacherUrl(bootstrap, { teacher_id: teacher.id })} onClick={navigate} className={`teachers-result${teacher.id === bootstrap.context.teacherId ? " is-selected" : ""}`} aria-current={teacher.id === bootstrap.context.teacherId ? "page" : undefined}><span className="teachers-result-avatar"><UserRound size={17} /></span><span><strong>{teacher.name}</strong><small>{teacher.role}</small></span><ArrowRight size={15} /></a>)}{bootstrap.teachers.length === 0 && <p className="teachers-empty">Преподаватели по этому запросу не найдены.</p>}</div>
        </> : null}
      </aside>

      <div className="teachers-detail">
        {!bootstrap.teacher ? <section className="teachers-onboarding"><span className="teachers-onboarding__icon" aria-hidden="true"><Search size={20} /></span><h2>{bootstrap.state.searchReady ? "Выберите преподавателя" : "Найдите преподавателя"}</h2>{bootstrap.state.searchReady && <p>Выберите запись в списке, чтобы открыть профиль, доступность и нагрузку.</p>}</section> : <>
          <section className="teachers-context">
            <div className="teachers-identity"><span className="teachers-profile-avatar"><UserRound size={21} /></span><div><h2>{bootstrap.teacher.name}</h2><p>{bootstrap.teacher.role}</p></div></div>
            {bootstrap.state.catalogFailed ? <State title="Контекст временно недоступен" detail="Не удалось загрузить семестры, типы недель или интервалы занятий." href={window.location.href} onClick={navigate} /> : <div className="teachers-context-choices">
              <ChoiceRail label="Семестр" icon={<GraduationCap size={15} />} options={bootstrap.semesters.map((semester) => ({ id: semester.id, label: semester.label }))} selected={bootstrap.context.semesterId} url={(id) => teacherUrl(bootstrap, { semester_id: id })} onNavigate={navigate} />
              <ChoiceRail label="Тип недели" icon={<CalendarDays size={15} />} options={bootstrap.weekTypes.map((week) => ({ id: week.id, label: week.label }))} selected={bootstrap.context.weekTypeId} url={(id) => teacherUrl(bootstrap, { week_type_id: id })} onNavigate={navigate} />
              <a className="button button-tertiary teachers-notice-link" href={`${bootstrap.urls.notice}?${new URLSearchParams({ teacher_id: String(bootstrap.teacher.id), semester_id: String(bootstrap.context.semesterId || ""), period: "semester" })}`} onClick={navigate}><BookOpen size={15} />Извещение</a>
            </div>}
          </section>

          <nav className="teachers-tabs" aria-label="Разделы преподавателя">
            <a href={teacherUrl(bootstrap, { teacher_tab: null })} aria-current={bootstrap.context.tab === "profile" ? "page" : undefined} onClick={navigate}><UserRound size={15} />Профиль и расписание</a>
            <a href={teacherUrl(bootstrap, { teacher_tab: "load" })} aria-current={bootstrap.context.tab === "load" ? "page" : undefined} onClick={navigate}><Clock3 size={15} />Нагрузка и пожелания</a>
          </nav>

          {bootstrap.context.tab === "load" ? <TeacherWorkload bootstrap={bootstrap} onNavigate={navigate} /> : <>
            <div className="teachers-profile-grid">
              <TeacherProfile bootstrap={bootstrap} onSubmit={submit} />
              <TeacherDepartments bootstrap={bootstrap} onSubmit={submit} onNavigate={navigate} />
            </div>
            <AvailabilityTable bootstrap={bootstrap} onSubmit={submit} onNavigate={navigate} />
            <TeacherSchedule bootstrap={bootstrap} />
          </>}
        </>}
      </div>
    </div>
    {bootstrap.state.isCreating && <TeacherCreateDrawer bootstrap={bootstrap} onClose={() => { window.location.href = teacherUrl(bootstrap, { new_teacher: null }) }} onSubmit={submit} />}
  </div>
}

function ChoiceRail({ label, icon, options, selected, url, onNavigate }: { label: string; icon: React.ReactNode; options: Array<{ id: number; label: string }>; selected: number | null; url: (id: number) => string; onNavigate: () => void }) {
  return <section className="teachers-choice-rail"><h3>{icon}{label}</h3><div>{options.map((option) => <a key={option.id} href={url(option.id)} onClick={onNavigate} aria-current={option.id === selected ? "true" : undefined}>{option.label}</a>)}</div></section>
}

function TeacherProfile({ bootstrap, onSubmit }: { bootstrap: TeachersBootstrap; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const profile = { ...bootstrap.teacherForm, ...bootstrap.profileDraft }
  return <section className="teachers-panel teachers-profile" aria-labelledby="teacher-profile-title">
    <header className="teachers-panel-heading"><div><h2 id="teacher-profile-title">Профиль</h2><p>Личные данные и квалификация</p></div>{bootstrap.permissions.editable && <span className="teachers-edit-mark">Редактирование доступно</span>}</header>
    {bootstrap.state.profileFailed ? <State title="Данные профиля недоступны" detail="Не удалось загрузить должность, степень или звание." href={window.location.href} /> : <form className="teachers-profile-form" action={bootstrap.urls.profileTemplate.replace("__teacher_id__", String(bootstrap.teacher?.id))} method="post" onSubmit={onSubmit}>
      <input type="hidden" name="_method" value="patch" /><input type="hidden" name="authenticity_token" value={csrfToken()} />{hiddenContext(bootstrap)}
      <div className="teachers-name-fields">{([["last_name", "Фамилия"], ["first_name", "Имя"], ["middle_name", "Отчество"]] as const).map(([name, label]) => <label key={name}>{label}<input type="text" name={name} maxLength={50} required={name !== "middle_name"} disabled={!bootstrap.permissions.identityEditable} defaultValue={String(profile[name] || "")} autoComplete="off" /></label>)}</div>
      <ReferenceChoices name="post_id" label="Должность" options={bootstrap.profileOptions.posts} value={profile.post_id} disabled={!bootstrap.permissions.editable} />
      <ReferenceChoices name="academic_degree_id" label="Учёная степень" options={bootstrap.profileOptions.degrees} value={profile.academic_degree_id} disabled={!bootstrap.permissions.editable} />
      <ReferenceChoices name="academic_title_id" label="Учёное звание" options={bootstrap.profileOptions.titles} value={profile.academic_title_id} disabled={!bootstrap.permissions.editable} />
      <label className="teachers-part-time"><input type="hidden" name="sovmestitel" value="0" disabled={!bootstrap.permissions.editable} /><input type="checkbox" name="sovmestitel" value="1" disabled={!bootstrap.permissions.editable} defaultChecked={String(profile.sovmestitel) === "1"} /><span>Совместитель</span></label>
      {bootstrap.permissions.editable ? <button className="button button-primary" type="submit"><Check size={15} />Сохранить профиль</button> : <p className="teachers-readonly">Профиль доступен только для просмотра.</p>}
    </form>}
  </section>
}

function ReferenceChoices({ name, label, options, value, disabled }: { name: string; label: string; options: Array<{ id: number; label: string }>; value: string | number | undefined; disabled: boolean }) {
  const id = Number(value)
  return <fieldset className="teachers-reference-choices"><legend>{label}</legend><div>{options.map((option) => <label key={option.id} className={id === option.id ? "is-selected" : ""}><input type="radio" name={name} value={option.id} defaultChecked={id === option.id} disabled={disabled} required /><span>{option.label}</span></label>)}</div></fieldset>
}

function TeacherDepartments({ bootstrap, onSubmit, onNavigate }: { bootstrap: TeachersBootstrap; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onNavigate: () => void }) {
  const [search, setSearch] = useState("")
  const activeDepartments = new Set(bootstrap.departments.map((item) => item.id))
  const matches = bootstrap.departmentMatches.filter((item) => item.name.toLocaleLowerCase("ru").includes(search.toLocaleLowerCase("ru")))
  return <section className="teachers-panel teachers-departments" aria-labelledby="teacher-departments-title">
    <header className="teachers-panel-heading"><div><h2 id="teacher-departments-title">Кафедры</h2><p>Места работы преподавателя</p></div><span className="teachers-count">{bootstrap.departments.length}</span></header>
    {bootstrap.state.departmentsFailed ? <State title="Кафедры недоступны" detail="Не удалось загрузить связи с кафедрами." href={window.location.href} /> : <>
      <div className="teachers-department-list">{bootstrap.departments.map((department) => <article className="teachers-department-card" key={department.membership_id}><span className="teachers-department-icon"><GraduationCap size={16} /></span><div><strong>{department.name}</strong><small>{department.hourly ? "Почасовая работа" : "Штатный сотрудник"}</small></div>{bootstrap.permissions.departmentsEditable && <form action={bootstrap.urls.departmentTemplate.replace("__teacher_id__", String(bootstrap.teacher?.id)).replace("__membership_id__", String(department.membership_id))} method="post" onSubmit={(event) => { if (!window.confirm(`Исключить из кафедры «${department.name}»?`)) event.preventDefault(); else onSubmit(event) }}><input type="hidden" name="_method" value="delete" /><input type="hidden" name="authenticity_token" value={csrfToken()} />{hiddenContext(bootstrap)}<button className="teachers-icon-action is-danger" type="submit" aria-label={`Исключить из кафедры ${department.name}`}><Trash2 size={15} /></button></form>}</article>)}{bootstrap.departments.length === 0 && <p className="teachers-inline-empty">Кафедры не назначены.</p>}</div>
      {bootstrap.permissions.departmentsEditable ? <div className="teachers-add-department">
        <form className="teachers-mini-search" action={bootstrap.urls.teachers} method="get" onSubmit={onSubmit}>{hiddenContext(bootstrap, { department_q: null })}<label htmlFor="teacher-department-search">Добавить кафедру</label><div><input id="teacher-department-search" name="department_q" type="search" minLength={3} maxLength={120} value={search || bootstrap.context.departmentQuery} onChange={(event) => setSearch(event.target.value)} placeholder="Название или сокращение" /><button className="button button-secondary" type="submit"><Search size={14} />Найти</button></div></form>
        {bootstrap.state.departmentSearchFailed ? <State title="Поиск кафедр недоступен" detail="Попробуйте обновить результаты." href={window.location.href} onClick={onNavigate} /> : matches.length > 0 && <div className="teachers-department-matches">{matches.map((department) => <form action={bootstrap.urls.departmentsTemplate.replace("__teacher_id__", String(bootstrap.teacher?.id))} method="post" key={department.id} onSubmit={onSubmit}><input type="hidden" name="authenticity_token" value={csrfToken()} />{hiddenContext(bootstrap)}<input type="hidden" name="kafedra_id" value={department.id} /><span>{department.name}</span><button className="button button-secondary" type="submit" disabled={activeDepartments.has(department.id)}><Plus size={14} />{activeDepartments.has(department.id) ? "Добавлена" : "Добавить"}</button></form>)}</div>}
      </div> : <p className="teachers-readonly">У вас нет прав менять состав кафедр.</p>}
    </>}
  </section>
}

function AvailabilityTable({ bootstrap, onSubmit, onNavigate }: { bootstrap: TeachersBootstrap; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onNavigate: () => void }) {
  if (bootstrap.state.constraintContextFailed || bootstrap.state.constraintsFailed) return <section className="teachers-panel"><State title="Доступность временно недоступна" detail="Не удалось загрузить расписание или выбранный тип недели." href={window.location.href} onClick={onNavigate} /></section>
  const days = bootstrap.days.filter((day) => day.id <= 6)
  return <section className="teachers-panel teachers-availability" aria-labelledby="teacher-availability-title">
    <header className="teachers-panel-heading"><div><h2 id="teacher-availability-title">Доступность</h2><p>Нажмите на ячейку, чтобы изменить статус времени.</p></div><span className="teachers-count">{bootstrap.constraints.length} интервалов</span></header>
    {bootstrap.state.scheduleFailed ? <p className="feedback feedback-error" role="status">Не удалось проверить ограничения по расписанию преподавателя.</p> : bootstrap.constraints.some((slot) => slot.cells.some((cell) => cell.day <= 6 && cell.state === "blocked" && cell.scheduled)) && <p className="feedback feedback-error" role="status">На время с ограничением уже назначено занятие. Проверьте отмеченные ячейки и расписание преподавателя.</p>}
    <div className="teachers-availability-legend"><span><i className="is-neutral" />Свободно</span><span><i className="is-available" />Доступен</span><span><i className="is-blocked" />Заблокировано</span></div>
    <div className="teachers-availability-wrap" role="region" aria-label="Доступность по дням недели и времени" tabIndex={0}><table className="teachers-availability-table"><thead><tr><th scope="col">Время</th>{days.map((day) => <th key={day.id} scope="col">{day.label}</th>)}</tr></thead><tbody>{bootstrap.constraints.map((slot) => <tr key={slot.id}><th scope="row"><strong>{slot.number}</strong><span>{slot.label}</span></th>{slot.cells.filter((cell) => cell.day <= 6).map((cell) => {
      const accessible = `${cell.dayLabel}, ${slot.label}: ${cell.inherited && cell.state === "blocked" ? "закрыто каждую неделю" : cell.state === "blocked" ? "заблокировано" : cell.state === "available" ? "доступен" : "свободно"}${cell.scheduled ? ", в расписании есть занятие" : ""}`
      if (cell.inherited && cell.state === "blocked") return <td key={cell.day}><a className="teachers-availability-cell is-inherited" href={teacherUrl(bootstrap, { week_type_id: bootstrap.weekTypes.find((week) => week.code === "both")?.id })} onClick={onNavigate} aria-label={`${accessible}. Открыть ограничения на каждую неделю.`}><span aria-hidden="true">×</span><small>Каждую неделю</small></a></td>
      return <td key={cell.day}><form action={bootstrap.urls.constraintTemplate.replace("__teacher_id__", String(bootstrap.teacher?.id))} method="post" onSubmit={onSubmit}><input type="hidden" name="authenticity_token" value={csrfToken()} />{hiddenContext(bootstrap)}<input type="hidden" name="time_slot_id" value={slot.id} /><input type="hidden" name="day_of_week" value={cell.day} /><button type="submit" className={`teachers-availability-cell is-${cell.state}`} aria-pressed={cell.state === "blocked"} aria-label={`${accessible}. Изменить статус.`} disabled={!bootstrap.permissions.editable}><span aria-hidden="true">{cell.state === "blocked" ? "×" : cell.state === "available" ? "✓" : "·"}</span><small>{cell.state === "blocked" ? "Закрыто" : cell.state === "available" ? "Доступен" : "Свободно"}</small>{cell.scheduled && <small className="teachers-scheduled">Занятие стоит</small>}</button></form></td>
    })}</tr>)}</tbody></table></div>
    <p className="teachers-availability-note">{bootstrap.permissions.editable ? "Изменения применяются к выбранному типу недели." : "Доступность доступна только для просмотра."}</p>
  </section>
}

function TeacherSchedule({ bootstrap }: { bootstrap: TeachersBootstrap }) {
  if (bootstrap.state.scheduleContextFailed || bootstrap.state.scheduleFailed) return <section className="teachers-panel"><State title="Расписание преподавателя недоступно" detail="Не удалось загрузить занятия за выбранный семестр." href={window.location.href} /></section>
  return <section className="teachers-panel teachers-agenda" aria-labelledby="teacher-schedule-title"><header className="teachers-panel-heading"><div><h2 id="teacher-schedule-title">Расписание</h2><p>Занятия, комнаты и учебные группы</p></div><span className="teachers-count">{bootstrap.events.length}</span></header>
    {bootstrap.events.length === 0 ? <p className="teachers-inline-empty">Занятий за выбранный семестр нет.</p> : <div className="teachers-agenda-days">{bootstrap.days.filter((day) => day.id <= 6).map((day) => {
      const events = bootstrap.events.filter((event) => event.day === day.id)
      if (!events.length) return null
      return <section key={day.id}><h3>{day.label}</h3>{events.map((event) => <article key={event.id}><time>{event.time}</time><div><strong>{event.subject}</strong><span>{[event.activity, formatGroupLabel(event.group), event.room].filter(Boolean).join(" · ")}</span></div><small>{event.week}</small></article>)}</section>
    })}</div>}
  </section>
}

function TeacherWorkload({ bootstrap, onNavigate }: { bootstrap: TeachersBootstrap; onNavigate: () => void }) {
  if (bootstrap.state.scheduleContextFailed || bootstrap.state.workloadFailed) return <section className="teachers-panel"><State title="Нагрузка преподавателя недоступна" detail="Повторите загрузку выбранного семестра." href={window.location.href} onClick={onNavigate} /></section>
  return <section className="teachers-panel teachers-workload" aria-labelledby="teacher-workload-title"><header className="teachers-panel-heading"><div><h2 id="teacher-workload-title">Занятия и часы</h2><p>Записи нагрузки за выбранный семестр</p></div><span className="teachers-count">{bootstrap.workloadRows.length}</span></header>
    <div className="teachers-wishes"><p>Пожелания преподаватель отправляет из личного кабинета. Администратор проверяет и одобряет их отдельно от профиля доступности.</p>{bootstrap.permissions.wishReviewable && <a className="button button-secondary" href={`${bootstrap.urls.schedule}?${new URLSearchParams({ teacher_wishes: "1", semester_id: String(bootstrap.context.semesterId || ""), teacher_id: String(bootstrap.teacher?.id || "") })}`} onClick={onNavigate}><Check size={15} />Проверить пожелания</a>}</div>
    {bootstrap.workloadRows.length === 0 ? <p className="teachers-inline-empty">Записей нагрузки за выбранный семестр нет.</p> : <div className="teachers-workload-table-wrap" role="region" aria-label="Таблица нагрузки преподавателя" tabIndex={0}><table className="teachers-workload-table"><thead><tr><th>Дисциплина</th><th>Группа</th><th>Вид занятия</th><th>Часы</th><th>Аудитория</th><th>Действия</th></tr></thead><tbody>{bootstrap.workloadRows.map((row) => <tr key={row.id}><th scope="row">{row.subject}</th><td>{formatGroupLabel(row.group)}</td><td>{row.activity}</td><td><strong>{formatHours(row.hours)} ч</strong><small>проведено {formatHours(row.actual_hours)} · осталось {formatHours(row.remaining_hours)}</small></td><td>{row.room}</td><td>{bootstrap.permissions.editable ? <a href={`${bootstrap.urls.workload}?${new URLSearchParams({ mode: "department", semester_id: String(bootstrap.context.semesterId || ""), kafedra_id: String(row.kafedra_id), requirement_id: String(row.id) })}`} onClick={onNavigate}>Изменить назначение<ArrowRight size={14} /></a> : <span>Только просмотр</span>}</td></tr>)}</tbody></table></div>}
  </section>
}

function TeacherCreateDrawer({ bootstrap, onClose, onSubmit }: { bootstrap: TeachersBootstrap; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const draft = bootstrap.createDraft
  const selectedDepartments = new Set(bootstrap.createDepartmentIds)
  const [departmentQuery, setDepartmentQuery] = useState(bootstrap.context.departmentQuery)
  const drawerRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const drawer = drawerRef.current
    drawer?.querySelector<HTMLElement>("input:not([type=hidden]), button, a")?.focus()
    const keyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return }
      if (event.key !== "Tab" || !drawer) return
      const controls = [...drawer.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled),[tabindex]:not([tabindex="-1"])')]
      if (!controls.length) return
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls[controls.length - 1].focus() }
      else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { event.preventDefault(); controls[0].focus() }
    }
    document.addEventListener("keydown", keyDown)
    return () => document.removeEventListener("keydown", keyDown)
  }, [onClose])
  return <div className="teachers-drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="teachers-create-drawer" role="dialog" aria-modal="true" aria-labelledby="teacher-create-title" tabIndex={-1} ref={drawerRef}>
    <header><div><h2 id="teacher-create-title">Создание преподавателя</h2><p>Заполните обязательные данные профиля.</p></div><button type="button" className="workload-close" onClick={onClose} aria-label="Закрыть"><X size={18} /></button></header>
    {bootstrap.permissions.editable && <div className="teachers-create-content">
      {bootstrap.permissions.editable && <form className="teachers-mini-search" action={bootstrap.urls.teachers} method="get" onSubmit={onSubmit}><input type="hidden" name="new_teacher" value="1" />{hiddenContext(bootstrap, { department_q: null })}<label htmlFor="create-department-search">Найти кафедры</label><div><input id="create-department-search" type="search" name="department_q" minLength={3} maxLength={120} value={departmentQuery} onChange={(event) => setDepartmentQuery(event.target.value)} placeholder="Название кафедры" /><button className="button button-secondary" type="submit"><Search size={15} />Найти</button></div></form>}
      <form className="teachers-profile-form" action={bootstrap.urls.create} method="post" onSubmit={onSubmit}><input type="hidden" name="authenticity_token" value={csrfToken()} />{hiddenContext(bootstrap, { department_q: departmentQuery || null })}
        {bootstrap.account.role === "super_admin" ? <p className="teachers-form-note">Кафедру можно назначить позже.</p> : <p className="teachers-form-note">Выберите кафедру в области вашей ответственности.</p>}
        <div className="teachers-name-fields">{([["last_name", "Фамилия"], ["first_name", "Имя"], ["middle_name", "Отчество"]] as const).map(([name, label]) => <label key={name}>{label}<input type="text" name={`teacher[${name}]`} required maxLength={50} defaultValue={String(draft[name] || "")} /></label>)}</div>
        <CreateReferenceChoices name="post_id" label="Должность" options={bootstrap.profileOptions.posts} value={draft.post_id} />
        <CreateReferenceChoices name="academic_degree_id" label="Учёная степень" options={bootstrap.profileOptions.degrees} value={draft.academic_degree_id} />
        <CreateReferenceChoices name="academic_title_id" label="Учёное звание" options={bootstrap.profileOptions.titles} value={draft.academic_title_id} />
        <label className="teachers-part-time"><input type="checkbox" name="teacher[sovmestitel]" value="1" defaultChecked={String(draft.sovmestitel) === "1"} /><span>Совместитель</span></label>
        {bootstrap.departmentMatches.length > 0 && <fieldset className="teachers-create-departments"><legend>Кафедры</legend>{bootstrap.departmentMatches.map((department) => <label key={department.id}><input type="checkbox" name="kafedra_ids[]" value={department.id} defaultChecked={selectedDepartments.has(department.id)} /><span>{department.name}</span></label>)}</fieldset>}
        <button className="button button-primary" type="submit"><Plus size={16} />Создать преподавателя</button>
      </form>
    </div>}
  </section></div>
}

function CreateReferenceChoices({ name, label, options, value }: { name: string; label: string; options: Array<{ id: number; label: string }>; value: string | number | undefined }) {
  const [search, setSearch] = useState("")
  const filtered = options.filter((option) => option.label.toLocaleLowerCase("ru").includes(search.toLocaleLowerCase("ru")))
  return <fieldset className="teachers-create-departments"><legend>{label}</legend><label className="teachers-option-search"><Search size={13} /><span className="visually-hidden">Поиск: {label}</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Найти: ${label.toLowerCase()}`} /></label>{filtered.map((option) => <label key={option.id}><input type="radio" name={`teacher[${name}]`} value={option.id} defaultChecked={Number(value) === option.id} required /><span>{option.label}</span></label>)}{filtered.length === 0 && <small className="teachers-inline-empty">Ничего не найдено.</small>}</fieldset>
}

function State({ title, detail, href, onClick }: { title: string; detail: string; href: string; onClick?: () => void }) {
  return <div className="teachers-state" role="status"><strong>{title}</strong><p>{detail}</p><a href={href} onClick={onClick}>Повторить</a></div>
}

function formatHours(value: number) { return new Intl.NumberFormat("ru", { maximumFractionDigits: 1 }).format(value) }
