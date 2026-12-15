import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["input", "option", "empty"]

  connect() {
    this.defaultEmptyMessage = this.emptyTarget.textContent
  }

  filter() {
    const query = this.inputTarget.value.trim().toLocaleLowerCase()
    let matches = 0
    let selected = 0

    this.optionTargets.forEach((option) => {
      const searchable = option.dataset.choiceFilterText ?? option.textContent
      const matchesQuery = !query || searchable.trim().toLocaleLowerCase().includes(query)
      const isSelected = Boolean(option.querySelector("input:checked") || option.classList.contains("is-selected"))
      option.hidden = !matchesQuery && !isSelected
      if (matchesQuery) matches += 1
      if (isSelected) selected += 1
    })

    this.emptyTarget.hidden = matches > 0
    this.emptyTarget.textContent = query && matches === 0 && selected > 0
      ? "Совпадений нет. Выбор не изменён."
      : this.defaultEmptyMessage
  }
}
