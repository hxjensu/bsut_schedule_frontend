import { Controller } from "@hotwired/stimulus"

// One controller on <body> owns every dialog, so only one can be open at a
// time and the scroll lock has a single owner. Per-dialog controllers would
// each need to know about the others to enforce that.
export default class extends Controller {
  static targets = ["panel"]

  connect() {
    this.escHandler = (event) => { if (event.key === "Escape") this.close() }
    document.addEventListener("keydown", this.escHandler)

    // A dialog is a full-viewport overlay. Back-navigation restores the page
    // from the bfcache with the DOM exactly as it was left, so a dialog that
    // was open when the visitor navigated away comes back open -- swallowing
    // every click on the restored page and holding the scroll lock. Resetting
    // on restore is the only place that can catch it, since connect() does not
    // run again for a bfcache restore.
    this.pageshowHandler = (event) => { if (event.persisted) this.hideAll() }
    window.addEventListener("pageshow", this.pageshowHandler)

    // ?auth=1 is how require_account asks for the login dialog after bouncing
    // an unauthenticated visitor off a protected route.
    if (new URLSearchParams(window.location.search).get("auth") === "1") {
      this.show("auth")
    }
  }

  disconnect() {
    document.removeEventListener("keydown", this.escHandler)
    window.removeEventListener("pageshow", this.pageshowHandler)
  }

  open(event) {
    event.preventDefault()
    this.lastTrigger = event.currentTarget
    this.show(event.params.name)
  }

  // Closing is two separate concerns: hiding the panels, and returning focus to
  // whatever opened them. show() needs the first but must NOT do the second --
  // it used to call close(), which cleared lastTrigger that open() had just
  // set, so Escape later found nothing to focus and the visitor was dumped back
  // on <body>.
  close() {
    this.hideAll()

    if (this.lastTrigger) {
      this.lastTrigger.focus()
      this.lastTrigger = null
    }
  }

  hideAll() {
    this.panelTargets.forEach((panel) => {
      panel.classList.remove("is-open")
      panel.setAttribute("aria-hidden", "true")
    })
    document.body.classList.remove("modal-open")
  }

  closeOnBackdrop(event) {
    if (event.target === event.currentTarget) this.close()
  }

  show(name) {
    const panel = this.panelTargets.find((target) => target.dataset.dialogName === name)
    if (!panel) return

    this.hideAll()
    panel.classList.add("is-open")
    panel.setAttribute("aria-hidden", "false")
    document.body.classList.add("modal-open")
    panel.querySelector("input, button, a")?.focus()
  }
}
