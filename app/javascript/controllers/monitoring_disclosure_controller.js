import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.sync = () => {
      if (window.matchMedia("(max-width: 760px)").matches) this.element.removeAttribute("open")
      else this.element.setAttribute("open", "")
    }

    this.sync()
    window.addEventListener("resize", this.sync)
  }

  disconnect() {
    window.removeEventListener("resize", this.sync)
  }
}
