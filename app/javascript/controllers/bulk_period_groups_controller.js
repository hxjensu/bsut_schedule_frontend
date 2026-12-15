import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["group", "faculty", "course"]

  search(event) {
    if (event.currentTarget.value.trim()) this.element.querySelectorAll(".period-bulk__groups details").forEach(details => { details.open = true })
  }

  toggleFaculty(event) {
    this.groupTargets.filter(input => input.dataset.faculty === event.currentTarget.dataset.faculty)
      .forEach(input => { input.checked = event.currentTarget.checked })
    this.sync()
  }

  toggleCourse(event) {
    const { faculty, course } = event.currentTarget.dataset
    this.groupTargets.filter(input => input.dataset.faculty === faculty && input.dataset.course === course)
      .forEach(input => { input.checked = event.currentTarget.checked })
    this.sync()
  }

  sync() {
    for (const input of [...this.facultyTargets, ...this.courseTargets]) {
      const matches = this.groupTargets.filter(group => group.dataset.faculty === input.dataset.faculty &&
        (!input.dataset.course || group.dataset.course === input.dataset.course))
      const count = matches.filter(group => group.checked).length
      input.checked = matches.length > 0 && count === matches.length
      input.indeterminate = count > 0 && count < matches.length
    }
  }
}
