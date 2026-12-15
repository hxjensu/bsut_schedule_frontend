import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["dialog"]
  static values = { openId: String }

  connect() {
    this.listeners = new AbortController()
    const options = { signal: this.listeners.signal }
    this.dirty = new WeakSet()
    this.dirtyPrompt = new WeakMap()
    this.dirtyPromptSiblings = new WeakMap()
    this.beforeCache = () => {
      this.dialogTargets.forEach((dialog) => {
        this.removeDirtyPrompt(dialog)
        this.dirty.delete(dialog)
        if (dialog.open) dialog.close()
      })
    }
    document.addEventListener("turbo:before-cache", this.beforeCache, options)
    this.dialogTargets.forEach((dialog) => {
      dialog.addEventListener("cancel", (event) => this.handleCancel(event, dialog), options)
      dialog.addEventListener("close", () => this.restoreFocus(dialog), options)
      const markDirty = (event) => {
        if (this.mutationForm(event.target)) this.dirty.add(dialog)
      }
      dialog.addEventListener("input", markDirty, options)
      dialog.addEventListener("change", markDirty, options)
      dialog.addEventListener("turbo:submit-end", (event) => {
        if (this.mutationForm(event.target) && event.detail.success) this.dirty.delete(dialog)
      }, options)
    })

    if (this.hasOpenIdValue && this.openIdValue) {
      queueMicrotask(() => {
        if (this.listeners.signal.aborted) return
        this.openById(this.openIdValue)
        if (this.activeDialog) this.dirty.add(this.activeDialog)
      })
    }
  }

  disconnect() {
    this.listeners.abort()
  }

  mutationForm(element) {
    const form = element.closest("form")
    return form && !["get", "dialog"].includes(form.method.toLowerCase()) ? form : null
  }

  open(event) {
    this.openById(event.params.id, event.currentTarget)
  }

  openById(id, trigger = null) {
    const dialog = this.dialogTargets.find((candidate) => candidate.id === id)
    if (!dialog) return

    const fallbackTrigger = [...this.element.querySelectorAll('[data-action~="admin-sheet#open"]')]
      .find((candidate) => candidate.dataset.adminSheetIdParam === id)
    this.activeTrigger = trigger || fallbackTrigger || null
    this.activeDialog = dialog
    this.dirty.delete(dialog)
    dialog.showModal();
    (dialog.querySelector("[data-admin-sheet-autofocus]") || dialog.querySelector("input:not([type=hidden]), select, textarea, button"))?.focus()
  }

  close(event) {
    const dialog = event.currentTarget.closest("dialog")
    if (dialog) this.requestClose(dialog)
  }

  handleCancel(event, dialog) {
    if (!this.canDiscard(dialog)) event.preventDefault()
  }

  requestClose(dialog) {
    if (!this.canDiscard(dialog)) return
    dialog.close()
  }

  canDiscard(dialog) {
    if (!this.dirty.has(dialog)) return true
    this.showDirtyPrompt(dialog)
    return false
  }

  showDirtyPrompt(dialog) {
    const existing = this.dirtyPrompt.get(dialog)
    if (existing) {
      existing.querySelector("button")?.focus()
      return
    }

    const prompt = document.createElement("div")
    prompt.className = "admin-sheet__dirty-prompt"
    prompt.setAttribute("role", "alertdialog")
    prompt.setAttribute("aria-modal", "true")
    prompt.setAttribute("aria-labelledby", `${dialog.id}-dirty-heading`)
    const card = document.createElement("div")
    card.className = "admin-sheet__dirty-card"
    const heading = document.createElement("h3")
    heading.id = `${dialog.id}-dirty-heading`
    heading.textContent = "Есть несохранённые изменения"
    const description = document.createElement("p")
    description.textContent = "Выберите действие с текущим черновиком."
    const actions = document.createElement("div")
    actions.className = "admin-sheet__dirty-actions"
    const buttons = [
      ["admin-primary", "Сохранить"],
      ["admin-button--quiet", "Отменить изменения"],
      ["admin-button--quiet", "Продолжить редактирование"]
    ].map(([className, label]) => {
      const button = document.createElement("button")
      button.type = "button"
      button.className = className
      button.textContent = label
      return button
    })
    actions.append(...buttons)
    card.append(heading, description, actions)
    prompt.append(card)
    dialog.append(prompt)
    this.dirtyPrompt.set(dialog, prompt)
    const siblings = [...dialog.children].filter((child) => child !== prompt)
    siblings.forEach((child) => { child.inert = true })
    this.dirtyPromptSiblings.set(dialog, siblings)

    const [saveButton, discardButton, continueButton] = buttons
    saveButton.addEventListener("click", () => {
      const form = [...dialog.querySelectorAll("form")].find((candidate) => candidate.method.toLowerCase() !== "get")
      if (!form) return
      this.removeDirtyPrompt(dialog)
      form.requestSubmit()
    })
    discardButton.addEventListener("click", () => {
      this.dirty.delete(dialog)
      this.removeDirtyPrompt(dialog)
      dialog.close()
    })
    continueButton.addEventListener("click", () => {
      this.removeDirtyPrompt(dialog)
      dialog.querySelector("input:not([type=hidden]), select, textarea, button")?.focus()
    })
    continueButton.focus()
  }

  removeDirtyPrompt(dialog) {
    const prompt = this.dirtyPrompt.get(dialog)
    if (!prompt) return
    this.dirtyPromptSiblings.get(dialog)?.forEach((child) => { child.inert = false })
    this.dirtyPromptSiblings.delete(dialog)
    prompt.remove()
    this.dirtyPrompt.delete(dialog)
  }

  restoreFocus(dialog) {
    if (this.activeDialog === dialog) {
      this.activeTrigger?.focus()
      this.removeDirtyPrompt(dialog)
      this.activeDialog = null
      this.activeTrigger = null
    }
  }
}
