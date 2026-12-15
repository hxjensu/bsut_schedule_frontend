import { useEffect, useMemo, useRef, useState, type DragEvent } from "react"
import { ArrowLeftRight, CalendarDays, Check, ChevronDown, LoaderCircle, RotateCcw, Search, Undo2, X } from "lucide-react"
import { CalendarTabs } from "./CalendarTabs"
import { AdminPageHeading } from "./AdminPageHeading"
import type { LessonTransferEvent, LessonTransfersBootstrap } from "./types"
import { formatGroupLabel } from "./groupDisplay"

type Assignment = { id: number; label: string; detail?: string | null }
type TransferDraft = { source: LessonTransferEvent; date: string; slotId: number; mode: "move" | "swap"; target?: LessonTransferEvent }
type SelectedOccurrence = { event: LessonTransferEvent; sourceDate: string }
type CandidateKind = "teachers" | "rooms"
type TransferContextPanels = { semester: boolean; faculty: boolean; group: boolean }
const transferContextPanelsKey = "admin.lesson-transfer-context-panels.v1"

function readTransferContextPanels(context: LessonTransfersBootstrap["context"]): TransferContextPanels {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(transferContextPanelsKey) || "null")
    if (!value || typeof value !== "object") return {
      semester: !context.semesterId,
      faculty: !context.facultyId,
      group: !context.groupSemesterId
    }
    const panels = value as Partial<TransferContextPanels>
    return {
      semester: typeof panels.semester === "boolean" ? panels.semester : !context.semesterId,
      faculty: typeof panels.faculty === "boolean" ? panels.faculty : !context.facultyId,
      group: typeof panels.group === "boolean" ? panels.group : !context.groupSemesterId
    }
  } catch {
    return { semester: true, faculty: true, group: true }
  }
}

function saveTransferContextPanels(panels: TransferContextPanels) {
  try { sessionStorage.setItem(transferContextPanelsKey, JSON.stringify(panels)) } catch { /* The selectors remain usable if storage is unavailable. */ }
}

const prettyDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" })

function csrfToken() {
  return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ""
}

function isCancelled(event: LessonTransferEvent) {
  return ["cancelled", "moved_out"].includes(event.state) || event.status === "cancelled"
}

function occurrenceKey(id: number | string, date: string) {
  return `${String(id)}:${date}`
}

function assignmentList(value: unknown): Assignment[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const row = item as Record<string, unknown>
    const id = Number(row.id)
    if (!Number.isSafeInteger(id) || id <= 0 || typeof row.label !== "string") return []
    return [{ id, label: row.label, detail: typeof row.detail === "string" ? row.detail : null }]
  })
}

function assignmentIds(value: unknown, fallback?: unknown) {
  const raw = Array.isArray(value) ? value : value == null || value === "" ? Array.isArray(fallback) ? fallback : fallback == null || fallback === "" ? [] : [fallback] : [value]
  return raw.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0).map((id) => ({ id, label: `Назначение ${id}` }))
}

function draftFromBootstrap(bootstrap: LessonTransfersBootstrap): TransferDraft | null {
  const { kind, eventId, attributes } = bootstrap.draft
  if (!eventId) return null
  const sourceDate = String(kind === "swap" ? attributes.source_date ?? attributes.original_date ?? "" : attributes.original_date ?? "")
  const events = [...bootstrap.leftEvents, ...bootstrap.rightEvents]
  const sourceEvent = events.find((event) => String(event.id) === eventId && event.date === sourceDate) || events.find((event) => String(event.id) === eventId)
  if (!sourceEvent) return null
  const source = sourceEvent.date === sourceDate ? sourceEvent : { ...sourceEvent, date: sourceDate }
  const date = String(kind === "swap" ? attributes.target_date ?? "" : attributes.new_date ?? "")
  const slotId = Number(kind === "swap" ? source.timeSlotId : attributes.new_time_slot_id)
  if (kind === "swap") {
    const target = events.find((event) => String(event.id) === String(attributes.target_event_id ?? "") && event.date === date)
    return target ? { source, date, slotId: source.timeSlotId ?? 0, mode: "swap", target } : null
  }
  return date && Number.isSafeInteger(slotId) ? { source, date, slotId, mode: "move" } : null
}

function cancellationFromBootstrap(bootstrap: LessonTransfersBootstrap) {
  const { eventId, originalDate, reason } = bootstrap.draft.cancellation
  const events = [...bootstrap.leftEvents, ...bootstrap.rightEvents]
  const event = eventId && events.find((item) => String(item.id) === eventId && item.date === originalDate)
  return event ? { event, date: originalDate, reason } : null
}

export default function LessonTransfersPage({ bootstrap }: { bootstrap: LessonTransfersBootstrap }) {
  const [semesterId, setSemesterId] = useState(bootstrap.context.semesterId)
  const [facultyId, setFacultyId] = useState(bootstrap.context.facultyId)
  const [groupId, setGroupId] = useState(bootstrap.context.groupSemesterId)
  const [semesterSearch, setSemesterSearch] = useState("")
  const [facultySearch, setFacultySearch] = useState("")
  const [groupSearch, setGroupSearch] = useState("")
  const [contextPanelsOpen, setContextPanelsOpen] = useState(() => readTransferContextPanels(bootstrap.context))
  const [leftDate, setLeftDate] = useState(bootstrap.context.leftDate)
  const [rightDate, setRightDate] = useState(bootstrap.context.rightDate)
  const [pending, setPending] = useState(false)
  const [selection, setSelection] = useState<SelectedOccurrence[]>([])
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchReason, setBatchReason] = useState("")
  const [batchError, setBatchError] = useState("")
  const [draft, setDraft] = useState<TransferDraft | null>(() => draftFromBootstrap(bootstrap))
  const [cancelDraft, setCancelDraft] = useState<{ event: LessonTransferEvent; date: string } | null>(() => {
    const restored = cancellationFromBootstrap(bootstrap)
    return restored ? { event: restored.event, date: restored.date } : null
  })
  const [swapSource, setSwapSource] = useState<SelectedOccurrence | null>(null)
  const [moveSource, setMoveSource] = useState<SelectedOccurrence | null>(null)
  const [dragging, setDragging] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [reason, setReason] = useState(() => String(bootstrap.draft.attributes.reason ?? ""))
  const [teachers, setTeachers] = useState<Assignment[]>(() => {
    const restored = draftFromBootstrap(bootstrap)
    return restored ? assignmentIds(bootstrap.draft.attributes.new_teacher_on_kafedra_ids) : []
  })
  const [rooms, setRooms] = useState<Assignment[]>(() => {
    const restored = draftFromBootstrap(bootstrap)
    return restored ? assignmentIds(bootstrap.draft.attributes.new_room_ids, bootstrap.draft.attributes.new_room_id) : []
  })
  const [teachersTouched, setTeachersTouched] = useState(() => Object.hasOwn(bootstrap.draft.attributes, "new_teacher_on_kafedra_ids") || bootstrap.draft.attributes.replace_teachers === "1")
  const [roomsTouched, setRoomsTouched] = useState(() => Object.hasOwn(bootstrap.draft.attributes, "new_room_ids") || Object.hasOwn(bootstrap.draft.attributes, "new_room_id") || bootstrap.draft.attributes.replace_rooms === "1")
  const [teacherQuery, setTeacherQuery] = useState("")
  const [roomQuery, setRoomQuery] = useState("")
  const [teacherResults, setTeacherResults] = useState<Assignment[]>([])
  const [roomResults, setRoomResults] = useState<Assignment[]>([])
  const [teacherStatus, setTeacherStatus] = useState("")
  const [roomStatus, setRoomStatus] = useState("")
  const [cancelReason, setCancelReason] = useState(() => bootstrap.draft.cancellation.reason)
  const [dropTarget, setDropTarget] = useState("")
  const moveDialog = useRef<HTMLDialogElement>(null)
  const cancelDialog = useRef<HTMLDialogElement>(null)
  const batchDialog = useRef<HTMLDialogElement>(null)
  const teacherRequest = useRef<AbortController | null>(null)
  const roomRequest = useRef<AbortController | null>(null)

  const allEvents = useMemo(() => [...bootstrap.leftEvents, ...bootstrap.rightEvents], [bootstrap.leftEvents, bootstrap.rightEvents])
  const visibleSemesters = bootstrap.semesters.filter((item) => item.label.toLocaleLowerCase().includes(semesterSearch.trim().toLocaleLowerCase()))
  const visibleFaculties = bootstrap.faculties.filter((item) => item.label.toLocaleLowerCase().includes(facultySearch.trim().toLocaleLowerCase()))
  const visibleGroups = bootstrap.groups.filter((item) => formatGroupLabel(item.label).toLocaleLowerCase().includes(groupSearch.trim().toLocaleLowerCase()))

  useEffect(() => {
    const dialog = moveDialog.current
    if (draft && dialog && !dialog.open) dialog.showModal()
    if (!draft && dialog?.open) dialog.close()
  }, [draft])
  useEffect(() => {
    const syncAfterNavigation = (event: Event) => {
      setPending(false)
      const detail = (event as CustomEvent<{ context?: unknown; feedback?: { notice?: string | null } }>).detail
      if (detail?.feedback?.notice) {
        setDraft(null)
        setCancelDraft(null)
        setBatchOpen(false)
        setSelection([])
        setMoveSource(null)
        setSwapSource(null)
      }
      const candidate = detail?.context
      if (!candidate || typeof candidate !== "object" || !["semesterId", "facultyId", "groupSemesterId", "leftDate", "rightDate"].every((key) => key in candidate)) return
      const context = candidate as LessonTransfersBootstrap["context"]
      setSemesterId(context.semesterId)
      setFacultyId(context.facultyId)
      setGroupId(context.groupSemesterId)
      setLeftDate(context.leftDate)
      setRightDate(context.rightDate)
    }
    window.addEventListener("admin:navigation-complete", syncAfterNavigation)
    return () => window.removeEventListener("admin:navigation-complete", syncAfterNavigation)
  }, [])
  useEffect(() => {
    const dialog = cancelDialog.current
    if (cancelDraft && dialog && !dialog.open) dialog.showModal()
    if (!cancelDraft && dialog?.open) dialog.close()
  }, [cancelDraft])
  useEffect(() => {
    const dialog = batchDialog.current
    if (batchOpen && dialog && !dialog.open) dialog.showModal()
    if (!batchOpen && dialog?.open) dialog.close()
  }, [batchOpen])

  useEffect(() => {
    if (!draft || (!teachersTouched && !roomsTouched)) return
    const controller = new AbortController()
    const resolve = async (kind: CandidateKind, current: Assignment[], setRows: (rows: Assignment[]) => void, setStatus: (message: string) => void) => {
      if (!current.some((item) => item.label.startsWith("Назначение "))) return
      const url = new URL(bootstrap.urls.candidates, window.location.origin)
      url.searchParams.set("event_id", String(draft.source.id))
      url.searchParams.set("kind", kind)
      current.forEach((item) => url.searchParams.append("ids[]", String(item.id)))
      try {
        const response = await fetch(url, { credentials: "same-origin", signal: controller.signal, headers: { Accept: "application/json" } })
        if (response.redirected || response.status === 401 || !response.ok) throw new Error("lookup")
        const payload: unknown = await response.json()
        const rows = payload && typeof payload === "object" ? assignmentList((payload as { data?: unknown }).data) : []
        if (rows.length !== current.length) throw new Error("lookup")
        setRows(rows)
      } catch {
        if (!controller.signal.aborted) setStatus("Не удалось восстановить назначение. Проверьте его перед сохранением.")
      }
    }
    void resolve("teachers", teachers, setTeachers, setTeacherStatus)
    void resolve("rooms", rooms, setRooms, setRoomStatus)
    return () => controller.abort()
  }, [bootstrap.urls.candidates, draft, teachersTouched, roomsTouched, teachers, rooms])

  useEffect(() => {
    const scheduleSearch = (kind: CandidateKind, query: string, setResults: (rows: Assignment[]) => void, setStatus: (value: string) => void) => {
      const requestRef = kind === "teachers" ? teacherRequest : roomRequest
      requestRef.current?.abort()
      if (!draft || query.trim().length < 3) {
        setResults([])
        setStatus(query.trim() ? "Введите не менее трёх символов." : "")
        return () => undefined
      }
      const controller = new AbortController()
      requestRef.current = controller
      const timer = window.setTimeout(async () => {
        const url = new URL(bootstrap.urls.candidates, window.location.origin)
        url.searchParams.set("event_id", String(draft.source.id))
        url.searchParams.set("kind", kind)
        url.searchParams.set("q", query.trim())
        setStatus("Ищем варианты…")
        try {
          const response = await fetch(url, { credentials: "same-origin", signal: controller.signal, headers: { Accept: "application/json" } })
          if (response.redirected || response.status === 401) throw new Error("session")
          if (!response.ok) throw new Error("lookup")
          const payload: unknown = await response.json()
          const rows = payload && typeof payload === "object" ? (payload as { data?: unknown }).data : null
          const candidates = assignmentList(rows)
          setResults(candidates)
          setStatus(candidates.length ? (candidates.length === 40 ? "Показаны первые 40 вариантов. Уточните запрос." : "") : "Ничего не найдено.")
        } catch (error) {
          if (controller.signal.aborted) return
          setResults([])
          setStatus(error instanceof Error && error.message === "session" ? "Сессия истекла. Обновите страницу." : "Не удалось загрузить варианты. Повторите поиск.")
        }
      }, 500)
      return () => { window.clearTimeout(timer); controller.abort() }
    }
    const teacherCleanup = scheduleSearch("teachers", teacherQuery, setTeacherResults, setTeacherStatus)
    const roomCleanup = scheduleSearch("rooms", roomQuery, setRoomResults, setRoomStatus)
    return () => { teacherCleanup(); roomCleanup() }
  }, [bootstrap.urls.candidates, draft, teacherQuery, roomQuery])

  const navigate = (overrides: Partial<{ semesterId: number | null; facultyId: number | null; groupId: number | null; leftDate: string; rightDate: string }> = {}) => {
    if ((selection.length || swapSource || moveSource) && !window.confirm("Выбранные занятия не сохранятся при смене контекста. Продолжить?")) return false
    const next = new URL(bootstrap.urls.index, window.location.origin)
    next.searchParams.set("semester_id", String(overrides.semesterId === undefined ? semesterId ?? "" : overrides.semesterId ?? ""))
    next.searchParams.set("faculty_id", String(overrides.facultyId === undefined ? facultyId ?? "" : overrides.facultyId ?? ""))
    next.searchParams.set("group_semester_id", String(overrides.groupId === undefined ? groupId ?? "" : overrides.groupId ?? ""))
    next.searchParams.set("left_date", overrides.leftDate ?? leftDate)
    next.searchParams.set("right_date", overrides.rightDate ?? rightDate)
    const href = `${next.pathname}${next.search}`
    if (new URL(href, window.location.href).href === window.location.href) {
      setPending(false)
      return true
    }
    setSelection([])
    setSwapSource(null)
    setMoveSource(null)
    setPending(true)
    window.dispatchEvent(new CustomEvent("admin:navigate", {
      detail: { href, scroll: "preserve" }
    }))
    return true
  }

  const calendarTabs = bootstrap.calendarTabs
  const dayUrl = new URL(bootstrap.urls.index, window.location.origin)
  dayUrl.searchParams.set("mode", "days")
  const dayTransfersPath = `${dayUrl.pathname}${dayUrl.search}`
  const selectedGroup = bootstrap.groups.find((item) => item.id === groupId)
  const selectedSemester = bootstrap.semesters.find((item) => Number(item.id) === semesterId)
  const selectedFaculty = bootstrap.faculties.find((item) => Number(item.id) === facultyId)
  const scheduleMatchesContext = bootstrap.context.semesterId === semesterId
    && bootstrap.context.facultyId === facultyId
    && bootstrap.context.groupSemesterId === groupId
  const scheduleMatchesDates = bootstrap.context.leftDate === leftDate && bootstrap.context.rightDate === rightDate
  const toggleContextPanel = (panel: keyof TransferContextPanels, open: boolean) => {
    setContextPanelsOpen((current) => {
      const next = { ...current, [panel]: open }
      saveTransferContextPanels(next)
      return next
    })
  }
  const eventsForDate = (date: string) => date === bootstrap.context.leftDate ? bootstrap.leftEvents : date === bootstrap.context.rightDate ? bootstrap.rightEvents : []
  const findEvent = (id: string, date: string) => allEvents.find((event) => String(event.id) === id && event.date === date)

  const setOccurrenceSelected = (event: LessonTransferEvent, date: string, checked: boolean) => {
    setSelection((current) => {
      const key = occurrenceKey(event.id, date)
      return checked ? current.some((item) => occurrenceKey(item.event.id, item.sourceDate) === key) ? current : [...current, { event, sourceDate: date }] : current.filter((item) => occurrenceKey(item.event.id, item.sourceDate) !== key)
    })
  }

  const selectDate = (date: string) => {
    const selectable = eventsForDate(date).filter((event) => !isCancelled(event))
    const allSelected = selectable.length > 0 && selectable.every((event) => selection.some((item) => occurrenceKey(item.event.id, item.sourceDate) === occurrenceKey(event.id, date)))
    setSelection((current) => {
      const dateKeys = new Set(selectable.map((event) => occurrenceKey(event.id, date)))
      return allSelected ? current.filter((item) => !dateKeys.has(occurrenceKey(item.event.id, item.sourceDate))) : [...current.filter((item) => !dateKeys.has(occurrenceKey(item.event.id, item.sourceDate))), ...selectable.map((event) => ({ event, sourceDate: date }))]
    })
  }

  const openMove = (source: LessonTransferEvent, date: string, slotId: number, target?: LessonTransferEvent) => {
    const prepare = (next: TransferDraft) => {
      setReason("")
      setTeachers(source.assignments.teachers)
      setRooms(source.assignments.rooms)
      setTeachersTouched(false)
      setRoomsTouched(false)
      setTeacherQuery("")
      setRoomQuery("")
      setTeacherResults([])
      setRoomResults([])
      setTeacherStatus("")
      setRoomStatus("")
      setDraft(next)
    }
    if (swapSource) {
      const original = findEvent(String(swapSource.event.id), swapSource.sourceDate)
      setSwapSource(null)
      if (original && (String(original.id) !== String(source.id) || date !== swapSource.sourceDate)) {
        prepare({ source: original, date, slotId, mode: "swap", target: source })
        return
      }
    }
    prepare({ source, date, slotId, mode: target ? "swap" : "move", target })
  }

  const onEventDragStart = (event: DragEvent<HTMLButtonElement>, item: LessonTransferEvent, date: string) => {
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("application/x-lesson-occurrence", JSON.stringify({ id: String(item.id), date, slotId: item.timeSlotId }))
    setMoveSource(null)
    setSwapSource(null)
    setDragging(true)
  }

  const stageDrop = (source: LessonTransferEvent, sourceDate: string, date: string, slotId: number, target?: LessonTransferEvent) => {
    if (String(source.id) === String(target?.id) && sourceDate === date) return
    if (!target && sourceDate === date && source.timeSlotId === slotId) return
    setMoveSource(null)
    setFeedback("")
    openMove(source, date, slotId, target)
  }

  const onCellDrop = (event: DragEvent<HTMLTableCellElement>, date: string, slotId: number) => {
    event.preventDefault()
    setDropTarget("")
    setDragging(false)
    let payload: unknown
    try { payload = JSON.parse(event.dataTransfer.getData("application/x-lesson-occurrence")) } catch { return }
    if (!payload || typeof payload !== "object") return
    const sourceData = payload as { id?: unknown; date?: unknown }
    if (typeof sourceData.id !== "string" || !/^\d+$/.test(sourceData.id) || typeof sourceData.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(sourceData.date)) return
    const source = findEvent(sourceData.id, sourceData.date)
    if (!source || isCancelled(source) || pending || !scheduleMatchesDates) return
    const events = eventsForDate(date).filter((item) => item.timeSlotId === slotId && !isCancelled(item) && !(String(item.id) === sourceData.id && date === sourceData.date))
    const targetElement = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-transfer-event-id]") : null
    if (targetElement?.dataset.transferEventId === sourceData.id && date === sourceData.date) return
    const target = events.find((item) => String(item.id) === targetElement?.dataset.transferEventId)
    if (!target && events.length > 1) {
      setFeedback("В ячейке несколько занятий. Перетащите занятие на конкретное занятие для обмена.")
      return
    }
    stageDrop(source, sourceData.date, date, slotId, target || events[0])
  }

  const previewBatch = () => {
    if (!selection.length) return
    if (bootstrap.state.leftFailed || bootstrap.state.rightFailed) { setFeedback("Сначала загрузите расписание на обе даты."); return }
    if (leftDate === rightDate) { setBatchError("Для переноса выберите две разные даты."); setBatchOpen(true); return }
    if (!scheduleMatchesDates || selection.some((item) => ![bootstrap.context.leftDate, bootstrap.context.rightDate].includes(item.sourceDate))) {
      setFeedback("Дождитесь загрузки выбранных дат.")
      return
    }
    const chosen = new Set(selection.map((item) => occurrenceKey(item.event.id, item.sourceDate)))
    const conflicts = selection.flatMap((item) => {
      const targetDate = item.sourceDate === leftDate ? rightDate : leftDate
      const occupied = eventsForDate(targetDate).some((event) => event.timeSlotId === item.event.timeSlotId && !isCancelled(event) && !chosen.has(occurrenceKey(event.id, targetDate)))
      return occupied ? [`${item.event.label}: пара занята ${prettyDate.format(new Date(`${targetDate}T12:00:00`))}`] : []
    })
    setBatchError(conflicts.join(". "))
    setBatchReason("")
    setBatchOpen(true)
  }

  const submitMutation = () => setPending(true)

  const toggleAssignment = (kind: CandidateKind, row: Assignment) => {
    const current = kind === "teachers" ? teachers : rooms
    const touched = kind === "teachers" ? setTeachersTouched : setRoomsTouched
    const setter = kind === "teachers" ? setTeachers : setRooms
    if (current.some((item) => item.id === row.id)) setter(current.filter((item) => item.id !== row.id))
    else if (current.length < 2) setter([...current, row])
    else {
      if (kind === "teachers") setTeacherStatus("Можно назначить не более двух преподавателей.")
      else setRoomStatus("Можно назначить не более двух аудиторий.")
      return
    }
    touched(true)
    if (kind === "teachers") setTeacherStatus("")
    else setRoomStatus("")
  }

  const renderGrid = (date: string, side: "left" | "right", events: LessonTransferEvent[]) => {
    const chosenDate = side === "left" ? leftDate : rightDate
    const matchesDate = date === chosenDate
    const failed = side === "left" ? bootstrap.state.leftFailed : bootstrap.state.rightFailed
    const dateLabel = date ? prettyDate.format(new Date(`${date}T12:00:00`)) : "дата не выбрана"
    return <article className="lesson-transfer-react-grid" key={side}>
      <header className="lesson-transfer-react-grid__header">
        <label className="lesson-transfer-react-grid__title"><span>{side === "left" ? "Исходная дата" : "Дата переноса"}</span><input type="date" value={chosenDate} required onChange={(event) => {
          const value = event.target.value
          if (!value) { if (side === "left") setLeftDate(value); else setRightDate(value); return }
          const change = side === "left" ? { leftDate: value } : { rightDate: value }
          if (navigate(change)) { if (side === "left") setLeftDate(value); else setRightDate(value) }
        }} /></label>
        {matchesDate && events.some((item) => !isCancelled(item)) && <button type="button" className="button button-secondary" disabled={pending} onClick={() => selectDate(date)}><Check size={16} aria-hidden="true" />Выбрать день</button>}
      </header>
      {!matchesDate ? <div className="lesson-transfer-react-grid-state" role="status">{pending ? "Загружаем расписание…" : <>Не удалось загрузить дату. <button type="button" className="button button-secondary" onClick={() => navigate()}>Повторить</button></>}</div> : failed ? <div className="lesson-transfer-react-grid-state" role="alert">Не удалось загрузить расписание. <a href={window.location.href}>Повторить</a></div> : <>
      {!events.length && <p className="lesson-transfer-react-grid-state" role="status">На эту дату занятий нет.</p>}
      <div className="lesson-transfer-react-table-wrap" role="region" aria-label={`Расписание на ${dateLabel}`} tabIndex={0}>
        <table className="lesson-transfer-react-table">
          <caption className="visually-hidden">Занятия на {dateLabel}</caption>
          <thead><tr><th scope="col">Пара</th><th scope="col">Занятие</th></tr></thead>
          <tbody>{bootstrap.slots.map((slot) => {
            const slotEvents = events.filter((item) => item.timeSlotId === slot.id)
            const cellId = `${date}:${slot.id}`
            return <tr key={slot.id}>
              <th scope="row"><strong>{slot.callNumber}</strong><small>{slot.startTime}–{slot.endTime}</small></th>
              <td className={`lesson-transfer-react-cell${slotEvents.length ? " has-events" : ""}${dropTarget === cellId ? " is-drop-target" : ""}`}
                onDragEnter={(event) => { if (event.dataTransfer.types.includes("application/x-lesson-occurrence")) setDropTarget(cellId) }}
                onDragOver={(event) => { if (event.dataTransfer.types.includes("application/x-lesson-occurrence")) { event.preventDefault(); event.dataTransfer.dropEffect = "move" } }}
                onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget("") }}
                onDrop={(event) => onCellDrop(event, date, slot.id)}>
                {slotEvents.length ? <div className="lesson-transfer-react-events">{slotEvents.map((item) => {
                  const cancelled = isCancelled(item)
                  const selected = selection.some((entry) => occurrenceKey(entry.event.id, entry.sourceDate) === occurrenceKey(item.id, date))
                  return <article data-transfer-event-id={String(item.id)} key={`${String(item.id)}:${date}`} className={`lesson-transfer-react-event${cancelled ? " is-cancelled" : ""}${["moved_in", "holiday_makeup"].includes(item.state) ? " is-moved" : ""}`}>
                    {!cancelled && <label className="lesson-transfer-react-select"><input type="checkbox" checked={selected} onChange={(event) => setOccurrenceSelected(item, date, event.target.checked)} /><span className="visually-hidden">Выбрать {item.label} на {dateLabel}</span></label>}
                    {!cancelled ? <>
                      <button className="lesson-transfer-react-event__main" type="button" disabled={pending || !scheduleMatchesDates} draggable={!pending && scheduleMatchesDates} onDragStart={(event) => onEventDragStart(event, item, date)} onDragEnd={() => { setDragging(false); setDropTarget("") }} onClick={() => moveSource ? stageDrop(moveSource.event, moveSource.sourceDate, date, slot.id, item) : openMove(item, date, item.timeSlotId ?? slot.id)}>
                        <strong>{item.label}</strong><span>{[item.activity, item.room || "Аудитория не указана"].filter(Boolean).join(" · ")}</span>
                        {item.state === "moved_in" || item.state === "holiday_makeup" ? <small>{item.originalDate === date ? "Изменено на эту дату" : `Перенесено с ${item.originalDate}${item.originalTime ? `, ${item.originalTime}` : ""}`}</small> : null}
                      </button>
                      <button className="lesson-transfer-react-event__move" type="button" disabled={pending || !scheduleMatchesDates} onClick={() => { setSwapSource(null); setMoveSource({ event: item, sourceDate: date }) }}>Выбрать для переноса</button>
                      <button className="lesson-transfer-react-event__cancel" type="button" disabled={pending || !scheduleMatchesDates} onClick={() => { setCancelReason(""); setCancelDraft({ event: item, date }) }}>Отменить на дату</button>
                    </> : <div className="lesson-transfer-react-event__cancelled"><strong>{item.label}</strong><span>{item.state === "moved_out" ? `Перенесено на ${item.newDate}` : "Занятие отменено на эту дату"}</span>{item.reason && <small>{item.reason}</small>}</div>}
                    {item.transferId && <form action={bootstrap.urls.revertTemplate.replace("TRANSFER_ID", encodeURIComponent(String(item.transferId)))} method="post" onSubmit={(event) => { if (!window.confirm(`Вернуть «${item.label}» в исходное расписание?`)) event.preventDefault(); else setPending(true) }}>
                      <input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="_method" value="delete" />
                      <input type="hidden" name="semester_id" value={bootstrap.context.semesterId ?? ""} /><input type="hidden" name="faculty_id" value={bootstrap.context.facultyId ?? ""} /><input type="hidden" name="group_semester_id" value={bootstrap.context.groupSemesterId ?? ""} /><input type="hidden" name="left_date" value={bootstrap.context.leftDate} /><input type="hidden" name="right_date" value={bootstrap.context.rightDate} />
                      <button className="lesson-transfer-react-event__revert" type="submit" disabled={pending} aria-label={`Вернуть занятие ${item.label} на ${item.originalDate || "исходную дату"}`}><Undo2 size={14} aria-hidden="true" />Вернуть</button>
                    </form>}
                  </article>
                })}</div> : moveSource ? <button type="button" className="lesson-transfer-react-empty" disabled={pending} onClick={() => stageDrop(moveSource.event, moveSource.sourceDate, date, slot.id)}>Перенести сюда</button> : <span className="lesson-transfer-react-empty">Свободно</span>}
              </td>
            </tr>
          })}</tbody>
        </table>
      </div>
      </>}
    </article>
  }

  return <div className="lesson-transfers-react" aria-busy={pending}>
    <AdminPageHeading className="system-page-heading lesson-transfer-react-heading" title="Переносы занятий" description={selectedGroup ? formatGroupLabel(selectedGroup.label) : "Выберите учебный контекст и две даты"} actions={pending && <span className="inline-pending" role="status"><LoaderCircle className="is-spinning" size={17} aria-hidden="true" />Обновляем расписание</span>} />
    <div className="transfer-page-modes" aria-label="Виды переносов"><a className="button button-secondary" href={dayTransfersPath}><CalendarDays size={16} aria-hidden="true" />Переносы дней</a><span className="button button-primary" aria-current="page"><ArrowLeftRight size={16} aria-hidden="true" />Переносы занятий</span></div>
    <CalendarTabs tabs={calendarTabs} />
    {bootstrap.feedback.notice && <p className="system-feedback is-success" role="status">{bootstrap.feedback.notice}</p>}
    {bootstrap.feedback.alert && <p className="system-feedback is-error" role="alert">{bootstrap.feedback.alert}</p>}
    {feedback && <p className="system-feedback is-error" role="alert">{feedback}</p>}

    <form className="lesson-transfer-react-context system-card" action={bootstrap.urls.index} method="get" onSubmit={(event) => { event.preventDefault(); navigate() }}>
      <header><div><h2>Контекст расписания</h2></div><button className="button button-primary" type="submit" disabled={pending || !groupId}><CalendarDays size={16} aria-hidden="true" />Показать расписание</button></header>
      <div className="lesson-transfer-react-context__choices">
        <details className="lesson-transfer-react-context-section" open={contextPanelsOpen.semester} onToggle={(event) => toggleContextPanel("semester", event.currentTarget.open)}>
          <summary><span>Семестр</span><small>{selectedSemester?.label || `${bootstrap.semesters.length} вариантов`}</small><ChevronDown size={16} aria-hidden="true" /></summary>
          <fieldset><legend className="visually-hidden">Семестр</legend><label className="lesson-transfer-react-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Найти семестр" placeholder="Найти семестр" value={semesterSearch} onChange={(event) => setSemesterSearch(event.target.value)} /></label><div className="lesson-transfer-react-choice-list">{visibleSemesters.map((item) => { const id = Number(item.id); return <label data-semester-choice data-label={item.label} key={item.id} className={`lesson-transfer-react-choice${semesterId === id ? " is-selected" : ""}`}><input type="radio" name="semester_id" value={id} checked={semesterId === id} onChange={() => { if (navigate({ semesterId: id, facultyId: null, groupId: null })) { setSemesterId(id); setFacultyId(null); setGroupId(null) } }} /><span>{item.label}</span></label> })}</div>{bootstrap.state.semestersFailed && <p className="system-feedback is-error" role="alert">Не удалось загрузить семестры.</p>}</fieldset>
        </details>
        <details className="lesson-transfer-react-context-section" open={contextPanelsOpen.faculty} onToggle={(event) => toggleContextPanel("faculty", event.currentTarget.open)}>
          <summary><span>Факультет</span><small>{selectedFaculty?.label || `${bootstrap.faculties.length} вариантов`}</small><ChevronDown size={16} aria-hidden="true" /></summary>
          <fieldset><legend className="visually-hidden">Факультет</legend><label className="lesson-transfer-react-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Найти факультет" placeholder="Найти факультет" value={facultySearch} onChange={(event) => setFacultySearch(event.target.value)} /></label><div className="lesson-transfer-react-choice-list">{visibleFaculties.map((item) => { const id = Number(item.id); return <label data-faculty-choice data-label={item.label} key={item.id} className={`lesson-transfer-react-choice${facultyId === id ? " is-selected" : ""}`}><input type="radio" name="faculty_id" value={id} checked={facultyId === id} onChange={() => { if (navigate({ facultyId: id, groupId: null })) { setFacultyId(id); setGroupId(null) } }} /><span>{item.label}</span></label> })}</div>{bootstrap.state.facultiesFailed && <p className="system-feedback is-error" role="alert">Не удалось загрузить факультеты.</p>}</fieldset>
        </details>
        <details className="lesson-transfer-react-context-section" open={contextPanelsOpen.group} onToggle={(event) => toggleContextPanel("group", event.currentTarget.open)}>
          <summary><span>Группа</span><small>{selectedGroup ? formatGroupLabel(selectedGroup.label) : (facultyId ? `${bootstrap.groups.length} вариантов` : "Сначала выберите факультет")}</small><ChevronDown size={16} aria-hidden="true" /></summary>
          <fieldset disabled={!facultyId || pending || bootstrap.context.facultyId !== facultyId || bootstrap.context.semesterId !== semesterId}><legend className="visually-hidden">Группа</legend><label className="lesson-transfer-react-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Найти группу" placeholder={facultyId ? "Найти группу" : "Сначала выберите факультет"} value={groupSearch} onChange={(event) => setGroupSearch(event.target.value)} /></label><div className="lesson-transfer-react-choice-list">{visibleGroups.map((item) => <label data-group-choice data-label={formatGroupLabel(item.label)} key={item.id} className={`lesson-transfer-react-choice${groupId === item.id ? " is-selected" : ""}`}><input type="radio" name="group_semester_id" value={item.id} checked={groupId === item.id} onChange={() => { if (navigate({ groupId: item.id })) setGroupId(item.id) }} /><span>{formatGroupLabel(item.label)}</span></label>)}{!bootstrap.state.groupsFailed && visibleGroups.length === 0 && <p className="lesson-transfer-react-choice-empty" role="status">{!facultyId ? "Сначала выберите факультет." : groupSearch ? "Группы по запросу не найдены." : "Для выбранного факультета группы не найдены."}</p>}</div>{bootstrap.state.groupsFailed && <p className="system-feedback is-error" role="alert">Не удалось загрузить группы.</p>}</fieldset>
        </details>
      </div>
      <input type="hidden" name="left_date" value={leftDate} /><input type="hidden" name="right_date" value={rightDate} />
    </form>

    {bootstrap.state.failed ? <section className="system-state" role="alert"><strong>Не удалось загрузить данные переносов.</strong><p>Обновите расписание, чтобы повторить запрос.</p><a className="button button-secondary" href={window.location.href}><RotateCcw size={15} aria-hidden="true" />Повторить</a></section> : !groupId ? <section className="system-state" role="status">Выберите семестр, факультет и группу, чтобы загрузить две даты.</section> : !scheduleMatchesContext ? <section className="system-state" role="status" aria-live="polite"><LoaderCircle className="is-spinning" size={18} aria-hidden="true" />{pending ? "Загружаем выбранное расписание…" : "Нажмите «Показать расписание», чтобы загрузить выбранную группу и даты."}</section> : <>
      <p className="lesson-transfer-react-help">Перетащите занятие в другую ячейку или выберите его для переноса. Занятые ячейки предлагают обмен.</p>
      {swapSource && <div className="lesson-transfer-react-swap-status" role="status"><span>Выбрано для обмена: {swapSource.event.label}</span><button type="button" className="button button-tertiary" onClick={() => setSwapSource(null)}><X size={15} aria-hidden="true" />Отменить выбор</button></div>}
      {moveSource && <div className="lesson-transfer-react-swap-status" role="status"><span>Выбрано: {moveSource.event.label}. Выберите ячейку или занятие для обмена.</span><button type="button" className="button button-tertiary" onClick={() => setMoveSource(null)}><X size={15} aria-hidden="true" />Отменить выбор</button></div>}
      {selection.length > 0 && <div className="lesson-transfer-react-selection" role="status"><strong>Выбрано занятий: {selection.length}</strong><button className="button button-primary" type="button" onClick={previewBatch}><ArrowLeftRight size={16} aria-hidden="true" />Перенести выбранные</button><button className="button button-tertiary" type="button" onClick={() => setSelection([])}><X size={15} aria-hidden="true" />Снять выбор</button></div>}
      <section className="lesson-transfer-react-grids" aria-label="Расписание для переноса занятий">
        {renderGrid(bootstrap.context.leftDate, "left", bootstrap.leftEvents)}
        <button type="button" className="lesson-transfer-react-swap-dates" disabled={pending || !leftDate || !rightDate} onClick={() => { if (navigate({ leftDate: rightDate, rightDate: leftDate })) { setLeftDate(rightDate); setRightDate(leftDate) } }} aria-label="Поменять даты местами"><ArrowLeftRight size={18} aria-hidden="true" /></button>
        {renderGrid(bootstrap.context.rightDate, "right", bootstrap.rightEvents)}
      </section>
      {bootstrap.journal.length > 0 && <details className="lesson-transfer-react-journal system-card"><summary>История изменений <span>{bootstrap.journal.length}</span><ChevronDown size={16} aria-hidden="true" /></summary><ul>{bootstrap.journal.map((entry) => <li key={String(entry.id)}><strong>{entry.subject}</strong><span>{entry.cancelledAtDestination ? `${entry.originalDate} → ${entry.newDate} · отменено` : entry.type === "cancelled" ? `Отменено на ${entry.originalDate}` : `${entry.originalDate} → ${entry.newDate}`}</span>{entry.reason && <small>{entry.reason}</small>}{entry.assignmentHistory.map((change, index) => <small key={index}>{String(change.label ?? change.name ?? "Назначение изменено")}</small>)}</li>)}</ul></details>}
      <div className={`lesson-transfer-react-trash${dropTarget === "trash" ? " is-active" : ""}`} hidden={!dragging} onDragEnter={(event) => { if (event.dataTransfer.types.includes("application/x-lesson-occurrence")) { event.preventDefault(); setDropTarget("trash") } }} onDragOver={(event) => { if (event.dataTransfer.types.includes("application/x-lesson-occurrence")) { event.preventDefault(); event.dataTransfer.dropEffect = "move" } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget("") }} onDrop={(event) => {
        event.preventDefault(); setDropTarget(""); setDragging(false)
        try { const payload = JSON.parse(event.dataTransfer.getData("application/x-lesson-occurrence")) as { id?: unknown; date?: unknown }; if (typeof payload.id === "string" && typeof payload.date === "string") { const item = findEvent(payload.id, payload.date); if (item && !isCancelled(item)) { setCancelReason(""); setCancelDraft({ event: item, date: payload.date }) } } } catch { /* Ignore unrelated drag data. */ }
      }} role="region" aria-label="Отмена занятия">Отпустите, чтобы отменить занятие на эту дату</div>
    </>}

    <dialog ref={moveDialog} className="lesson-transfer-react-dialog" aria-labelledby="transfer-editor-title" onCancel={(event) => { event.preventDefault(); setDraft(null) }} onClose={() => setDraft(null)}>
      {draft && <>
        <header><div><h2 id="transfer-editor-title">{draft.mode === "swap" ? "Обменять занятия" : draft.date === draft.source.date && draft.slotId === draft.source.timeSlotId ? "Изменить занятие" : "Перенести занятие"}</h2><p>{draft.mode === "swap" ? `${draft.source.label} ↔ ${draft.target?.label ?? "занятие"}` : `${draft.source.label} · ${draft.source.date} → ${draft.date}`}</p></div><button className="icon-button" type="button" aria-label="Закрыть" onClick={() => setDraft(null)}><X size={18} aria-hidden="true" /></button></header>
        {draft.mode === "move" ? <form action={bootstrap.urls.move} method="post" onSubmit={submitMutation}>
          <input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="event_id" value={draft.source.id} />
          <input type="hidden" name="semester_id" value={bootstrap.context.semesterId ?? ""} /><input type="hidden" name="faculty_id" value={bootstrap.context.facultyId ?? ""} /><input type="hidden" name="group_semester_id" value={bootstrap.context.groupSemesterId ?? ""} /><input type="hidden" name="left_date" value={bootstrap.context.leftDate} /><input type="hidden" name="right_date" value={bootstrap.context.rightDate} />
          <div className="lesson-transfer-react-editor-target"><label>Исходная дата<input type="date" name="event_transfer[original_date]" value={draft.source.date} onChange={(event) => setDraft({ ...draft, source: { ...draft.source, date: event.target.value } })} required /></label><label>Дата переноса<input type="date" name="event_transfer[new_date]" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} required /></label><label>Пара<select name="event_transfer[new_time_slot_id]" value={draft.slotId} onChange={(event) => setDraft({ ...draft, slotId: Number(event.target.value) })}>{bootstrap.slots.map((slot) => <option value={slot.id} key={slot.id}>{slot.callNumber} пара · {slot.startTime}–{slot.endTime}</option>)}</select></label></div>
          <AssignmentPicker kind="teachers" title="Преподаватели" query={teacherQuery} onQuery={setTeacherQuery} results={teacherResults} selected={teachers} onToggle={(row) => toggleAssignment("teachers", row)} status={teacherStatus} />
          <AssignmentPicker kind="rooms" title="Аудитории" query={roomQuery} onQuery={setRoomQuery} results={roomResults} selected={rooms} onToggle={(row) => toggleAssignment("rooms", row)} status={roomStatus} />
          {teachersTouched && <><input type="hidden" name="event_transfer[replace_teachers]" value="1" />{teachers.map((item) => <input key={item.id} type="hidden" name="event_transfer[new_teacher_on_kafedra_ids][]" value={item.id} />)}</>}
          {roomsTouched && <><input type="hidden" name="event_transfer[replace_rooms]" value="1" />{rooms.map((item) => <input key={item.id} type="hidden" name="event_transfer[new_room_ids][]" value={item.id} />)}</>}
          <details className="lesson-transfer-react-extra"><summary>Комментарий</summary><label>Причина<input type="text" name="event_transfer[reason]" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} /></label></details>
          {bootstrap.feedback.alert && <p role="alert" className="system-feedback is-error">{bootstrap.feedback.alert}</p>}
          <footer><button className="button button-tertiary" type="button" onClick={() => { setDraft({ ...draft, mode: "move" }); setSwapSource({ event: draft.source, sourceDate: draft.source.date }); setDraft(null) }}><ArrowLeftRight size={16} aria-hidden="true" />Обменять с занятием</button><button className="button button-primary" type="submit" disabled={pending}>{pending ? <LoaderCircle className="is-spinning" size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}{pending ? "Сохраняем" : "Сохранить"}</button></footer>
        </form> : <form action={bootstrap.urls.swap} method="post" onSubmit={submitMutation}>
          <input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="event_id" value={draft.source.id} /><input type="hidden" name="swap[source_date]" value={draft.source.date} /><input type="hidden" name="swap[target_event_id]" value={draft.target?.id ?? ""} /><input type="hidden" name="swap[target_date]" value={draft.date} />
          <input type="hidden" name="semester_id" value={bootstrap.context.semesterId ?? ""} /><input type="hidden" name="faculty_id" value={bootstrap.context.facultyId ?? ""} /><input type="hidden" name="group_semester_id" value={bootstrap.context.groupSemesterId ?? ""} /><input type="hidden" name="left_date" value={bootstrap.context.leftDate} /><input type="hidden" name="right_date" value={bootstrap.context.rightDate} />
          <p className="lesson-transfer-react-confirm">Занятия поменяются датами и временем одной операцией.</p><label>Причина<input type="text" name="swap[reason]" maxLength={500} /></label>{bootstrap.feedback.alert && <p role="alert" className="system-feedback is-error">{bootstrap.feedback.alert}</p>}<footer><button className="button button-tertiary" type="button" onClick={() => setDraft(null)}>Отмена</button><button className="button button-primary" type="submit" disabled={pending}><ArrowLeftRight size={16} aria-hidden="true" />Подтвердить обмен</button></footer>
        </form>}
      </>}
    </dialog>

    <dialog ref={cancelDialog} className="lesson-transfer-react-dialog" aria-labelledby="cancel-transfer-title" onCancel={(event) => { event.preventDefault(); setCancelDraft(null) }} onClose={() => setCancelDraft(null)}>
      {cancelDraft && <><header><div><h2 id="cancel-transfer-title">Отменить занятие на дату</h2><p>{cancelDraft.event.label} · {cancelDraft.date}</p></div><button className="icon-button" type="button" aria-label="Закрыть" onClick={() => setCancelDraft(null)}><X size={18} aria-hidden="true" /></button></header><p className="lesson-transfer-react-confirm">Занятие останется в регулярном расписании. Отмена затронет только эту дату.</p><form action={bootstrap.urls.cancel} method="post" onSubmit={submitMutation}><input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="event_id" value={cancelDraft.event.id} /><input type="hidden" name="event_transfer[original_date]" value={cancelDraft.date} /><input type="hidden" name="semester_id" value={bootstrap.context.semesterId ?? ""} /><input type="hidden" name="faculty_id" value={bootstrap.context.facultyId ?? ""} /><input type="hidden" name="group_semester_id" value={bootstrap.context.groupSemesterId ?? ""} /><input type="hidden" name="left_date" value={bootstrap.context.leftDate} /><input type="hidden" name="right_date" value={bootstrap.context.rightDate} /><label>Причина<input type="text" name="event_transfer[reason]" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} maxLength={500} /></label>{bootstrap.feedback.alert && <p role="alert" className="system-feedback is-error">{bootstrap.feedback.alert}</p>}<footer><button className="button button-tertiary" type="button" onClick={() => setCancelDraft(null)}>Назад</button><button className="button button-danger" type="submit" disabled={pending}>Отменить занятие</button></footer></form></>}
    </dialog>

    <dialog ref={batchDialog} className="lesson-transfer-react-dialog" aria-labelledby="batch-transfer-title" onCancel={(event) => { event.preventDefault(); setBatchOpen(false) }} onClose={() => setBatchOpen(false)}>
      <header><div><h2 id="batch-transfer-title">Перенести выбранные занятия</h2><p>Время пары сохранится</p></div><button className="icon-button" type="button" aria-label="Закрыть" onClick={() => setBatchOpen(false)}><X size={18} aria-hidden="true" /></button></header>
      <ol className="lesson-transfer-react-batch-list">{selection.map((item) => <li key={occurrenceKey(item.event.id, item.sourceDate)}>{item.event.label} · {item.sourceDate} → {item.sourceDate === leftDate ? rightDate : leftDate} · пара {item.event.timeSlotId}</li>)}</ol>
      {(batchError || bootstrap.feedback.alert) && <p role="alert" className="system-feedback is-error">{batchError || bootstrap.feedback.alert}</p>}
      <form action={bootstrap.urls.batch} method="post" onSubmit={submitMutation}><input type="hidden" name="authenticity_token" value={csrfToken()} /><input type="hidden" name="semester_id" value={bootstrap.context.semesterId ?? ""} /><input type="hidden" name="faculty_id" value={bootstrap.context.facultyId ?? ""} /><input type="hidden" name="group_semester_id" value={bootstrap.context.groupSemesterId ?? ""} /><input type="hidden" name="left_date" value={bootstrap.context.leftDate} /><input type="hidden" name="right_date" value={bootstrap.context.rightDate} />{selection.map((item) => <span key={occurrenceKey(item.event.id, item.sourceDate)}><input type="hidden" name="batch[moves][][event_id]" value={item.event.id} /><input type="hidden" name="batch[moves][][source_date]" value={item.sourceDate} /><input type="hidden" name="batch[moves][][target_date]" value={item.sourceDate === leftDate ? rightDate : leftDate} /></span>)}<label>Причина<input type="text" name="batch[reason]" value={batchReason} onChange={(event) => setBatchReason(event.target.value)} maxLength={500} /></label><footer><button className="button button-tertiary" type="button" onClick={() => setBatchOpen(false)}>Отмена</button><button className="button button-primary" type="submit" disabled={pending || Boolean(batchError)}><ArrowLeftRight size={16} aria-hidden="true" />Сохранить переносы</button></footer></form>
    </dialog>
  </div>
}

function AssignmentPicker({ kind, title, query, onQuery, results, selected, onToggle, status }: {
  kind: CandidateKind; title: string; query: string; onQuery: (value: string) => void; results: Assignment[]; selected: Assignment[]; onToggle: (row: Assignment) => void; status: string
}) {
  return <fieldset className="lesson-transfer-react-assignment"><legend>{title}</legend><div className="lesson-transfer-react-assignment__selected">{selected.length ? selected.map((item) => <button type="button" className="lesson-transfer-react-chip" key={item.id} onClick={() => onToggle(item)} aria-label={`Убрать ${item.label}`}><span>{item.label}</span><X size={14} aria-hidden="true" /></button>) : <span>{kind === "teachers" ? "Без преподавателя" : "Без аудитории"}</span>}</div><details><summary><Search size={15} aria-hidden="true" />Найти {kind === "teachers" ? "преподавателя" : "аудиторию"}</summary><label><span className="visually-hidden">{kind === "teachers" ? "Найти преподавателя" : "Найти аудиторию"}</span><input type="search" value={query} onChange={(event) => onQuery(event.target.value)} maxLength={120} autoComplete="off" placeholder="Введите не менее трёх символов" /></label>{query.trim().length >= 3 && <div className="lesson-transfer-react-results">{results.map((item) => <button key={item.id} type="button" aria-pressed={selected.some((current) => current.id === item.id)} onClick={() => onToggle(item)}><strong>{item.label}</strong>{item.detail && <small>{item.detail}</small>}</button>)}</div>}</details><p className="lesson-transfer-react-assignment__status" role="status" aria-live="polite">{status}</p></fieldset>
}
