import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  scroll(event) {
    if (event.target !== this.element) return

    const maxScroll = this.element.scrollWidth - this.element.clientWidth
    if (maxScroll <= 0) return

    const current = this.element.scrollLeft
    const step = Math.max(48, Math.round(this.element.clientWidth * 0.8))
    const positions = {
      ArrowLeft: Math.max(0, current - step),
      ArrowRight: Math.min(maxScroll, current + step),
      Home: 0,
      End: maxScroll
    }
    const next = positions[event.key]

    if (next === undefined || next === current) return

    event.preventDefault()
    this.element.scrollLeft = next
  }
}
