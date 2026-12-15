import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  connect() {
    this.keepActiveItemVisible = this.keepActiveItemVisible.bind(this)
    window.addEventListener("resize", this.keepActiveItemVisible)
    this.keepActiveItemVisible()
  }

  disconnect() {
    window.removeEventListener("resize", this.keepActiveItemVisible)
  }

  keepActiveItemVisible() {
    if (!window.matchMedia("(max-width: 680px)").matches) return

    const activeItem = this.element.querySelector('[aria-current="page"]')
    if (!activeItem) return

    const navigation = this.element.getBoundingClientRect()
    const active = activeItem.getBoundingClientRect()
    const leftEdge = navigation.left + 8
    const rightEdge = navigation.right - 8

    if (active.right > rightEdge) {
      this.element.scrollLeft += active.right - rightEdge
    } else if (active.left < leftEdge) {
      this.element.scrollLeft -= leftEdge - active.left
    }
  }
}
