import { Controller } from "@hotwired/stimulus"

// Enhances the teacher search form with debounced auto-submit and a clear
// button. The form is a plain GET <form>, so with JS disabled it still works
// via the browser's native submit on Enter -- this controller only shortens
// the loop for visitors who have JS.
export default class extends Controller {
  static targets = ["input", "clear"]

  connect() {
    this.toggleClear()
    this.restoreFocus()
  }

  disconnect() {
    window.clearTimeout(this.timeout)
  }

  submitSoon(event) {
    if (event?.isComposing) return

    this.toggleClear()
    window.clearTimeout(this.timeout)
    const value = this.inputTarget.value
    this.timeout = window.setTimeout(() => {
      if (!this.hasInputTarget || this.inputTarget.value !== value) return
      this.rememberFocus()
      this.element.requestSubmit()
    }, 500)
  }

  clear() {
    this.inputTarget.value = ""
    this.toggleClear()
    this.rememberFocus()
    this.element.requestSubmit()
  }

  rememberFocus() {
    if (!this.hasInputTarget) return

    window.__entitySearchFocus = {
      name: this.inputTarget.name,
      value: this.inputTarget.value,
      selectionStart: this.inputTarget.selectionStart,
      selectionEnd: this.inputTarget.selectionEnd,
      formId: this.element.id || null,
      expiresAt: Date.now() + 5000
    }
  }

  restoreFocus() {
    const state = window.__entitySearchFocus
    if (!state || state.expiresAt < Date.now() || !this.hasInputTarget) return
    if (this.inputTarget.name !== state.name || this.inputTarget.value !== state.value) return
    if (state.formId && this.element.id !== state.formId) return

    window.requestAnimationFrame(() => {
      if (!this.hasInputTarget) return
      if (document.activeElement && document.activeElement !== document.body) {
        delete window.__entitySearchFocus
        return
      }
      this.inputTarget.focus({ preventScroll: true })
      if (Number.isInteger(state.selectionStart)) {
        this.inputTarget.setSelectionRange(state.selectionStart, state.selectionEnd)
      }
      delete window.__entitySearchFocus
    })
  }

  toggleClear() {
    if (!this.hasClearTarget) return
    this.clearTarget.classList.toggle("is-visible", Boolean(this.inputTarget.value))
  }
}
