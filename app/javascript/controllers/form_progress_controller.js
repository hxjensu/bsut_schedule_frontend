import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["status"]

  connect() {
    this.pendingForms = new Map()
  }

  begin(event) {
    const form = event.target
    if (!(form instanceof HTMLFormElement) || this.pendingForms.has(form)) return

    const submitter = event.submitter instanceof HTMLElement ? event.submitter : null
    const pending = {
      submitter,
      wasDisabled: submitter?.hasAttribute("disabled") ?? false,
      spinner: null,
      revealTimer: null
    }
    this.pendingForms.set(form, pending)
    form.setAttribute("aria-busy", "true")
    pending.revealTimer = window.setTimeout(() => {
      if (!this.pendingForms.has(form)) return
      if (submitter?.isConnected) {
        pending.spinner = document.createElement("span")
        pending.spinner.className = "admin-form-spinner"
        pending.spinner.setAttribute("aria-hidden", "true")
        submitter.insertAdjacentElement("afterend", pending.spinner)
      }
      this.statusTarget.textContent = "Выполняется запрос…"
    }, 150)
  }

  start(event) {
    const form = event.target
    if (!(form instanceof HTMLFormElement)) return
    const pending = this.pendingForms.get(form)
    if (pending?.submitter) pending.submitter.disabled = true
  }

  finish(event) {
    const form = event.target
    if (form instanceof HTMLFormElement) this.finishForm(form)
  }

  reset() {
    for (const form of this.pendingForms.keys()) this.finishForm(form)
  }

  finishForm(form) {
    const pending = this.pendingForms.get(form)
    if (!pending) return

    window.clearTimeout(pending.revealTimer)
    pending.spinner?.remove()
    form.removeAttribute("aria-busy")
    if (pending.submitter && pending.submitter.isConnected) {
      pending.submitter.disabled = pending.wasDisabled
    }
    this.pendingForms.delete(form)
    if (this.pendingForms.size === 0) this.statusTarget.textContent = ""
  }
}
