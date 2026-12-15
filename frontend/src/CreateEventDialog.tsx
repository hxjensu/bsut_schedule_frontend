import { useEffect, useRef, useState, type FormEvent } from "react"
import type { LoadEntry, PlannerCommand, PlannerGroup, ScheduleBootstrap, ScheduleEvent } from "./types"
import { formatGroupLabel } from "./groupDisplay"

type CandidateEvent = Pick<ScheduleEvent, "id" | "load_requirement_id" | "specific_date" | "day" | "time_slot_id" | "week_type_id" | "week" | "status" | "subgroup" | "teacher_ids" | "room_ids">
type StreamCandidate = { group_id: number; id: number; matching_assignments: boolean; remaining: number; events: CandidateEvent[] }

export function CreateEventDialog({ bootstrap, draft, day, period, events, saving, onClose, onStage }: {
  bootstrap: ScheduleBootstrap
  draft: { load: LoadEntry; group: PlannerGroup; slotId: number; week: "odd" | "even" | "both" }
  day: number
  period: string
  events: ScheduleEvent[]
  saving: boolean
  onClose: () => void
  onStage: (commands: PlannerCommand[], title: string) => void
}) {
  const { load, group, slotId } = draft
  const applicableWeeks = bootstrap.catalog.weeks.filter((week) => period === "semester" ? ["both", "odd", "even"].includes(week.code) : week.code === period)
  const [weekId, setWeekId] = useState(() => (applicableWeeks.find((week) => week.code === draft.week) || applicableWeeks[0] || bootstrap.catalog.weeks[0])?.id || 0)
  const [teacherIds, setTeacherIds] = useState<number[]>(load.teacher_ids)
  const [roomIds, setRoomIds] = useState<number[]>(load.room_ids)
  const [subgroup, setSubgroup] = useState(0)
  const [specificDate, setSpecificDate] = useState("")
  const [streamGroups, setStreamGroups] = useState<number[]>([])
  const [removeConflicts, setRemoveConflicts] = useState<number[]>([])
  const [candidates, setCandidates] = useState<StreamCandidate[]>([])
  const isLecture = /лек|lecture/i.test(load.activity)
  const [candidateState, setCandidateState] = useState<"loading" | "ready" | "error">(() => isLecture && load.teacher_ids.length > 0 && load.room_ids.length > 0 && period === "semester" ? "loading" : "ready")
  const [error, setError] = useState("")
  const dialogRef = useRef<HTMLDialogElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const actualWeek = bootstrap.catalog.weeks.find((week) => week.id === weekId)?.code || draft.week
  const slot = bootstrap.catalog.slots.find((item) => item.id === slotId)
  const selectedPeriod = bootstrap.catalog.periods.find((item) => item.kind === period)
  const toggle = (values: number[], id: number, update: (next: number[]) => void) => update(values.includes(id) ? values.filter((value) => value !== id) : [...values, id])
  const occupied = (list: CandidateEvent[], subgroupNumber = 0) => list.filter((item) =>
    item.day === day && item.time_slot_id === slotId && item.status !== "cancelled" &&
    (actualWeek === "both" || item.week === "both" || item.week === actualWeek) &&
    (!item.specific_date || item.specific_date === specificDate) && (!subgroupNumber || !item.subgroup || item.subgroup === subgroupNumber)
  )
  const groupEvents = events.filter((item) => item.group_id === group.id)
  const subgroupHours = (number: number) => {
    if (load.split_strategy !== "SEPARATE" || !Object.keys(load.subgroup_hours || {}).length) return load.remaining
    const balance = load.subgroup_hours[String(number)]
    return Math.max(0, Number(balance?.control_sum || 0))
  }
  const subgroupCost = actualWeek === "both" ? load.hours_per_event : load.hours_per_event / 2

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const activeElement = document.activeElement
    returnFocusRef.current = activeElement instanceof HTMLElement && !dialog.contains(activeElement) ? activeElement : null
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
      const returnFocus = returnFocusRef.current
      if (returnFocus) window.requestAnimationFrame(() => {
        if (returnFocus.isConnected && !returnFocus.matches(":disabled,[aria-disabled='true']")) returnFocus.focus({ preventScroll: true })
      })
    }
  }, [])

  useEffect(() => {
    if (!isLecture || !load.teacher_ids.length || !load.room_ids.length || period !== "semester") return
    const controller = new AbortController()
    const url = new URL(bootstrap.urls.catalog, window.location.origin)
    url.searchParams.set("kind", "stream")
    url.searchParams.set("department_id", String(load.department_id))
    url.searchParams.set("semester_id", String(bootstrap.context.semesterId || ""))
    url.searchParams.set("requirement_id", String(load.id))
    fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Не удалось проверить расписание групп потока.")
        return response.json() as Promise<{ groups: StreamCandidate[] }>
      })
      .then((result) => { setCandidates(result.groups || []); setCandidateState("ready") })
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return
        setCandidateState("error")
      })
    return () => controller.abort()
  }, [bootstrap.context.semesterId, bootstrap.urls.catalog, isLecture, load.department_id, load.id, load.room_ids.length, load.teacher_ids.length, period])

  const submit = (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault()
    setError("")
    if (!weekId) { setError("Тип недели для выбранного периода не настроен."); return }
    if (period !== "semester" && !specificDate) { setError("Укажите дату занятия."); return }
    const groupIds = [group.id, ...streamGroups]
    if (subgroup && groupIds.length > 1) { setError("Для подгруппы создайте занятие отдельно для каждой группы. Поток доступен для всей группы."); return }
    const baseBusy = occupied(groupEvents, subgroup)
    const busyGroups = groupIds.filter((id) => {
      if (removeConflicts.includes(id)) return false
      if (id === group.id) return baseBusy.length > 0
      const candidate = candidates.find((item) => item.group_id === id)
      return Boolean(candidate && occupied(candidate.events).length)
    })
    if (busyGroups.length) {
      const other = subgroup === 1 ? 2 : 1
      setError(subgroup && busyGroups.includes(group.id) && !occupied(groupEvents, other).length
        ? "Подгруппа " + subgroup + " уже занята. Выберите подгруппу " + other + "."
        : "Заняты группы: " + busyGroups.map((id) => { const item = bootstrap.catalog.groups.find((candidate) => candidate.id === id); return item ? formatGroupLabel(item.label, item.course, item.funding_basis) : formatGroupLabel(group.label, group.course, group.funding_basis) }).join(", ") + ". Снимите группы или отметьте удаление конфликтующих занятий.")
      return
    }
    const removed = groupIds.filter((id) => removeConflicts.includes(id)).flatMap((id) => {
      if (id === group.id) return occupied(groupEvents, subgroup)
      const candidate = candidates.find((item) => item.group_id === id)
      return candidate ? occupied(candidate.events) : []
    })
    const deletions = removed.map((event) => ({ operation: "delete" as const, id: event.id }))
    const loadIds = groupIds.map((id) => id === group.id ? load.id : candidates.find((candidate) => candidate.group_id === id)?.id).filter((id): id is number => Boolean(id))
    if (loadIds.length !== groupIds.length) { setError("Для одной из выбранных групп не найдена соответствующая нагрузка."); return }
    const attributes = {
      day_of_week: day,
      time_slot_id: slotId,
      call_number: slot?.call_number,
      week_type_id: weekId,
      week_type_code: actualWeek,
      week_type_recommendation: actualWeek,
      room_id: roomIds[0] || null,
      event_room_ids: roomIds.slice(1),
      teacher_on_kafedra_ids: teacherIds,
      group_semester_ids: groupIds,
      load_requirement_ids: loadIds,
      subgroup_number: subgroup,
      ...(specificDate ? { specific_date: specificDate } : {})
    }
    const shared = isLecture && teacherIds.length > 0 && roomIds.length > 0 && subgroup === 0 && !specificDate && ["both", "odd", "even"].includes(actualWeek)
    const command: PlannerCommand = groupIds.length > 1
      ? { operation: "stream", attributes }
      : shared
        ? { operation: "shared", attributes }
        : { operation: "create", attributes: { load_requirement_id: load.id, day_of_week: day, time_slot_id: slotId, week_type_id: weekId, subgroup_number: subgroup, teacher_on_kafedra_ids: teacherIds, room_id: roomIds[0] || null, event_room_ids: roomIds.slice(1), status: "scheduled", ...(specificDate ? { specific_date: specificDate } : {}) } }
    onStage([...deletions, command], "Создать занятие «" + load.subject + "»")
  }

  const baseBusy = occupied(groupEvents, subgroup)
  const otherSubgroups = [1, 2].filter((number) => !occupied(groupEvents, number).length && subgroupHours(number) >= subgroupCost)
  return <dialog className="bulk-edit-dialog create-event-dialog" ref={dialogRef} aria-labelledby="create-event-title" onCancel={(event) => { event.preventDefault(); onClose() }} onClose={onClose}>
    <header><div><h2 id="create-event-title">Создать занятие</h2><p>{formatGroupLabel(group.label, group.course, group.funding_basis)} · {load.subject} · День {day} · {slot?.call_number} пара</p></div><button className="icon-button" type="button" aria-label="Закрыть редактор" onClick={onClose}>×</button></header>
    <form onSubmit={submit} aria-busy={saving || candidateState === "loading"}>
      <div className="bulk-edit-fields">
        <label>Тип недели<select value={weekId} onChange={(event) => setWeekId(Number(event.target.value))} disabled={saving}><option value={0}>Выберите тип недели</option>{applicableWeeks.map((week) => <option key={week.id} value={week.id}>{week.label}</option>)}</select></label>
        {period !== "semester" && <label>Дата занятия<input type="date" value={specificDate} min={selectedPeriod?.start || undefined} max={selectedPeriod?.end || undefined} onChange={(event) => setSpecificDate(event.target.value)} required disabled={saving} /></label>}
        {load.split_strategy === "SEPARATE" && <label>Подгруппа<select value={subgroup} onChange={(event) => setSubgroup(Number(event.target.value))} disabled={saving || streamGroups.length > 0}><option value={0}>Вся группа</option>{[1, 2].map((number) => <option key={number} value={number} disabled={!otherSubgroups.includes(number)}>Подгруппа {number}{otherSubgroups.includes(number) ? " · свободна" : " · недоступна"}</option>)}</select></label>}
        <fieldset><legend>Преподаватели</legend>{load.teacher_options.length ? load.teacher_options.map((teacher) => <label className="check-option" key={teacher.id}><input type="checkbox" checked={teacherIds.includes(teacher.id)} onChange={() => toggle(teacherIds, teacher.id, setTeacherIds)} disabled={saving} /><span>{teacher.label}</span></label>) : <p className="section-empty">Варианты преподавателей не загружены.</p>}</fieldset>
        <fieldset><legend>Аудитории</legend>{load.room_options.length ? load.room_options.map((room) => <label className="check-option" key={room.id}><input type="checkbox" checked={roomIds.includes(room.id)} onChange={() => toggle(roomIds, room.id, setRoomIds)} disabled={saving} /><span>{room.label}</span></label>) : <p className="section-empty">Варианты аудиторий не загружены.</p>}</fieldset>
      </div>
      {baseBusy.length > 0 && <p className="notice-callout" role="status">В этой ячейке уже есть занятие. Выберите свободную подгруппу или другое время.</p>}
      {isLecture && period === "semester" && <fieldset className="create-stream-options"><legend>Группы поточной лекции</legend>
        {candidateState === "loading" && <p role="status">Проверяем расписание подходящих групп…</p>}
        {candidateState === "error" && <p className="inline-error" role="alert">Не удалось проверить группы потока. Можно создать занятие только для выбранной группы.</p>}
        {candidateState === "ready" && candidates.filter((candidate) => candidate.group_id !== group.id).map((candidate) => {
          const candidateGroup = bootstrap.catalog.groups.find((item) => item.id === candidate.group_id)
          if (!candidateGroup) return null
    const existing = candidate.events.some((event) => event.specific_date == null && event.day === day && event.time_slot_id === slotId && event.week_type_id === weekId && event.subgroup === 0 && event.status !== "cancelled" && JSON.stringify([...event.teacher_ids].sort()) === JSON.stringify([...teacherIds].sort()) && JSON.stringify([...event.room_ids].sort()) === JSON.stringify([...roomIds].sort()))
          const busyEvents = occupied(candidate.events)
          if (existing) return <label className="check-option" key={candidate.group_id}><input type="checkbox" checked disabled /><span>{formatGroupLabel(candidateGroup.label, candidateGroup.course, candidateGroup.funding_basis)} · уже в потоке</span></label>
          return <div key={candidate.group_id} className="create-stream-candidate"><label className="check-option"><input type="checkbox" checked={streamGroups.includes(candidate.group_id)} onChange={() => toggle(streamGroups, candidate.group_id, setStreamGroups)} disabled={saving} /><span>{formatGroupLabel(candidateGroup.label, candidateGroup.course, candidateGroup.funding_basis)}{busyEvents.length ? " · время занято" : ""}</span></label>{busyEvents.length > 0 && <label className="check-option is-conflict"><input type="checkbox" checked={removeConflicts.includes(candidate.group_id)} onChange={() => toggle(removeConflicts, candidate.group_id, setRemoveConflicts)} disabled={saving} /><span>Удалить занятое занятие при сохранении</span></label>}</div>
        })}
        {candidateState === "ready" && !candidates.length && <p className="section-empty">Других групп с совпадающими назначениями нагрузки нет.</p>}
      </fieldset>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer className="bulk-edit-actions"><button className="button button-tertiary" type="button" onClick={onClose} disabled={saving}>Отмена</button><button className="button button-primary" type="submit" disabled={saving || !bootstrap.permissions.canCreateLessons || candidateState === "loading"}>{saving ? "Сохраняем…" : "Продолжить"}</button></footer>
    </form>
  </dialog>
}
