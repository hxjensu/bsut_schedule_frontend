import { Controller } from "@hotwired/stimulus"

// Turbo frames render the selected schedule in place. Keep the committed
// context shareable so reload and Back/Forward reopen the same group set.
export default class extends Controller {
  connect() {
    this.pendingURL = null
    this.requestHandler = (event) => {
      const requested = event.detail?.url
      if (!requested) return

      const next = new URL(requested, window.location.href)
      if (next.origin === window.location.origin && next.pathname === window.location.pathname) {
        this.pendingURL = next
      }
    }

    this.frameLoadHandler = (event) => {
      const responseUrl = event.detail?.fetchResponse?.response?.url || this.pendingURL?.toString()
      this.pendingURL = null
      if (!responseUrl || new URL(responseUrl).origin !== window.location.origin) return

      const next = new URL(responseUrl)
      if (next.pathname !== window.location.pathname || next.search !== window.location.search) {
        window.history.pushState(window.history.state, "", `${next.pathname}${next.search}${next.hash}`)
      }
    }

    this.element.addEventListener("turbo:before-fetch-request", this.requestHandler)
    this.element.addEventListener("turbo:frame-load", this.frameLoadHandler)
  }

  disconnect() {
    this.element.removeEventListener("turbo:before-fetch-request", this.requestHandler)
    this.element.removeEventListener("turbo:frame-load", this.frameLoadHandler)
  }
}
