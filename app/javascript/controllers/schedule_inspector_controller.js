import { Controller } from "@hotwired/stimulus"

// Keep the timetable readable while the selected lesson is edited in its own sheet.
export default class extends Controller {
  static values = { dirty: Boolean }

  connect() {
    this.dirty = this.dirtyValue
    this.closeLink = this.element.querySelector(".planner-inspector__close")
    this.markDirty = (event) => {
      if (event.target.matches('input[type="search"]:not([name])')) return
      this.dirty = true
    }
    this.onCancel = (event) => {
      event.preventDefault()
      if (this.canLeave()) window.location.assign(this.closeLink.href)
    }
    this.element.addEventListener("input", this.markDirty)
    this.element.addEventListener("change", this.markDirty)
    this.element.addEventListener("cancel", this.onCancel)
    queueMicrotask(() => {
      if (this.element.isConnected && !this.element.open) this.element.showModal()
    })
  }

  disconnect() {
    this.element.removeEventListener("input", this.markDirty)
    this.element.removeEventListener("change", this.markDirty)
    this.element.removeEventListener("cancel", this.onCancel)
  }

  close(event) {
    if (!this.canLeave()) event.preventDefault()
  }

  canLeave() {
    return !this.dirty || window.confirm("Есть несохранённые изменения. Закрыть редактор и отменить их?")
  }
}
