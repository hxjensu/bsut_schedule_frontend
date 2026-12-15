import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from "react"
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock3, GripVertical,
  Plus, RotateCw, Save, Trash2, X
} from "lucide-react"
import type { HolidaysBootstrap } from "./types"
import { CalendarTabs } from "./CalendarTabs"
import { AdminPageHeading } from "./AdminPageHeading"
import { useAdminNavigationBusy } from "./adminNavigation"

type Holiday = HolidaysBootstrap["holidays"][number]
type Draft = { holiday_date: string; makeup_date: string; name: string }
const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]

function emptyDraft(date = ""): Draft {
  return { holiday_date: date, makeup_date: "", name: "" }
}

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

function monthPath(path: string, month: string) {
  const url = new URL(path, window.location.origin)
  url.searchParams.set("month", month)
  return `${url.pathname}${url.search}`
}

function shiftMonth(value: string, amount: number) {
  const [year, month] = value.split("-").map(Number)
  const date = new Date(year, month - 1 + amount, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

function monthDays(value: string) {
  const [year, month] = value.split("-").map(Number)
  const first = new Date(year, month - 1, 1)
  const offset = (first.getDay() + 6) % 7
  const count = new Date(year, month, 0).getDate()
  const length = Math.ceil((offset + count) / 7) * 7
  return Array.from({ length }, (_, index) => {
    const date = new Date(year, month - 1, index - offset + 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
  })
}

function displayDate(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(new Date(year, month - 1, day))
}

export function HolidaysPage({ bootstrap }: { bootstrap: HolidaysBootstrap }) {
  const initialRecord = bootstrap.holidays.find((holiday) => String(holiday.id) === String(bootstrap.draftId))
  const [draft, setDraft] = useState<Draft>(() => bootstrap.formError ? {
    holiday_date: bootstrap.draft.holiday_date || initialRecord?.holiday_date || "",
    makeup_date: bootstrap.draft.makeup_date || initialRecord?.makeup_date || "",
    name: bootstrap.draft.name || initialRecord?.name || ""
  } : emptyDraft())
  const [editingId, setEditingId] = useState<string | null>(() => initialRecord ? String(initialRecord.id) : null)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useAdminNavigationBusy()
  const [feedback, setFeedback] = useState(bootstrap.formError || bootstrap.feedback.alert || "")
  const [pageFeedback, setPageFeedback] = useState("")
  const [errorField, setErrorField] = useState(bootstrap.errorField || "")
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [focusedDate, setFocusedDate] = useState(bootstrap.month === bootstrap.today.slice(0, 7) ? bootstrap.today : `${bootstrap.month}-01`)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const dateInputRef = useRef<HTMLInputElement>(null)
  const holidaysByDate = useMemo(() => new Map(bootstrap.holidays.map((holiday) => [holiday.holiday_date, holiday])), [bootstrap.holidays])
  const dates = useMemo(() => monthDays(bootstrap.month), [bootstrap.month])

  const closeEditor = () => {
    dialogRef.current?.close()
    setFeedback("")
    setErrorField("")
  }

  const openNew = (date = "") => {
    setEditingId(null)
    setDraft(emptyDraft(date))
    setFeedback("")
    setPageFeedback("")
    setErrorField("")
    if (!dialogRef.current?.open) dialogRef.current?.showModal()
    window.requestAnimationFrame(() => dateInputRef.current?.focus())
  }

  const openEdit = (holiday: Holiday) => {
    setEditingId(String(holiday.id))
    setDraft({ holiday_date: holiday.holiday_date, makeup_date: holiday.makeup_date || "", name: holiday.name })
    setFeedback("")
    setPageFeedback("")
    setErrorField("")
    if (!dialogRef.current?.open) dialogRef.current?.showModal()
    window.requestAnimationFrame(() => dateInputRef.current?.focus())
  }

  useEffect(() => {
    if (!bootstrap.formError) return
    dialogRef.current?.showModal()
  }, [bootstrap.formError])

  const submitDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving || !event.currentTarget.reportValidity()) return
    setSaving(true)
    setFeedback("")
    const url = editingId
      ? bootstrap.urls.itemTemplate.replace("__id__", encodeURIComponent(editingId))
      : bootstrap.urls.create
    try {
      const response = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": csrfToken() },
        body: JSON.stringify({ holiday: draft })
      })
      const result = await response.json().catch(() => ({})) as { message?: string; field?: string }
      if (!response.ok) {
        setFeedback(result.message || "Не удалось сохранить нерабочий день. Проверьте данные и повторите попытку.")
        setErrorField(result.field || "")
        if (result.field === "holiday_date") dateInputRef.current?.focus()
        setSaving(false)
        return
      }
      window.location.reload()
    } catch {
      setFeedback("Не удалось связаться с сервером. Данные не сохранены.")
      setSaving(false)
    }
  }

  const removeHoliday = async () => {
    if (!editingId || saving || !window.confirm("Удалить этот нерабочий день и его отработку?")) return
    setSaving(true)
    setFeedback("")
    try {
      const response = await fetch(bootstrap.urls.itemTemplate.replace("__id__", encodeURIComponent(editingId)), {
        method: "DELETE",
        credentials: "same-origin",
        headers: { Accept: "application/json", "X-CSRF-Token": csrfToken() }
      })
      const result = await response.json().catch(() => ({})) as { message?: string }
      if (!response.ok) {
        setFeedback(result.message || "Не удалось удалить нерабочий день.")
        setSaving(false)
        return
      }
      window.location.reload()
    } catch {
      setFeedback("Не удалось связаться с сервером. День не удалён.")
      setSaving(false)
    }
  }

  const dropMakeup = async (event: DragEvent<HTMLDivElement>, targetDate: string) => {
    event.preventDefault()
    const holidayId = event.dataTransfer.getData("text/plain") || draggedId
    const holiday = bootstrap.holidays.find((item) => String(item.id) === holidayId)
    setDraggedId(null)
    if (!holiday || holiday.holiday_date === targetDate || saving) return
    setSaving(true)
    setFeedback("")
    try {
      const response = await fetch(bootstrap.urls.itemTemplate.replace("__id__", encodeURIComponent(String(holiday.id))), {
        method: "PATCH",
        credentials: "same-origin",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": csrfToken() },
        body: JSON.stringify({ holiday: { holiday_date: holiday.holiday_date, makeup_date: targetDate, name: holiday.name } })
      })
      const result = await response.json().catch(() => ({})) as { message?: string }
      if (!response.ok) {
        setPageFeedback(result.message || "Не удалось назначить дату отработки.")
        setSaving(false)
        return
      }
      window.location.reload()
    } catch {
      setPageFeedback("Не удалось связаться с сервером. Дата отработки не изменена.")
      setSaving(false)
    }
  }

  const onDateKeyDown = (event: KeyboardEvent<HTMLButtonElement>, date: string) => {
    const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[event.key]
    if (!delta) return
    event.preventDefault()
    const [year, month, day] = date.split("-").map(Number)
    const next = new Date(year, month - 1, day + delta)
    const nextDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`
    setFocusedDate(nextDate)
    window.requestAnimationFrame(() => document.getElementById(`holiday-date-${nextDate}`)?.focus())
  }

  return <div className="holidays-page" aria-busy={busy || saving}>
    {(busy || saving) && <div className="calendar-progress" role="status"><span /><span className="visually-hidden">{saving ? "Сохраняем изменения" : "Загружаем календарь"}</span></div>}
    <AdminPageHeading className="system-page-heading calendar-page-heading" title="Нерабочие дни" description="Календарь праздников и отработок" actions={<button className="button button-primary calendar-add" type="button" onClick={() => openNew()} disabled={!bootstrap.permissions.canEdit || saving}><Plus size={18} />Добавить день</button>} />
    <CalendarTabs tabs={bootstrap.calendarTabs} />

    {bootstrap.feedback.notice && <p className="calendar-feedback" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="calendar-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}
    {pageFeedback && <p className="calendar-feedback is-error" role="alert">{pageFeedback}</p>}

    <section className="calendar-workspace" aria-labelledby="calendar-month-title">
      <header className="calendar-toolbar">
        <div><h2 id="calendar-month-title">{bootstrap.monthLabel}</h2><p>{bootstrap.holidays.length} нерабочих дней в календаре</p></div>
        <nav className="calendar-month-nav" aria-label="Навигация по месяцам">
          <a className="icon-button" href={monthPath(bootstrap.urls.index, shiftMonth(bootstrap.month, -1))} onClick={() => setBusy(true)} aria-label="Предыдущий месяц"><ChevronLeft size={19} /></a>
          <a className="button button-tertiary calendar-today" href={monthPath(bootstrap.urls.index, bootstrap.today.slice(0, 7))} onClick={() => setBusy(true)}>Сегодня</a>
          <a className="icon-button" href={monthPath(bootstrap.urls.index, shiftMonth(bootstrap.month, 1))} onClick={() => setBusy(true)} aria-label="Следующий месяц"><ChevronRight size={19} /></a>
        </nav>
      </header>

      {bootstrap.failed ? <div className="calendar-state" role="alert"><RotateCw size={23} /><div><strong>Календарь временно недоступен</strong><p>Нерабочие дни не удалось загрузить. Выбранный месяц сохранён.</p></div><a className="button button-secondary" href={window.location.href}>Повторить</a></div> : <>
        <div className="holiday-grid-scroll" role="region" aria-label={`Календарь на ${bootstrap.monthLabel}`} tabIndex={0}>
          <div className="holiday-grid" role="grid" aria-labelledby="calendar-month-title">
            {weekdays.map((weekday) => <div key={weekday} className="holiday-weekday" role="columnheader">{weekday}</div>)}
            {dates.map((date) => {
              const holiday = holidaysByDate.get(date)
              const outsideMonth = date.slice(0, 7) !== bootstrap.month
              return <div
                key={date}
                className={`holiday-day${outsideMonth ? " is-outside" : ""}${date === bootstrap.today ? " is-today" : ""}${holiday ? " has-holiday" : ""}${draggedId ? " is-drop-target" : ""}`}
                role="gridcell"
                aria-selected={date === focusedDate}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => void dropMakeup(event, date)}
              >
                <button
                  className="holiday-day-number"
                  type="button"
                  id={`holiday-date-${date}`}
                  tabIndex={date === focusedDate ? 0 : -1}
                  aria-label={`${displayDate(date)}${holiday ? `, нерабочий день: ${holiday.name}` : ", добавить нерабочий день"}`}
                  onFocus={() => setFocusedDate(date)}
                  onKeyDown={(event) => onDateKeyDown(event, date)}
                  onClick={() => openNew(date)}
                  disabled={!bootstrap.permissions.canEdit || saving}
                >{Number(date.slice(-2))}</button>
                {holiday && <button
                  className="holiday-entry"
                  type="button"
                  draggable={bootstrap.permissions.canEdit && !saving}
                  onClick={() => openEdit(holiday)}
                  onDragStart={(event) => { setDraggedId(String(holiday.id)); event.dataTransfer.setData("text/plain", String(holiday.id)); event.dataTransfer.effectAllowed = "move" }}
                  onDragEnd={() => setDraggedId(null)}
                  aria-label={`${holiday.name}, ${holiday.makeup_date ? `отработка ${displayDate(holiday.makeup_date)}` : "без отработки"}. Изменить`}
                >
                  <span className="holiday-entry-icon" aria-hidden="true"><GripVertical size={13} /></span>
                  <strong>{holiday.name}</strong>
                  {holiday.makeup_date ? <small><Clock3 size={12} />Отработка · {displayDate(holiday.makeup_date)}</small> : <small>Без отработки</small>}
                </button>}
              </div>
            })}
          </div>
        </div>
        <footer className="calendar-help"><GripVertical size={16} /><p>Перетащите праздник на день занятий, чтобы назначить дату отработки. Ту же дату можно изменить в редакторе.</p></footer>
      </>}
    </section>

    <dialog className="calendar-dialog" ref={dialogRef} aria-labelledby="holiday-editor-title" onClose={() => { setSaving(false); setFeedback("") }}>
      <header className="calendar-dialog-header"><div><span className="calendar-dialog-icon"><CalendarDays size={18} /></span><div><h2 id="holiday-editor-title">{editingId ? "Изменить нерабочий день" : "Новый нерабочий день"}</h2><p>{draft.holiday_date ? displayDate(draft.holiday_date) : "Укажите дату и название"}</p></div></div><button className="icon-button" type="button" aria-label="Закрыть редактор" onClick={closeEditor}><X size={18} /></button></header>
      <form className="calendar-form" onSubmit={(event) => void submitDraft(event)} aria-labelledby="holiday-editor-title" aria-busy={saving}>
        <label className="calendar-field" htmlFor="holiday-date-field">Дата<input ref={dateInputRef} id="holiday-date-field" name="holiday[holiday_date]" type="date" value={draft.holiday_date} onChange={(event) => setDraft((current) => ({ ...current, holiday_date: event.target.value }))} aria-invalid={errorField === "holiday_date" || undefined} required disabled={saving} /></label>
        <label className="calendar-field" htmlFor="holiday-name-field">Название<input id="holiday-name-field" name="holiday[name]" type="text" value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} autoComplete="off" required disabled={saving} /></label>
        <label className="calendar-field" htmlFor="holiday-makeup-field">Дата отработки <span>Необязательно</span><input id="holiday-makeup-field" name="holiday[makeup_date]" type="date" value={draft.makeup_date} onChange={(event) => setDraft((current) => ({ ...current, makeup_date: event.target.value }))} disabled={saving} /><small>Оставьте пустым, если занятия переносить не нужно.</small></label>
        {feedback && <p className="calendar-form-error" role="alert">{feedback}</p>}
        <footer className="calendar-form-actions">
          {editingId && <button className="button button-danger-quiet" type="button" onClick={() => void removeHoliday()} disabled={saving}><Trash2 size={16} />Удалить</button>}
          <button className="button button-tertiary" type="button" onClick={closeEditor} disabled={saving}>Отмена</button>
          <button className="button button-primary" type="submit" disabled={saving}><Save size={17} />{saving ? "Сохраняем…" : "Сохранить"}</button>
        </footer>
      </form>
    </dialog>
  </div>
}
