import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  filter(event) {
    const query = event.target.value.trim().toLocaleLowerCase("ru")
    for (const link of this.element.querySelectorAll("a")) {
      link.hidden = !link.classList.contains("is-active") && !link.textContent.toLocaleLowerCase("ru").includes(query)
    }
  }
}
