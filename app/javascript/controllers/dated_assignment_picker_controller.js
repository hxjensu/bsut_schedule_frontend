import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static values = { kind: String, url: String }
  static targets = ["input", "results", "selected", "status", "fields"]

  connect() {
    this.selected = new Map()
    this.listeners = new AbortController()
    this.form = this.element.closest("form")
    this.form.addEventListener("dated-assignments:load", (event) => this.load(event.detail), { signal: this.listeners.signal })
    this.form.addEventListener("submit", (event) => this.validate(event), { signal: this.listeners.signal })
  }

  disconnect() {
    this.listeners.abort()
    this.searchRequest?.abort()
    this.lookupRequest?.abort()
    clearTimeout(this.timer)
  }

  load(detail) {
    this.searchRequest?.abort()
    this.lookupRequest?.abort()
    clearTimeout(this.timer)
    this.eventId = detail.eventId
    this.inputTarget.value = ""
    this.resultsTarget.replaceChildren()
    this.element.querySelector("details").open = false
    this.statusTarget.textContent = ""
    const rows = detail[this.kindValue] || []
    const overrides = detail.overrides?.[this.kindValue]
    this.dirty = Array.isArray(overrides)
    const ids = this.dirty ? overrides.map(String) : rows.map((row) => String(row.id))
    this.selected = new Map(ids.map((id) => [id, rows.find((row) => String(row.id) === id) || { id, label: "Загрузка выбранного назначения…", unresolved: true }]))
    this.renderSelected()
    if (ids.some((id) => this.selected.get(id).unresolved)) this.resolve(ids)
  }

  async resolve(ids) {
    this.lookupRequest = new AbortController()
    const request = this.lookupRequest
    const url = this.endpoint()
    ids.forEach((id) => url.searchParams.append("ids[]", id))
    try {
      const rows = await this.fetchRows(url, request.signal)
      if (request.signal.aborted) return
      rows.forEach((row) => { if (this.selected.has(String(row.id))) this.selected.set(String(row.id), row) })
      this.renderSelected()
    } catch (error) {
      if (error.name !== "AbortError") this.statusTarget.textContent = this.errorMessage(error)
    }
  }

  search(event) {
    if (event?.isComposing) return
    clearTimeout(this.timer)
    this.searchRequest?.abort()
    const query = this.inputTarget.value.trim()
    if (query.length < 3) {
      this.resultsTarget.replaceChildren()
      this.statusTarget.textContent = query ? "Введите не менее трёх символов." : ""
      return
    }
    this.timer = setTimeout(() => this.find(query), 500)
  }

  async find(query) {
    this.searchRequest = new AbortController()
    const request = this.searchRequest
    const url = this.endpoint()
    url.searchParams.set("q", query)
    this.statusTarget.textContent = "Поиск…"
    try {
      const rows = await this.fetchRows(url, request.signal)
      if (request.signal.aborted) return
      this.resultsTarget.replaceChildren()
      rows.forEach((row) => {
        const button = document.createElement("button")
        button.type = "button"
        button.className = "dated-assignment-picker__result"
        button.dataset.assignmentId = String(row.id)
        button.setAttribute("aria-pressed", String(this.selected.has(String(row.id))))
        const name = document.createElement("strong")
        name.textContent = row.label
        button.append(name)
        if (row.detail) {
          const detail = document.createElement("small")
          detail.textContent = row.detail
          button.append(detail)
        }
        button.addEventListener("click", () => this.toggle(row, button))
        this.resultsTarget.append(button)
      })
      this.statusTarget.textContent = rows.length ? (rows.length === 40 ? "Показаны первые 40 вариантов. Уточните запрос при необходимости." : "") : "Ничего не найдено."
    } catch (error) {
      if (error.name !== "AbortError") {
        this.resultsTarget.replaceChildren()
        this.statusTarget.textContent = this.errorMessage(error)
      }
    }
  }

  toggle(row, button) {
    const id = String(row.id)
    if (this.selected.has(id)) this.selected.delete(id)
    else if (this.selected.size < 2) this.selected.set(id, row)
    else {
      this.statusTarget.textContent = "Для одного занятия можно выбрать не более двух назначений этого типа."
      return
    }
    this.dirty = true
    button.setAttribute("aria-pressed", String(this.selected.has(id)))
    this.statusTarget.textContent = ""
    this.renderSelected()
  }

  renderSelected() {
    this.resultsTarget.querySelectorAll("[data-assignment-id]").forEach((button) => button.setAttribute("aria-pressed", String(this.selected.has(button.dataset.assignmentId))))
    this.selectedTarget.replaceChildren()
    this.selected.forEach((row, id) => {
      const item = document.createElement("div")
      item.className = "dated-assignment-picker__selection"
      const label = document.createElement("span")
      label.textContent = row.label
      const remove = document.createElement("button")
      remove.type = "button"
      remove.textContent = "×"
      remove.setAttribute("aria-label", `Убрать ${row.label}`)
      remove.addEventListener("click", () => {
        this.selected.delete(id)
        this.dirty = true
        this.renderSelected()
      })
      item.append(label, remove)
      this.selectedTarget.append(item)
    })
    if (!this.selected.size) {
      const empty = document.createElement("span")
      empty.className = "admin-page__hint"
      empty.textContent = this.kindValue === "teachers" ? "Преподаватель не выбран." : "Без аудитории"
      this.selectedTarget.append(empty)
    }
    this.fieldsTarget.replaceChildren()
    if (!this.dirty) return
    const teacher = this.kindValue === "teachers"
    this.hidden(`event_transfer[replace_${teacher ? "teachers" : "rooms"}]`, "1")
    this.selected.forEach((_row, id) => this.hidden(`event_transfer[${teacher ? "new_teacher_on_kafedra_ids" : "new_room_ids"}][]`, id))
  }

  hidden(name, value) {
    const input = document.createElement("input")
    input.type = "hidden"
    input.name = name
    input.value = value
    this.fieldsTarget.append(input)
  }

  validate(event) {
    if (!this.dirty) return
    if ((this.kindValue === "teachers" && !this.selected.size) || [...this.selected.values()].some((row) => row.unresolved)) {
      event.preventDefault()
      this.statusTarget.textContent = "Проверьте выбранные назначения перед сохранением."
      this.element.querySelector("details").open = true
      this.inputTarget.focus()
    }
  }

  endpoint() {
    const url = new URL(this.urlValue, location.origin)
    url.searchParams.set("event_id", this.eventId)
    url.searchParams.set("kind", this.kindValue)
    return url
  }

  async fetchRows(url, signal) {
    const response = await fetch(url, { signal, credentials: "same-origin", headers: { Accept: "application/json" } })
    if (response.redirected) throw new Error("session")
    if (!response.ok) throw new Error(response.status === 401 ? "session" : "lookup")
    const payload = await response.json()
    if (!Array.isArray(payload.data) || payload.data.some((row) => !/^\d+$/.test(String(row.id)) || typeof row.label !== "string")) throw new Error("lookup")
    return payload.data
  }

  errorMessage(error) {
    return error.message === "session" ? "Сессия истекла. Обновите страницу." : "Не удалось загрузить варианты. Повторите поиск."
  }
}
