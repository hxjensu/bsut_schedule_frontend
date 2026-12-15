import { Controller } from "@hotwired/stimulus"

// The /guide page-flip engine. Direct port of
// apps/frontend/src/features/public/guideBookEngine.ts (itself a port of
// schedule_home/guide.js) onto Stimulus's connect/disconnect lifecycle, which
// is the same "attach once to a DOM subtree, detach on teardown" shape the
// React version already had.
//
// Differences from that port, all deliberate:
//
//  * Element lookup goes through Stimulus targets instead of document ids, so
//    the engine cannot accidentally reach outside its own <main>.
//  * Keyboard handling is bound to the book element rather than to `window`.
//    A page-global ArrowLeft/ArrowRight hijack is hostile (it fires while the
//    visitor is trying to scroll or move a caret elsewhere); bound to a
//    focusable book it is scoped, discoverable and does not fight the page.
//    Home/End were added for the same reason — cheap, and the only way to get
//    to page 06 without six presses.
//  * Two real prev/next buttons drive turnBackward/turnForward. The reference
//    is pointer-only, which leaves the whole page unusable by keyboard and by
//    assistive tech.
//  * Progressive enhancement: the six pages are server-rendered and readable
//    with this controller absent. `is-interactive` is added on connect so the
//    stylesheet only promises `cursor: grab` / `touch-action: none` once the
//    drag actually exists.
//  * `prefers-reduced-motion` collapses the flip durations. The CSS media
//    query in _guide_page.css cannot do this on its own: these are rAF
//    animations, not CSS transitions.
//  * pageshow resets transient state. bfcache restores the DOM exactly as it
//    was left, so a visitor who navigated away mid-drag would otherwise come
//    back to a half-turned sheet and a body stuck in `book-dragging`.
const PAGE_COUNT = 6
const SHEET_COUNT = Math.ceil(PAGE_COUNT / 2)

const clamp01 = (value) => Math.max(0, Math.min(1, value))
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOutQuart = (t) => 1 - (1 - t) ** 4
const pad2 = (value) => String(value).padStart(2, "0")

export default class extends Controller {
  static targets = ["book", "sheet", "pageIndex", "progress", "prev", "next"]

  connect() {
    // Every one of these is required. Bail out entirely rather than half-wire
    // the engine: a partially attached controller that calls preventDefault()
    // and then throws on a missing target leaves the page dead to the pointer,
    // which is strictly worse than no JavaScript at all.
    if (!this.hasBookTarget || !this.hasPageIndexTarget || !this.hasProgressTarget) return
    if (this.sheetTargets.length !== SHEET_COUNT) return

    this.sheets = this.sheetTargets
    this.sheetState = this.sheets.map(() => ({ progress: 0, animationFrame: 0, animationToken: 0 }))
    this.spread = 0
    this.active = null
    this.locked = false
    this.dragFrame = 0
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    this.onPointerDown = (event) => this.beginDrag(event)
    this.onPointerMove = (event) => this.moveDrag(event)
    this.onPointerUp = (event) => { void this.finishDrag(event, false) }
    this.onPointerCancel = (event) => { void this.finishDrag(event, true) }
    this.onDblClick = (event) => this.handleDblClick(event)
    this.onKeyDown = (event) => this.handleKeyDown(event)
    this.onPageShow = (event) => { if (event.persisted) this.resetToClosed() }

    const book = this.bookTarget
    book.addEventListener("pointerdown", this.onPointerDown)
    book.addEventListener("pointermove", this.onPointerMove)
    book.addEventListener("pointerup", this.onPointerUp)
    book.addEventListener("pointercancel", this.onPointerCancel)
    book.addEventListener("dblclick", this.onDblClick)
    book.addEventListener("keydown", this.onKeyDown)
    window.addEventListener("pageshow", this.onPageShow)

    // Two honesty flags, not decoration. `is-interactive` is what lets the
    // stylesheet promise `cursor: grab` / `touch-action: none`; `is-live` is
    // what reveals the prev/next buttons and the drag hint. Without this
    // controller all three would be lies -- a button that cannot turn a page
    // and a hint about a drag that does not exist.
    book.classList.add("is-interactive")
    this.element.classList.add("is-live")
    this.attached = true

    this.updateStacking()
    this.updateMeta()
  }

  disconnect() {
    if (!this.attached) return

    const book = this.bookTarget
    book.removeEventListener("pointerdown", this.onPointerDown)
    book.removeEventListener("pointermove", this.onPointerMove)
    book.removeEventListener("pointerup", this.onPointerUp)
    book.removeEventListener("pointercancel", this.onPointerCancel)
    book.removeEventListener("dblclick", this.onDblClick)
    book.removeEventListener("keydown", this.onKeyDown)
    window.removeEventListener("pageshow", this.onPageShow)

    if (this.dragFrame) cancelAnimationFrame(this.dragFrame)
    this.sheets.forEach((_, index) => this.cancelSheetAnimation(index))
    document.body.classList.remove("book-dragging")
    book.classList.remove("is-interactive", "is-dragging")
    this.element.classList.remove("is-live")
    this.attached = false
  }

  // ===== Stimulus actions =====

  // No preventDefault: both are type="button", so there is no default to
  // suppress, and suppressing one before knowing the engine is live is exactly
  // how a control ends up silently dead.
  turnNext() { void this.turnForward() }

  turnPrev() { void this.turnBackward() }

  // ===== State readout =====

  visiblePages() {
    if (this.spread === 0) return [0]
    if (this.spread === SHEET_COUNT) return [PAGE_COUNT - 1]
    return [this.spread * 2 - 1, this.spread * 2]
  }

  updateMeta() {
    const visible = this.visiblePages()
    this.pageIndexTarget.textContent = visible.length === 1
      ? pad2(visible[0] + 1)
      : `${pad2(visible[0] + 1)}—${pad2(visible[1] + 1)}`

    const visibleSet = new Set(visible)
    Array.from(this.progressTarget.querySelectorAll("i")).forEach((mark, index) => {
      mark.classList.toggle("is-active", visibleSet.has(index))
    })

    // A face the visitor cannot see is a face a screen reader should not read.
    // Applied here rather than server-side on purpose: with this controller
    // absent, no face is hidden and all six pages stay in the accessibility
    // tree, which is the point of rendering them server-side.
    this.sheets.forEach((sheet) => {
      const front = sheet.querySelector(".book-sheet-front")
      const back = sheet.querySelector(".book-sheet-back")
      if (front) front.setAttribute("aria-hidden", visibleSet.has(Number(front.dataset.page)) ? "false" : "true")
      if (back) back.setAttribute("aria-hidden", visibleSet.has(Number(back.dataset.page)) ? "false" : "true")
    })

    if (this.hasPrevTarget) this.prevTarget.disabled = this.spread <= 0
    if (this.hasNextTarget) this.nextTarget.disabled = this.spread >= SHEET_COUNT
  }

  // ===== Rendering =====

  applyBookFold(progress = 0) {
    const p = clamp01(progress)
    const arc = Math.sin(Math.PI * p)
    const book = this.bookTarget
    book.style.setProperty("--book-fold", arc.toFixed(4))
    book.style.setProperty("--book-fold-side", p < 0.5 ? "1" : "-1")
    book.style.setProperty("--spine-width", `${(18 + arc * 10).toFixed(2)}px`)
    book.style.setProperty("--spine-z", `${(5 + arc * 3).toFixed(2)}px`)
    book.style.setProperty("--spine-blur", `${(arc * 0.35).toFixed(2)}px`)
  }

  applySheetVisual(sheetIndex, progress) {
    const sheet = this.sheets[sheetIndex]
    if (!sheet) return

    const p = clamp01(progress)
    const arc = Math.sin(Math.PI * p)
    const phase = Math.sin(Math.PI * 2 * p)
    const edgeCurl = Math.sin(Math.PI * Math.min(1, p * 1.35)) * Math.sin(Math.PI * Math.min(1, (1 - p) * 1.35))
    const shade = arc ** 0.82
    const contentShift = phase * 1.7

    this.sheetState[sheetIndex].progress = p
    sheet.style.setProperty("--angle", `${(-180 * p).toFixed(3)}deg`)
    sheet.style.setProperty("--lift", `${(arc * 24).toFixed(2)}px`)
    sheet.style.setProperty("--skew", `${(phase * 1.15).toFixed(3)}deg`)
    sheet.style.setProperty("--tilt", `${(phase * 0.42).toFixed(3)}deg`)
    sheet.style.setProperty("--scale-x", (1 - arc * 0.018).toFixed(5))
    sheet.style.setProperty("--shift-y", `${(-arc * 2.4).toFixed(2)}px`)
    sheet.style.setProperty("--shade", shade.toFixed(4))
    sheet.style.setProperty("--curl", edgeCurl.toFixed(4))
    sheet.style.setProperty("--fold-x", `${(100 - p * 100).toFixed(2)}%`)
    sheet.style.setProperty("--content-shift", `${contentShift.toFixed(2)}px`)
    sheet.style.setProperty("--content-shift-back", `${(-contentShift).toFixed(2)}px`)
    sheet.style.setProperty("--content-scale", (1 - arc * 0.008).toFixed(5))
    sheet.style.setProperty("--face-overlay-opacity", (0.1 + shade * 0.72).toFixed(4))
    sheet.style.setProperty("--edge-overlay-opacity", (0.08 + shade * 0.84).toFixed(4))
    sheet.style.setProperty("--corner-radius", `${(edgeCurl * 13).toFixed(2)}px`)
    sheet.style.setProperty("--corner-radius-small", `${(edgeCurl * 10).toFixed(2)}px`)
    sheet.style.setProperty("--edge-width", `${(2 + edgeCurl * 4).toFixed(2)}px`)
    sheet.style.setProperty("--edge-blur", `${(edgeCurl * 8).toFixed(2)}px`)
    sheet.style.setProperty("--cast-shift", `${(-edgeCurl * 8).toFixed(2)}px`)
    sheet.style.setProperty("--cast-blur", `${(5 + shade * 13).toFixed(2)}px`)
    sheet.style.setProperty("--cast-opacity", (shade * 0.55).toFixed(4))
    sheet.style.setProperty("--shadow-x", `${(-6 - arc * 22).toFixed(2)}px`)
    sheet.style.setProperty("--shadow-y", `${(7 + arc * 6).toFixed(2)}px`)
    sheet.style.setProperty("--shadow-blur", `${(9 + arc * 18).toFixed(2)}px`)
    this.applyBookFold(p)
  }

  updateStacking(activeIndex = -1) {
    this.sheets.forEach((sheet, index) => {
      if (index === activeIndex) { sheet.style.zIndex = "60"; return }
      sheet.style.zIndex = index < this.spread ? String(18 + index) : String(45 - index)
    })
  }

  // ===== Animation =====

  cancelSheetAnimation(sheetIndex) {
    const state = this.sheetState[sheetIndex]
    if (!state) return
    state.animationToken += 1
    if (state.animationFrame) cancelAnimationFrame(state.animationFrame)
    state.animationFrame = 0
  }

  animateSheet(sheetIndex, target, options = {}) {
    const state = this.sheetState[sheetIndex]
    const sheet = this.sheets[sheetIndex]
    if (!state || !sheet) return Promise.resolve(false)

    this.cancelSheetAnimation(sheetIndex)
    const token = state.animationToken
    const from = state.progress
    const distance = Math.abs(target - from)
    const duration = this.reducedMotion ? 1 : (options.duration ?? Math.max(280, 630 * distance + 160))
    const easing = options.easing ?? easeInOutCubic
    const start = performance.now()

    sheet.classList.remove("is-dragging")
    sheet.classList.add("is-settling")
    this.bookTarget.classList.add("is-turning")

    return new Promise((resolve) => {
      const tick = (now) => {
        if (state.animationToken !== token) { resolve(false); return }
        const t = clamp01((now - start) / duration)
        this.applySheetVisual(sheetIndex, from + (target - from) * easing(t))
        if (t < 1) { state.animationFrame = requestAnimationFrame(tick); return }
        state.animationFrame = 0
        this.applySheetVisual(sheetIndex, target)
        sheet.classList.remove("is-settling")
        this.bookTarget.classList.remove("is-turning")
        this.applyBookFold(0)
        resolve(true)
      }
      state.animationFrame = requestAnimationFrame(tick)
    })
  }

  async turnForward() {
    if (this.locked || this.active || this.spread >= SHEET_COUNT) return
    this.locked = true
    const sheetIndex = this.spread
    this.updateStacking(sheetIndex)
    await this.animateSheet(sheetIndex, 1, { duration: 720, easing: easeOutQuart })
    this.spread += 1
    this.updateStacking()
    this.updateMeta()
    this.locked = false
  }

  async turnBackward() {
    if (this.locked || this.active || this.spread <= 0) return
    this.locked = true
    const sheetIndex = this.spread - 1
    this.updateStacking(sheetIndex)
    await this.animateSheet(sheetIndex, 0, { duration: 720, easing: easeOutQuart })
    this.spread -= 1
    this.updateStacking()
    this.updateMeta()
    this.locked = false
  }

  // ===== Pointer drag =====

  pointerMode(event) {
    if (this.locked) return null
    const rect = this.bookTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const center = rect.width / 2
    if (x >= center && this.spread < SHEET_COUNT) return { direction: "forward", sheetIndex: this.spread, rect, x, center }
    if (x < center && this.spread > 0) return { direction: "backward", sheetIndex: this.spread - 1, rect, x, center }
    return null
  }

  beginDrag(event) {
    if ((event.pointerType === "mouse" && event.button !== 0) || this.locked || this.active) return
    const mode = this.pointerMode(event)
    // Nothing to turn in that direction: leave the event alone so the page
    // still scrolls / the book still takes focus.
    if (!mode) return

    this.cancelSheetAnimation(mode.sheetIndex)
    const sheet = this.sheets[mode.sheetIndex]
    const initialProgress = mode.direction === "forward" ? 0 : 1
    this.applySheetVisual(mode.sheetIndex, initialProgress)

    this.active = {
      ...mode,
      sheet,
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocity: 0,
      progress: initialProgress,
      pendingProgress: initialProgress,
      moved: 0
    }

    this.updateStacking(mode.sheetIndex)
    sheet.classList.add("is-dragging")
    this.bookTarget.classList.add("is-dragging")
    document.body.classList.add("book-dragging")
    this.bookTarget.setPointerCapture?.(event.pointerId)
    event.preventDefault()
  }

  flushDragFrame() {
    this.dragFrame = 0
    if (!this.active) return
    this.active.progress = this.active.pendingProgress
    this.applySheetVisual(this.active.sheetIndex, this.active.progress)
  }

  moveDrag(event) {
    const active = this.active
    if (!active || event.pointerId !== active.pointerId) return

    const samples = event.getCoalescedEvents?.() ?? [event]
    const sample = samples[samples.length - 1] ?? event
    const now = performance.now()
    const dt = Math.max(1, now - active.lastTime)
    active.velocity = active.velocity * 0.68 + ((sample.clientX - active.lastX) / dt) * 0.32
    active.lastX = sample.clientX
    active.lastTime = now

    const dx = sample.clientX - active.startX
    active.moved = Math.max(active.moved, Math.abs(dx))

    if (active.direction === "forward") {
      const travel = Math.max(120, active.startX - (active.rect.left + active.center))
      active.pendingProgress = clamp01(-dx / travel)
    } else {
      const travel = Math.max(120, active.rect.left + active.center - active.startX)
      active.pendingProgress = clamp01(1 - dx / travel)
    }

    if (!this.dragFrame) this.dragFrame = requestAnimationFrame(() => this.flushDragFrame())
    event.preventDefault()
  }

  async finishDrag(event, cancelled = false) {
    const state = this.active
    if (!state || (event && event.pointerId !== state.pointerId)) return

    if (this.dragFrame) {
      cancelAnimationFrame(this.dragFrame)
      this.dragFrame = 0
      state.progress = state.pendingProgress
      this.applySheetVisual(state.sheetIndex, state.progress)
    }

    this.active = null
    this.bookTarget.classList.remove("is-dragging")
    document.body.classList.remove("book-dragging")
    try { this.bookTarget.releasePointerCapture?.(state.pointerId) } catch { /* already released */ }

    const rect = state.rect
    const clickForward = state.direction === "forward" && state.moved < 7 && state.x > rect.width * 0.88
    const clickBackward = state.direction === "backward" && state.moved < 7 && state.x < rect.width * 0.12

    let commit = false
    if (!cancelled) {
      commit = state.direction === "forward"
        ? state.progress > 0.36 || state.velocity < -0.34 || clickForward
        : state.progress < 0.64 || state.velocity > 0.34 || clickBackward
    }

    const target = state.direction === "forward" ? (commit ? 1 : 0) : (commit ? 0 : 1)

    if (commit) {
      this.spread += state.direction === "forward" ? 1 : -1
      this.updateMeta()
    }

    this.locked = true
    this.updateStacking(state.sheetIndex)
    await this.animateSheet(state.sheetIndex, target, {
      duration: Math.max(260, 610 * Math.abs(target - state.progress) + 120),
      easing: easeOutQuart
    })
    this.updateStacking()
    this.locked = false
  }

  // ===== Keyboard and dblclick =====

  handleDblClick(event) {
    if (this.locked || this.active) return
    const rect = this.bookTarget.getBoundingClientRect()
    if (event.clientX - rect.left >= rect.width / 2) void this.turnForward()
    else void this.turnBackward()
  }

  handleKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return

    switch (event.key) {
      case "ArrowRight":
      case "PageDown":
        event.preventDefault(); void this.turnForward(); break
      case "ArrowLeft":
      case "PageUp":
        event.preventDefault(); void this.turnBackward(); break
      case "Home":
        event.preventDefault(); void this.seek(0); break
      case "End":
        event.preventDefault(); void this.seek(SHEET_COUNT); break
      default:
        break
    }
  }

  // Walks to a spread one turn at a time so the visual state of every sheet in
  // between ends up consistent with `spread`. The guard and the no-progress
  // break matter: turnForward/turnBackward are no-ops while `locked` is set, so
  // a naive `while (this.spread !== target)` would spin forever if a turn were
  // ever refused.
  async seek(targetSpread) {
    const clamped = Math.max(0, Math.min(SHEET_COUNT, targetSpread))
    let guard = SHEET_COUNT + 1

    while (this.spread !== clamped && guard > 0) {
      guard -= 1
      const before = this.spread
      if (this.spread < clamped) await this.turnForward()
      else await this.turnBackward()
      if (this.spread === before) break
    }
  }

  // ===== bfcache restore =====

  resetToClosed() {
    if (this.dragFrame) { cancelAnimationFrame(this.dragFrame); this.dragFrame = 0 }
    this.active = null
    this.locked = false
    document.body.classList.remove("book-dragging")
    this.bookTarget.classList.remove("is-dragging", "is-turning")
    this.sheets.forEach((sheet, index) => {
      this.cancelSheetAnimation(index)
      sheet.classList.remove("is-dragging", "is-settling")
      this.applySheetVisual(index, index < this.spread ? 1 : 0)
    })
    this.applyBookFold(0)
    this.updateStacking()
    this.updateMeta()
  }
}
