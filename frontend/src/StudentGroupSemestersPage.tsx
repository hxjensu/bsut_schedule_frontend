import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowLeft } from "lucide-react"
import type { StudentGroupSemestersBootstrap } from "./types"
import { useAdminNavigationBusy } from "./adminNavigation"

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

export function StudentGroupSemestersPage({ bootstrap }: { bootstrap: StudentGroupSemestersBootstrap }) {
  const [busy, setBusy] = useAdminNavigationBusy()
  const [feedback, setFeedback] = useState(bootstrap.feedback.alert || "")
  const [editingId, setEditingId] = useState<number | null>(bootstrap.draftId)
  const firstField = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editingId !== null) firstField.current?.focus()
  }, [editingId])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.reportValidity()) return
    setBusy(true)
  }

  return <div className="group-semesters-page" aria-busy={busy}>
    {busy && <div className="calendar-progress" role="status"><span /><span className="visually-hidden">Сохраняем параметры семестра</span></div>}
    <header className="calendar-heading">
      <div className="calendar-title"><div><h1>Семестры учебной группы</h1><p>{bootstrap.groupName}</p></div></div>
      <a className="button button-secondary" href={bootstrap.urls.index}><ArrowLeft size={17} />К списку групп</a>
    </header>
    {bootstrap.feedback.notice && <p className="calendar-feedback" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="calendar-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}

    <section className="group-semester-panel" aria-labelledby="group-semester-title">
      <header className="period-section-heading"><h2 id="group-semester-title">Созданные семестры</h2></header>
      {bootstrap.state.failed ? <div className="calendar-state" role="alert"><div><strong>Семестры временно недоступны</strong><p>Данные не изменены. Повторите запрос позже.</p></div><a className="button button-secondary" href={window.location.href}>Повторить</a></div>
        : bootstrap.rows.length === 0 ? <div className="semester-empty"><div><strong>Семестры не созданы</strong><p>Для этой группы пока нет учебных периодов.</p></div></div>
          : <div className="group-semester-grid">{bootstrap.rows.map((row) => {
            const editing = editingId === row.id
            return <article className={`group-semester-card${editing ? " is-editing" : ""}`} key={row.id}>
              <header><h3>{row.semesterNumber ? `${row.semesterNumber} семестр` : "Семестр группы"}</h3></header>
              {editing && bootstrap.state.canEdit ? <form action={bootstrap.urls.updateTemplate.replace("__id__", String(row.id))} method="post" onSubmit={submit}>
                <input type="hidden" name="authenticity_token" value={csrfToken()} />
                <input type="hidden" name="_method" value="patch" />
                <input type="hidden" name="group_id" value={bootstrap.groupId} />
                <label className="calendar-field" htmlFor={`semester-students-${row.id}`}>Количество студентов<input ref={firstField} id={`semester-students-${row.id}`} name="student_group_semester[students_now]" type="number" min="0" step="1" required disabled={busy} defaultValue={bootstrap.draftId === row.id && bootstrap.draft.students_now !== undefined ? bootstrap.draft.students_now : row.students ?? ""} /></label>
                <label className="calendar-field" htmlFor={`semester-duration-${row.id}`}>Длительность семестра<input id={`semester-duration-${row.id}`} name="student_group_semester[duration]" type="number" min="1" step="1" required disabled={busy} defaultValue={bootstrap.draftId === row.id && bootstrap.draft.duration !== undefined ? bootstrap.draft.duration : row.duration ?? ""} /></label>
                {bootstrap.draftId === row.id && feedback && <p className="calendar-form-error" role="alert">{feedback}</p>}
                <footer className="group-semester-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить"}</button><button className="button button-tertiary" type="button" disabled={busy} onClick={() => { setEditingId(null); setFeedback("") }}>Отмена</button></footer>
              </form> : <>
                <div className="group-semester-facts"><div><small>Студентов</small><strong>{row.students ?? "—"}</strong></div><div><small>Длительность</small><strong>{row.duration ? `${row.duration} недель` : "—"}</strong></div></div>
                <footer className="group-semester-actions"><a className="button button-secondary" href={row.calendarUrl}>Календарь</a>{bootstrap.state.canEdit && <button className="button button-tertiary" type="button" onClick={() => { setFeedback(""); setEditingId(row.id) }}>Изменить</button>}</footer>
              </>}
            </article>
          })}</div>}
    </section>
  </div>
}
