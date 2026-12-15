import { Controller } from "@hotwired/stimulus"

// Plays the wipe transition, then follows the link. Progressive enhancement:
// without JS the anchor navigates immediately and nothing is lost.
export default class extends Controller {
  static targets = ["layer", "label"]

  connect() {
    // Going Back after a navigation restores this page from the bfcache with
    // the DOM exactly as it was left -- wipe still open, covering the viewport.
    // Reset on restore so the visitor never lands on a dead, unclickable page.
    this.resetHandler = (event) => { if (event.persisted) this.reset() }
    window.addEventListener("pageshow", this.resetHandler)
    this.reset()
  }

  disconnect() {
    window.removeEventListener("pageshow", this.resetHandler)
    window.clearTimeout(this.navigationTimer)
  }

  reset() {
    if (!this.hasLayerTarget) return

    this.layerTarget.classList.remove("is-open")
    this.layerTarget.setAttribute("aria-hidden", "true")
  }

  enter(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return

    // Bail out BEFORE preventDefault if the wipe cannot be played, so the
    // anchor still navigates. Swallowing the click and then throwing leaves a
    // dead link -- strictly worse than having no JS at all.
    if (!this.hasLayerTarget || !this.hasLabelTarget) return

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    event.preventDefault()
    const href = event.currentTarget.getAttribute("href")

    this.labelTarget.textContent = event.params.label
    this.layerTarget.classList.add("is-open")
    this.layerTarget.setAttribute("aria-hidden", "false")

    this.navigationTimer = window.setTimeout(() => { window.location.href = href }, 280)
  }
}
