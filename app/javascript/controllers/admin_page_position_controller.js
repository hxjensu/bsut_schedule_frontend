import { Controller } from "@hotwired/stimulus"

const STORAGE_KEY = "admin.legacy-page-position.v1"
const SCROLLABLE_SECTIONS = [
  ".resource-table-card", ".resource-table", ".holiday-calendar__grid",
  ".week-parity-list", ".teachers-directory-list", ".notice-table-wrap"
]

export default class extends Controller {
  connect() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY)
      sessionStorage.removeItem(STORAGE_KEY)
      if (!raw) return
      const snapshot = JSON.parse(raw)
      if (!snapshot || snapshot.pathname !== window.location.pathname ||
          !Number.isFinite(snapshot.top) || !Number.isFinite(snapshot.left) ||
          !Number.isFinite(snapshot.savedAt) || Date.now() - snapshot.savedAt > 60_000) return

      requestAnimationFrame(() => {
        window.scrollTo({ left: snapshot.left, top: snapshot.top, behavior: "auto" })
        if (!Array.isArray(snapshot.sections)) return
        snapshot.sections.forEach((section) => {
          if (!section || typeof section.selector !== "string" || !Number.isInteger(section.index) ||
              !Number.isFinite(section.top) || !Number.isFinite(section.left) ||
              !SCROLLABLE_SECTIONS.includes(section.selector)) return
          document.querySelectorAll(section.selector).item(section.index)?.scrollTo({
            left: section.left, top: section.top, behavior: "auto"
          })
        })
      })
    } catch {
      try { sessionStorage.removeItem(STORAGE_KEY) } catch { /* Storage may be unavailable. */ }
    }
  }

  remember() {
    try {
      const sections = SCROLLABLE_SECTIONS.flatMap((selector) =>
        Array.from(document.querySelectorAll(selector), (element, index) => ({
          selector, index, top: element.scrollTop, left: element.scrollLeft
        }))
      )
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
        pathname: window.location.pathname, top: window.scrollY, left: window.scrollX,
        savedAt: Date.now(), sections
      }))
    } catch { /* Navigation still works if session storage is unavailable. */ }
  }
}
