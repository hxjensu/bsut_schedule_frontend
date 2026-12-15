import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.select = this.element.querySelector("select")
    this.search = this.element.querySelector('input[type="search"]')
    const label = this.select.labels?.[0]?.textContent.trim()
    if (label) this.search.setAttribute("aria-label", `Поиск: ${label}`)
  }

  filter() {
    const query = this.search.value.trim().toLocaleLowerCase("ru")
    let matches = 0
    for (const option of this.select.options) {
      const match = option.textContent.toLocaleLowerCase("ru").includes(query)
      // Retain the committed choice visibly, even when searching for another.
      option.hidden = !match && !option.selected
      if (match && !option.disabled) matches += 1
    }
    this.element.querySelector(".admin-selection__empty").hidden = matches > 0
  }
}
