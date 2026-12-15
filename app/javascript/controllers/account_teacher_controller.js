import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["input", "id", "selected", "searchForm"]

  submitSoon() {
    clearTimeout(this.timeout)
    if (this.inputTarget.value.trim().length < 3) return

    this.timeout = setTimeout(() => this.searchFormTarget.requestSubmit(), 350)
  }

  choose(event) {
    const { id, label } = event.params
    this.idTarget.value = id
    this.idTarget.dispatchEvent(new Event("input", { bubbles: true }))
    this.inputTarget.value = label
    this.selectedTarget.textContent = `Выбран преподаватель: ${label}`
  }
}
