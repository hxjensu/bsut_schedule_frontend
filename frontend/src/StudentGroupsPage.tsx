import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { ArrowUpRight, BookOpen, Check, ChevronDown, ChevronRight, GraduationCap, Plus, Search, Trash2, Users, X } from "lucide-react"
import type { StudentGroupsBootstrap } from "./types"
import { formatGroupLabel } from "./groupDisplay"
import { AdminPageHeading } from "./AdminPageHeading"
import { useAdminNavigationBusy } from "./adminNavigation"

function csrfToken() { return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "" }

export function StudentGroupsPage({ bootstrap }: { bootstrap: StudentGroupsBootstrap }) {
  const [query, setQuery] = useState(bootstrap.context.query)
  const [facultyId, setFacultyId] = useState(bootstrap.context.facultyId?.toString() || "")
  const [admissionDate, setAdmissionDate] = useState(bootstrap.context.admissionDate || "")
  const [editor, setEditor] = useState<Record<string, string | number | boolean> | null>(Object.keys(bootstrap.draft).length > 0 ? bootstrap.draft : null)
  const [selectedGroup, setSelectedGroup] = useState<StudentGroupsBootstrap["groups"][number] | null>(bootstrap.draftId ? bootstrap.groups.find((group) => group.id === bootstrap.draftId) || null : null)
  const [busy, setBusy] = useAdminNavigationBusy()
  const [specialityQuery, setSpecialityQuery] = useState("")
  const editorRef = useRef<HTMLElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const editorOpen = editor !== null
  const filteredGroups = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("ru")
    if (!needle) return bootstrap.groups
    return bootstrap.groups.filter((group) => [formatGroupLabel(group.name, group.course, group.fundingBasis), group.speciality, group.year].some((value) => value.toLocaleLowerCase("ru").includes(needle)))
  }, [bootstrap.groups, query])
  const specialities = useMemo(() => bootstrap.specialities.filter((item) => item.name.toLocaleLowerCase("ru").includes(specialityQuery.trim().toLocaleLowerCase("ru"))), [bootstrap.specialities, specialityQuery])
  const pageUrl = (page: number) => { const url = new URL(bootstrap.urls.index, window.location.href); url.searchParams.set("page", String(page)); if (query) url.searchParams.set("q", query); if (facultyId) url.searchParams.set("faculty_id", facultyId); else url.searchParams.delete("faculty_id"); if (admissionDate) url.searchParams.set("admission_date", admissionDate); else url.searchParams.delete("admission_date"); return `${url.pathname}${url.search}` }
  const closeEditor = () => { setEditor(null); setSelectedGroup(null); setSpecialityQuery("") }
  const submit = (event: FormEvent<HTMLFormElement>) => { if (!event.currentTarget.reportValidity()) return; setBusy(true) }
  const edit = (group: StudentGroupsBootstrap["groups"][number]) => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setSelectedGroup(group); setEditor({ speciality_id: group.specialityId || "", year_of_admission: bootstrap.years.find((year) => year.year.toString() === group.year)?.value || group.year, funding_basis: group.fundingBasis }); setSpecialityQuery("") }
  const add = () => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setSelectedGroup(null); setEditor({ speciality_id: "", year_of_admission: "", funding_basis: "free", students_now: 1, semester_duration: 18, auto_provision: true }); setSpecialityQuery("") }
  const updateEditor = (key: string, value: string | number | boolean) => setEditor((current) => current ? { ...current, [key]: value } : current)
  useEffect(() => {
    if (!editorOpen) return
    const panel = editorRef.current
    const previous = returnFocus.current
    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])') || []).filter((element) => element.offsetParent !== null)
    focusable()[0]?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setEditor(null); setSelectedGroup(null); setSpecialityQuery(""); return }
      if (event.key !== "Tab") return
      const items = focusable()
      if (!items.length) return
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus() }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus() }
    }
    panel?.addEventListener("keydown", onKeyDown)
    return () => { panel?.removeEventListener("keydown", onKeyDown); if (previous?.isConnected) previous.focus() }
  }, [editorOpen])

  return <div className="student-groups-page" aria-busy={busy}>
    {busy && <div className="system-progress" role="status" aria-live="polite"><span /><span className="visually-hidden">Сохраняем группу</span></div>}
    {bootstrap.feedback.notice && <p className="system-feedback" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="system-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}
    <AdminPageHeading className="system-page-heading" title="Учебные группы" actions={bootstrap.state.canEdit && <button type="button" className="button button-primary system-main-action" onClick={add}><span className="action-icon"><Plus size={18} /></span><span>Добавить группу</span></button>} />
    <form className="group-filter-form" action={bootstrap.urls.index} method="get" onSubmit={submit}>
      <label className="system-search"><Search size={17} /><span className="visually-hidden">Поиск группы</span><input type="search" name="q" minLength={0} maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти группу или специальность" /></label>
      <details className="group-filter-section" open={Boolean(facultyId)}><summary><span><GraduationCap size={17} />Факультеты</span><ChevronDown size={15} /></summary><div className="group-filter-cards"><label className={`group-filter-card${!facultyId ? " is-selected" : ""}`}><input type="radio" name="faculty_id" value="" checked={!facultyId} onChange={() => setFacultyId("")} /><span className="group-choice-check">{!facultyId && <Check size={13} />}</span><span>Все факультеты</span></label>{bootstrap.faculties.map((faculty) => <label className={`group-filter-card${facultyId === String(faculty.id) ? " is-selected" : ""}`} key={faculty.id}><input type="radio" name="faculty_id" value={faculty.id} checked={facultyId === String(faculty.id)} onChange={(event) => setFacultyId(event.target.value)} /><span className="group-choice-check">{facultyId === String(faculty.id) && <Check size={13} />}</span><span>{faculty.name}</span></label>)}</div></details>
      <details className="group-filter-section" open={Boolean(admissionDate)}><summary><span><BookOpen size={17} />Год поступления</span><ChevronDown size={15} /></summary><div className="group-filter-cards group-filter-cards--years"><label className={`group-filter-card${!admissionDate ? " is-selected" : ""}`}><input type="radio" name="admission_date" value="" checked={!admissionDate} onChange={() => setAdmissionDate("")} /><span className="group-choice-check">{!admissionDate && <Check size={13} />}</span><span>Все годы</span></label>{bootstrap.filterYears.map((year) => <label className={`group-filter-card${admissionDate === year.value ? " is-selected" : ""}`} key={year.year}><input type="radio" name="admission_date" value={year.value} checked={admissionDate === year.value} onChange={(event) => setAdmissionDate(event.target.value)} /><span className="group-choice-check">{admissionDate === year.value && <Check size={13} />}</span><span>{year.year}</span></label>)}</div></details>
      <div className="group-filter-actions"><button type="submit" className="button button-primary"><Search size={16} />Применить фильтры</button><a href={bootstrap.urls.index} onClick={() => { setQuery(""); setFacultyId(""); setAdmissionDate("") }}>Сбросить</a></div>
    </form>
    <section className="student-groups-results" aria-labelledby="student-groups-results-title"><header className="student-groups-results-header"><div><h2 id="student-groups-results-title">Группы</h2></div><span>{bootstrap.groups.length} записей на странице</span></header>
      {bootstrap.state.failed ? <div className="system-state"><BookOpen size={22} /><div><strong>Группы временно недоступны</strong><p>Справочники не изменены. Повторите запрос.</p><a className="button button-secondary" href={window.location.href}>Повторить</a></div></div> : filteredGroups.length === 0 ? <div className="system-state"><Search size={22} /><div><strong>{query ? "Совпадений нет" : "Групп пока нет"}</strong><p>{query ? "Измените запрос или очистите фильтры." : "Создайте первую учебную группу."}</p></div></div> : <div className="student-group-grid">{filteredGroups.map((group) => <article className="student-group-card" key={group.id}>
        <div className="student-group-card-main"><span className="student-group-icon"><Users size={20} /></span><div className="student-group-title"><h3>{formatGroupLabel(group.name, group.course, group.fundingBasis)}</h3><p>{group.speciality}</p></div><span className={`funding-mark${group.fundingBasis === "paid" ? " is-paid" : ""}`}>{group.fundingBasis === "paid" ? "Платная" : "Бесплатная"}</span></div>
        <div className="student-group-facts"><div><small>Год набора</small><strong>{group.year}</strong></div><div><small>Курс</small><strong>{group.course ? `${group.course} курс` : "—"}</strong></div><div><small>Студенты</small><strong>{group.students ?? "—"}</strong></div><div><small>Семестр</small><strong>{group.duration ? `${group.duration} недель` : "—"}</strong></div></div>
        <footer><a className="student-group-semesters" href={group.semesterUrl}>Семестры группы<ArrowUpRight size={15} /></a>{bootstrap.state.canEdit && <button type="button" className="reference-edit-button" onClick={() => edit(group)}><span>Изменить</span><ChevronRight size={15} /></button>}<DeleteGroupForm action={bootstrap.urls.itemTemplate.replace("__id__", String(group.id))} name={formatGroupLabel(group.name, group.course, group.fundingBasis)} filters={bootstrap.context} /></footer>
      </article>)}</div>}
      {!bootstrap.state.failed && (bootstrap.context.page > 1 || bootstrap.state.hasNext) && <nav className="excel-pagination" aria-label="Навигация по группам"><a className={bootstrap.context.page <= 1 ? "is-disabled" : ""} aria-disabled={bootstrap.context.page <= 1} href={bootstrap.context.page <= 1 ? undefined : pageUrl(bootstrap.context.page - 1)}>Назад</a><span>{bootstrap.context.page}</span><a className={!bootstrap.state.hasNext ? "is-disabled" : ""} aria-disabled={!bootstrap.state.hasNext} href={!bootstrap.state.hasNext ? undefined : pageUrl(bootstrap.context.page + 1)}>Дальше</a></nav>}
    </section>
    {editor && <div className="reference-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor() }}><section ref={editorRef} className="student-group-editor" role="dialog" aria-modal="true" aria-labelledby="student-group-editor-title"><header><div><h2 id="student-group-editor-title">{selectedGroup ? `Изменить ${formatGroupLabel(selectedGroup.name, selectedGroup.course, selectedGroup.fundingBasis)}` : "Добавить группу"}</h2></div><button className="icon-button" type="button" onClick={closeEditor} aria-label="Закрыть редактор"><X size={18} /></button></header>
      <form action={selectedGroup ? bootstrap.urls.itemTemplate.replace("__id__", String(selectedGroup.id)) : bootstrap.urls.index} method="post" onSubmit={submit}>
        <input type="hidden" name="authenticity_token" value={csrfToken()} />{bootstrap.context.facultyId && <input type="hidden" name="faculty_id" value={bootstrap.context.facultyId} />}{bootstrap.context.admissionDate && <input type="hidden" name="admission_date" value={bootstrap.context.admissionDate} />}{bootstrap.context.query && <input type="hidden" name="q" value={bootstrap.context.query} />}{selectedGroup && <input type="hidden" name="_method" value="patch" />}
        <GroupChoiceSection title="Специальность" name="student_group[speciality_id]" options={specialities.map((item) => ({ value: item.id, label: item.name }))} value={editor.speciality_id} onChange={(value) => updateEditor("speciality_id", value)} query={specialityQuery} onQueryChange={setSpecialityQuery} required />
        <GroupChoiceSection title="Год поступления" name="student_group[year_of_admission]" options={bootstrap.years.map((item) => ({ value: item.value, label: String(item.year) }))} value={editor.year_of_admission} onChange={(value) => updateEditor("year_of_admission", value)} required />
        <GroupChoiceSection title="Основа обучения" name="student_group[funding_basis]" options={[{ value: "free", label: "Бесплатная" }, { value: "paid", label: "Платная" }]} value={editor.funding_basis} onChange={(value) => updateEditor("funding_basis", value)} required />
        {!selectedGroup && <>
          <div className="student-group-number-fields"><label>Студентов сейчас<input type="number" name="students_now" min={0} value={String(editor.students_now ?? 1)} onChange={(event) => updateEditor("students_now", event.target.value)} /></label><label>Длительность семестра, недель<input type="number" name="semester_duration" min={1} value={String(editor.semester_duration ?? 18)} onChange={(event) => updateEditor("semester_duration", event.target.value)} /></label></div>
          <label className="student-group-auto-provision"><input type="checkbox" name="auto_provision" value="1" checked={Boolean(editor.auto_provision)} onChange={(event) => updateEditor("auto_provision", event.target.checked)} />Создать семестры автоматически</label>
        </>}
        <footer className="student-group-editor-actions"><button type="button" className="button button-tertiary" onClick={closeEditor}>Отмена</button><button type="submit" className="button button-primary"><Check size={17} />{selectedGroup ? "Сохранить изменения" : "Создать группу"}</button></footer>
      </form>
    </section></div>}
  </div>
}

function GroupChoiceSection({ title, name, options, value, onChange, query, onQueryChange, required = false }: { title: string; name: string; options: Array<{ value: string | number; label: string }>; value: unknown; onChange: (value: string) => void; query?: string; onQueryChange?: (value: string) => void; required?: boolean }) {
  const filtered = options.filter((option) => !query || option.label.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")))
  return <fieldset className="student-group-choice-section"><legend>{title}</legend>{onQueryChange && <label className="reference-choice-search"><Search size={15} /><span className="visually-hidden">Поиск: {title}</span><input type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder={`Найти: ${title.toLocaleLowerCase("ru")}`} /></label>}<div className="student-group-choice-grid">{filtered.map((option) => <label className={`student-group-choice${String(value ?? "") === String(option.value) ? " is-selected" : ""}`} key={option.value}><input type="radio" name={name} value={option.value} checked={String(value ?? "") === String(option.value)} required={required} onChange={(event) => onChange(event.target.value)} /><span>{String(value ?? "") === String(option.value) && <Check size={13} />}</span><strong>{option.label}</strong></label>)}</div>{filtered.length === 0 && <p className="group-choice-empty">{options.length ? "Совпадений нет." : "Варианты не загружены."}</p>}</fieldset>
}

function DeleteGroupForm({ action, name, filters }: { action: string; name: string; filters: StudentGroupsBootstrap["context"] }) {
  const [busy, setBusy] = useAdminNavigationBusy()
  return <form action={action} method="post" onSubmit={(event) => { if (!window.confirm(`Удалить группу «${name}»?`)) event.preventDefault(); else setBusy(true) }}><input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="_method" value="delete" />{filters.facultyId && <input type="hidden" name="faculty_id" value={filters.facultyId} />}{filters.admissionDate && <input type="hidden" name="admission_date" value={filters.admissionDate} />}{filters.query && <input type="hidden" name="q" value={filters.query} />}<button className="icon-button student-group-delete" type="submit" disabled={busy} aria-label={`Удалить группу ${name}`}><Trash2 size={16} /></button></form>
}
