import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["source", "destination", "status"]

  choose(event) {
    const date = event.currentTarget.dataset.date
    if (!this.sourceTarget.value || this.destinationTarget.value) {
      this.sourceTarget.value = date
      this.destinationTarget.value = ""
      this.statusTarget.textContent = "Теперь выберите дату, на которую нужно перенести занятия."
    } else if (date !== this.sourceTarget.value) {
      this.destinationTarget.value = date
      this.statusTarget.textContent = "Даты выбраны. Проверьте занятия перед переносом."
    }
    this.paint()
  }

  start(event) {
    const date = event.currentTarget.dataset.date
    event.dataTransfer.setData("application/x-group-day", date)
    event.dataTransfer.effectAllowed = "move"
  }

  over(event) {
    if (event.dataTransfer.types.includes("application/x-group-day")) event.preventDefault()
  }

  drop(event) {
    const source = event.dataTransfer.getData("application/x-group-day")
    const destination = event.currentTarget.dataset.date
    if (!/^\d{4}-\d{2}-\d{2}$/.test(source) || source === destination) return
    event.preventDefault()
    this.sourceTarget.value = source
    this.destinationTarget.value = destination
    this.statusTarget.textContent = "Даты выбраны. Проверьте занятия перед переносом."
    this.paint()
  }

  paint() {
    this.element.querySelectorAll("[data-day-transfer-date]").forEach((button) => {
      button.classList.toggle("is-source", button.dataset.date === this.sourceTarget.value)
      button.classList.toggle("is-destination", button.dataset.date === this.destinationTarget.value)
    })
    const preview = this.element.querySelector(".day-transfer__preview")
    if (preview) {
      preview.hidden = preview.dataset.source !== this.sourceTarget.value || preview.dataset.destination !== this.destinationTarget.value
    }
    this.element.querySelectorAll("[data-day-transfer-month]").forEach((link) => {
      const url = new URL(link.href)
      for (const [name, value] of [["day_source", this.sourceTarget.value], ["day_target", this.destinationTarget.value]]) {
        if (value) url.searchParams.set(name, value)
        else url.searchParams.delete(name)
      }
      link.href = url.toString()
    })
  }
}
