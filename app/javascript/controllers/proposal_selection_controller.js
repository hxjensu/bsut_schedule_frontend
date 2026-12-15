import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["checkbox", "count", "submit"]
  static values = { blocked: Boolean, runId: String, revision: String }

  connect() {
    this.restoreSelection()
    this.update()
  }

  update(event) {
    this.syncSubgroupSelections(event?.currentTarget)
    const selected = this.checkboxTargets.filter((checkbox) => checkbox.checked).length
    this.countTarget.textContent = this.blockedValue
      ? "Исправьте все ошибки черновика, чтобы выбрать занятия для публикации."
      : `Выбрано занятий: ${selected}.`
    this.submitTarget.disabled = this.blockedValue || selected === 0
    this.persistSelection()
  }

  selectionStorageKey() {
    return `schedule-generation-selection:${this.runIdValue}`
  }

  restoreSelection() {
    if (this.blockedValue || !this.runIdValue || !this.revisionValue) return

    try {
      const saved = JSON.parse(sessionStorage.getItem(this.selectionStorageKey()) || "null")
      if (!saved || saved.revision !== this.revisionValue || !Array.isArray(saved.keys)) {
        sessionStorage.removeItem(this.selectionStorageKey())
        return
      }
      const selectedKeys = new Set(saved.keys.map(String))
      this.checkboxTargets.forEach((checkbox) => {
        checkbox.checked = selectedKeys.has(checkbox.value)
      })
    } catch (_error) {
      sessionStorage.removeItem(this.selectionStorageKey())
    }
  }

  persistSelection() {
    if (!this.runIdValue || !this.revisionValue) return

    try {
      const keys = this.checkboxTargets.filter((checkbox) => checkbox.checked).map((checkbox) => checkbox.value)
      if (keys.length === 0) {
        sessionStorage.removeItem(this.selectionStorageKey())
      } else {
        sessionStorage.setItem(this.selectionStorageKey(), JSON.stringify({ revision: this.revisionValue, keys }))
      }
    } catch (_error) {
      // Selection persistence is a convenience; publishing remains available if storage is disabled.
    }
  }

  syncSubgroupSelections(changed) {
    const initialGroups = this.subgroupGroups(changed)
    if (!changed || initialGroups.size === 0) return

    const desired = changed.checked
    const groups = new Set(initialGroups)
    const synchronized = new Set([changed])
    let expanded = true
    while (expanded) {
      expanded = false
      this.checkboxTargets.forEach((checkbox) => {
        if (synchronized.has(checkbox)) return
        const checkboxGroups = this.subgroupGroups(checkbox)
        if (![...checkboxGroups].some((group) => groups.has(group))) return
        synchronized.add(checkbox)
        checkbox.checked = desired
        checkboxGroups.forEach((group) => {
          if (!groups.has(group)) {
            groups.add(group)
            expanded = true
          }
        })
      })
    }
  }

  subgroupGroups(checkbox) {
    try {
      return new Set(JSON.parse(checkbox?.dataset.subgroupGroups || "[]").map(String))
    } catch (_error) {
      return new Set()
    }
  }
}
