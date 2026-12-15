import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["form", "selected"]

  choose(event) {
    const { id, label, kind } = event.params
    if (!id || !kind || !["faculty", "kafedra"].includes(kind)) return

    const name = `account[scopes][][${kind}_id]`
    const duplicate = [...this.formTarget.elements].some((element) => element.name === name && element.value === String(id))
    if (duplicate) {
      this.announce("Эта область доступа уже выбрана")
      return
    }

    const input = document.createElement("input")
    input.type = "hidden"
    input.name = name
    input.value = id
    this.selectedTarget.append(input)

    const chip = document.createElement("span")
    chip.className = "account-scope-picker__chip"
    chip.textContent = label
    chip.dataset.scopeId = String(id)
    chip.dataset.scopeKind = kind
    chip.dataset.accountScopeKind = kind
    chip.append(this.removeButton(label, id, kind))
    this.selectedTarget.append(chip)
    this.formTarget.dispatchEvent(new Event("input", { bubbles: true }))
    this.announce(`Добавлено в выбор: ${label}`)
  }

  remove(event) {
    const { id, kind, label } = event.params
    if (!id || !kind) return

    const name = `account[scopes][][${kind}_id]`
    const input = [...this.formTarget.elements].find((element) => element.name === name && element.value === String(id))
    input?.remove()
    event.currentTarget.closest(".account-scope-picker__chip")?.remove()
    this.formTarget.dispatchEvent(new Event("input", { bubbles: true }))
    this.announce(`Удалено из выбора: ${label || "область доступа"}`)
  }

  removeButton(label, id, kind) {
    const button = document.createElement("button")
    button.type = "button"
    button.textContent = "×"
    button.setAttribute("aria-label", `Удалить область доступа: ${label}`)
    button.dataset.action = "account-scope-picker#remove"
    button.dataset.accountScopePickerIdParam = String(id)
    button.dataset.accountScopePickerKindParam = kind
    button.dataset.accountScopePickerLabelParam = label
    return button
  }

  announce(message) {
    this.selectedTarget.setAttribute("aria-label", message)
  }
}
