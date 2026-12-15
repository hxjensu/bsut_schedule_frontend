import { Controller } from "@hotwired/stimulus"

const LOAD = "application/x-planner-load"
const LESSON = "application/x-planner-lesson"
const FILL = "application/x-planner-fill"
const DAYS = ["", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"]
const WEEK = { both: "Каждую неделю", odd: "Над чертой", even: "Под чертой" }
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]))

export default class extends Controller {
  static values = { data: Object }

  connect() {
    this.day = Number(sessionStorage.getItem("planner-day")) || 1
    if (this.day < 1 || this.day > 6) this.day = 1
    this.page = 0; this.selection = new Set(); this.anchor = null; this.pickedLoad = null; this.drag = null; this.busy = false
    this.searchControllers = new Map()
    this.refreshPending = false
    const filters = this.query("[data-load-filters]")
    filters.open = sessionStorage.getItem("planner-load-filters") !== "closed"
    this.paint()
    this.element.querySelectorAll("[data-day]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.day) === this.day)))
    this.restoreFilters()
    this.onResize = () => { this.fit(); this.paint() }
    window.addEventListener("resize", this.onResize)
    this.fit(); this.paint()
    this.restorePosition()
    this.beforeFrameRender = (event) => {
      if (!this.refreshPending && event.target instanceof Element && event.target.contains(this.element)) this.savePosition()
    }
    this.beforePageRender = () => { if (!this.refreshPending) this.savePosition() }
    this.beforePageHide = () => { if (!this.refreshPending) this.savePosition() }
    document.addEventListener("turbo:before-frame-render", this.beforeFrameRender)
    document.addEventListener("turbo:before-render", this.beforePageRender)
    window.addEventListener("pagehide", this.beforePageHide)
  }
  disconnect() {
    this.stopSearch(); window.removeEventListener("resize", this.onResize)
    document.removeEventListener("turbo:before-frame-render", this.beforeFrameRender)
    document.removeEventListener("turbo:before-render", this.beforePageRender)
    window.removeEventListener("pagehide", this.beforePageHide)
    this.dragEnd(); this.element.querySelector("[data-editor]").close()
  }
  get groups() { return this.dataValue.groups }
  get slots() { return this.dataValue.slots }
  get allEvents() { return this.groups.flatMap(group => group.events) }
  get allLoads() { return this.groups.flatMap(group => group.loads) }
  get editor() { return this.element.querySelector("[data-editor]") }
  query(selector) { return this.element.querySelector(selector) }
  event(id) { return this.allEvents.find(event => String(event.id) === String(id)) }
  load(id) { return this.allLoads.find(entry => String(entry.id) === String(id)) || this.creation?.siblings?.find(item => String(item.entry.id) === String(id))?.entry }
  group(id) { return this.groups.find(group => String(group.id) === String(id)) || this.creation?.siblings?.find(item => String(item.group.id) === String(id))?.group }
  selectedEvents() { return this.allEvents.filter(event => this.selection.has(String(event.id))) }
  status(message) { this.query("[data-status]").textContent = message }
  changeDay(event) {
    this.day = Number(event.currentTarget.dataset.day); sessionStorage.setItem("planner-day", this.day)
    this.selection.clear(); this.anchor = null
    this.element.querySelectorAll("[data-day]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.day) === this.day)))
    this.paint()
  }
  positionScope() {
    return `${window.location.pathname}:${this.groups.map(group => group.id).sort((a, b) => a - b).join(",")}`
  }
  positionSnapshot() {
    const list = this.query(".day-planner__load-list"), table = this.query(".day-planner__table-wrap")
    const top = list.getBoundingClientRect().top
    const anchor = [...list.querySelectorAll("[data-load-id]")].find(item => !item.hidden && item.getBoundingClientRect().bottom > top)
    const detailsRoot = document.querySelector("#admin-main") || document.body
    const openDetails = [...detailsRoot.querySelectorAll("details")].map(details => {
      const path = []
      let node = details
      while (node && node !== detailsRoot) {
        const parent = node.parentElement
        if (!parent) break
        path.unshift([...parent.children].indexOf(node))
        node = parent
      }
      return { path, open: details.open }
    })
    return {
      scope: this.positionScope(), savedAt: Date.now(), x: window.scrollX, y: window.scrollY,
      page: this.page, firstGroup: this.visibleGroups?.[0]?.id,
      listTop: list.scrollTop, listLeft: list.scrollLeft, tableTop: table.scrollTop, tableLeft: table.scrollLeft,
      anchorId: anchor?.dataset.loadId, anchorGroup: anchor?.dataset.groupId,
      anchorOffset: anchor ? anchor.getBoundingClientRect().top - top : null,
      openDetails,
      openGroups: [...this.element.querySelectorAll("[data-load-section]")].filter(section => section.open).map(section => section.dataset.groupId),
      loadsVisible: this.element.classList.contains("show-loads"),
      viewOptionsOpen: this.query(".day-planner__view-options").open,
      loadFilters: Object.fromEntries(["query", "faculty", "course", "activity", "group"].map(name => [name, this.query(`[data-load-${name}]`).value])),
      remaining: this.query("[data-load-remaining]").checked
    }
  }
  savePosition(snapshot = this.positionSnapshot()) {
    try { sessionStorage.setItem("planner-position", JSON.stringify(snapshot)) } catch { /* Position is only a convenience. */ }
  }
  restorePosition() {
    let saved
    try {
      saved = JSON.parse(sessionStorage.getItem("planner-position") || "null")
      sessionStorage.removeItem("planner-position")
    } catch { return }
    if (!saved || saved.scope !== this.positionScope() || Date.now() - saved.savedAt > 600000) return
    for (const name of ["query", "faculty", "course", "activity", "group"]) {
      const field = this.query(`[data-load-${name}]`)
      if (field && saved.loadFilters?.[name] != null) field.value = saved.loadFilters[name]
    }
    this.query("[data-load-remaining]").checked = Boolean(saved.remaining)
    if (Array.isArray(saved.openDetails)) {
      const detailsRoot = document.querySelector("#admin-main") || document.body
      saved.openDetails.forEach(item => {
        if (!item || !Array.isArray(item.path) || item.path.some(index => !Number.isInteger(index) || index < 0) || typeof item.open !== "boolean") return
        let node = detailsRoot
        for (const index of item.path) {
          node = node.children[index]
          if (!node) return
        }
        if (node instanceof HTMLDetailsElement) node.open = item.open
      })
    }
    if (saved.loadsVisible) {
      this.element.classList.add("show-loads")
      const toggle = this.query(".day-planner__load-toggle")
      toggle.setAttribute("aria-expanded", "true"); toggle.textContent = "Скрыть нагрузку и фильтры"
    }
    this.query(".day-planner__view-options").open = Boolean(saved.viewOptionsOpen)
    this.filterLoads()
    if (Array.isArray(saved.openGroups)) this.element.querySelectorAll("[data-load-section]").forEach(section => { section.open = saved.openGroups.includes(section.dataset.groupId) })
    this.page = Number(saved.page) || 0
    this.paint()
    const index = this.filteredGroups().findIndex(group => group.id === saved.firstGroup)
    if (index >= 0 && !this.visibleGroups.some(group => group.id === saved.firstGroup)) {
      this.page = Math.floor(index / this.pageSize); this.paint()
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!this.element.isConnected) return
      const list = this.query(".day-planner__load-list"), table = this.query(".day-planner__table-wrap")
      window.scrollTo(saved.x || 0, saved.y || 0)
      list.scrollTop = saved.listTop || 0; list.scrollLeft = saved.listLeft || 0
      const anchor = [...list.querySelectorAll("[data-load-id]")].find(item => item.dataset.loadId === saved.anchorId && item.dataset.groupId === saved.anchorGroup && !item.hidden)
      if (anchor && saved.anchorOffset != null) list.scrollTop += anchor.getBoundingClientRect().top - list.getBoundingClientRect().top - saved.anchorOffset
      table.scrollTop = saved.tableTop || 0; table.scrollLeft = saved.tableLeft || 0
    }))
  }
  rememberLoadFilters(event) {
    sessionStorage.setItem("planner-load-filters", event.currentTarget.open ? "open" : "closed")
  }
  stopSearch() {
    clearTimeout(this.roomSearchTimer)
    this.searchControllers?.forEach(controller => controller.abort())
    this.searchControllers?.clear()
  }
  toggleLoads(event) {
    const open = this.element.classList.toggle("show-loads")
    event.currentTarget.setAttribute("aria-expanded", String(open))
    event.currentTarget.textContent = open ? "Скрыть нагрузку и фильтры" : "Показать нагрузку и фильтры"
    this.paint()
  }
  filteredGroups() {
    const faculty = this.query("[data-view-faculty]").value, course = this.query("[data-view-course]").value, query = this.query("[data-view-query]").value.trim().toLocaleLowerCase()
    return this.groups.filter(group => (!faculty || String(group.faculty_id) === faculty) && (!course || String(group.course) === course) && (!query || group.label.toLocaleLowerCase().includes(query)))
  }
  filterGrid() { this.page = 0; this.selection.clear(); this.anchor = null; this.persistFilters(); this.paint() }
  previousPage() { this.page = Math.max(0, this.page - 1); this.paint() }
  nextPage() { this.page++; this.paint() }
  persistFilters() {
    sessionStorage.setItem("planner-view", JSON.stringify({ faculty: this.query("[data-view-faculty]").value, course: this.query("[data-view-course]").value, query: this.query("[data-view-query]").value, size: this.query("[data-page-size]").value }))
  }
  restoreFilters() {
    try { const state = JSON.parse(sessionStorage.getItem("planner-view") || "{}"); for (const [name, key] of [["faculty", "faculty"], ["course", "course"], ["query", "query"]]) if (state[key]) this.query(`[data-view-${name}]`).value = state[key]; if (state.size) this.query("[data-page-size]").value = state.size } catch { /* Ignore obsolete preferences. */ }
    this.paint()
  }
  fit() {
    const narrow = window.innerWidth <= 980
    if (this.narrow !== narrow) this.query(".day-planner__view-options").open = !narrow
    this.narrow = narrow
    if (window.innerWidth > 980) this.element.style.height = `${Math.max(400, window.innerHeight - this.element.getBoundingClientRect().top - 24)}px`
    else this.element.style.removeProperty("height")
  }
  paint() {
    const groups = this.filteredGroups(), requestedSize = this.query("[data-page-size]").value
    const available = this.query(".day-planner__table-wrap").clientHeight || 360
    const hasSplit = groups.some(group => group.events.some(event => event.day === this.day && event.status !== "cancelled" && event.subgroup))
    const size = requestedSize === "auto" ? Math.max(1, Math.floor((available - 86) / (hasSplit ? 300 : 162))) : Number(requestedSize)
    this.pageSize = size
    this.page = Math.max(0, Math.min(this.page, Math.ceil(groups.length / size) - 1))
    this.visibleGroups = groups.slice(this.page * size, (this.page + 1) * size)
    this.query("[data-day-title]").textContent = DAYS[this.day]
    this.query("[data-grid-body]").innerHTML = this.visibleGroups.map((group, row) => `<tr><th scope="row"><strong>${escape(group.label)}</strong><small>${escape(group.course)} курс</small>${this.dataValue.canEditGroups ? `<button type="button" class="day-planner__group-edit" data-group-id="${escape(group.id)}" data-action="day-planner#editGroup" aria-label="Изменить сведения о группе ${escape(group.label)}" title="Изменить сведения о группе">✎</button>` : ""}</th>${this.slots.map((slot, col) => {
      if (group.grid_failed) return `<td>Не удалось загрузить расписание.</td>`
      const events = group.events.filter(event => event.day === this.day && event.time_slot_id === slot.id)
      return `<td data-row="${row}" data-col="${col}" data-group="${escape(group.id)}" data-slot="${escape(slot.id)}" data-action="dragover->day-planner#over dragleave->day-planner#leave drop->day-planner#drop"><div class="day-planner__cell">${events.map(event => this.card(event)).join("")}<button type="button" class="day-planner__add" data-action="day-planner#add" aria-label="Добавить: ${escape(group.label)}, ${escape(slot.label)}">+</button></div></td>`
    }).join("")}</tr>`).join("") || `<tr><td colspan="${this.slots.length + 1}">Нет групп для выбранных фильтров.</td></tr>`
    this.query("[data-page-status]").textContent = groups.length ? `${this.page * size + 1}–${Math.min((this.page + 1) * size, groups.length)} из ${groups.length}` : "0 групп"
    this.query('[data-action="day-planner#previousPage"]').disabled = this.page === 0
    this.query('[data-action="day-planner#nextPage"]').disabled = (this.page + 1) * size >= groups.length
  }
  card(event) {
    return `<div class="day-planner__event week-${escape(event.week)} subgroup-${Number(event.subgroup) || 0} ${this.selection.has(String(event.id)) ? "is-selected" : ""} ${event.status === "cancelled" ? "is-cancelled" : ""}" data-event-id="${escape(event.id)}" draggable="true" data-action="dragstart->day-planner#startEvent"><button type="button" data-action="day-planner#select" aria-pressed="${this.selection.has(String(event.id))}" title="${escape([event.subject, event.teachers, event.room].join(', '))}"><em>${escape(WEEK[event.week] || event.week)}</em><strong>${escape(event.subject)}</strong><span>${escape(event.activity)}${event.subgroup ? ` · П/гр. ${escape(event.subgroup)}` : ""}</span><small>${escape(event.teachers)}</small><small>${escape([event.room, ...(event.additional_rooms || [])].join(', '))}</small></button><button type="button" class="day-planner__fill" draggable="true" data-action="dragstart->day-planner#startFill click->day-planner#pickFill" aria-label="Копировать занятие в диапазон" title="Потяните для копирования в диапазон">◢</button></div>`
  }
  select(event) {
    const card = event.currentTarget.closest("[data-event-id]"), id = card.dataset.eventId, cell = card.closest("td")
    if (event.shiftKey && this.anchor) {
      const rows = [this.anchor.row, Number(cell.dataset.row)].sort((a,b) => a-b), cols = [this.anchor.col, Number(cell.dataset.col)].sort((a,b) => a-b)
      this.element.querySelectorAll("td[data-row]").forEach(td => { if (Number(td.dataset.row) >= rows[0] && Number(td.dataset.row) <= rows[1] && Number(td.dataset.col) >= cols[0] && Number(td.dataset.col) <= cols[1]) td.querySelectorAll("[data-event-id]").forEach(item => this.selection.add(item.dataset.eventId)) })
    } else if (event.shiftKey) {
      this.selection = new Set([id])
    } else if (event.ctrlKey || event.metaKey) {
      if (this.selection.has(id)) this.selection.delete(id); else this.selection.add(id)
    } else if (this.selection.has(id) && this.selection.size > 1) { this.editSelection(); return }
    else { this.selection = new Set([id]); this.anchor = { row: Number(cell.dataset.row), col: Number(cell.dataset.col) }; this.editSelection(); return }
    this.anchor = { row: Number(cell.dataset.row), col: Number(cell.dataset.col) }; this.paint(); this.status(`Выбрано занятий: ${this.selection.size}`)
  }
  startLoad(event) {
    const load = this.load(event.currentTarget.dataset.loadId); if (!load || load.complete) { event.preventDefault(); return }
    this.drag = { type: "load", id: load.id }; event.dataTransfer.setData(LOAD, String(load.id)); event.dataTransfer.effectAllowed = "copy"
  }
  pickLoad(event) {
    const load = this.load(event.currentTarget.closest("[data-load-id]").dataset.loadId)
    if (load.complete) { this.status("В этой нагрузке не осталось часов."); return }
    this.pickedLoad = load; this.status(`Выбрана нагрузка «${load.subject}». Нажмите + в нужной ячейке.`)
    this.element.querySelectorAll("[data-load-id]").forEach(article => article.classList.toggle("is-picked", Number(article.dataset.loadId) === load.id))
  }
  startEvent(event) {
    if (event.target.closest(".day-planner__fill")) return
    const id = event.currentTarget.dataset.eventId
    if (!this.selection.has(id)) this.selection = new Set([id])
    this.drag = { type: "event", id, multiple: this.selection.size > 1, copy: event.ctrlKey || event.metaKey }
    event.dataTransfer.setData(LESSON, id); event.dataTransfer.effectAllowed = "copyMove"
    this.query("[data-trash]").hidden = false
    if (this.drag.multiple) this.status("Выбрано несколько занятий. Перетаскиванием можно только удалить их.")
  }
  startFill(event) {
    event.stopPropagation(); const id = event.currentTarget.closest("[data-event-id]").dataset.eventId
    this.drag = { type: "fill", id }; event.dataTransfer.setData(FILL, id); event.dataTransfer.effectAllowed = "copy"
  }
  pickFill(event) {
    this.fillSource = event.currentTarget.closest("[data-event-id]").dataset.eventId
    this.status("Режим заполнения: нажмите + в противоположном углу диапазона.")
  }
  weekAt(event) {
    const box = event.currentTarget.getBoundingClientRect(), ratio = (event.clientX - box.left) / box.width
    return ratio < .3 ? "odd" : ratio > .7 ? "even" : "both"
  }
  over(event) {
    if (!this.drag || this.drag.multiple || this.busy) return
    event.preventDefault(); event.dataTransfer.dropEffect = this.drag.type === "event" && !event.ctrlKey && !this.drag.copy ? "move" : "copy"
    this.element.querySelectorAll(".is-drop-odd,.is-drop-even,.is-drop-both,.is-fill-target").forEach(cell => cell.classList.remove("is-drop-odd", "is-drop-even", "is-drop-both", "is-fill-target"))
    if (this.drag.type === "fill") this.rangeCells(this.event(this.drag.id), event.currentTarget).forEach(cell => cell.classList.add("is-fill-target"))
    else event.currentTarget.classList.add(`is-drop-${this.drag.type === "load" ? this.weekAt(event) : "both"}`)
  }
  leave(event) { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.classList.remove("is-drop-odd", "is-drop-even", "is-drop-both") }
  async drop(event) {
    if (!this.drag || this.drag.multiple || this.busy) return
    event.preventDefault(); const drag = this.drag, cell = event.currentTarget, week = this.weekAt(event), copy = event.ctrlKey || event.metaKey || drag.copy
    this.dragEnd()
    if (drag.type === "load") this.createEditor(this.load(drag.id), cell.dataset.group, cell.dataset.slot, week)
    else if (drag.type === "fill") await this.fill(this.event(drag.id), cell)
    else await this.move(this.event(drag.id), cell, copy)
  }
  dragEnd() {
    this.drag = null
    this.element.querySelectorAll(".is-drop-odd,.is-drop-even,.is-drop-both,.is-fill-target").forEach(cell => cell.classList.remove("is-drop-odd", "is-drop-even", "is-drop-both", "is-fill-target"))
    if (this.query("[data-trash]")) this.query("[data-trash]").hidden = true
  }
  overTrash(event) { if (this.drag?.type === "event") { event.preventDefault(); event.dataTransfer.dropEffect = "move" } }
  dropTrash(event) { if (this.drag?.type !== "event") return; event.preventDefault(); this.dragEnd(); this.deleteSelection() }
  async add(event) {
    const cell = event.currentTarget.closest("td")
    if (this.fillSource) { const source = this.event(this.fillSource); this.fillSource = null; await this.fill(source, cell); return }
    this.createEditor(this.pickedLoad, cell.dataset.group, cell.dataset.slot, "both")
  }
  matchingLoad(source, groupId) {
    const original = source.load_requirement_id ? this.load(source.load_requirement_id) : source
    if (!original) return null
    const teachers = source.teacher_ids || original.teacher_ids, rooms = source.room_ids || original.room_ids
    return this.group(groupId)?.loads.find(entry => entry.subject_id === original.subject_id && entry.activity_type_id === original.activity_type_id && entry.department_id === original.department_id && entry.hours_per_event === original.hours_per_event && teachers.every(id => entry.teacher_ids.includes(id)) && rooms.every(id => entry.room_ids.includes(id)))
  }
  attributes(event, overrides = {}) {
    return { load_requirement_id: event.load_requirement_id, day_of_week: event.day, time_slot_id: event.time_slot_id, week_type_id: event.week_type_id, subgroup_number: event.subgroup, teacher_on_kafedra_ids: event.teacher_ids, room_id: event.room_id || null, event_room_ids: (event.room_ids || []).filter(id => id !== event.room_id), status: event.status || "scheduled", ...(event.specific_date ? { specific_date: event.specific_date } : {}), ...overrides }
  }
  createCommand(source, cell) {
    const load = this.matchingLoad(source, cell.dataset.group)
    if (!load || this.availableHours(load, source.subgroup) < this.cost(source.week, load)) return null
    return { operation: "create", attributes: this.attributes(source, { load_requirement_id: load.id, day_of_week: this.day, time_slot_id: Number(cell.dataset.slot) }) }
  }
  availableHours(load, subgroup) {
    if (load.split_strategy !== "SEPARATE" || !Object.keys(load.subgroup_hours).length) return load.remaining
    const balances = subgroup ? [load.subgroup_hours[String(subgroup)]] : Object.values(load.subgroup_hours)
    return Math.min(...balances.map(hours => Math.max(0, Number(hours?.control_sum || 0))))
  }
  cost(week, load) { return week === "both" ? load.hours_per_event : load.hours_per_event / 2 }
  occupied(groupId, slot, week = "both", except = [], subgroup = 0) {
    return this.group(groupId).events.filter(event => event.day === this.day && event.time_slot_id === Number(slot) && event.status !== "cancelled" && !except.includes(String(event.id)) && (week === "both" || event.week === "both" || event.week === week) && (!subgroup || !event.subgroup || Number(event.subgroup) === Number(subgroup)))
  }
  async move(source, cell, copy) {
    if (!source || source.specific_date) { this.status("Занятие на дату изменяется в редакторе переноса."); return }
    const groupId = Number(cell.dataset.group), slot = Number(cell.dataset.slot)
    if (source.group_id === groupId && source.time_slot_id === slot) return
    const occupants = this.occupied(groupId, slot, source.week, [String(source.id)], source.subgroup)
    if (copy) {
      if (occupants.length) { this.status("Место занято. Копирование не выполнено."); return }
      const command = this.createCommand(source, cell)
      if (!command) { this.status("В группе нет подходящей нагрузки, назначений или оставшихся часов."); return }
      await this.commit(this.mergeCopies([command], source)); return
    }
    if (occupants.length > 1) { this.status("В ячейке несколько занятий. Выберите конкретное занятие через редактор."); return }
    const target = occupants[0], commands = []
    if (source.group_id === groupId) {
      if (target) commands.push({ operation: "update", id: target.id, attributes: { status: "cancelled" } })
      commands.push({ operation: "update", id: source.id, attributes: { day_of_week: this.day, time_slot_id: slot } })
      if (target) commands.push({ operation: "update", id: target.id, attributes: { day_of_week: source.day, time_slot_id: source.time_slot_id, status: target.status } })
    } else {
      const load = this.matchingLoad(source, groupId), reverse = target ? this.matchingLoad(target, source.group_id) : null
      if (!load || (target && !reverse)) { this.status("Перемещение невозможно: в группе нет соответствующей нагрузки и назначений."); return }
      commands.push({ operation: "delete", id: source.id })
      if (target) commands.push({ operation: "delete", id: target.id })
      commands.push({ operation: "create", attributes: this.attributes(source, { load_requirement_id: load.id, day_of_week: this.day, time_slot_id: slot }) })
      if (target) commands.push({ operation: "create", attributes: this.attributes(target, { load_requirement_id: reverse.id, day_of_week: source.day, time_slot_id: source.time_slot_id }) })
    }
    await this.commit(commands)
  }
  rangeCells(source, target) {
    const row = this.visibleGroups.findIndex(group => group.id === source.group_id), col = this.slots.findIndex(slot => slot.id === source.time_slot_id)
    if (row < 0 || col < 0) return []
    return [...this.element.querySelectorAll("td[data-row]")].filter(cell => Number(cell.dataset.row) >= Math.min(row, Number(target.dataset.row)) && Number(cell.dataset.row) <= Math.max(row, Number(target.dataset.row)) && Number(cell.dataset.col) >= Math.min(col, Number(target.dataset.col)) && Number(cell.dataset.col) <= Math.max(col, Number(target.dataset.col)))
  }
  async fill(source, target) {
    if (!source || source.specific_date) return
    const commands = [], remaining = new Map(); let skipped = 0
    for (const cell of this.rangeCells(source, target)) {
      if (Number(cell.dataset.group) === source.group_id && Number(cell.dataset.slot) === source.time_slot_id) continue
      const load = this.matchingLoad(source, cell.dataset.group), cost = load ? this.cost(source.week, load) : 0
      if (!load || this.occupied(cell.dataset.group, cell.dataset.slot, source.week, [], source.subgroup).length || (remaining.get(load.id) ?? this.availableHours(load, source.subgroup)) < cost) { skipped++; continue }
      const command = this.createCommand(source, cell)
      if (command) { commands.push(command); remaining.set(load.id, (remaining.get(load.id) ?? this.availableHours(load, source.subgroup)) - cost) } else skipped++
    }
    if (!commands.length) { this.status(`Нет подходящих ячеек. Пропущено: ${skipped}.`); return }
    await this.commit(this.mergeCopies(commands, source), `Скопировано: ${commands.length}. Пропущено: ${skipped}.`)
  }
  mergeCopies(commands, source) {
    if (!/лек|lecture/i.test(source.activity) || !source.teacher_ids.length || !source.room_ids.length) return commands
    const bySlot = new Map()
    commands.forEach(command => { const slot = command.attributes.time_slot_id; if (!bySlot.has(slot)) bySlot.set(slot, []); bySlot.get(slot).push(command) })
    return [...bySlot].flatMap(([slot, copies]) => {
      if (slot === source.time_slot_id && this.day === source.day) return [{ operation: "extend", id: source.id, attributes: { load_requirement_ids: copies.map(command => command.attributes.load_requirement_id) } }]
      if (copies.length === 1) return copies
      const attrs = copies[0].attributes
      return [{ operation: "stream", attributes: { ...attrs, call_number: this.slots.find(item => item.id === slot).call_number, week_type_code: source.week, week_type_recommendation: source.week, load_requirement_ids: copies.map(command => command.attributes.load_requirement_id) } }]
    })
  }
  async deleteSelection() {
    const selected = this.selectedEvents()
    if (!selected.length || this.busy) { this.status("Выберите занятия для удаления."); return }
    await this.commit(selected.map(event => ({ operation: "delete", id: event.id })))
  }
  key(event) {
    if (event.key === "Escape") {
      event.preventDefault(); this.stopSearch(); this.selection.clear(); this.anchor = null; this.pickedLoad = null; this.fillSource = null; this.dragEnd(); this.editor.close(); this.paint(); this.status("")
      this.element.querySelectorAll(".is-picked").forEach(item => item.classList.remove("is-picked"))
      const legacy = document.querySelector(".planner-inspector[open]"); if (legacy) legacy.close()
      return
    }
    if (event.key === "Delete" && !event.target.closest("input, textarea, select, [contenteditable=true]")) { event.preventDefault(); this.deleteSelection() }
  }
  async commit(commands, message = "Изменения сохранены.") {
    if (this.busy) return false
    this.busy = true; this.element.setAttribute("aria-busy", "true"); this.status("Сохранение…")
    this.editor.querySelectorAll('button[type="submit"]').forEach(button => { button.disabled = true })
    try {
      const response = await fetch(this.dataValue.url, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json", "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]').content }, body: JSON.stringify({ commands }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || "Изменения не сохранены.")
      const position = this.positionSnapshot()
      this.savePosition(position); this.refreshPending = true
      this.status(message); this.editor.close(); this.selection.clear()
      // Turbo reloads the authoritative load counters and cells after every write.
      const frame = document.getElementById("schedule-shell")
      if (frame) { frame.src = window.location.href; await frame.loaded } else window.location.reload()
      return true
    } catch (error) {
      const message = error.message === "Failed to fetch" ? "Не удалось подтвердить сохранение. Обновите расписание перед повтором." : error.message
      this.status(message); this.query("[data-editor-error]").textContent = message; return false
    } finally { this.busy = false; this.refreshPending = false; this.element.removeAttribute("aria-busy"); this.editor.querySelectorAll('button[type="submit"]').forEach(button => { button.disabled = false }) }
  }
  openEditor(title, html, mode) {
    this.stopSearch()
    this.editorMode = mode; this.query("[data-editor-title]").textContent = title; this.query("[data-editor-body]").innerHTML = html; this.query("[data-editor-error]").textContent = ""
    this.editor.querySelectorAll('button[type="submit"]').forEach(button => { button.disabled = false })
    if (!this.editor.open) this.editor.showModal()
  }
  closeEditor() { if (!this.busy) { this.stopSearch(); this.editor.close(); this.element.querySelectorAll(".is-stream-conflict").forEach(cell => cell.classList.remove("is-stream-conflict")) } }
  cancelEditor(event) { event.preventDefault(); this.closeEditor() }
  options(options, selected) { return options.map(option => `<option value="${escape(option.id)}" ${String(option.id) === String(selected) ? "selected" : ""}>${escape(option.label)}</option>`).join("") }
  field(label, name, value, type = "text") { return `<label>${escape(label)}<input name="${name}" value="${escape(value)}" type="${type}" ${type === "number" ? 'min="1" required' : ""}></label>` }
  admissionYearOptions(current, existingYears = []) {
    const generated = Array.from({ length: new Date().getFullYear() + 11 - 1900 }, (_, index) => new Date().getFullYear() + 10 - index)
    const years = [...new Set([...generated, ...existingYears.map(Number).filter(year => Number.isInteger(year) && year > 0 && year <= 9999)])].sort((a, b) => b - a)
    const options = years.map(year => ({ id: `${String(year).padStart(4, "0")}-09-01`, label: String(year) }))
    if (current && !options.some(option => option.id === current)) options.unshift({ id: current, label: `Текущее значение: ${current}` })
    return this.options(options, current)
  }
  checks(label, name, options, selected) { return `<fieldset><legend>${escape(label)}</legend>${options.map(option => `<label class="day-planner__check"><input type="checkbox" name="${escape(name)}" value="${escape(option.id)}" ${selected.includes(option.id) ? "checked" : ""}>${escape(option.label)}</label>`).join("") || "<p>Не назначены в нагрузке.</p>"}</fieldset>` }
  editSelection() {
    const events = this.selectedEvents()
    if (!events.length) { this.status("Выберите занятия для редактирования."); return }
    this.paint()
    const html = events.map(event => {
      const load = this.load(event.load_requirement_id), group = this.group(event.group_id)
      return `<details open data-edit-event="${escape(event.id)}"><summary>${escape(group.label)} · ${escape(event.subject)}</summary><label>Нагрузка<select name="requirement" disabled><option>${escape(event.subject)} · ${escape(event.activity)}</option></select></label><label>Время<select name="time_slot_id">${this.options(this.slots.map(slot => ({ id: slot.id, label: slot.label })), event.time_slot_id)}</select></label><label>Тип недели<select name="week_type_id">${this.options(this.dataValue.weeks.map(week => ({ ...week, label: WEEK[week.code] || week.label })), event.week_type_id)}</select></label>${this.checks("Преподаватели", "teacher", load?.teacher_options || [], event.teacher_ids)}${this.checks("Аудитории", "room", load?.room_options || [], event.room_ids)}${load?.split_strategy === "SEPARATE" ? `<label>Подгруппа<select name="subgroup"><option value="0">Вся группа</option><option value="1" ${event.subgroup === 1 ? "selected" : ""}>Подгруппа 1</option><option value="2" ${event.subgroup === 2 ? "selected" : ""}>Подгруппа 2</option></select></label>` : ""}</details>`
    }).join("")
    this.openEditor(events.length > 1 ? `Редактирование занятий: ${events.length}` : "Редактирование занятия", html, "events")
  }
  existingStreamLesson(load, groupId, slot, weekTypeId, teachers, rooms) {
    const equalIds = (left, right) => {
      const a = [...new Set(left.map(Number))].sort((x, y) => x - y)
      const b = [...new Set(right.map(Number))].sort((x, y) => x - y)
      return a.length === b.length && a.every((id, index) => id === b[index])
    }
    const occupants = this.occupied(groupId, slot, this.dataValue.weeks.find(item => item.id === weekTypeId)?.code || "both")
    if (occupants.length !== 1) return null
    const event = occupants[0], entry = this.load(event.load_requirement_id)
    return event.specific_date == null && event.subgroup === 0 && event.week_type_id === weekTypeId &&
      entry && entry.subject_id === load.subject_id && entry.activity_type_id === load.activity_type_id &&
      entry.department_id === load.department_id && entry.hours_per_event === load.hours_per_event &&
      equalIds(event.teacher_ids, teachers) && equalIds(event.room_ids, rooms) ? event : null
  }
  createEditor(load, groupId, slot, week) {
    if (this.group(groupId)?.load_failed || this.group(groupId)?.grid_failed) { this.status("Обновите данные группы перед планированием."); return }
    if (!load || load.group_id !== Number(groupId)) {
      const matching = load ? this.matchingLoad(load, groupId) : null
      if (matching) load = matching
      else if (load) {
        this.status(`В группе «${this.group(groupId).label}» нет подходящей нагрузки «${load.subject} · ${load.activity}». Выберите нагрузку этой группы.`)
        return
      } else {
        const entries = this.group(groupId).loads.filter(entry => !entry.complete)
        this.pendingCell = { groupId, slot, week }
        this.openEditor("Выберите нагрузку", entries.map(entry => `<button type="button" data-load="${entry.id}" data-action="day-planner#chooseCreateLoad">${escape(entry.subject)} · ${escape(entry.activity)}</button>`).join("") || "<p>Нет доступной нагрузки для этой группы.</p>", "pick"); return
      }
    }
    this.creation = { load, groupId: Number(groupId), slot: Number(slot), week }
    const weeks = this.dataValue.weeks.filter(item => this.dataValue.period === "semester" ? ["both", "odd", "even"].includes(item.code) : item.code === this.dataValue.period)
    const selectedWeek = weeks.find(item => item.code === week) || weeks[0]
    let html = `<p><strong>${escape(this.group(groupId).label)} · ${escape(load.subject)}</strong><br>${DAYS[this.day]} · ${escape(this.slots.find(item => item.id === Number(slot))?.label)} · ${escape(WEEK[week])}</p>${this.checks("Преподаватели", "teacher", load.teacher_options, load.teacher_ids)}${this.checks("Аудитории", "room", load.room_options, load.room_ids)}<input type="hidden" name="week_type_id" value="${selectedWeek?.id || ""}">`
    if (load.split_strategy === "SEPARATE") {
      const actualWeek = selectedWeek?.code || week
      const available = [1, 2].filter(number => !this.occupied(groupId, slot, actualWeek, [], number).length)
      const preferred = available.find(number => this.availableHours(load, number) >= this.cost(actualWeek, load)) || available[0] || 1
      html += `<label>Подгруппа<select name="subgroup"><option value="1" ${preferred === 1 ? "selected" : ""}>Подгруппа 1</option><option value="2" ${preferred === 2 ? "selected" : ""}>Подгруппа 2</option><option value="0">Вся группа</option></select></label>`
      if (available.length === 1) html += `<p>В это время свободна подгруппа ${available[0]}. Преподаватели и аудитории также должны быть свободны.</p>`
    }
    if (this.dataValue.period !== "semester") html += this.field("Дата занятия", "specific_date", "", "date")
    // Lecture candidates are derived from actual workload assignments, not subject text alone.
    const isLecture = /лек|lecture/i.test(load.activity) && load.teacher_ids.length > 0 && load.room_ids.length > 0
    const siblings = isLecture ? this.groups.map(group => ({ group, entry: this.matchingLoad(load, group.id) })).filter(({ group, entry }) => group.id !== Number(groupId) && entry && (!entry.complete || (selectedWeek && this.existingStreamLesson(load, group.id, slot, selectedWeek.id, load.teacher_ids, load.room_ids)))) : []
    this.creation.siblings = siblings
    if (isLecture) html += `<div data-stream-candidates>${this.streamCandidatesHtml(siblings, load, slot, week, selectedWeek)}</div>`
    this.openEditor("Создание занятия", html, "create")
    if (isLecture && this.dataValue.period === "semester") void this.loadStreamCandidates(this.creation, selectedWeek)
  }
  streamCandidatesHtml(siblings, load, slot, week, selectedWeek) {
    if (!siblings.length) return "<p>Других групп с такой нагрузкой пока нет.</p>"
    return `<fieldset><legend>Группы поточной лекции</legend><label>Поиск группы, курса или факультета<input type="search" data-action="input->day-planner#filterStreamCandidates"></label>${siblings.map(({ group }) => { const occupied = this.occupied(group.id, slot, week).length; const shared = selectedWeek && this.existingStreamLesson(load, group.id, slot, selectedWeek.id, load.teacher_ids, load.room_ids); if (shared) return `<label class="day-planner__check" data-stream-option><input type="checkbox" checked disabled>${escape(group.label)} — уже в этом потоке</label>`; return `<div data-stream-option><label class="day-planner__check ${occupied ? "is-conflict" : ""}"><input type="checkbox" name="stream_group" value="${escape(group.id)}" data-action="day-planner#streamSelection">${escape(group.label)}${occupied ? " — время занято" : ""}</label>${occupied ? `<label class="day-planner__check is-conflict"><input type="checkbox" name="remove_conflict" value="${escape(group.id)}">Удалить занятое занятие при сохранении</label>` : ""}</div>` }).join("")}<p>Показаны группы с той же лекцией, преподавателем и аудиторией. Занятые другим занятием группы отмечены красным.</p></fieldset>`
  }
  filterStreamCandidates(event) {
    const query = event.currentTarget.value.trim().toLocaleLowerCase()
    this.editor.querySelectorAll("[data-stream-option]").forEach(option => { option.hidden = !option.textContent.toLocaleLowerCase().includes(query) && !option.querySelector('input[name="stream_group"]:checked') })
  }
  async loadStreamCandidates(creation, selectedWeek) {
    const submit = this.editor.querySelector('button[type="submit"]')
    if (submit) submit.disabled = true
    try {
      const { load, groupId, slot, week } = creation
      const url = `${this.dataValue.catalog}?kind=stream&department_id=${load.department_id}&semester_id=${this.dataValue.semesterId}&requirement_id=${load.id}`
      const response = await fetch(url, { headers: { Accept: "application/json" } })
      if (!response.ok) throw new Error("Не удалось загрузить группы потока. Обновите страницу и повторите.")
      const data = await response.json()
      if (!this.editor.open || this.creation !== creation || this.editorMode !== "create") return
      const catalog = new Map(this.dataValue.groupCatalog.map(group => [group.id, group]))
      const faculties = new Map(this.dataValue.facultyCatalog.map(faculty => [faculty.id, faculty.label]))
      const existing = new Map(creation.siblings.map(item => [item.group.id, item]))
      for (const candidate of data.groups) {
        if (candidate.group_id === groupId || existing.has(candidate.group_id)) continue
        const group = catalog.get(candidate.group_id)
        if (!group) continue
        const entry = { ...load, id: candidate.id, group_id: group.id, remaining: candidate.remaining, complete: candidate.remaining <= 0 }
        existing.set(group.id, { group: { ...group, label: `${group.label} · ${group.course} курс · ${faculties.get(group.faculty_id) || "Факультет"}`, events: candidate.events }, entry })
      }
      creation.siblings = [...existing.values()]
      creation.siblings = creation.siblings.filter(({ group, entry }) => !entry.complete || (selectedWeek && this.existingStreamLesson(load, group.id, slot, selectedWeek.id, load.teacher_ids, load.room_ids)))
      this.query("[data-stream-candidates]").innerHTML = this.streamCandidatesHtml(creation.siblings, load, slot, week, selectedWeek)
    } catch (error) {
      if (this.editor.open && this.creation === creation && this.editorMode === "create") this.query("[data-editor-error]").textContent = error.message
    } finally {
      if (submit && this.creation === creation && this.editorMode === "create") submit.disabled = false
    }
  }
  chooseCreateLoad(event) { const cell = this.pendingCell; this.createEditor(this.load(event.currentTarget.dataset.load), cell.groupId, cell.slot, cell.week) }
  streamSelection() {
    const ids = this.checked(this.editor, "stream_group")
    this.element.querySelectorAll("td[data-group]").forEach(cell => cell.classList.toggle("is-stream-conflict", ids.includes(Number(cell.dataset.group)) && Number(cell.dataset.slot) === this.creation.slot && this.occupied(cell.dataset.group, this.creation.slot, this.creation.week).length > 0))
  }
  checked(scope, name) { return [...scope.querySelectorAll(`input[name="${name}"]:checked`)].map(input => Number(input.value)) }
  value(scope, name) { return scope.querySelector(`[name="${name}"]`)?.value }
  async saveEditor(event) {
    event.preventDefault()
    if (this.editorMode === "events") {
      const commands = [...this.editor.querySelectorAll("[data-edit-event]")].map(section => {
        const source = this.event(section.dataset.editEvent), rooms = this.checked(section, "room")
        return { operation: "update", id: source.id, attributes: { time_slot_id: Number(this.value(section, "time_slot_id")), week_type_id: Number(this.value(section, "week_type_id")), subgroup_number: Number(this.value(section, "subgroup") ?? source.subgroup), teacher_on_kafedra_ids: this.checked(section, "teacher"), room_id: rooms[0] || null, event_room_ids: rooms.slice(1) } }
      }); await this.commit(commands)
    } else if (this.editorMode === "create") {
      const { load, groupId, slot, week, siblings } = this.creation, groups = [groupId, ...this.checked(this.editor, "stream_group")], rooms = this.checked(this.editor, "room"), teachers = this.checked(this.editor, "teacher"), weekId = Number(this.value(this.editor, "week_type_id")), date = this.value(this.editor, "specific_date")
      if (!weekId) { this.query("[data-editor-error]").textContent = "Тип недели для выбранного периода не настроен."; return }
      const subgroup = Number(this.value(this.editor, "subgroup") || 0)
      if (subgroup && groups.length > 1) { this.query("[data-editor-error]").textContent = "Для подгруппы создайте занятие отдельно для каждой группы. Поток доступен для всей группы."; return }
      const removeConflicts = this.checked(this.editor, "remove_conflict").filter(id => groups.includes(id))
      const actualWeek = this.dataValue.weeks.find(item => item.id === weekId)?.code || week
      const conflicts = groups.filter(id => !removeConflicts.includes(id) && this.occupied(id, slot, actualWeek, [], id === groupId ? subgroup : 0).length)
      if (conflicts.length) {
        const other = subgroup === 1 ? 2 : 1
        this.query("[data-editor-error]").textContent = subgroup && conflicts.includes(groupId) && !this.occupied(groupId, slot, actualWeek, [], other).length
          ? `Подгруппа ${subgroup} уже занята. Выберите подгруппу ${other}.`
          : `Заняты группы: ${conflicts.map(id => this.group(id).label).join(", ")}. Снимите эти группы или удалите конфликтующие занятия.`
        return
      }
      const commands = groups.map(id => ({ operation: "create", attributes: { load_requirement_id: id === groupId ? load.id : siblings.find(item => item.group.id === id).entry.id, day_of_week: this.day, time_slot_id: slot, week_type_id: weekId, teacher_on_kafedra_ids: teachers, room_id: rooms[0] || null, event_room_ids: rooms.slice(1), subgroup_number: Number(this.value(this.editor, "subgroup") || 0), status: "scheduled", ...(date ? { specific_date: date } : {}) } }))
      const deletions = removeConflicts.flatMap(id => this.occupied(id, slot, actualWeek, [], id === groupId ? subgroup : 0).map(event => ({ operation: "delete", id: event.id })))
      const weekCode = this.dataValue.weeks.find(item => item.id === weekId)?.code
      const shared = /лек|lecture/i.test(load.activity) && teachers.length > 0 && rooms.length > 0 &&
        subgroup === 0 && !date && ["both", "odd", "even"].includes(weekCode)
      if (shared || groups.length > 1) {
        await this.commit([...deletions, { operation: shared ? "shared" : "stream", attributes: { day_of_week: this.day, time_slot_id: slot, call_number: this.slots.find(item => item.id === slot).call_number, week_type_id: weekId, week_type_code: weekCode, week_type_recommendation: weekCode, room_id: rooms[0] || null, event_room_ids: rooms.slice(1), teacher_on_kafedra_ids: teachers, group_semester_ids: groups, load_requirement_ids: commands.map(command => command.attributes.load_requirement_id), subgroup_number: 0, ...(date ? { specific_date: date } : {}) } }])
      } else await this.commit([...deletions, ...commands])
    } else if (this.editorMode === "group") {
      const group = this.editingGroup
      await this.commit([
        { operation: "group", id: group.base_group_id, attributes: { speciality_id: Number(this.value(this.editor, "speciality_id")), year_of_admission: this.value(this.editor, "year_of_admission"), funding_basis: this.value(this.editor, "funding_basis") } },
        { operation: "group_semester", id: group.id, attributes: { students_now: Number(this.value(this.editor, "students_now")), duration: Number(this.value(this.editor, "duration")) } }
      ])
    } else if (this.editorMode === "load") await this.saveLoad()
  }
  async editGroup(event) {
    const group = this.group(event.currentTarget.dataset.groupId)
    this.editingGroup = group
    this.openEditor("Изменить сведения о группе", "<p>Загрузка данных группы…</p>", "group-loading")
    try {
      const url = new URL(this.dataValue.catalog, window.location.origin)
      url.search = new URLSearchParams({ kind: "group", group_id: group.base_group_id, group_semester_id: group.id, faculty_id: group.faculty_id })
      const response = await fetch(url, { headers: { Accept: "application/json" } })
      if (!response.ok) throw new Error("Не удалось загрузить сведения о группе.")
      const data = await response.json()
      if (!this.editor.open || this.editingGroup !== group || this.editorMode !== "group-loading") return
      this.openEditor("Изменить сведения о группе", `<p><strong>${escape(group.label)}</strong></p><p>Название группы определяется специальностью и курсом.</p><label>Специальность<select name="speciality_id" required>${this.options(data.specialities, group.speciality_id)}</select></label><label>Год поступления<select name="year_of_admission" required>${this.admissionYearOptions(group.year_of_admission, data.admission_years || [])}</select></label><label>Основа обучения<select name="funding_basis"><option value="free" ${group.funding_basis !== "paid" ? "selected" : ""}>Бесплатная</option><option value="paid" ${group.funding_basis === "paid" ? "selected" : ""}>Платная</option></select></label><label>Количество студентов<input type="number" name="students_now" min="0" value="${escape(data.students_now ?? "")}" required></label><label>Продолжительность семестра<input type="number" name="duration" min="1" value="${escape(data.duration ?? "")}" required></label>`, "group")
    } catch (error) { if (this.editor.open && this.editorMode === "group-loading") this.query("[data-editor-error]").textContent = error.message }
  }
  filterLoads() {
    const query = this.query("[data-load-query]").value.toLocaleLowerCase().trim(), faculty = this.query("[data-load-faculty]").value, course = this.query("[data-load-course]").value, activity = this.query("[data-load-activity]").value, groupId = this.query("[data-load-group]").value, remaining = this.query("[data-load-remaining]").checked
    let count = 0
    this.element.querySelectorAll("[data-load-section]").forEach(section => {
      const group = this.group(section.dataset.groupId)
      section.querySelectorAll("[data-load-id]").forEach(article => {
        const entry = this.load(article.dataset.loadId)
        article.hidden = !!((faculty && String(group.faculty_id) !== faculty) || (course && String(group.course) !== course) || (groupId && String(group.id) !== groupId) || (activity && entry.activity !== activity) || (remaining && entry.complete) || (query && !`${entry.subject} ${entry.teachers} ${entry.room_label}`.toLocaleLowerCase().includes(query)))
        if (!article.hidden) count++
      })
      section.hidden = ![...section.querySelectorAll("[data-load-id]")].some(article => !article.hidden)
      if (query) section.open = true
    })
    this.query("[data-load-empty]").hidden = count > 0
  }
  async editLoad(event) {
    const load = this.load(event.currentTarget.closest("[data-load-id]").dataset.loadId)
    this.editingLoad = load
    this.openEditor("Редактирование нагрузки", `<p>${escape(this.group(load.group_id).label)} · ${escape(load.subject)}</p><p>Загрузка назначений…</p>`, "loading")
    try {
      const response = await fetch(`${this.dataValue.catalog}?department_id=${load.department_id}&semester_id=${this.dataValue.semesterId}&requirement_id=${load.id}`, { headers: { Accept: "application/json" } })
      if (!response.ok) throw new Error("Не удалось загрузить справочники.")
      const catalog = await response.json(); if (!this.editor.open || this.editingLoad !== load) return
      const catalogGroups = new Map(this.dataValue.groupCatalog.map(group => [group.id, group]))
      const faculties = new Map(this.dataValue.facultyCatalog.map(faculty => [faculty.id, faculty.label]))
      const compatible = catalog.load_groups.flatMap(entry => {
        const group = catalogGroups.get(entry.group_id)
        if (!group || group.id === load.group_id) return []
        const faculty = faculties.get(group.faculty_id) || "Факультет"
        return [{ group: { ...group, label: `${group.label} · ${group.course} курс · ${faculty}` }, entry }]
      }).filter((item, index, all) => all.findIndex(other => other.group.id === item.group.id) === index)
        .sort((a, b) => a.group.label.localeCompare(b.group.label, "ru"))
      this.loadSiblings = compatible
      const html = `${this.field("Поиск дисциплины", "subject_query", "")}<button type="button" data-action="day-planner#searchSubject">Найти дисциплину</button><label>Дисциплина<select name="subject_id">${this.options([{ id: load.subject_id, label: load.subject }], load.subject_id)}</select></label><label>Вид занятия<select name="activity_type_id">${this.options(catalog.activities, load.activity_type_id)}</select></label>${this.field("Назначено часов", "hours_assigned", load.hours_assigned, "number")}${this.field("Часов на занятие", "hours_per_event", load.hours_per_event, "number")}<label>Подгруппы<select name="split_strategy"><option value="TOGETHER" ${load.split_strategy === "TOGETHER" ? "selected" : ""}>Совместно</option><option value="SEPARATE" ${load.split_strategy === "SEPARATE" ? "selected" : ""}>Раздельно</option></select></label><label>Поиск преподавателя<input type="search" name="teacher_query" placeholder="Фамилия преподавателя кафедры" autocomplete="off" data-action="input->day-planner#filterAssignmentTeachers compositionend->day-planner#filterAssignmentTeachers"></label><div data-teacher-results>${this.checks("Преподаватели", "teacher", catalog.teachers, load.teacher_ids)}</div><p class="day-planner__search-status" data-teacher-status role="status">Выбранные преподаватели остаются видимыми при поиске.</p><label>Поиск аудитории<input type="search" name="room_query" placeholder="Номер или название, от трёх символов" autocomplete="off" data-action="input->day-planner#queueRoomSearch compositionend->day-planner#queueRoomSearch"></label><p class="day-planner__search-status" data-room-status role="status">Введите не менее трёх символов. Выбранные аудитории сохраняются.</p><div data-room-results>${this.checks("Аудитории", "room", load.room_options, load.room_ids)}</div><label>Поиск групп потока<input type="search" name="load_group_query" placeholder="Группа, курс или факультет" data-action="input->day-planner#filterLoadGroups"></label><div data-load-group-results>${this.checks("Применить также к группам потока", "load_group", compatible.map(({group}) => ({ id: group.id, label: group.label })), compatible.filter(({entry}) => entry.matching_assignments).map(({group}) => group.id))}<p>Отмечены группы с теми же преподавателями и аудиториями. Сохранение применит изменения к отмеченным нагрузкам.</p></div>`
      this.openEditor("Редактирование нагрузки", html, "load")
    } catch (error) { this.query("[data-editor-error]").textContent = error.message }
  }
  filterLoadGroups(event) {
    const query = event.currentTarget.value.trim().toLocaleLowerCase()
    this.editor.querySelectorAll('[data-load-group-results] label').forEach(label => {
      const input = label.querySelector('input[name="load_group"]')
      if (input) label.hidden = !label.textContent.toLocaleLowerCase().includes(query) && !input.checked
    })
  }
  async searchSubject() { await this.searchCatalog("subjects", "subject_query", options => { this.editor.querySelector('[name="subject_id"]').innerHTML = this.options(options, "") }) }
  filterAssignmentTeachers(event) {
    if (event?.isComposing) return
    const query = this.value(this.editor, "teacher_query").trim().toLocaleLowerCase()
    let matches = 0
    this.editor.querySelectorAll('[data-teacher-results] label').forEach(label => {
      const input = label.querySelector('input[name="teacher"]')
      if (!input) return
      const match = !query || label.textContent.toLocaleLowerCase().includes(query)
      if (match) matches++
      label.hidden = !match && !input.checked
    })
    this.query("[data-teacher-status]").textContent = matches ? `Найдено: ${matches}. Выбранные преподаватели остаются видимыми.` : "Преподаватели не найдены. Выбранные назначения сохранены."
  }
  queueRoomSearch(event) {
    clearTimeout(this.roomSearchTimer)
    this.searchControllers.get("rooms")?.abort()
    if (event?.isComposing) return
    const query = this.value(this.editor, "room_query").trim()
    if (query.length < 3) {
      this.query("[data-room-status]").textContent = "Введите не менее трёх символов. Выбранные аудитории сохраняются."
      if (!query) this.applyRoomResults(this.editingLoad.room_options)
      return
    }
    this.query("[data-room-status]").textContent = "Поиск аудиторий…"
    this.roomSearchTimer = setTimeout(() => { void this.searchRooms() }, 400)
  }
  applyRoomResults(options) {
    const selected = this.checked(this.editor, "room"), retained = [...this.editor.querySelectorAll('input[name="room"]:checked')].map(input => ({ id: Number(input.value), label: input.parentElement.textContent }))
    const all = [...new Map([...retained, ...options].map(option => [option.id, option])).values()]
    this.query("[data-room-results]").innerHTML = this.checks("Аудитории", "room", all, selected)
  }
  async searchRooms() { await this.searchCatalog("rooms", "room_query", options => this.applyRoomResults(options)) }
  async searchCatalog(kind, field, apply) {
    const query = this.value(this.editor, field).trim(), editorLoad = this.editingLoad
    const status = kind === "rooms" ? this.query("[data-room-status]") : this.query("[data-editor-error]")
    if (query.length < 3) { status.textContent = "Введите не менее трёх символов."; return }
    this.searchControllers.get(kind)?.abort()
    const controller = new AbortController()
    this.searchControllers.set(kind, controller)
    try {
      const response = await fetch(`${this.dataValue.catalog}?kind=${kind}&q=${encodeURIComponent(query)}`, { headers: { Accept: "application/json" }, signal: controller.signal })
      if (!response.ok) throw new Error("Не удалось выполнить поиск. Измените запрос, чтобы повторить.")
      const result = await response.json()
      if (controller.signal.aborted || !this.editor.open || this.editingLoad !== editorLoad || this.value(this.editor, field).trim() !== query) return
      apply(result.options)
      status.textContent = result.options.length ? `Найдено: ${result.options.length}.` : "Ничего не найдено. Выбранные назначения сохранены."
    } catch (error) { if (error.name !== "AbortError" && this.editor.open) status.textContent = error.message }
  }
  async saveLoad() {
    const load = this.editingLoad, entries = [load, ...this.checked(this.editor, "load_group").map(id => this.loadSiblings.find(item => item.group.id === id).entry)]
    const attributes = { subject_id: Number(this.value(this.editor, "subject_id")), activity_type_id: Number(this.value(this.editor, "activity_type_id")), hours_assigned: Number(this.value(this.editor, "hours_assigned")), hours_per_event: Number(this.value(this.editor, "hours_per_event")), split_strategy: this.value(this.editor, "split_strategy") }
    const assignment = { teacher_on_kafedra_ids: this.checked(this.editor, "teacher"), room_ids: this.checked(this.editor, "room") }
    await this.commit(entries.flatMap(entry => [{ operation: "load", id: entry.id, attributes }, { operation: "assign", id: entry.id, attributes: assignment }]))
  }
}
