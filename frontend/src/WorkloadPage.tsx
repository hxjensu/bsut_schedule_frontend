import { useEffect, useRef, useState, type FormEvent } from "react"
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, Building2, Check, ChevronDown, ChartNoAxesColumn,
  ClipboardList, GraduationCap, Pencil, Plus, Search, Trash2, UserRound, Users, X
} from "lucide-react"
import type { WorkloadBootstrap, WorkloadRow } from "./types"
import { formatGroupLabel } from "./groupDisplay"
import { useAdminNavigationBusy } from "./adminNavigation"

type Params = Record<string, string | number | null | undefined | Array<string | number>>

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

function displayName(row: { name?: string; short_name?: string }) {
  return row.name || row.short_name || "Без названия"
}

function workloadUrl(bootstrap: WorkloadBootstrap, overrides: Params = {}) {
  const values: Params = {
    mode: bootstrap.mode,
    semester_id: bootstrap.context.semesterId,
    faculty_id: bootstrap.context.facultyId,
    kafedra_id: bootstrap.context.departmentId,
    teacher_id: bootstrap.context.teacherId,
    teacher_q: bootstrap.context.teacherQuery,
    groups: bootstrap.context.groupIds,
    activities: bootstrap.context.activityIds,
    q: bootstrap.context.query,
    page: bootstrap.context.page,
    period: bootstrap.context.period,
    slot_day: bootstrap.context.slotDay,
    slot_group: bootstrap.context.slotGroup,
    slot_time: bootstrap.context.slotTime,
    selected_room_ids: bootstrap.context.selectedRoomIds,
    subject_q: bootstrap.context.subjectQuery,
    room_q: bootstrap.context.roomQuery,
    ...overrides
  }
  const query = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => {
    if (value == null || value === "") return
    if (Array.isArray(value)) value.forEach((item) => query.append(`${key}[]`, String(item)))
    else query.set(key, String(value))
  })
  return `${bootstrap.urls.workload}?${query.toString()}`
}

function hiddenContext(bootstrap: WorkloadBootstrap, overrides: Params = {}) {
  const values: Params = {
    mode: bootstrap.mode,
    faculty_id: bootstrap.context.facultyId,
    semester_id: bootstrap.context.semesterId,
    kafedra_id: bootstrap.context.departmentId,
    teacher_id: bootstrap.context.teacherId,
    teacher_q: bootstrap.context.teacherQuery,
    groups: bootstrap.context.groupIds,
    activities: bootstrap.context.activityIds,
    q: bootstrap.context.query,
    page: bootstrap.context.page,
    period: bootstrap.context.period,
    slot_day: bootstrap.context.slotDay,
    slot_group: bootstrap.context.slotGroup,
    slot_time: bootstrap.context.slotTime,
    selected_room_ids: bootstrap.context.selectedRoomIds,
    subject_q: bootstrap.context.subjectQuery,
    room_q: bootstrap.context.roomQuery,
    ...overrides
  }
  return Object.entries(values).flatMap(([key, value]) => {
    if (value == null || value === "") return []
    if (Array.isArray(value)) return value.map((item, index) => <input key={`${key}-${index}`} type="hidden" name={`${key}[]`} value={item} />)
    return <input key={key} type="hidden" name={key} value={value} />
  })
}

export function WorkloadPage({ bootstrap }: { bootstrap: WorkloadBootstrap }) {
  const [busy, setBusy] = useAdminNavigationBusy()
  const [query, setQuery] = useState(bootstrap.context.query)
  const [selectedGroups, setSelectedGroups] = useState<number[]>(bootstrap.context.groupIds)
  const [selectedActivities, setSelectedActivities] = useState<number[]>(bootstrap.context.activityIds)
  const activeDialog = bootstrap.editableRow ? "edit" : bootstrap.wishRow ? "wish" : bootstrap.selectedRow ? (bootstrap.mode === "department" && bootstrap.permissions.canAssign ? "assignment" : "inspect") : bootstrap.state.isCreating ? "create" : null
  const selectedTeacher = bootstrap.catalogs.teachers.find((teacher) => teacher.id === bootstrap.context.teacherId)
  const selectedFaculty = bootstrap.catalogs.faculties.find((faculty) => faculty.id === bootstrap.context.facultyId)
  const selectedDepartment = bootstrap.catalogs.departments.find((department) => department.id === bootstrap.context.departmentId)
  const pageTitle = bootstrap.mode === "faculty" ? "Нагрузка факультета" : bootstrap.mode === "department" ? "Нагрузка кафедры" : selectedTeacher?.name || "Нагрузка преподавателя"
  const selectedRow = bootstrap.selectedRow || bootstrap.editableRow || bootstrap.wishRow

  const navigate = () => setBusy(true)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.reportValidity()) return
    setBusy(true)
  }

  return (
    <div className="workload-react" aria-busy={busy}>
      {busy && <div className="workload-progress" role="status" aria-live="polite"><span className="workload-progress__bar" /><span className="visually-hidden">Загрузка данных</span></div>}
      {bootstrap.feedback.notice && <p className="feedback feedback-success" role="status">{bootstrap.feedback.notice}</p>}
      {bootstrap.feedback.alert && <p className="feedback feedback-error" role="alert">{bootstrap.feedback.alert}</p>}
      <header className="workload-heading">
        <div className="workload-heading__identity"><span className="admin-page-heading__mark" aria-hidden="true"><ChartNoAxesColumn size={24} strokeWidth={1.8} /></span><div><h1>Нагрузка</h1><p>{bootstrap.context.semesterId ? semesterLabel(bootstrap) : "Выберите учебный контекст"}</p></div></div>
        {bootstrap.mode === "department" && bootstrap.permissions.canCreate && bootstrap.state.contextReady && <a className="button button-primary workload-action" href={workloadUrl(bootstrap, { new: 1, requirement_id: null })} onClick={navigate}><Plus size={17} />Добавить запись</a>}
      </header>
      {!bootstrap.permissions.canCreate && <p className="workload-muted" role="status">Просмотр нагрузки. Изменение записей и назначений недоступно.</p>}

      <nav className="workload-modes" aria-label="Режим отображения нагрузки">
        {([
          ["faculty", "Факультет", GraduationCap], ["department", "Кафедра", Building2], ["teacher", "Преподаватель", UserRound]
        ] as const).map(([mode, label, Icon]) => <a key={mode} href={workloadUrl(bootstrap, {
          mode, teacher_id: mode === "teacher" ? bootstrap.context.teacherId : null,
          faculty_id: mode === "teacher" ? null : bootstrap.context.facultyId,
          kafedra_id: mode === "department" ? bootstrap.context.departmentId : null,
          groups: mode === "teacher" ? [] : bootstrap.context.groupIds,
          requirement_id: null, edit_requirement: null, wish_requirement: null, new: null, page: null
        })} aria-current={bootstrap.mode === mode ? "page" : undefined} onClick={navigate}>
          <Icon size={17} aria-hidden="true" /><span>{label}</span>
        </a>)}
      </nav>

      {bootstrap.state.catalogFailed ? <StatePanel title="Справочники временно недоступны" detail="Не удалось загрузить семестры, факультеты или виды занятий." href={window.location.href} onClick={navigate} /> : <>
        <div className="workload-context-grid">
          <EntitySection title="Семестры" icon={<ClipboardList size={18} />} count={bootstrap.catalogs.semesters.length} selectedLabel={bootstrap.context.semesterId ? semesterLabel(bootstrap) : undefined} defaultOpen={!bootstrap.context.semesterId}>
            <EntityCards>{bootstrap.catalogs.semesters.map((semester) => <EntityLink key={semester.id} label={semesterLabelFor(semester)} meta={semester.id === bootstrap.context.semesterId ? "Выбран" : undefined} selected={semester.id === bootstrap.context.semesterId} href={workloadUrl(bootstrap, { semester_id: semester.id, groups: [], requirement_id: null, page: null })} onClick={navigate} />)}</EntityCards>
          </EntitySection>
          {bootstrap.mode !== "teacher" && <EntitySection title="Факультеты" icon={<GraduationCap size={18} />} count={bootstrap.catalogs.faculties.length} selectedLabel={selectedFaculty ? displayName(selectedFaculty) : undefined} defaultOpen={!bootstrap.context.facultyId}>
            <EntityCards>{bootstrap.catalogs.faculties.map((faculty) => <EntityLink key={faculty.id} label={displayName(faculty)} selected={faculty.id === bootstrap.context.facultyId} href={workloadUrl(bootstrap, { faculty_id: faculty.id, kafedra_id: null, groups: [], requirement_id: null, page: null })} onClick={navigate} />)}</EntityCards>
          </EntitySection>}
          {bootstrap.mode === "department" && <EntitySection title="Кафедры" icon={<Building2 size={18} />} count={bootstrap.catalogs.departments.length} selectedLabel={selectedDepartment ? displayName(selectedDepartment) : undefined} defaultOpen={!bootstrap.context.departmentId}>
            {bootstrap.state.contextFailed ? <p className="workload-muted">Не удалось загрузить кафедры. <a href={window.location.href} onClick={navigate}>Повторить</a></p> : <EntityCards>{bootstrap.catalogs.departments.map((department) => <EntityLink key={department.id} label={displayName(department)} selected={department.id === bootstrap.context.departmentId} href={workloadUrl(bootstrap, { kafedra_id: department.id, requirement_id: null, page: null })} onClick={navigate} />)}</EntityCards>}
          </EntitySection>}
        </div>

        {bootstrap.mode === "teacher" && <TeacherSearch bootstrap={bootstrap} onSubmit={submit} onNavigate={navigate} />}

        {bootstrap.mode === "faculty" && bootstrap.context.facultyId && <EntitySection title="Учебные группы" icon={<Users size={18} />} count={bootstrap.catalogs.groups.length} selectedLabel={bootstrap.context.groupIds.length ? `${bootstrap.context.groupIds.length} выбрано` : "Все группы"}>
          {bootstrap.state.contextFailed ? <p className="workload-muted">Не удалось загрузить группы. <a href={window.location.href} onClick={navigate}>Повторить</a></p> : <form className="workload-group-form" method="get" action={bootstrap.urls.workload} onSubmit={submit}>
            {hiddenContext(bootstrap, { groups: [], requirement_id: null, page: null })}
            <EntityCards>
              {bootstrap.catalogs.groups.map((group) => <label className={`workload-choice${selectedGroups.includes(group.id) ? " is-selected" : ""}`} key={group.id}>
                <input type="checkbox" name="groups[]" value={group.id} checked={selectedGroups.includes(group.id)} onChange={(event) => setSelectedGroups((current) => event.target.checked ? [...current, group.id] : current.filter((id) => id !== group.id))} />
                <span className="workload-choice__mark">{selectedGroups.includes(group.id) && <Check size={13} />}</span><span className="workload-choice__copy"><strong>{formatGroupLabel(group.label, group.course)}</strong><small>{group.students} студентов</small></span>
              </label>)}
            </EntityCards>
            {bootstrap.catalogs.groups.length === 0 && <p className="workload-muted">Учебные группы не найдены.</p>}
            <div className="workload-inline-actions"><button className="button button-secondary" type="submit"><Check size={15} />Применить группы</button><a href={workloadUrl(bootstrap, { groups: [], page: null, requirement_id: null })} onClick={() => { setSelectedGroups([]); navigate() }}>Сбросить</a></div>
          </form>}
        </EntitySection>}

        {!bootstrap.state.contextReady ? <section className="workload-empty workload-empty--context"><BookOpen size={24} /><div><strong>Выберите контекст нагрузки</strong><span>{bootstrap.mode === "teacher" ? "Укажите семестр и найдите преподавателя." : `Укажите семестр и факультет${bootstrap.mode === "department" ? ", затем кафедру" : ""}.`}</span></div></section> : <>
          <section className="workload-results" aria-labelledby="workload-results-title">
            <header className="workload-results-heading">
              <div><h2 id="workload-results-title">{pageTitle}</h2><p>{bootstrap.totals.records} {plural(bootstrap.totals.records, "запись", "записи", "записей")}</p></div>
              <div className="workload-toolbar">
                <details className="workload-filter-menu"><summary><ClipboardList size={16} />Виды занятий<ChevronDown size={15} /></summary><form method="get" action={bootstrap.urls.workload} onSubmit={submit}>
                  {hiddenContext(bootstrap, { activities: [], requirement_id: null, page: null })}
                  <fieldset><legend>Показывать виды занятий</legend>{bootstrap.catalogs.activityTypes.map((activity) => <label key={activity.id}><input type="checkbox" name="activities[]" value={activity.id} checked={selectedActivities.length === 0 || selectedActivities.includes(activity.id)} onChange={(event) => setSelectedActivities((current) => {
                    const allIds = bootstrap.catalogs.activityTypes.map((item) => item.id)
                    const base = current.length === 0 ? allIds : current
                    return event.target.checked ? [...new Set([...base, activity.id])] : base.filter((id) => id !== activity.id)
                  })} />{displayName(activity)}</label>)}</fieldset>
                  <button className="button button-secondary" type="submit">Применить</button>
                </form></details>
                {bootstrap.mode === "department" && <details className="workload-filter-menu workload-export-menu"><summary><ArrowDownToLine size={16} />Извещения<ChevronDown size={15} /></summary><form method="post" action={bootstrap.urls.noticeBatch} onSubmit={submit}>
                  <input type="hidden" name="authenticity_token" value={csrfToken()} />
                  {hiddenContext(bootstrap, { q: null, page: null, activities: [] })}
                  <fieldset><legend>Период извещений</legend><label><input type="radio" name="period" value="lecture_week" defaultChecked />Занятия</label><label><input type="radio" name="period" value="exam_session" />Экзамены</label></fieldset>
                  <button className="button button-secondary" type="submit"><ArrowDownToLine size={15} />Скачать PDF</button>
                </form></details>}
              </div>
            </header>

            <form className="workload-search" method="get" action={bootstrap.urls.workload} onSubmit={submit}>
              {hiddenContext(bootstrap, { q: null, page: null, requirement_id: null })}
              <label htmlFor="workload-search"><Search size={16} /><span className="visually-hidden">Поиск в нагрузке</span></label>
              <input id="workload-search" type="search" name="q" value={query} minLength={3} maxLength={120} placeholder="Дисциплина, группа, преподаватель или аудитория" onChange={(event) => setQuery(event.target.value)} />
              <button className="button button-primary" type="submit"><Search size={15} />Найти</button>
              {bootstrap.context.query && <a href={workloadUrl(bootstrap, { q: null, page: null, requirement_id: null })} onClick={navigate}>Сбросить</a>}
            </form>

            {bootstrap.state.loadFailed ? <StatePanel title="Нагрузка временно недоступна" detail="Контекст сохранён. Повторите загрузку." href={window.location.href} onClick={navigate} /> : bootstrap.rows.length === 0 ? <div className="workload-empty"><BookOpen size={22} /><div><strong>{bootstrap.context.query ? "Ничего не найдено" : "Записей пока нет"}</strong><span>{bootstrap.context.query ? "Измените запрос или сбросьте поиск." : bootstrap.mode === "teacher" ? "У выбранного преподавателя нет записей за этот семестр." : "Выберите другой контекст или создайте первую запись нагрузки кафедры."}</span></div></div> : <>
              <div className="workload-table-wrap" role="region" aria-label="Таблица нагрузки" tabIndex={0}>
                <table className="workload-table-react"><caption className="visually-hidden">Нагрузка по кафедрам, дисциплинам, учебным группам и преподавателям</caption><thead><tr><th scope="col">Кафедра</th><th scope="col">Дисциплина и группа</th><th scope="col">Вид занятия</th><th scope="col">Часы</th><th scope="col">Назначение</th></tr></thead>
                  <tbody>{bootstrap.rows.map((row) => <tr key={row.id} className={bootstrap.selectedRow?.id === row.id ? "is-selected" : ""}>
                    <td><strong>{row.department}</strong></td>
                    <td><strong>{row.subject}</strong><span>{formatGroupLabel(row.group)} · {row.students} студентов</span>{row.stream_groups.length > 0 && <small>Поток: {row.stream_groups.map((group) => formatGroupLabel(group)).join(", ")}</small>}</td>
                    <td>{row.activity}</td>
                    <td><strong>{formatHours(row.planned)} ч</strong><span>проведено {formatHours(row.actual)} · осталось {formatHours(row.remaining)}</span></td>
                    <td><a className="workload-row-select" href={workloadUrl(bootstrap, { requirement_id: row.id, edit_requirement: null, wish_requirement: null })} onClick={navigate} aria-label={`Открыть назначение: ${row.subject}, ${formatGroupLabel(row.group)}`}><strong>{row.teachers}</strong><span>{row.room}</span><ArrowRight size={15} aria-hidden="true" /></a></td>
                  </tr>)}</tbody>
                </table>
              </div>
              <nav className="workload-pagination" aria-label="Страницы нагрузки"><span>Показано {(bootstrap.context.page - 1) * 30 + 1}–{Math.min(bootstrap.context.page * 30, bootstrap.totals.records)} из {bootstrap.totals.records}</span><div>
                {bootstrap.context.page > 1 && <a href={workloadUrl(bootstrap, { page: bootstrap.context.page - 1, requirement_id: null })} onClick={navigate}><ArrowLeft size={15} />Назад</a>}
                <strong>{bootstrap.context.page} / {bootstrap.totals.pages}</strong>
                {bootstrap.context.page < bootstrap.totals.pages && <a href={workloadUrl(bootstrap, { page: bootstrap.context.page + 1, requirement_id: null })} onClick={navigate}>Далее<ArrowRight size={15} /></a>}
              </div></nav>
            </>}
          </section>

          <div className="workload-catalog-sections">
            <CatalogSection title="Виды занятий" icon={<ClipboardList size={18} />} count={bootstrap.catalogs.activityTypes.length} items={bootstrap.catalogs.activityTypes.map((item) => ({ title: displayName(item), meta: `Код ${item.id}` }))} />
            <CatalogSection title="Дисциплины" icon={<BookOpen size={18} />} count={bootstrap.catalogs.subjects.length} items={bootstrap.catalogs.subjects.map((item) => ({ title: displayName(item), meta: `Код ${item.id}` }))} empty={!bootstrap.context.query && "Введите название дисциплины в поиске выше, чтобы открыть совпадения каталога."} failed={bootstrap.state.subjectsFailed} />
            <CatalogSection title="Преподаватели" icon={<UserRound size={18} />} count={unique(bootstrap.rows.flatMap((row) => row.teacher_options.map((teacher) => teacher.label))).length} items={unique(bootstrap.rows.flatMap((row) => row.teacher_options.map((teacher) => teacher.label))).map((label) => ({ title: label }))} />
            <CatalogSection title="Аудитории" icon={<Building2 size={18} />} count={unique(bootstrap.rows.flatMap((row) => row.room_options.map((room) => room.label))).length + bootstrap.catalogs.rooms.length} items={unique([...bootstrap.rows.flatMap((row) => row.room_options.map((room) => room.label)), ...bootstrap.catalogs.rooms.map((room) => [room.name, room.number].filter(Boolean).join(" · "))]).map((label) => ({ title: label }))} failed={bootstrap.state.roomsFailed} />
          </div>
        </>}
      </>}

      {activeDialog && selectedRow && <WorkloadDialog bootstrap={bootstrap} row={selectedRow} mode={activeDialog} onClose={() => { window.location.href = workloadUrl(bootstrap, { new: null, edit_requirement: null, requirement_id: null, wish_requirement: null }) }} onSubmit={submit} />}
      {activeDialog === "create" && !selectedRow && <WorkloadDialog bootstrap={bootstrap} row={null} mode="create" onClose={() => { window.location.href = workloadUrl(bootstrap, { new: null }) }} onSubmit={submit} />}
    </div>
  )
}

function EntitySection({ title, icon, count, selectedLabel, defaultOpen = false, children }: { title: string; icon: React.ReactNode; count: number; selectedLabel?: string; defaultOpen?: boolean; children: React.ReactNode }) {
  return <details className="workload-entity-section" open={defaultOpen || undefined}>
    <summary><span className="workload-entity-title">{icon}<strong>{title}</strong><span className="workload-entity-count">{count}</span></span>{selectedLabel && <span className="workload-entity-selection">{selectedLabel}</span>}<ChevronDown size={17} aria-hidden="true" /></summary>
    <div className="workload-entity-body">{children}</div>
  </details>
}

function EntityCards({ children }: { children: React.ReactNode }) {
  const [search, setSearch] = useState("")
  const filtered = (() => {
    if (!search.trim()) return children
    const needle = search.toLocaleLowerCase("ru")
    return (Array.isArray(children) ? children : [children]).filter((child) => {
      const props = (child as React.ReactElement<{ label?: string; meta?: string; children?: React.ReactNode }>)?.props || {}
      return `${props.label || ""} ${props.meta || ""} ${reactText(props.children)}`.toLocaleLowerCase("ru").includes(needle)
    })
  })()
  return <>
    <label className="workload-entity-search"><Search size={14} /><span className="visually-hidden">Поиск по разделу</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Найти в этом разделе" /></label>
    <div className="workload-entity-cards">{filtered}</div>
  </>
}

function EntityLink({ label, meta, selected = false, href, onClick }: { label: string; meta?: string; selected?: boolean; href: string; onClick: () => void }) {
  return <a className={`workload-entity-card${selected ? " is-selected" : ""}`} href={href} onClick={onClick}><strong>{label}</strong>{meta && <small>{meta}</small>}{selected && <Check size={14} aria-label="Выбрано" />}</a>
}

function CatalogSection({ title, icon, count, items, empty, failed }: { title: string; icon: React.ReactNode; count: number; items: Array<{ title: string; meta?: string }>; empty?: string | false; failed?: boolean }) {
  return <details className="workload-catalog-section">
    <summary><span className="workload-entity-title">{icon}<strong>{title}</strong><span className="workload-entity-count">{count}</span></span><ChevronDown size={17} aria-hidden="true" /></summary>
    {failed ? <p className="workload-muted">Данные раздела временно недоступны.</p> : items.length === 0 ? <p className="workload-muted">{empty || "В выбранной нагрузке нет данных для отображения."}</p> : <EntityCards>{items.map((item, index) => <div className="workload-entity-card" key={`${item.title}-${index}`}><strong>{item.title}</strong>{item.meta && <small>{item.meta}</small>}</div>)}</EntityCards>}
  </details>
}

function TeacherSearch({ bootstrap, onSubmit, onNavigate }: { bootstrap: WorkloadBootstrap; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onNavigate: () => void }) {
  return <section className="workload-teacher-search"><form method="get" action={bootstrap.urls.workload} onSubmit={onSubmit}>
    {hiddenContext(bootstrap, { mode: "teacher", teacher_q: null, teacher_id: null, requirement_id: null })}
    <label htmlFor="teacher-query">Найти преподавателя</label><div><input id="teacher-query" type="search" name="teacher_q" minLength={3} maxLength={120} defaultValue={bootstrap.context.teacherQuery} placeholder="Фамилия, имя или часть фамилии" /><button className="button button-primary" type="submit"><Search size={15} />Найти</button></div>
    <small>Введите не менее трёх букв.</small>
  </form>
  {bootstrap.state.teacherSearchFailed ? <p role="alert">Поиск преподавателей временно недоступен.</p> : bootstrap.state.teacherSearchReady && <EntityCards>{bootstrap.catalogs.teachers.map((teacher) => <EntityLink key={teacher.id} label={teacher.name} meta={teacher.role || undefined} selected={teacher.id === bootstrap.context.teacherId} href={workloadUrl(bootstrap, { teacher_id: teacher.id, teacher_q: bootstrap.context.teacherQuery, requirement_id: null })} onClick={onNavigate} />)}</EntityCards>}
  {bootstrap.state.teacherSearchReady && !bootstrap.catalogs.teachers.length && !bootstrap.state.teacherSearchFailed && <p className="workload-muted">По вашему запросу преподаватели не найдены.</p>}
  </section>
}

function StatePanel({ title, detail, href, onClick }: { title: string; detail: string; href: string; onClick: () => void }) {
  return <section className="workload-state-panel" role="alert"><strong>{title}</strong><p>{detail}</p><a className="button button-secondary" href={href} onClick={onClick}>Повторить</a></section>
}

function WorkloadDialog({ bootstrap, row, mode, onClose, onSubmit }: { bootstrap: WorkloadBootstrap; row: WorkloadRow | null; mode: "edit" | "assignment" | "wish" | "inspect" | "create"; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const panelRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const panel = panelRef.current
    const first = panel?.querySelector<HTMLElement>("input:not([type=hidden]), button, a, textarea, select")
    first?.focus()
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return }
      if (event.key !== "Tab" || !panel) return
      const controls = [...panel.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex]:not([tabindex="-1"])')]
      if (!controls.length) return
      const firstControl = controls[0]
      const lastControl = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === firstControl) { event.preventDefault(); lastControl.focus() }
      else if (!event.shiftKey && document.activeElement === lastControl) { event.preventDefault(); firstControl.focus() }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  if (mode === "assignment" && row) return <DialogFrame ref={panelRef} title="Назначение преподавателей и аудиторий" subtitle={`${row.subject} · ${formatGroupLabel(row.group)} · ${row.activity}`} onClose={onClose}>
    <AssignmentForm key={`${row.id}:${row.teacher_options.map((teacher) => teacher.id).join(",")}:${row.room_options.map((room) => room.id).join(",")}`} bootstrap={bootstrap} row={row} onSubmit={onSubmit} />
  </DialogFrame>
  if (mode === "wish" && row) return <DialogFrame ref={panelRef} title="Пожелание преподавателя" subtitle={`${row.subject} · ${formatGroupLabel(row.group)} · ${row.activity}`} onClose={onClose}>
    <WishForm bootstrap={bootstrap} row={row} onSubmit={onSubmit} />
  </DialogFrame>
  if (mode === "inspect" && row) return <DialogFrame ref={panelRef} title={row.subject} subtitle={`${formatGroupLabel(row.group)} · ${row.activity}`} onClose={onClose}>
    <div className="workload-inspector">
      <dl><div><dt>Кафедра</dt><dd>{row.department}</dd></div><div><dt>Группа</dt><dd>{formatGroupLabel(row.group)} · {row.students} студентов</dd></div><div><dt>План часов</dt><dd>{formatHours(row.planned)}</dd></div><div><dt>Проведено</dt><dd>{formatHours(row.actual)}</dd></div><div><dt>Осталось</dt><dd>{formatHours(row.remaining)}</dd></div><div><dt>Преподаватели</dt><dd>{row.teachers}</dd></div><div><dt>Аудитория</dt><dd>{row.room}</dd></div></dl>
      <div className="workload-inspector-actions">
        {bootstrap.permissions.canAssign && bootstrap.mode === "department" && <a className="button button-secondary" href={workloadUrl(bootstrap, { requirement_id: row.id, edit_requirement: null })}><Users size={16} />Назначить преподавателей и аудитории</a>}
        {bootstrap.permissions.canCreate && <a className="button button-secondary" href={workloadUrl(bootstrap, { requirement_id: null, edit_requirement: row.id })}><Pencil size={16} />Изменить нагрузку</a>}
        {bootstrap.permissions.canWriteWishes && row.teacher_options.length > 0 && <a className="button button-secondary" href={workloadUrl(bootstrap, { requirement_id: null, wish_requirement: row.id })}><UserRound size={16} />Добавить пожелание</a>}
      </div>
    </div>
  </DialogFrame>
  if (mode === "create") return <DialogFrame ref={panelRef} title="Создание нагрузки" subtitle="Одна запись создаётся для каждой выбранной группы." onClose={onClose}>
    <CreateForm bootstrap={bootstrap} onSubmit={onSubmit} />
  </DialogFrame>
  if (!row) return null
  return <DialogFrame ref={panelRef} title="Редактирование нагрузки" subtitle={`${row.subject} · ${formatGroupLabel(row.group)}`} onClose={onClose}>
    <form className="workload-mini-search" method="get" action={bootstrap.urls.workload}>
      {hiddenContext(bootstrap, { edit_requirement: row.id, subject_q: null, requirement_id: null })}
      <label htmlFor="edit-subject-search">Поиск другой дисциплины</label><div><input id="edit-subject-search" name="subject_q" type="search" minLength={3} maxLength={120} defaultValue={new URLSearchParams(window.location.search).get("subject_q") || ""} placeholder="Название дисциплины" /><button className="button button-secondary" type="submit"><Search size={15} />Найти</button></div>
    </form>
    <EditForm bootstrap={bootstrap} row={row} onSubmit={onSubmit} />
    <form className="workload-danger-form" action={bootstrap.urls.recordTemplate.replace("__requirement_id__", String(row.id))} method="post" onSubmit={(event) => { if (!window.confirm("Удалить нагрузку, назначения и связанные занятия?")) event.preventDefault(); else onSubmit(event) }}>
      <input type="hidden" name="_method" value="delete" /><input type="hidden" name="authenticity_token" value={csrfToken()} />
      {hiddenContext(bootstrap)}
      <button className="button button-danger" type="submit"><Trash2 size={16} />Удалить нагрузку и связанные занятия</button>
    </form>
  </DialogFrame>
}

function DialogFrame({ ref, title, subtitle, onClose, children }: { ref: React.Ref<HTMLElement>; title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="workload-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="workload-dialog" role="dialog" aria-modal="true" aria-labelledby="workload-dialog-title" tabIndex={-1} ref={ref}>
      <header><div><h2 id="workload-dialog-title">{title}</h2><p>{subtitle}</p></div><button className="workload-close" type="button" aria-label="Закрыть" onClick={onClose}><X size={19} /></button></header>
      <div className="workload-dialog-content">{children}</div>
    </section>
  </div>
}

function AssignmentForm({ bootstrap, row, onSubmit }: { bootstrap: WorkloadBootstrap; row: WorkloadRow; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [roomQuery, setRoomQuery] = useState(bootstrap.context.roomQuery)
  const [teacherQuery, setTeacherQuery] = useState("")
  const [selectedTeacherIds, setSelectedTeacherIds] = useState(() => row.teacher_options.map((teacher) => teacher.id))
  const [selectedRoomIds, setSelectedRoomIds] = useState(() => row.room_options.map((room) => room.id))
  const roomOptions = uniqueById([...row.room_options, ...bootstrap.catalogs.rooms.map((room) => ({ id: room.id, label: [room.name, room.number].filter(Boolean).join(" · ") || "Аудитория" }))])
  const teachers = bootstrap.catalogs.memberships.filter((teacher) =>
    selectedTeacherIds.includes(teacher.id) || teacher.label.toLocaleLowerCase("ru").includes(teacherQuery.trim().toLocaleLowerCase("ru")))
  const rooms = roomOptions.filter((room) =>
    selectedRoomIds.includes(room.id) || room.label.toLocaleLowerCase("ru").includes(roomQuery.trim().toLocaleLowerCase("ru")))
  return <>
    <form id="workload-room-search" method="get" action={bootstrap.urls.workload} onSubmit={onSubmit}>{hiddenContext(bootstrap, { requirement_id: row.id, room_q: null })}</form>
    <form className="workload-dialog-form" method="post" action={bootstrap.urls.assignments} onSubmit={onSubmit}>
      <input type="hidden" name="authenticity_token" value={csrfToken()} />{hiddenContext(bootstrap, { mode: "department", requirement_id: row.id, room_q: roomQuery || null })}
      <fieldset className="workload-option-set"><legend>Преподаватели кафедры</legend><label className="workload-field-search"><Search size={15} aria-hidden="true" /><span className="visually-hidden">Поиск преподавателя</span><input type="search" value={teacherQuery} onChange={(event) => setTeacherQuery(event.target.value)} maxLength={120} placeholder="Фамилия или имя" /></label>{teachers.length ? <div className="workload-option-list">{teachers.map((teacher) => <label key={teacher.id}><input type="checkbox" name="teacher_on_kafedra_ids[]" value={teacher.id} checked={selectedTeacherIds.includes(teacher.id)} onChange={(event) => setSelectedTeacherIds((ids) => event.target.checked ? [...new Set([...ids, teacher.id])] : ids.filter((id) => id !== teacher.id))} /><span>{teacher.label}</span></label>)}</div> : <p role="status">{bootstrap.catalogs.memberships.length ? "Преподаватели не найдены." : "На кафедре нет доступных преподавателей."}</p>}</fieldset>
      {bootstrap.state.roomsFailed ? <p className="workload-inline-error" role="alert">Поиск аудиторий временно недоступен.</p> : <fieldset className="workload-option-set"><legend>Аудитории</legend><div className="workload-mini-search"><label htmlFor="room-search">Поиск аудитории</label><div><input id="room-search" form="workload-room-search" name="room_q" type="search" minLength={3} maxLength={120} value={roomQuery} onChange={(event) => setRoomQuery(event.target.value)} placeholder="Номер, название или корпус" /><button className="button button-secondary" form="workload-room-search" type="submit"><Search size={15} />Найти</button></div></div>{roomOptions.length ? <div className="workload-option-list">{rooms.map((room) => <label key={room.id}><input type="checkbox" name="room_ids[]" value={room.id} checked={selectedRoomIds.includes(room.id)} onChange={(event) => setSelectedRoomIds((ids) => event.target.checked ? [...new Set([...ids, room.id])] : ids.filter((id) => id !== room.id))} /><span>{room.label}</span></label>)}</div> : <p role="status">Найдите аудиторию по номеру или названию.</p>}{roomOptions.length > 0 && rooms.length === 0 && <p role="status">Совпадений нет.</p>}</fieldset>}
      <p className="workload-form-note">Можно выбрать нескольких преподавателей и аудиторий. Состав занятия уточняется отдельно для каждой подгруппы.</p>
      <button className="button button-primary" type="submit"><Check size={16} />Сохранить назначение</button>
    </form>
  </>
}

function WishForm({ bootstrap, row, onSubmit }: { bootstrap: WorkloadBootstrap; row: WorkloadRow; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <form className="workload-dialog-form" method="post" action={bootstrap.urls.wishes} onSubmit={onSubmit}>
    <input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="semester_id" value={bootstrap.context.semesterId || ""} /><input type="hidden" name="load_requirement_id" value={row.id} />{hiddenContext(bootstrap, { wish_requirement: null })}
    <fieldset className="workload-option-set"><legend>Преподаватель</legend><div className="workload-option-list">{row.teacher_options.map((teacher) => <label key={teacher.teacher_id}><input type="radio" name="wish_teacher_id" value={teacher.teacher_id} defaultChecked={String(bootstrap.wishDraft.teacher_id || "") === String(teacher.teacher_id)} required /><span>{teacher.label}</span></label>)}</div></fieldset>
    <label className="workload-labeled-field">Пожелание<textarea name="text" rows={5} maxLength={2000} required defaultValue={bootstrap.wishDraft.text || ""} placeholder="Опишите пожелание к расписанию" /></label>
    <p className="workload-form-note">Пожелание станет мягким правилом. Администратор проверит его и отдельно одобрит.</p>
    <button className="button button-primary" type="submit"><Check size={16} />Сохранить и отправить на проверку</button>
  </form>
}

function CreateForm({ bootstrap, onSubmit }: { bootstrap: WorkloadBootstrap; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [groupQuery, setGroupQuery] = useState("")
  const groups = bootstrap.catalogs.groups.filter((group) => `${formatGroupLabel(group.label, group.course)} ${group.course}`.toLocaleLowerCase("ru").includes(groupQuery.toLocaleLowerCase("ru")))
  return <>
    <form className="workload-mini-search" method="get" action={bootstrap.urls.workload} onSubmit={onSubmit}><input type="hidden" name="new" value="1" />{hiddenContext(bootstrap, { subject_q: null, requirement_id: null })}<label htmlFor="subject-search">Найти дисциплину</label><div><input id="subject-search" name="subject_q" type="search" minLength={3} maxLength={120} placeholder="Введите не менее трёх букв" defaultValue={new URLSearchParams(window.location.search).get("subject_q") || ""} /><button className="button button-secondary" type="submit"><Search size={15} />Найти</button></div></form>
    <form className="workload-dialog-form" method="post" action={bootstrap.urls.records} onSubmit={onSubmit}>
      <input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="mode" value="department" /><input type="hidden" name="faculty_id" value={bootstrap.context.facultyId || ""} /><input type="hidden" name="semester_id" value={bootstrap.context.semesterId || ""} /><input type="hidden" name="kafedra_id" value={bootstrap.context.departmentId || ""} />
      <fieldset className="workload-option-set"><legend>Дисциплина</legend><div className="workload-option-list">{bootstrap.state.subjectsFailed ? <p role="alert">Поиск дисциплин временно недоступен.</p> : bootstrap.catalogs.subjects.map((subject) => <label key={subject.id}><input type="radio" name="subject_id" value={subject.id} required /><span>{displayName(subject)}</span></label>)}</div></fieldset>
      <fieldset className="workload-option-set"><legend>Учебные группы</legend><label className="workload-field-search"><Search size={14} /><span className="visually-hidden">Найти группу</span><input type="search" value={groupQuery} onChange={(event) => setGroupQuery(event.target.value)} placeholder="Найти группу или курс" /></label><div className="workload-option-list workload-option-list--columns">{groups.map((group) => <label key={group.id}><input type="checkbox" name="group_ids[]" value={group.id} defaultChecked={bootstrap.retryGroupIds.includes(group.id) || bootstrap.context.groupIds.includes(group.id)} /><span>{formatGroupLabel(group.label, group.course)} · {group.students} студентов</span></label>)}</div>{groups.length === 0 && <p className="workload-muted">Группы не найдены.</p>}</fieldset>
      <fieldset className="workload-option-set"><legend>Вид занятия</legend><div className="workload-option-list">{bootstrap.catalogs.activityTypes.map((activity) => <label key={activity.id}><input type="radio" name="activity_type_id" value={activity.id} defaultChecked={Number(bootstrap.editorDraft.activity_type_id) === activity.id} required /><span>{displayName(activity)}</span></label>)}</div></fieldset>
      <SplitStrategy value={String(bootstrap.editorDraft.split_strategy || "TOGETHER")} />
      <HourFields draft={bootstrap.editorDraft} />
      <button className="button button-primary" type="submit"><Plus size={16} />Создать запись нагрузки</button>
    </form>
  </>
}

function EditForm({ bootstrap, row, onSubmit }: { bootstrap: WorkloadBootstrap; row: WorkloadRow; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const action = bootstrap.urls.recordTemplate.replace("__requirement_id__", String(row.id))
  return <form className="workload-dialog-form" method="post" action={action} onSubmit={onSubmit}>
    <input type="hidden" name="_method" value="patch" /><input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="requirement_id" value={row.id} />{hiddenContext(bootstrap)}
    <fieldset className="workload-option-set"><legend>Дисциплина</legend><label><input type="radio" name="subject_id" value={row.subject_id} defaultChecked required /><span>{row.subject} · текущая</span></label>{bootstrap.catalogs.subjects.map((subject) => <label key={subject.id}><input type="radio" name="subject_id" value={subject.id} /><span>{displayName(subject)}</span></label>)}</fieldset>
    <fieldset className="workload-option-set"><legend>Вид занятия</legend>{bootstrap.catalogs.activityTypes.map((activity) => <label key={activity.id}><input type="radio" name="activity_type_id" value={activity.id} defaultChecked={activity.id === row.activity_type_id} required /><span>{displayName(activity)}</span></label>)}</fieldset>
    <SplitStrategy value={String(bootstrap.editorDraft.split_strategy || row.split_strategy)} />
    <HourFields draft={{ hours_assigned: bootstrap.editorDraft.hours_assigned || row.planned, hours_per_event: bootstrap.editorDraft.hours_per_event || row.hours_per_event }} />
    {bootstrap.matchingRows.length > 0 && <fieldset className="workload-option-set"><legend>Применить также к группам</legend><p className="workload-form-note">Отметьте записи с такой же дисциплиной, видом занятия и длительностью, которые нужно обновить.</p>{bootstrap.matchingRows.map((candidate) => <label key={candidate.id}><input type="checkbox" name="matching_requirement_ids[]" value={candidate.id} defaultChecked={sameAssignmentSet(row, candidate)} /><span>{formatGroupLabel(candidate.group)} · {candidate.department}</span></label>)}</fieldset>}
    <button className="button button-primary" type="submit"><Check size={16} />Сохранить изменения</button>
  </form>
}

function SplitStrategy({ value }: { value: string }) {
  return <fieldset className="workload-option-set"><legend>Разделение групп</legend><label><input type="radio" name="split_strategy" value="TOGETHER" defaultChecked={value.toUpperCase() !== "SEPARATE"} /><span>Вся группа</span></label><label><input type="radio" name="split_strategy" value="SEPARATE" defaultChecked={value.toUpperCase() === "SEPARATE"} /><span>Подгруппы</span></label></fieldset>
}

function HourFields({ draft }: { draft: Record<string, string | number | string[] | number[]> }) {
  return <div className="workload-number-fields"><label>Часы всего<input type="number" name="hours_assigned" min={1} required defaultValue={String(draft.hours_assigned || "")} /></label><label>Часы за занятие<input type="number" name="hours_per_event" min={1} required defaultValue={String(draft.hours_per_event || 2)} /></label></div>
}

function sameAssignmentSet(left: WorkloadRow, right: WorkloadRow) {
  const ids = (values: Array<{ id: number }>) => values.map((item) => item.id).sort((a, b) => a - b).join(",")
  return left.teacher_options.length > 0 && left.room_options.length > 0 && ids(left.teacher_options) === ids(right.teacher_options) && ids(left.room_options) === ids(right.room_options)
}

function semesterLabel(bootstrap: WorkloadBootstrap) {
  const semester = bootstrap.catalogs.semesters.find((item) => item.id === bootstrap.context.semesterId)
  return semester ? semesterLabelFor(semester) : "Учебный семестр"
}

function semesterLabelFor(semester: WorkloadBootstrap["catalogs"]["semesters"][number]) {
  return `${semester.number} семестр · ${semester.start_year}/${semester.end_year}`
}

function formatHours(value: number) {
  return new Intl.NumberFormat("ru", { maximumFractionDigits: 1 }).format(value)
}

function plural(value: number, one: string, few: string, many: string) {
  const mod10 = value % 10
  const mod100 = value % 100
  return mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

function unique(values: string[]) { return [...new Set(values.filter(Boolean))] }
function uniqueById<T extends { id: number }>(values: T[]) { return [...new Map(values.map((value) => [value.id, value])).values()] }
function reactText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value)
  if (Array.isArray(value)) return value.map(reactText).join(" ")
  if (value && typeof value === "object" && "props" in value) return reactText((value as React.ReactElement<{ children?: React.ReactNode }>).props.children)
  return ""
}
