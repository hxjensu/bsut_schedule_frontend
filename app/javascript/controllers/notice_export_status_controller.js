import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static values = { url: String, pending: Boolean }

  connect() {
    if (this.pendingValue) this.timeout = window.setTimeout(() => window.location.assign(this.urlValue), 2500)
  }

  disconnect() { window.clearTimeout(this.timeout) }
}
