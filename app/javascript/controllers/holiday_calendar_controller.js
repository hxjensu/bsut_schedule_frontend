import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["day", "newDate", "newDateLabel", "newMakeup", "makeup"]

  openDate(event) {
    const holidayId = event.currentTarget.dataset.holidayId
    if (holidayId) {
      this.openSheet(`holiday-editor-${holidayId}`, event.currentTarget)
      return
    }

    const date = event.currentTarget.dataset.date
    this.newDateTarget.value = date
    this.newMakeupTarget.value = ""
    this.newDateLabelTarget.textContent = this.format(date)
    this.openSheet("new-holiday-editor", event.currentTarget)
  }

  edit(event) {
    event.preventDefault()
    const entry = event.currentTarget
    this.openSheet(`holiday-editor-${entry.dataset.holidayId}`, entry)
  }

  dragStart(event) {
    const entry = event.currentTarget
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("text/plain", entry.dataset.holidayId)
    entry.classList.add("is-dragging")
  }

  dragEnd(event) {
    event.currentTarget.classList.remove("is-dragging")
    this.dayTargets.forEach((day) => day.classList.remove("is-drop-target"))
  }

  allowDrop(event) {
    if (!event.dataTransfer.types.includes("text/plain")) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
    event.currentTarget.classList.add("is-drop-target")
  }

  drop(event) {
    const sourceId = event.dataTransfer.getData("text/plain")
    const target = event.currentTarget
    const date = target.dataset.date
    if (!sourceId || !date) return

    const sourceEntry = this.element.querySelector(`[data-holiday-id="${CSS.escape(sourceId)}"]`)
    if (!sourceEntry || sourceEntry.dataset.date === date || target.querySelector(".holiday-calendar__entry")) return

    event.preventDefault()
    const field = this.makeupTargets.find((input) => input.dataset.holidayId === sourceId)
    if (!field) return
    this.openSheet(`holiday-editor-${sourceId}`, sourceEntry)
    requestAnimationFrame(() => {
      field.value = date
      field.dispatchEvent(new Event("input", { bubbles: true }))
      field.dispatchEvent(new Event("change", { bubbles: true }))
    })
    target.classList.remove("is-drop-target")
  }

  openSheet(id, trigger) {
    const sheet = this.application.getControllerForElementAndIdentifier(this.element, "admin-sheet")
    sheet?.openById(id, trigger)
  }

  format(value) {
    const date = new Date(`${value}T12:00:00`)
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(date)
  }
}
