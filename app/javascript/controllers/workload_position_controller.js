import { Controller } from "@hotwired/stimulus"

// Keep the operator's place when Turbo replaces the workload page or its frame.
export default class extends Controller {
  connect() {
    this.restore()
    this.beforeFrameRender = event => {
      if (event.target instanceof Element && event.target.contains(this.element)) this.save()
    }
    this.beforePageRender = () => this.save()
    this.beforePageHide = () => this.save()
    document.addEventListener("turbo:before-frame-render", this.beforeFrameRender)
    document.addEventListener("turbo:before-render", this.beforePageRender)
    window.addEventListener("pagehide", this.beforePageHide)
  }

  disconnect() {
    document.removeEventListener("turbo:before-frame-render", this.beforeFrameRender)
    document.removeEventListener("turbo:before-render", this.beforePageRender)
    window.removeEventListener("pagehide", this.beforePageHide)
  }

  contextScope() {
    const params = new URLSearchParams(window.location.search)
    return JSON.stringify([window.location.pathname, params.get("mode") || "faculty", params.get("semester_id"),
      params.get("faculty_id"), params.get("kafedra_id"), params.get("teacher_id"), params.get("q") || "",
      params.get("page") || "1", params.getAll("groups[]").sort()])
  }

  save() {
    const wrap = this.element.querySelector(".workload-table-wrap")
    const anchor = [...this.element.querySelectorAll("[data-workload-row-id]")].find(row => row.getBoundingClientRect().bottom > 0)
    const state = { scope: this.contextScope(), savedAt: Date.now(), x: window.scrollX, y: window.scrollY,
      tableLeft: wrap?.scrollLeft || 0, rowId: anchor?.dataset.workloadRowId, rowTop: anchor?.getBoundingClientRect().top }
    try { sessionStorage.setItem("workload-position", JSON.stringify(state)) } catch { /* Position is only a convenience. */ }
  }

  restore() {
    let state
    try { state = JSON.parse(sessionStorage.getItem("workload-position") || "null"); sessionStorage.removeItem("workload-position") } catch { return }
    if (!state || state.scope !== this.contextScope() || Date.now() - state.savedAt > 600000) return
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!this.element.isConnected) return
      window.scrollTo(state.x || 0, state.y || 0)
      const row = [...this.element.querySelectorAll("[data-workload-row-id]")].find(item => item.dataset.workloadRowId === state.rowId)
      if (row && state.rowTop != null) window.scrollBy(0, row.getBoundingClientRect().top - state.rowTop)
      const wrap = this.element.querySelector(".workload-table-wrap")
      if (wrap) wrap.scrollLeft = state.tableLeft || 0
    }))
  }
}
