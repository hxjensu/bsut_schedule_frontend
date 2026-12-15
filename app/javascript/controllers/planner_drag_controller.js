import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static values = { url: String }

  start(event) {
    const id = event.currentTarget.dataset.loadId
    if (!id || event.currentTarget.getAttribute("draggable") !== "true") return
    event.dataTransfer.effectAllowed = "copy"
    event.dataTransfer.setData("application/x-load-requirement", id)
    event.currentTarget.classList.add("is-dragging")
    this.announce("Выбрана нагрузка. Выберите ячейку расписания.")
  }

  startEvent(event) {
    const id = event.currentTarget.dataset.eventId
    if (!id || event.currentTarget.getAttribute("draggable") !== "true") return
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("application/x-schedule-event", id)
    event.currentTarget.classList.add("is-dragging")
    this.announce("Выбрано занятие. Выберите новую ячейку расписания.")
  }

  finish(event) {
    event.currentTarget.classList.remove("is-dragging")
  }

  finishEvent(event) {
    event.currentTarget.classList.remove("is-dragging")
  }

  enter(event) {
    if (!this.acceptsLoad(event)) return
    event.currentTarget.classList.add("is-drop-target")
  }

  over(event) {
    if (!this.acceptsLoad(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
  }

  leave(event) {
    if (event.currentTarget.contains(event.relatedTarget)) return
    event.currentTarget.classList.remove("is-drop-target")
  }

  drop(event) {
    const eventId = this.eventId(event.dataTransfer)
    if (eventId && this.hasUrlValue) {
      event.preventDefault()
      event.currentTarget.classList.remove("is-drop-target")
      const destination = new URL(this.urlValue, window.location.origin)
      destination.searchParams.set("event", eventId)
      destination.searchParams.delete("selected_load")
      const link = event.currentTarget.querySelector(".planner-add")
      if (!link) return
      this.announce("Новая ячейка выбрана для переноса занятия. Открывается редактор.")
      link.href = destination.toString()
      link.click()
      return
    }

    const id = this.loadId(event.dataTransfer)
    if (!id || !/^\d+$/.test(id) || !this.hasUrlValue) return
    event.preventDefault()
    event.currentTarget.classList.remove("is-drop-target")
    const destination = new URL(this.urlValue, window.location.origin)
    destination.searchParams.set("selected_load", id)
    const link = event.currentTarget.querySelector(".planner-add")
    if (!link) return

    this.announce("Новая ячейка выбрана для размещения нагрузки. Открывается редактор.")
    link.href = destination.toString()
    link.click()
  }

  acceptsLoad(event) {
    const types = Array.from(event.dataTransfer?.types || [])
    return types.includes("application/x-load-requirement") || types.includes("application/x-schedule-event")
  }

  loadId(dataTransfer) {
    return dataTransfer.getData("application/x-load-requirement")
  }

  eventId(dataTransfer) {
    const id = dataTransfer.getData("application/x-schedule-event")
    return /^\d+$/.test(id) ? id : null
  }

  announce(message) {
    const status = this.element.closest(".planner-workspace")?.querySelector("[data-planner-drag-status]")
    if (status) status.textContent = message
  }
}
