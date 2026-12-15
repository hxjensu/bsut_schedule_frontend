import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  submit() {
    const faculty = this.element.querySelector("[name='faculty_id']")
    const semester = this.element.querySelector("[name='semester_id']")
    if (!faculty?.value || !semester?.value) return
    if (this.element.dataset.submitting === "true") return
    this.element.dataset.submitting = "true"
    this.element.requestSubmit()
  }
}
