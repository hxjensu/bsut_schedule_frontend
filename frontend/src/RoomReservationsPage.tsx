import { useEffect, useRef, useState, type FormEvent } from "react"
import { CalendarDays, Pencil, Plus, Save, Search, Trash2, X } from "lucide-react"
import { CalendarTabs } from "./CalendarTabs"
import type { RoomReservationsBootstrap } from "./types"

const positionKey = "admin.room-reservations-position.v1"
const weekdays = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"]

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || ""
}

function dateLabel(value: string) {
  const date = new Date(`${value}T12:00:00`)
  return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date)
}

function shortDateLabel(value: string) {
  const date = new Date(`${value}T12:00:00`)
  return `${weekdays[date.getDay()]}, ${new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit" }).format(date)}`
}

function timeLabel(value: string) {
  return value.match(/(?:^|\s)(\d{2}:\d{2})/)?.[1] || value.slice(0, 5)
}

function itemUrl(template: string, id: string | number) {
  return template.replace("__id__", encodeURIComponent(String(id)))
}

function rememberReservationPosition() {
  try {
    sessionStorage.setItem(positionKey, JSON.stringify({ pathname: window.location.pathname, y: window.scrollY, left: window.scrollX, savedAt: Date.now() }))
  } catch { /* The save continues when storage is unavailable. */ }
}

export function RoomReservationsPage({ bootstrap }: { bootstrap: RoomReservationsBootstrap }) {
  const { context, state } = bootstrap
  const createDialog = useRef<HTMLDialogElement>(null)
  const editDialog = useRef<HTMLDialogElement>(null)
  const [activeSlot, setActiveSlot] = useState<{ date: string; slotId: number } | null>(null)
  const [editingId, setEditingId] = useState<string | number | null>(context.editReservationId || state.draftId)
  const [submitting, setSubmitting] = useState(false)
  const [retainedTeacher, setRetainedTeacher] = useState<{ id: number; name: string; editorId: string | null } | null>(null)
  const selectedRoom = bootstrap.rooms.find((room) => String(room.id) === String(context.roomId))

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(positionKey)
      if (!raw) return
      sessionStorage.removeItem(positionKey)
      const value: unknown = JSON.parse(raw)
      if (!value || typeof value !== "object") return
      const saved = value as { pathname?: unknown; y?: unknown; left?: unknown; savedAt?: unknown }
      if (saved.pathname !== window.location.pathname || typeof saved.y !== "number" || typeof saved.left !== "number" || typeof saved.savedAt !== "number" || Date.now() - saved.savedAt > 30_000) return
      requestAnimationFrame(() => window.scrollTo({ left: saved.left as number, top: saved.y as number, behavior: "instant" as ScrollBehavior }))
    } catch {
      try { sessionStorage.removeItem(positionKey) } catch { /* Storage can be unavailable. */ }
    }
  }, [])

  useEffect(() => {
    if (!state.draftId && !context.editReservationId && (state.hasDraft || (context.teacherQuery && context.teacherQuery.length >= 3)) && !createDialog.current?.open) createDialog.current?.showModal()
  }, [state.hasDraft, state.draftId, context.teacherQuery, context.editReservationId])

  useEffect(() => {
    if (!editingId) return
    if (editDialog.current && !editDialog.current.open) editDialog.current.showModal()
  }, [editingId])

  useEffect(() => {
    const complete = (event: Event) => {
      setSubmitting(false)
      const feedback = (event as CustomEvent<{ feedback?: { notice?: string | null } }>).detail?.feedback
      if (feedback?.notice) { createDialog.current?.close(); editDialog.current?.close(); setEditingId(null) }
    }
    window.addEventListener("admin:navigation-complete", complete)
    return () => window.removeEventListener("admin:navigation-complete", complete)
  }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    if (event.currentTarget.method.toLowerCase() !== "get") { rememberReservationPosition(); setSubmitting(true) }
  }

  function preserveEditor(event: FormEvent<HTMLFormElement>) {
    const searchForm = event.currentTarget
    const editor = searchForm.closest("dialog")?.querySelector<HTMLFormElement>("form[data-reservation-editor]")
    searchForm.querySelectorAll("[data-draft-copy]").forEach((field) => field.remove())
    if (!editor) return
    const selected = editor.querySelector<HTMLInputElement>('input[name="room_reservation[teacher_id]"]:checked')
    const label = selected?.closest("label")?.textContent?.trim()
    if (selected && label && Number.isSafeInteger(Number(selected.value))) setRetainedTeacher({ id: Number(selected.value), name: label, editorId: editingId == null ? null : String(editingId) })
    const data = new FormData(editor)
    for (const name of ["room_id", "teacher_id", "reserved_date", "time_slot_id", "purpose"]) {
      const value = data.get(`room_reservation[${name}]`)
      if (typeof value !== "string") continue
      const input = document.createElement("input")
      input.type = "hidden"
      input.name = `reservation_draft[${name}]`
      input.value = value
      input.dataset.draftCopy = "true"
      searchForm.append(input)
    }
  }

  function occupancyUrl(mode: "date" | "week") {
    const url = new URL(bootstrap.urls.index, window.location.origin)
    if (context.roomId) url.searchParams.set("room_id", String(context.roomId))
    if (context.roomQuery) url.searchParams.set("room_query", context.roomQuery)
    url.searchParams.set("occupancy_date", context.occupancyDate)
    url.searchParams.set("occupancy_mode", mode)
    return `${url.pathname}${url.search}`
  }

  function roomUrl(roomId: number) {
    const url = new URL(occupancyUrl(context.occupancyMode), window.location.origin)
    url.searchParams.set("room_id", String(roomId))
    if (context.roomQuery) url.searchParams.set("room_query", context.roomQuery)
    return `${url.pathname}${url.search}`
  }

  function openCreate(date: string, slotId: number) {
    setActiveSlot({ date, slotId })
    createDialog.current?.showModal()
  }

  const dialogTeachers = [...(retainedTeacher?.editorId === null ? [retainedTeacher] : []), ...bootstrap.teachers].filter((item, index, all) => all.findIndex((other) => String(other.id) === String(item.id)) === index)
  const occupancyByDate = new Map(bootstrap.occupancy.map((day) => [day.date, day]))
  const weekDates = context.occupancyMode === "week" ? bootstrap.occupancy.map((day) => day.date) : [context.occupancyDate]

  return <div className="admin-page resources-page calendar-page reservations-page room-reservations-react">
    <header className="admin-page__header"><CalendarTabs tabs={bootstrap.calendarTabs} /></header>
    {bootstrap.feedback.notice && <p className="schedule-flash" role="status" tabIndex={-1}>{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="schedule-flash" role="alert" tabIndex={-1}>{bootstrap.feedback.alert}</p>}

    {(state.reservationsFailed || state.roomsFailed || state.timeSlotsFailed) ? <section className="admin-page__state" role="alert">
      <strong>Данные бронирований временно недоступны.</strong>
      <p>Выбранные фильтры сохранены. Проверьте соединение и повторите загрузку.</p>
      <a className="button button-secondary" href={window.location.href}><Search size={16} aria-hidden="true" />Повторить</a>
    </section> : <>
      <section className="reservation-focus" aria-labelledby="reservation-focus-heading">
        <div className="reservation-focus__identity"><span className="admin-page-heading__mark" aria-hidden="true"><CalendarDays size={24} strokeWidth={1.8} /></span><div><h1 id="reservation-focus-heading">{selectedRoom?.label || (state.hasRoom ? `Аудитория № ${context.roomId}` : "Бронирования аудиторий")}</h1><p>{state.hasRoom ? "Занятость выбранной аудитории" : "Найдите аудиторию, чтобы проверить занятость."}</p></div></div>
        {state.hasRoom && <form className="reservation-focus__date" action={bootstrap.urls.index} method="get">
          <input type="hidden" name="room_id" value={context.roomId || ""} />
          {context.roomQuery && <input type="hidden" name="room_query" value={context.roomQuery} />}
          <input type="hidden" name="occupancy_mode" value={context.occupancyMode} />
          <label>Дата<input type="date" name="occupancy_date" defaultValue={context.occupancyDate} required /></label>
          <button className="button button-primary" type="submit" disabled={submitting}><CalendarDays size={16} aria-hidden="true" />{submitting ? "Загружаем…" : "Показать"}</button>
        </form>}
      </section>

      <details className="resource-editor-card reservation-search" open={!context.roomId || context.roomQuery.length > 0}>
        <summary><Search size={16} aria-hidden="true" /><span>Поиск аудитории</span></summary>
        <form className="resource-form reservation-search__form" action={bootstrap.urls.index} method="get">
          <input type="hidden" name="occupancy_date" value={context.occupancyDate} />
          <input type="hidden" name="occupancy_mode" value={context.occupancyMode} />
          <label>Номер или название<input type="search" name="room_query" minLength={3} maxLength={120} defaultValue={context.roomQuery} placeholder="Например, 204 или лаборатория" /></label>
          <button className="button button-secondary" type="submit"><Search size={16} aria-hidden="true" />Найти</button>
        </form>
        {state.roomSearchFailed && <p className="reservation-search__error" role="alert">Не удалось выполнить поиск аудитории.</p>}
        {context.roomQuery.length >= 3 && !state.roomSearchFailed && <div className="reservation-room-results" aria-label="Результаты поиска аудиторий">
          {bootstrap.roomSearch.map((room) => <a key={room.id} href={roomUrl(room.id)}>{room.label}<Search size={15} aria-hidden="true" /></a>)}
          {bootstrap.roomSearch.length === 0 && <p>Аудитории не найдены.</p>}
        </div>}
      </details>

      {state.hasRoom && <section className="reservation-occupancy" aria-labelledby="reservation-occupancy-heading">
        <header><div><h2 id="reservation-occupancy-heading">{context.occupancyMode === "week" ? `Неделя с ${dateLabel(bootstrap.occupancy[0]?.date || context.occupancyDate)}` : dateLabel(context.occupancyDate)}</h2></div>
          <nav className="reservation-occupancy__modes" aria-label="Вид занятости">
            {([ ["week", "Неделя"], ["date", "Дата"] ] as const).map(([mode, label]) => <a href={occupancyUrl(mode)} key={mode} aria-current={context.occupancyMode === mode ? "page" : undefined}>{label}</a>)}
          </nav>
        </header>
        {state.occupancyFailed ? <div className="admin-page__state" role="alert">Не удалось загрузить занятость на выбранную дату. <a href={occupancyUrl(context.occupancyMode)}>Повторить</a></div> : bootstrap.timeSlots.length === 0 ? <p className="admin-page__state">Временные слоты не настроены.</p> : <div className="reservation-grid-wrap" role="region" aria-label="Занятость аудитории. Таблицу можно прокручивать горизонтально." tabIndex={0}>
          <table className={`builder-table reservation-grid${weekDates.length > 1 ? " is-week" : ""}`}>
            <caption className="sr-only">Занятость аудитории на выбранные даты</caption>
            <thead><tr><th scope="col">Время</th>{weekDates.map((date) => <th scope="col" key={date}>{shortDateLabel(date)}</th>)}</tr></thead>
            <tbody>{bootstrap.timeSlots.map((slot) => <tr key={slot.id}><th scope="row">{slot.callNumber}<small>{timeLabel(slot.startTime)}–{timeLabel(slot.endTime)}</small></th>
              {weekDates.map((date) => {
                const day = occupancyByDate.get(date)
                const slotEvents = day?.events.filter((event) => Number(event.timeSlotId) === Number(slot.id) || (event.slotStartTime && timeLabel(event.slotStartTime) === timeLabel(slot.startTime) && event.slotEndTime && timeLabel(event.slotEndTime) === timeLabel(slot.endTime))) || []
                const hasActiveEvent = slotEvents.some((event) => event.state !== "cancelled")
                return <td key={`${date}-${slot.id}`}>
                  {!day || day.failed ? <span className="reservation-grid__error">Не удалось загрузить</span> : <>
                    {slotEvents.map((event) => <article className={`reservation-grid__event${event.state === "cancelled" ? " is-cancelled" : ""}`} key={event.id}>
                      <strong>{event.subject}</strong>{event.detail && <span>{event.detail}</span>}{event.teachers.length > 0 && <small>{event.teachers.join(", ")}</small>}
                      {event.state === "cancelled" ? <small>Отменено</small> : ["moved_in", "holiday_makeup"].includes(event.state) && <small>Перенесено</small>}
                      {event.state === "reserved" && <div className="reservation-grid__actions"><button type="button" className="button button-tertiary" aria-label={`Изменить бронирование: ${event.subject}`} title="Изменить бронирование" onClick={() => setEditingId(event.id)}><Pencil size={15} aria-hidden="true" /></button><DeleteReservation bootstrap={bootstrap} event={event} onSubmit={submit} compact /></div>}
                    </article>)}
                    {!hasActiveEvent && <button className="reservation-grid__free" type="button" onClick={() => openCreate(date, slot.id)} aria-label={`Забронировать ${dateLabel(date)}, ${timeLabel(slot.startTime)}–${timeLabel(slot.endTime)}`}>Свободно · забронировать</button>}
                  </>}
                </td>
              })}
            </tr>)}</tbody>
          </table>
        </div>}
      </section>}

      <section className="resource-table-card" aria-labelledby="reservations-heading">
        <header className="room-reservations__table-header"><div><h2 id="reservations-heading">Список бронирований</h2>{!state.hasRoom && <p>Сначала найдите аудиторию, чтобы создать бронирование.</p>}</div><button className="button button-primary" type="button" onClick={() => { setActiveSlot({ date: context.occupancyDate, slotId: bootstrap.timeSlots[0]?.id || 0 }); createDialog.current?.showModal() }} disabled={!state.hasRoom || bootstrap.timeSlots.length === 0} title={!state.hasRoom ? "Сначала выберите аудиторию" : undefined}><Plus size={16} aria-hidden="true" />Новое бронирование</button></header>
        {state.reservationsFailed ? <div className="admin-page__state" role="alert">Список бронирований недоступен. <a href={window.location.href}>Повторить</a></div> : bootstrap.reservations.length === 0 ? <p className="admin-page__state">Бронирований по выбранному фильтру нет.</p> : <div className="resource-table-wrap room-reservations-table-wrap" role="region" aria-label="Список бронирований" tabIndex={0}>
          <table className="resource-table room-reservations-table">
            <caption className="sr-only">Список бронирований аудиторий</caption>
            <thead><tr><th scope="col">Аудитория</th><th scope="col">Дата и слот</th><th scope="col">Преподаватель</th><th scope="col">Назначение</th><th scope="col">Действия</th></tr></thead>
            <tbody>
          {bootstrap.reservations.map((row) => {
            const room = bootstrap.rooms.find((item) => String(item.id) === String(row.roomId))
            const slot = bootstrap.timeSlots.find((item) => String(item.id) === String(row.timeSlotId))
            return <tr key={row.id}>
              <td>{room?.label || "Аудитория выбрана"}</td><td>{dateLabel(row.date)}{slot ? ` · ${slot.callNumber}, ${timeLabel(slot.startTime)}–${timeLabel(slot.endTime)}` : ""}</td>
              <td>{row.teacherName || "Преподаватель выбран"}</td><td>{row.purpose || "—"}</td>
              <td className="reservation-row-actions"><button type="button" className="button button-tertiary" onClick={() => setEditingId(row.id)}><Pencil size={14} aria-hidden="true" />Изменить</button><form action={itemUrl(bootstrap.urls.itemTemplate, row.id)} method="post" onSubmit={(event) => { if (!window.confirm(`Удалить бронирование на ${dateLabel(row.date)}?`)) { event.preventDefault(); return } submit(event) }}><input type="hidden" name="_method" value="delete" />{hiddenContext(bootstrap)}<input type="hidden" name="authenticity_token" value={csrfToken()} /><button type="submit" className="button button-danger" disabled={submitting}><Trash2 size={14} aria-hidden="true" />{submitting ? "Удаляем…" : "Удалить"}</button></form></td>
            </tr>
          })}
            </tbody>
          </table>
        </div>}
        {(context.pageNumber > 1 || bootstrap.reservations.length >= 50) && <nav className="resource-pagination" aria-label="Страницы бронирований">
          {context.pageNumber > 1 && <a href={pageUrl(bootstrap, context.pageNumber - 1)}>Назад</a>}<span>Страница {context.pageNumber}</span>{bootstrap.reservations.length >= 50 && <a href={pageUrl(bootstrap, context.pageNumber + 1)}>Дальше</a>}
        </nav>}
      </section>
    </>}

    <dialog ref={createDialog} className="admin-sheet resource-editor-card" aria-labelledby="new-reservation-heading" onClose={() => setActiveSlot(null)}>
      <div className="admin-sheet__header"><h2 id="new-reservation-heading">Новое бронирование</h2><button type="button" className="icon-button" aria-label="Закрыть редактор" onClick={() => createDialog.current?.close()}><X size={17} aria-hidden="true" /></button></div>
      <div className="admin-sheet__body">
        {state.hasDraft && !state.draftId && bootstrap.feedback.alert && <p role="alert" className="system-feedback is-error">{bootstrap.feedback.alert}</p>}
        <form action={bootstrap.urls.index} method="get" className="resource-form" data-turbo="false" onSubmit={preserveEditor}>
          <input type="hidden" name="room_id" value={context.roomId || ""} /><input type="hidden" name="occupancy_date" value={activeSlot?.date || context.occupancyDate} /><input type="hidden" name="occupancy_mode" value={context.occupancyMode} />
          <label>Поиск преподавателя<input type="search" name="teacher_query" minLength={3} maxLength={120} defaultValue={context.teacherQuery} placeholder="Фамилия или имя" /></label><button className="button button-secondary" type="submit"><Search size={16} aria-hidden="true" />Найти</button>
        </form>
        {state.teacherSearchFailed && <p role="alert">Не удалось найти преподавателей.</p>}
        {!state.teacherSearchFailed && context.teacherQuery.length >= 3 && bootstrap.teachers.length === 0 && <p role="status">Преподаватели не найдены.</p>}
        <ReservationForm key={`create-${activeSlot?.date || bootstrap.draft.reserved_date || context.occupancyDate}-${activeSlot?.slotId || bootstrap.draft.time_slot_id || 0}`} bootstrap={bootstrap} action={bootstrap.urls.create} method="post" teachers={dialogTeachers} selectedTeacher={bootstrap.draft.teacher_id} roomId={context.roomId} date={activeSlot?.date || String(bootstrap.draft.reserved_date || context.occupancyDate)} slotId={activeSlot?.slotId || Number(bootstrap.draft.time_slot_id || 0)} purpose={String(bootstrap.draft.purpose || "")} submitting={submitting} onSubmit={submit} />
      </div>
    </dialog>

    {bootstrap.reservationEditors.map((row) => <dialog key={row.id} ref={editingId === row.id || String(editingId) === String(row.id) ? editDialog : undefined} className="admin-sheet resource-editor-card" aria-labelledby={`edit-reservation-${row.id}`} onClose={() => setEditingId(null)}>
      <div className="admin-sheet__header"><h2 id={`edit-reservation-${row.id}`}>Изменить бронирование</h2><button type="button" className="icon-button" aria-label="Закрыть редактор" onClick={() => { setEditingId(null); editDialog.current?.close() }}><X size={17} aria-hidden="true" /></button></div>
      <div className="admin-sheet__body">
        {String(state.draftId) === String(row.id) && bootstrap.feedback.alert && <p role="alert" className="system-feedback is-error">{bootstrap.feedback.alert}</p>}
        <form action={bootstrap.urls.index} method="get" className="resource-form" data-turbo="false" onSubmit={preserveEditor}>
          <input type="hidden" name="room_id" value={context.roomId || ""} /><input type="hidden" name="occupancy_date" value={context.occupancyDate} /><input type="hidden" name="occupancy_mode" value={context.occupancyMode} /><input type="hidden" name="edit_reservation_id" value={row.id} />
          <label>Поиск преподавателя<input type="search" name="edit_teacher_q" minLength={3} maxLength={120} defaultValue={context.editTeacherQuery} placeholder="Фамилия или имя" /></label><button className="button button-secondary" type="submit"><Search size={16} aria-hidden="true" />Найти</button>
        </form>
        {state.editTeacherSearchFailed && <p role="alert">Не удалось найти преподавателей.</p>}
        {!state.editTeacherSearchFailed && context.editTeacherQuery.length >= 3 && bootstrap.editTeachers.length === 0 && <p role="status">Преподаватели не найдены.</p>}
        <ReservationForm bootstrap={bootstrap} action={itemUrl(bootstrap.urls.itemTemplate, row.id)} method="patch" teachers={[...(retainedTeacher?.editorId === String(row.id) ? [retainedTeacher] : []), { id: row.teacherId, name: row.teacherName }, ...bootstrap.editTeachers].filter((item, index, all) => item.id && all.findIndex((other) => other.id === item.id) === index)} selectedTeacher={String(state.draftId) === String(row.id) ? bootstrap.draft.teacher_id : row.teacherId} roomId={Number(String(state.draftId) === String(row.id) ? bootstrap.draft.room_id || row.roomId : row.roomId)} date={String(String(state.draftId) === String(row.id) ? bootstrap.draft.reserved_date || row.date : row.date)} slotId={Number(String(state.draftId) === String(row.id) ? bootstrap.draft.time_slot_id || row.timeSlotId : row.timeSlotId)} purpose={String(String(state.draftId) === String(row.id) ? bootstrap.draft.purpose || row.purpose || "" : row.purpose || "")} submitting={submitting} onSubmit={submit} />
      </div>
    </dialog>)}
  </div>
}

function hiddenContext(bootstrap: RoomReservationsBootstrap) {
  return <><input type="hidden" name="room_id" value={bootstrap.context.roomId || ""} /><input type="hidden" name="occupancy_date" value={bootstrap.context.occupancyDate} /><input type="hidden" name="occupancy_mode" value={bootstrap.context.occupancyMode} />{bootstrap.context.roomQuery && <input type="hidden" name="room_query" value={bootstrap.context.roomQuery} />}</>
}

function pageUrl(bootstrap: RoomReservationsBootstrap, page: number) {
  const url = new URL(bootstrap.urls.index, window.location.origin)
  if (bootstrap.context.roomId) url.searchParams.set("room_id", String(bootstrap.context.roomId))
  if (bootstrap.context.roomQuery) url.searchParams.set("room_query", bootstrap.context.roomQuery)
  url.searchParams.set("occupancy_date", bootstrap.context.occupancyDate)
  url.searchParams.set("occupancy_mode", bootstrap.context.occupancyMode)
  url.searchParams.set("page", String(page))
  return `${url.pathname}${url.search}`
}

function ReservationForm({ bootstrap, action, method, teachers, selectedTeacher, roomId, date, slotId, purpose, submitting, onSubmit }: {
  bootstrap: RoomReservationsBootstrap; action: string; method: "post" | "patch"; teachers: Array<{ id: number; name: string }>; selectedTeacher: number | string | null | undefined; roomId: number | null; date: string; slotId: number; purpose: string; submitting: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return <form action={action} method="post" className="resource-form room-reservation-form" data-reservation-editor onSubmit={onSubmit}>
    {method === "patch" && <input type="hidden" name="_method" value="patch" />}{hiddenContext(bootstrap)}
    <input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="room_reservation[room_id]" value={roomId || ""} />
    <div className="reservation-editor-context"><strong>{bootstrap.rooms.find((room) => Number(room.id) === roomId)?.label || `Аудитория № ${roomId}`}</strong><div className="reservation-editor-datetime"><label>Дата<input type="date" name="room_reservation[reserved_date]" defaultValue={date} required readOnly={submitting} /></label><label>Пара<select name="room_reservation[time_slot_id]" defaultValue={slotId || ""} required><option value="">Выберите пару</option>{bootstrap.timeSlots.map((slot) => <option key={slot.id} value={slot.id}>{slot.callNumber} · {timeLabel(slot.startTime)}–{timeLabel(slot.endTime)}</option>)}</select></label></div></div>
    <label>Назначение<input type="text" name="room_reservation[purpose]" maxLength={160} defaultValue={purpose} /></label>
    <fieldset className="admin-choice-list admin-choice-list--catalog"><legend>Преподаватель</legend>
      <div className="admin-choice-list__options">{teachers.map((teacher) => <label className="admin-choice" key={teacher.id}><input type="radio" name="room_reservation[teacher_id]" value={teacher.id} defaultChecked={String(teacher.id) === String(selectedTeacher || "")} required /><span>{teacher.name}</span></label>)}
        {teachers.length === 0 && <p className="admin-page__hint">Найдите преподавателя по фамилии или имени.</p>}
      </div>
    </fieldset>
    <button className="button button-primary" type="submit" disabled={submitting || !roomId || teachers.length === 0}><Save size={16} aria-hidden="true" />{submitting ? "Сохраняем…" : method === "patch" ? "Сохранить" : "Забронировать"}</button>
  </form>
}

function DeleteReservation({ bootstrap, event, onSubmit, compact = false }: { bootstrap: RoomReservationsBootstrap; event: RoomReservationsBootstrap["occupancy"][number]["events"][number]; onSubmit: (event: FormEvent<HTMLFormElement>) => void; compact?: boolean }) {
  return <form action={itemUrl(bootstrap.urls.itemTemplate, event.id)} method="post" onSubmit={(submitEvent) => { if (!window.confirm(`Удалить бронирование на ${dateLabel(event.date)}?`)) { submitEvent.preventDefault(); return }; onSubmit(submitEvent) }}>
    <input type="hidden" name="_method" value="delete" /><input type="hidden" name="authenticity_token" value={csrfToken()} />{hiddenContext(bootstrap)}
    <button type="submit" className="button button-danger" aria-label={`Удалить бронирование на ${dateLabel(event.date)}`} title={compact ? "Удалить бронирование" : undefined}><Trash2 size={14} aria-hidden="true" />{compact ? null : "Удалить"}</button>
  </form>
}
