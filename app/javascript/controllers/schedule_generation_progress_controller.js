import { Controller } from "@hotwired/stimulus"

const ACTIVE_STATUSES = new Set(["queued", "processing", "solving", "validating"])
const STATUS_LABELS = {
  queued: "В очереди",
  processing: "Составление",
  solving: "Составление",
  validating: "Проверка",
  proposed: "Готово к проверке",
  published: "Опубликовано",
  infeasible: "Нет решения",
  failed: "Ошибка",
  cancelled: "Остановлено",
}
const PHASE_LABELS = {
  preparing: "Подготовка модели расписания",
  presolving: "Решатель анализирует ограничения и упрощает модель",
  searching: "Решатель ищет допустимые размещения",
  validating: "Проверка результата",
  cancelled: "Составление остановлено",
}

export default class extends Controller {
  static values = { url: String, sequence: Number, pending: Boolean }
  static targets = ["state", "activity", "metrics"]

  connect() {
    this.sequence = this.sequenceValue
    if (this.pendingValue) this.poll()
  }

  disconnect() {
    window.clearTimeout(this.timeout)
    this.request?.abort()
    this.request = null
  }

  async poll() {
    const request = new AbortController()
    this.request = request
    try {
      const url = new URL(this.urlValue, window.location.href)
      url.searchParams.set("after", String(this.sequence))
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        signal: request.signal,
      })
      if (this.request !== request || !this.element.isConnected) return
      if (response.redirected) {
        window.location.assign(response.url)
        return
      }
      if (!response.ok) throw new Error("Progress request failed")

      const update = await response.json()
      if (this.request !== request || !this.element.isConnected) return
      if (update.changed) {
        const sequence = Number(update.event_sequence)
        if (!Number.isSafeInteger(sequence) || sequence <= this.sequence) return
        this.sequence = sequence
        if (!ACTIVE_STATUSES.has(update.status)) {
          this.pendingValue = false
          window.location.reload()
          return
        }
        this.render(update)
      }
    } catch (_error) {
      if (request.signal.aborted || this.request !== request) return
      if (this.hasActivityTarget) this.activityTarget.textContent = "Не удалось обновить ход составления; повторяем запрос."
    } finally {
      if (this.request === request && this.pendingValue && this.element.isConnected) {
        this.timeout = window.setTimeout(() => this.poll(), 2000)
      }
    }
  }

  render(update) {
    if (this.hasStateTarget) this.stateTarget.textContent = STATUS_LABELS[update.status] || "Составление"
    const progress = update.progress || {}
    if (this.hasActivityTarget) {
      const placed = Number(progress.placed) || 0
      const total = Number(progress.total) || 0
      const completeIncumbent = progress.phase === "searching" && Number(progress.solutions) > 0 &&
        total > 0 && placed >= total
      const phase = completeIncumbent
        ? "Решатель улучшает качество полного варианта расписания"
        : PHASE_LABELS[progress.phase] || "Подготовка расписания"
      let activity = "Состояние обновляется автоматически."
      const idle = Number(progress.solver_idle_seconds)
      if (progress.phase === "searching" && Number.isFinite(idle)) {
        activity = idle >= 5
          ? `Поиск продолжается; последнее событие решателя было ${idle.toFixed(1)} сек. назад.`
          : `Данные поиска обновлены ${idle.toFixed(1)} сек. назад.`
      }
      this.activityTarget.textContent = `${phase} · размещено ${placed} из ${total} занятий. ${activity}`
    }
    if (this.hasMetricsTarget) {
      const details = []
      if (Number.isFinite(Number(progress.solutions))) details.push(`Допустимых вариантов: ${Number(progress.solutions)}.`)
      if (Number.isFinite(Number(progress.branches)) && Number.isFinite(Number(progress.conflicts))) {
        details.push(`Ветвей поиска: ${Number(progress.branches)}; конфликтов поиска: ${Number(progress.conflicts)}.`)
      }
      if (Number.isFinite(Number(progress.bound_updates)) && Number(progress.bound_updates) > 0) {
        details.push(`Обновлений нижней границы качества: ${Number(progress.bound_updates)}.`)
      }
      if (Number.isFinite(Number(progress.elapsed_seconds))) details.push(`Прошло секунд: ${Number(progress.elapsed_seconds).toFixed(1)}.`)
      if (progress.solver_idle_seconds !== undefined && Number.isFinite(Number(progress.solver_idle_seconds))) {
        const idle = Math.max(0, Number(progress.solver_idle_seconds))
        details.push(`Последнее обновление решателя: ${idle.toFixed(1)} сек. назад.`)
      }
      if (progress.best_objective !== undefined) details.push(`Целевая оценка (меньше — лучше): ${progress.best_objective}.`)
      if (progress.objective_bound !== undefined) details.push(`Нижняя граница: ${progress.objective_bound}.`)
      this.metricsTarget.textContent = details.join(" ")
      this.metricsTarget.hidden = details.length === 0
    }
  }
}
