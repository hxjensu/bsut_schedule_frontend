import { useEffect, useRef, useState, type FormEvent } from "react"
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Save, X } from "lucide-react"
import type { SemestersBootstrap } from "./types"
import { CalendarTabs } from "./CalendarTabs"
import { AdminPageHeading } from "./AdminPageHeading"
import { useAdminNavigationBusy } from "./adminNavigation"

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

function pagePath(path: string, page: number) {
  const url = new URL(path, window.location.origin)
  if (page > 1) url.searchParams.set("page", String(page))
  else url.searchParams.delete("page")
  return `${url.pathname}${url.search}`
}

export function SemestersPage({ bootstrap }: { bootstrap: SemestersBootstrap }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const startYearRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useAdminNavigationBusy()
  const [feedback, setFeedback] = useState(bootstrap.feedback.alert || "")

  useEffect(() => {
    if (!bootstrap.feedback.alert) return
    if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal()
  }, [bootstrap.feedback.alert])

  useEffect(() => {
    const onComplete = (event: Event) => {
      const feedback = (event as CustomEvent<{ feedback?: { notice?: string | null; alert?: string | null } }>).detail?.feedback
      if (feedback?.notice) dialogRef.current?.close()
      if (feedback?.alert) setFeedback(feedback.alert)
    }
    window.addEventListener("admin:navigation-complete", onComplete)
    return () => window.removeEventListener("admin:navigation-complete", onComplete)
  }, [])

  const submit = (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.reportValidity()) return
    setBusy(true)
  }
  const openCreate = () => {
    setFeedback("")
    if (!dialogRef.current?.open) dialogRef.current?.showModal()
    window.requestAnimationFrame(() => startYearRef.current?.focus())
  }

  return <div className="semesters-react-page" aria-busy={busy}>
    {busy && <div className="calendar-progress" role="status"><span /><span className="visually-hidden">Загружаем семестры</span></div>}
    <AdminPageHeading className="system-page-heading calendar-page-heading" title="Семестры" description="Учебные периоды, доступные в расписании" actions={<button className="button button-primary calendar-add" type="button" onClick={openCreate}><Plus size={18} />Создать семестр</button>} />
    <CalendarTabs tabs={bootstrap.calendarTabs} />
    {bootstrap.feedback.notice && <p className="calendar-feedback" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="calendar-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}

    <section className="semester-table-panel" aria-labelledby="semester-list-title">
      <header className="period-section-heading"><div><h2 id="semester-list-title">Доступные семестры</h2><p>Текущий выбор сохраняется для рабочего контекста.</p></div><span className="period-selected-count">{bootstrap.semesters.length} на странице</span></header>
      {bootstrap.state.failed ? <div className="calendar-state" role="alert"><CalendarDays size={23} /><div><strong>Список семестров временно недоступен</strong><p>Данные не изменены. Повторите запрос позже.</p></div><a className="button button-secondary" href={window.location.href}>Повторить</a></div>
        : bootstrap.semesters.length === 0 ? <div className="semester-empty"><CalendarDays size={25} /><div><strong>Семестры ещё не созданы</strong><p>Создайте учебный год, чтобы привязать к нему расписание.</p></div><button className="button button-secondary" type="button" onClick={openCreate}><Plus size={16} />Создать семестр</button></div>
          : <><div className="semester-table-scroll" role="region" aria-label="Список доступных семестров" tabIndex={0}><table className="semester-table"><caption className="visually-hidden">Доступные семестры и их состояние</caption><thead><tr><th scope="col">Учебный год</th><th scope="col">Семестр</th><th scope="col">Использование</th></tr></thead><tbody>
            {bootstrap.semesters.map((semester) => <tr key={semester.id} className={semester.current ? "is-current" : undefined}><th scope="row">{semester.startYear}/{semester.endYear}</th><td><span className="semester-number">{semester.number}</span> семестр</td><td>{semester.current ? <span className="semester-current">Выбран сейчас</span> : <span className="semester-available">Доступен для выбора</span>}</td></tr>)}
          </tbody></table></div>
          {(bootstrap.state.hasPrevious || bootstrap.state.hasNext) && <nav className="semester-pagination" aria-label="Страницы семестров"><a href={bootstrap.state.hasPrevious ? pagePath(bootstrap.urls.index, bootstrap.pageNumber - 1) : undefined} aria-disabled={!bootstrap.state.hasPrevious} tabIndex={bootstrap.state.hasPrevious ? undefined : -1}><ChevronLeft size={17} />Назад</a><span>Страница {bootstrap.pageNumber}</span><a href={bootstrap.state.hasNext ? pagePath(bootstrap.urls.index, bootstrap.pageNumber + 1) : undefined} aria-disabled={!bootstrap.state.hasNext} tabIndex={bootstrap.state.hasNext ? undefined : -1}>Дальше<ChevronRight size={17} /></a></nav>}
          </>}
    </section>

    <dialog className="calendar-dialog semester-dialog" ref={dialogRef} aria-labelledby="semester-dialog-title" onClose={() => { setBusy(false); setFeedback("") }}>
      <header className="calendar-dialog-header"><div><span className="calendar-dialog-icon"><CalendarDays size={18} /></span><div><h2 id="semester-dialog-title">Создать семестр</h2><p>Добавьте учебный период и выберите его номер</p></div></div><button className="icon-button" type="button" aria-label="Закрыть редактор" onClick={() => dialogRef.current?.close()}><X size={18} /></button></header>
      <form className="calendar-form semester-form" action={bootstrap.urls.create} method="post" onSubmit={submit} aria-busy={busy}>
        <input type="hidden" name="authenticity_token" value={csrfToken()} />
        <label className="calendar-field" htmlFor="semester-start-year">Начало учебного года<input ref={startYearRef} id="semester-start-year" name="semester[start_year]" type="number" inputMode="numeric" min={2000} max={2200} defaultValue={bootstrap.draft.startYear} required readOnly={busy} /></label>
        <label className="calendar-field" htmlFor="semester-end-year">Конец учебного года<input id="semester-end-year" name="semester[end_year]" type="number" inputMode="numeric" min={2001} max={2201} defaultValue={bootstrap.draft.endYear} required readOnly={busy} /></label>
        <fieldset className="semester-number-choices"><legend>Номер семестра</legend><div>
          {[1, 2].map((number) => <label className={bootstrap.draft.number === number ? "is-selected" : undefined} key={number}><input type="radio" name="semester[number]" value={number} defaultChecked={bootstrap.draft.number === number} required /><span className="semester-choice-icon">{number}</span><span><strong>{number} семестр</strong><small>{number === 1 ? "Осенний" : "Весенний"}</small></span></label>)}
        </div></fieldset>
        {feedback && <p className="calendar-form-error" role="alert">{feedback}</p>}
        <footer className="calendar-form-actions"><button className="button button-tertiary" type="button" onClick={() => dialogRef.current?.close()} disabled={busy}>Отмена</button><button className="button button-primary" type="submit" disabled={busy}><Save size={17} />{busy ? "Создаём…" : "Создать и выбрать"}</button></footer>
      </form>
    </dialog>
  </div>
}
