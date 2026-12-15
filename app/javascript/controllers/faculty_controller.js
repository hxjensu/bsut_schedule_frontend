import { Controller } from "@hotwired/stimulus"

// The generic "a full-viewport page overlay is open" marker. The shell
// components style themselves off it; see the contract in application.css.
const OVERLAY_OPEN = "overlay-open"

// dialog_controller's marker for "a modal dialog is open". Read here, never
// written -- see #closeOnEscape.
const MODAL_OPEN = "modal-open"

// Drives the faculty picker's detail panel: opening/closing the fullscreen
// overlay, filtering groups by course without a request, and pointing the
// confirm control at the schedule type the visitor chose.
//
// Everything here is enhancement. Every control it listens to is a real link:
// with JavaScript off the faculty card, the carousel arrows, the course, the
// group and the schedule type all navigate to a server-rendered page that
// shows the same state. That is also why each handler bails out BEFORE
// calling preventDefault when a target it needs is missing -- swallowing the
// click and then failing would leave a silently dead control, which is worse
// than having no JavaScript at all.
export default class extends Controller {
  static targets = ["grid", "detail", "close", "previous", "next", "course", "group", "scheduleType", "confirm"]
  static values = { open: Boolean }

  connect() {
    this.motionAnimations = []
    this.beforeFrameHandler = () => { this.layoutOrigin = this.captureLayout() }
    this.element.addEventListener("turbo:before-frame-render", this.beforeFrameHandler)
    this.frameLoadHandler = (event) => this.frameLoaded(event)
    this.element.addEventListener("turbo:frame-load", this.frameLoadHandler)

    // Back-navigation restores this page from the bfcache (or from Turbo's
    // snapshot cache) with the DOM exactly as it was left -- overlay open,
    // body scroll locked. Re-syncing on restore keeps that from stranding the
    // visitor on an unscrollable page.
    this.pageshowHandler = (event) => { if (event.persisted) this.sync() }
    window.addEventListener("pageshow", this.pageshowHandler)

    // Registered by hand in the CAPTURE phase rather than as a
    // `keydown@window` Stimulus action, and the phase is the whole point.
    // dialog_controller listens for Escape on `document` in the bubble phase,
    // which runs BEFORE a window bubble listener -- so by the time a bubble
    // handler here looked at `modal-open` the dialog had already cleared it,
    // and Escape tore down the panel underneath the dialog it had just
    // closed. Capturing at the window sees the state before anyone has
    // reacted to the keypress.
    this.escapeHandler = (event) => this.closeOnEscape(event)
    window.addEventListener("keydown", this.escapeHandler, true)

    this.sync()
  }

  disconnect() {
    this.motionAnimations?.forEach(animation => animation.cancel())
    this.element.removeEventListener("turbo:before-frame-render", this.beforeFrameHandler)
    this.monogramAnimation?.cancel()
    this.element.removeEventListener("turbo:frame-load", this.frameLoadHandler)
    window.removeEventListener("pageshow", this.pageshowHandler)
    window.removeEventListener("keydown", this.escapeHandler, true)
    document.body.classList.remove(OVERLAY_OPEN)
  }

  // The server renders the panel open only when the visitor landed on
  // /group/:id directly. Any other open state in the DOM is a restored
  // snapshot, so the page starts at the catalog again.
  sync() {
    if (this.openValue) this.markOpen(); else this.markClosed()
  }

  open(event) {
    if (!this.hasDetailTarget) return

    this.lastCard = event.currentTarget
    this.transitionOrigin = this.lastCard.querySelector(".faculty-monogram")?.getBoundingClientRect()
    this.detailTarget.classList.add("awaiting-course")
    this.pendingFocus = "close"
    this.markOpen()
  }

  close(event) {
    if (!this.hasDetailTarget) return

    event.preventDefault()
    this.markClosed()
    if (this.lastCard) this.lastCard.focus()
  }

  closeOnEscape(event) {
    if (event.key !== "Escape") return
    if (!this.hasDetailTarget || !this.detailTarget.classList.contains("is-open")) return

    // A dialog can be opened on top of this panel -- the profile control is
    // deliberately kept reachable above it. dialog_controller listens for
    // Escape too, so without this guard one keypress would close the dialog
    // AND tear down the panel underneath it, discarding the course and group
    // the visitor had already picked. Escape dismisses the topmost layer only.
    if (document.body.classList.contains(MODAL_OPEN)) return

    this.markClosed()
    if (this.lastCard) this.lastCard.focus()
  }

  // Remembers which control the visitor used so focus can land on its
  // replacement once the frame has swapped.
  refocus(event) {
    this.pendingFocus = event.params.focus
  }

  selectCourse(event) {
    if (!this.hasGroupTarget || !this.hasCourseTarget) return

    event.preventDefault()

    // Re-clicking the course that is already showing is a no-op, not a reset.
    // Without this, tapping the current course again would clear the group and
    // schedule type the visitor had already chosen.
    if (event.currentTarget.classList.contains("is-active") && !this.detailTarget.classList.contains("awaiting-course")) return

    const origin = this.captureLayout()
    this.detailTarget.classList.remove("awaiting-course")

    const course = event.currentTarget.dataset.course

    this.courseTargets.forEach((element) => element.classList.toggle("is-active", element === event.currentTarget))
    this.groupTargets.forEach((element) => {
      element.hidden = element.dataset.course !== course
      element.classList.remove("is-active")
    })
    this.resetSchedules()
    this.animateLayout(origin)
    this.reveal(this.groupTargets.filter(element => !element.hidden))
  }

  selectGroup(event) {
    // No preventDefault: this link loads the schedule types into the nested
    // frame. Only the selected-state paint happens here.
    if (!this.hasGroupTarget) return

    this.groupTargets.forEach((element) => element.classList.toggle("is-active", element === event.currentTarget))
  }

  selectType(event) {
    if (!this.hasConfirmTarget) return

    event.preventDefault()
    this.scheduleTypeTargets.forEach((element) => element.classList.toggle("is-active", element === event.currentTarget))
    this.confirmTarget.setAttribute("href", event.currentTarget.dataset.confirmPath)
  }

  frameLoaded(event) {
    if (event.target.id === "faculty_schedules") {
      this.animateLayout(this.layoutOrigin)
      this.reveal(Array.from(event.target.querySelectorAll(".faculty-detail-schedules, .faculty-detail-confirm")))
      return
    }
    if (event.target.id !== "faculty_detail") return

    // Also covers the carousel, which swaps this frame without going through
    // #open.
    this.markOpen()

    this.animateMonogram()

    const focus = this.pendingFocus
    this.pendingFocus = null
    if (focus === "previous" && this.hasPreviousTarget) this.previousTarget.focus()
    else if (focus === "next" && this.hasNextTarget) this.nextTarget.focus()
    else if (this.hasCloseTarget) this.closeTarget.focus()
  }

  animateMonogram() {
    const origin = this.transitionOrigin
    this.transitionOrigin = null
    if (!origin || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    const monogram = this.detailTarget.querySelector(".faculty-detail-product .faculty-monogram")
    if (!monogram) return
    const destination = monogram.getBoundingClientRect()
    if (!destination.width || !destination.height) return

    const x = origin.left + origin.width / 2 - destination.left - destination.width / 2
    const y = origin.top + origin.height / 2 - destination.top - destination.height / 2
    const scale = origin.width / destination.width
    this.monogramAnimation?.cancel()
    this.monogramAnimation = monogram.animate([
      { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: .6 },
      { transform: "translate(0, 0) scale(1)", opacity: 1 }
    ], { duration: 620, easing: "cubic-bezier(.2,.8,.2,1)" })
  }

  captureLayout() {
    if (!this.hasDetailTarget) return []
    return [".faculty-detail-courses", ".faculty-detail-groups"].map(selector => {
      const element = this.detailTarget.querySelector(selector)
      return { selector, rect: element?.getBoundingClientRect() }
    })
  }

  animateLayout(origin = []) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    this.motionAnimations.forEach(animation => animation.cancel())
    this.motionAnimations = []
    origin.forEach(({ selector, rect }) => {
      const element = this.detailTarget.querySelector(selector)
      if (!element || !rect?.height) return
      const next = element.getBoundingClientRect()
      if (!next.height) return
      this.motionAnimations.push(element.animate([
        { transform: `translate(${rect.left - next.left}px, ${rect.top - next.top}px)` },
        { transform: "none" }
      ], { duration: 520, easing: "cubic-bezier(.22,1,.36,1)" }))
    })
  }

  reveal(elements) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    elements.forEach((element, index) => {
      this.motionAnimations.push(element.animate([
        { opacity: 0, transform: "translateY(20px)" },
        { opacity: 1, transform: "none" }
      ], { duration: 440, delay: Math.min(index, 5) * 35 + 80,
        easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }))
    })
  }

  // Switching course invalidates the schedule types shown for the previously
  // selected group. The src is dropped as well as the contents: without that,
  // re-picking the same group later would set an unchanged src, Turbo would
  // treat it as a no-op and the panel would stay blank.
  resetSchedules() {
    const frame = this.element.querySelector("#faculty_schedules")
    if (!frame) return

    frame.removeAttribute("src")
    frame.replaceChildren()
  }

  markOpen() {
    if (!this.hasDetailTarget) return

    this.detailTarget.classList.add("is-open")
    this.detailTarget.setAttribute("aria-hidden", "false")
    // `inert` rides with aria-hidden: without it the grid's faculty-card links
    // stay in the tab order behind the open overlay, so the first Tab lands in
    // a subtree assistive tech has been told to ignore.
    if (this.hasGridTarget) {
      this.gridTarget.setAttribute("aria-hidden", "true")
      this.gridTarget.setAttribute("inert", "")
    }
    document.body.classList.add(OVERLAY_OPEN)
  }

  markClosed() {
    this.transitionOrigin = null
    this.motionAnimations?.forEach(animation => animation.cancel())
    this.detailTarget?.classList.remove("awaiting-course")
    this.monogramAnimation?.cancel()
    if (!this.hasDetailTarget) return

    this.detailTarget.classList.remove("is-open")
    this.detailTarget.setAttribute("aria-hidden", "true")
    if (this.hasGridTarget) {
      this.gridTarget.removeAttribute("aria-hidden")
      this.gridTarget.removeAttribute("inert")
    }
    document.body.classList.remove(OVERLAY_OPEN)
  }
}
