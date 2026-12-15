import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static values = { draft: Object, positionKey: String }
  static targets = ["dialog", "heading", "description", "leftDate", "rightDate", "swapStatus", "swapCancel", "selection", "selectionToolbar", "selectionCount", "batchDialog", "batchPreview", "batchConflict", "batchForm", "batchFields", "batchSave", "moveForm", "swapForm", "eventId", "sourceDate", "targetDate", "targetSlot", "swapSourceId", "swapSourceDate", "swapTargetId", "swapTargetDate"]

  connect() {
    this.restorePosition()
    if (this.hasDraftValue && this.draftValue?.kind === "batch") this.restoreBatchDraft()
    else if (this.hasDraftValue && this.draftValue?.event_id) queueMicrotask(() => this.restoreDraft())
  }

  rememberPosition(event) {
    const form = event.target.closest("form")
    if (event.defaultPrevented || !form || form.method.toLowerCase() === "get" || !this.hasPositionKeyValue) return
    try {
      sessionStorage.setItem(`lesson-transfer-position:${this.positionKeyValue}`, JSON.stringify({
        top: window.scrollY,
        tables: [...this.element.querySelectorAll(".builder-table-wrap")].map((table) => [table.scrollLeft, table.scrollTop])
      }))
    } catch (_) { /* Navigation remains available when storage is disabled. */ }
  }

  restorePosition() {
    if (!this.hasPositionKeyValue) return
    try {
      const key = `lesson-transfer-position:${this.positionKeyValue}`
      const value = sessionStorage.getItem(key)
      if (!value) return
      sessionStorage.removeItem(key)
      const position = JSON.parse(value)
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!this.element.isConnected) return
        window.scrollTo(0, Number(position.top) || 0)
        this.element.querySelectorAll(".builder-table-wrap").forEach((table, index) => {
          table.scrollLeft = position.tables?.[index]?.[0] || 0
          table.scrollTop = position.tables?.[index]?.[1] || 0
        })
      }))
    } catch (_) { /* Ignore an expired or unavailable position snapshot. */ }
  }

  swapDates() {
    const left = this.leftDateTarget.value
    this.leftDateTarget.value = this.rightDateTarget.value
    this.rightDateTarget.value = left
    this.applyDates()
  }

  applyDates() {
    document.getElementById("lesson-transfer-context-form")?.requestSubmit()
  }

  confirmContextChange(event) {
    const changedDates = this.leftDateTarget.value !== this.leftDateTarget.defaultValue ||
      this.rightDateTarget.value !== this.rightDateTarget.defaultValue
    const changedCatalog = [...event.currentTarget.querySelectorAll('input[type="radio"]')]
      .some((input) => input.checked !== input.defaultChecked)
    if (!changedDates && !changedCatalog) return
    if (!this.selectedOccurrences().length && !this.swapSource) return

    if (!window.confirm("Выбранные занятия не сохранятся при смене дат или группы. Сменить контекст и снять выбор?")) {
      event.preventDefault()
    }
  }

  toggleSelection() {
    const count = this.selectedOccurrences().length
    this.selectionToolbarTarget.hidden = count === 0
    this.selectionCountTarget.textContent = `Выбрано занятий: ${count}`
  }

  clearSelection() {
    this.selectionTargets.forEach((input) => { input.checked = false })
    this.toggleSelection()
  }

  selectDay(event) {
    const date = event.currentTarget.dataset.date
    const inputs = this.selectionTargets.filter((input) => input.dataset.eventDate === date)
    const select = inputs.some((input) => !input.checked)
    inputs.forEach((input) => { input.checked = select })
    this.toggleSelection()
  }

  selectedOccurrences() {
    return this.selectionTargets.filter((input) => input.checked).map((input) => ({
      eventId: input.dataset.eventId,
      sourceDate: input.dataset.eventDate,
      slot: input.dataset.eventTimeSlot,
      label: input.dataset.eventLabel
    }))
  }

  previewBatch() {
    const selected = this.selectedOccurrences()
    if (!selected.length) return

    const left = this.leftDateTarget.value
    const right = this.rightDateTarget.value
    if (left === right) {
      this.swapStatusTarget.textContent = "Для переноса выберите две разные даты."
      return
    }
    if (left !== this.leftDateTarget.defaultValue || right !== this.rightDateTarget.defaultValue ||
        selected.some((item) => item.sourceDate !== left && item.sourceDate !== right)) {
      this.swapStatusTarget.textContent = "Сначала нажмите «Показать расписание», чтобы загрузить выбранные даты."
      return
    }

    const selectedKeys = new Set(selected.map((item) => `${item.eventId}:${item.sourceDate}`))
    const conflicts = []
    this.batchPreviewTarget.replaceChildren()
    this.batchFieldsTarget.replaceChildren()

    selected.forEach((item) => {
      const targetDate = item.sourceDate === left ? right : left
      const targetCell = [...this.element.querySelectorAll(".lesson-transfer-cell")].find((cell) =>
        cell.dataset.lessonTransferDragDateValue === targetDate && cell.dataset.lessonTransferDragTimeSlotValue === item.slot)
      const occupied = [...(targetCell?.querySelectorAll("button.lesson-transfer-event") || [])].some((event) =>
        !selectedKeys.has(`${event.dataset.eventId}:${targetDate}`))
      if (occupied) conflicts.push(`${item.label}: нужное время на ${targetDate} уже занято`)

      const entry = document.createElement("li")
      entry.textContent = `${item.label} · ${item.sourceDate} → ${targetDate} · пара ${item.slot}`
      this.batchPreviewTarget.append(entry)
      const fields = [["event_id", item.eventId], ["source_date", item.sourceDate], ["target_date", targetDate]]
      fields.forEach(([key, value]) => {
        const input = document.createElement("input")
        input.type = "hidden"
        input.name = `batch[moves][][${key}]`
        input.value = value
        this.batchFieldsTarget.append(input)
      })
    })

    this.batchConflictTarget.hidden = conflicts.length === 0
    this.batchConflictTarget.textContent = conflicts.length ? `Проверьте занятые ячейки: ${conflicts.join("; ")}.` : ""
    this.batchSaveTarget.disabled = conflicts.length > 0
    this.batchDialogTarget.showModal()
  }

  closeBatch() { this.batchDialogTarget.close() }

  restoreBatchDraft() {
    const draft = this.draftValue
    const moves = Array.isArray(draft.moves) ? draft.moves : []
    this.selectionTargets.forEach((input) => {
      input.checked = moves.some((move) => String(move.event_id) === input.dataset.eventId && move.source_date === input.dataset.eventDate)
    })
    this.toggleSelection()
    this.batchFormTarget.querySelector('[name="batch[reason]"]').value = draft.reason || ""
    this.previewBatch()
  }

  start(event) {
    const card = event.currentTarget
    this.clearSwapChoice()
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("application/x-lesson-occurrence", JSON.stringify({ id: card.dataset.eventId, date: card.dataset.eventDate, timeSlot: card.dataset.eventTimeSlot }))
    card.classList.add("is-dragging")
    this.element.querySelector("[data-transfer-trash]").hidden = false
  }

  finish(event) {
    event.currentTarget.classList.remove("is-dragging")
    const trash = this.element.querySelector("[data-transfer-trash]")
    trash.hidden = true
    trash.classList.remove("is-drop-target")
  }

  cancelLesson(event) {
    this.previewCancellation({ id: event.currentTarget.dataset.eventId, date: event.currentTarget.dataset.eventDate })
  }

  dropCancellation(event) {
    const source = this.payload(event)
    if (!source) return
    event.preventDefault()
    event.currentTarget.classList.remove("is-drop-target")
    this.previewCancellation(source)
  }

  previewCancellation(source) {
    const card = [...this.element.querySelectorAll(".lesson-transfer-event")].find((item) =>
      item.dataset.eventId === source.id && item.dataset.eventDate === source.date)
    if (!card) return
    const dialog = this.element.querySelector("#lesson-cancellation")
    dialog.querySelector('[name="event_id"]').value = source.id
    dialog.querySelector('[name="event_transfer[original_date]"]').value = source.date
    dialog.querySelector('[name="event_transfer[reason]"]').value = ""
    dialog.querySelector("[data-cancellation-summary]").textContent = `${card.dataset.eventLabel} · ${source.date}`
    this.application.getControllerForElementAndIdentifier(this.element, "admin-sheet").openById(dialog.id, card)
  }
  enter(event) { if (event.dataTransfer?.types.includes("application/x-lesson-occurrence")) event.currentTarget.classList.add("is-drop-target") }
  over(event) { if (event.dataTransfer?.types.includes("application/x-lesson-occurrence")) { event.preventDefault(); event.dataTransfer.dropEffect = "move" } }
  leave(event) { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.classList.remove("is-drop-target") }

  drop(event) {
    const source = this.payload(event)
    if (!source) return
    event.preventDefault()
    const cell = event.currentTarget
    cell.classList.remove("is-drop-target")
    const target = event.target.closest("button.lesson-transfer-event") || cell.querySelector("button.lesson-transfer-event")
    if (target?.dataset.eventId === source.id && target.dataset.eventDate === source.date) return
    this.prepare(source, cell, target)
  }

  edit(event) {
    const card = event.currentTarget
    if (this.swapSource) {
      const source = this.swapSource
      this.clearSwapChoice()
      if (source.id !== card.dataset.eventId || source.date !== card.dataset.eventDate) {
        this.prepare(source, card.closest(".lesson-transfer-cell"), card)
        return
      }
    }
    this.clearSwapChoice()
    this.prepare({ id: card.dataset.eventId, date: card.dataset.eventDate, timeSlot: card.dataset.eventTimeSlot }, card.closest(".lesson-transfer-cell"), null)
    if (card.dataset.originalDate) {
      this.descriptionTarget.hidden = false
      this.descriptionTarget.textContent = `Перенесено с ${card.dataset.originalDate}${card.dataset.originalTime ? `, ${card.dataset.originalTime}` : ""}. Изменения применяются к выбранной дате.`
    }
  }

  editCell(event) {
    if (event.target.closest(".lesson-transfer-event-card")) return
    const card = event.currentTarget.querySelector("button.lesson-transfer-event")
    if (card) this.edit({ currentTarget: card })
  }

  beginSwapFromEditor() {
    const id = this.eventIdTarget.value
    const date = this.sourceDateTarget.value
    const card = [...this.element.querySelectorAll(".lesson-transfer-event")].find((item) =>
      item.dataset.eventId === id && item.dataset.eventDate === date)
    this.swapSource = { id, date, timeSlot: card?.dataset.eventTimeSlot }
    this.dialogTarget.close()
    this.swapStatusTarget.textContent = `Выбрано занятие «${card?.dataset.eventLabel || "Занятие"}». Нажмите другое занятие для обмена.`
    this.swapCancelTarget.hidden = false
    card?.focus()
  }

  close() { this.dialogTarget.close() }

  clearSwapChoice() {
    this.swapSource = null
    if (this.hasSwapStatusTarget) this.swapStatusTarget.textContent = ""
    if (this.hasSwapCancelTarget) this.swapCancelTarget.hidden = true
  }

  restoreDraft() {
    const draft = this.draftValue
    const attrs = draft.attributes || {}
    const isSwap = draft.kind === "swap"
    this.moveFormTarget.hidden = isSwap
    this.swapFormTarget.hidden = !isSwap
    this.headingTarget.textContent = isSwap ? "Подтвердите обмен занятий" : "Подтвердите перенос занятия"
    this.descriptionTarget.textContent = isSwap ? "Занятая ячейка: занятия обменяются датой и временем одной серверной операцией." : "Занятие будет перенесено только на выбранную дату и время."
    this.descriptionTarget.hidden = !isSwap

    if (isSwap) {
      this.swapSourceIdTarget.value = draft.event_id
      this.swapSourceDateTarget.value = attrs.source_date || ""
      this.swapTargetIdTarget.value = attrs.target_event_id || ""
      this.swapTargetDateTarget.value = attrs.target_date || ""
      this.setValue(this.swapFormTarget, "swap[reason]", attrs.reason)
    } else {
      this.eventIdTarget.value = draft.event_id
      this.sourceDateTarget.value = attrs.original_date || ""
      this.targetDateTarget.value = attrs.new_date || ""
      this.targetSlotTarget.value = String(attrs.new_time_slot_id || "")
      this.setValue(this.moveFormTarget, "event_transfer[new_room_id]", attrs.new_room_id)
      this.setValue(this.moveFormTarget, "event_transfer[reason]", attrs.reason)
      this.loadAssignments({ id: String(draft.event_id), date: attrs.original_date }, attrs)
    }
    this.dialogTarget.showModal()
  }

  setValue(form, name, value) {
    const fields = [...form.querySelectorAll(`[name="${name}"]`)]
    if (value == null) return
    if (fields.some((field) => field.type === "radio")) {
      fields.forEach((field) => { field.checked = field.value === String(value) })
    } else {
      fields[0] && (fields[0].value = value)
    }
  }

  prepare(source, cell, target) {
    const previousError = this.dialogTarget.querySelector("[data-lesson-transfer-editor-error]")
    if (previousError) previousError.hidden = true
    const targetDate = cell.dataset.lessonTransferDragDateValue
    const targetSlot = cell.dataset.lessonTransferDragTimeSlotValue
    const isSwap = Boolean(target)
    this.moveFormTarget.reset()
    this.moveFormTarget.hidden = isSwap
    this.swapFormTarget.hidden = !isSwap
    this.headingTarget.textContent = isSwap ? "Обменять занятия" : (source.date === targetDate && source.timeSlot === targetSlot ? "Изменить занятие" : "Перенести занятие")
    this.descriptionTarget.textContent = isSwap ? "Занятая ячейка: занятия обменяются датой и временем одной серверной операцией." : "Занятие будет перенесено только на выбранную дату и время."
    this.descriptionTarget.hidden = !isSwap
    this.eventIdTarget.value = source.id
    this.sourceDateTarget.value = source.date
    this.targetDateTarget.value = targetDate
    this.targetSlotTarget.value = targetSlot
    this.swapSourceIdTarget.value = source.id
    this.swapSourceDateTarget.value = source.date
    this.swapTargetIdTarget.value = target?.dataset.eventId || ""
    this.swapTargetDateTarget.value = targetDate
    this.loadAssignments(source)
    this.dialogTarget.showModal()
  }

  loadAssignments(source, attributes = {}) {
    const card = [...this.element.querySelectorAll("button.lesson-transfer-event")].find((item) =>
      item.dataset.eventId === String(source.id) && item.dataset.eventDate === source.date)
    let choices = { teachers: [], rooms: [] }
    try { choices = JSON.parse(card?.dataset.assignmentChoices || "{}") } catch (_) { /* Save still validates assignments on the server. */ }
    const overrides = {}
    if (Array.isArray(attributes.new_teacher_on_kafedra_ids)) overrides.teachers = attributes.new_teacher_on_kafedra_ids
    if (Array.isArray(attributes.new_room_ids)) overrides.rooms = attributes.new_room_ids
    else if (attributes.new_room_id) overrides.rooms = [attributes.new_room_id]
    this.moveFormTarget.dispatchEvent(new CustomEvent("dated-assignments:load", { detail: { eventId: source.id, ...choices, overrides } }))
  }

  payload(event) {
    try {
      const raw = event.dataTransfer?.getData("application/x-lesson-occurrence")
      const value = JSON.parse(raw || "null")
      return value && /^\d+$/.test(value.id) && /^\d{4}-\d{2}-\d{2}$/.test(value.date) ? value : null
    } catch (_) { return null }
  }
}
