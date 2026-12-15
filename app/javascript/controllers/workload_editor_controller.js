import { Controller } from "@hotwired/stimulus"

// Server-rendered workload editors behave like a side sheet after navigation.
// Give keyboard and assistive technology users the same entry and escape path
// as the native admin sheets without changing the form submission contract.
export default class extends Controller {
  connect() {
    this.form = this.element.querySelector("form:not([method='get'])") || this.element.querySelector("form")
    this.initialState = this.form ? new FormData(this.form) : null
    this.submitted = false
    this.handleKeydown = (event) => {
      if (event.key === "Tab") {
        this.keepFocusInside(event)
        return
      }
      if (event.key !== "Escape") return

      event.preventDefault()
      if (this.isDirty() && !window.confirm("Есть несохранённые изменения. Закрыть редактор без сохранения?")) return
      this.element.querySelector("header a[aria-label]")?.click()
    }

    this.element.addEventListener("keydown", this.handleKeydown)
    this.form?.addEventListener("submit", () => { this.submitted = true })
    queueMicrotask(() => {
      if (!this.element.isConnected) return
      this.element.querySelector("header a[aria-label], input:not([type=hidden]), select, textarea, button")?.focus()
    })
  }

  disconnect() {
    this.element.removeEventListener("keydown", this.handleKeydown)
  }

  isDirty() {
    if (!this.form || !this.initialState || this.submitted) return false

    const current = new FormData(this.form)
    const keys = new Set([...this.initialState.keys(), ...current.keys()])
    return [...keys].some((key) => {
      const before = this.initialState.getAll(key).map(String)
      const after = current.getAll(key).map(String)
      return before.length !== after.length || before.some((value, index) => value !== after[index])
    })
  }

  keepFocusInside(event) {
    const focusable = [...this.element.querySelectorAll(
      "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
    )].filter((node) => node.getClientRects().length > 0)
    if (focusable.length === 0) return

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
}
