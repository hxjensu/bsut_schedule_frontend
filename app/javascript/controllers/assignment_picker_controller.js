import { Controller } from "@hotwired/stimulus"

// Keeps assignment selection visible and searchable while the form remains a
// normal server-rendered form. Dragging an item only checks its existing
// checkbox; the complete retained collection is still submitted together.
export default class extends Controller {
  static targets = ["query", "option", "status"]

  connect() {
    this.filter()
  }

  filter() {
    const query = this.queryTarget.value.trim().toLocaleLowerCase()
    let matchCount = 0

    this.optionTargets.forEach((option) => {
      const matches = !query || option.textContent.trim().toLocaleLowerCase().includes(query)
      const selected = option.querySelector("input[type='checkbox']")?.checked
      option.hidden = !matches && !selected
      if (matches) matchCount += 1
    })

    if (this.hasStatusTarget) {
      const selected = this.optionTargets.filter((option) => option.querySelector("input[type='checkbox']")?.checked).length
      this.statusTarget.textContent = query
        ? `Совпадений: ${matchCount} · выбрано: ${selected}`
        : `Доступно вариантов: ${this.optionTargets.length} · выбрано: ${selected}`
    }
  }

  dragStart(event) {
    const input = event.currentTarget.querySelector("input")
    if (!input) return

    event.dataTransfer.effectAllowed = "copy"
    event.dataTransfer.setData("application/x-workload-assignment", JSON.stringify({
      kind: this.element.dataset.assignmentKind,
      id: input.value
    }))
    event.currentTarget.classList.add("is-dragging")
  }

  dragEnd(event) {
    event.currentTarget.classList.remove("is-dragging")
  }

  drop(event) {
    const raw = event.dataTransfer.getData("application/x-workload-assignment")
    if (!raw) return

    let payload
    try { payload = JSON.parse(raw) } catch { return }
    if (payload.kind !== this.element.dataset.assignmentKind || !/^\d+$/.test(payload.id)) return

    const input = this.optionTargets.map((option) => option.querySelector("input"))
      .find((candidate) => candidate?.value === payload.id)
    if (!input) return

    event.preventDefault()
    input.checked = true
    input.dispatchEvent(new Event("change", { bubbles: true }))
  }

  allowDrop(event) {
    if (event.dataTransfer.types.includes("application/x-workload-assignment")) {
      event.preventDefault()
      event.dataTransfer.dropEffect = "copy"
    }
  }
}
