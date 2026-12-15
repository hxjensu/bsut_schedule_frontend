import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["select", "selected"]

  choose(event) {
    const { id: paramId, label: paramLabel } = event.params
    const id = paramId || event.currentTarget.value
    const label = paramLabel || event.currentTarget.closest("label")?.querySelector("span")?.textContent.trim()
    if (!id || !label) return

    if (this.selectTarget.tagName === "SELECT") {
      let option = [...this.selectTarget.options].find((candidate) => candidate.value === String(id))
      if (!option) {
        option = new Option(label, id)
        this.selectTarget.add(option)
      }
      this.selectTarget.value = String(id)
    } else {
      this.selectTarget.value = String(id)
    }
    this.selectedTarget.textContent = `Выбран преподаватель: ${label}`
  }
}
