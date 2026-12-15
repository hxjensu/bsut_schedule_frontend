import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["query", "faculty", "group", "count"]
  connect() { this.sync() }
  toggleBranch(event) {
    const scope = event.target.closest(event.target.dataset.branch === "faculty" ? ".planner-group-picker__faculty" : ".planner-group-picker__course")
    scope.querySelectorAll('input[name="groups[]"]').forEach(input => { input.checked = event.target.checked })
    this.sync(); this.promote()
  }
  change() { this.sync(); this.promote() }
  clear() { this.groupTargets.forEach(input => { input.checked = false }); this.sync() }
  sync() {
    this.element.querySelectorAll("[data-branch]").forEach(input => {
      const scope = input.closest(input.dataset.branch === "faculty" ? ".planner-group-picker__faculty" : ".planner-group-picker__course")
      const groups = [...scope.querySelectorAll('input[name="groups[]"]')]
      input.checked = groups.length > 0 && groups.every(item => item.checked)
      input.indeterminate = !input.checked && groups.some(item => item.checked)
      input.disabled = !groups.length
    })
    this.countTarget.textContent = `Выбрано групп: ${this.groupTargets.filter(input => input.checked).length}`
  }
  promote() {
    const container = this.element.querySelector(".planner-group-picker__list")
    this.facultyTargets.filter(faculty => faculty.querySelector('input[name="groups[]"]:checked')).reverse().forEach(faculty => container.prepend(faculty))
  }
  filter() {
    const query = this.queryTarget.value.toLocaleLowerCase().trim()
    this.facultyTargets.forEach(faculty => {
      const facultyMatch = faculty.querySelector("strong").textContent.toLocaleLowerCase().includes(query)
      faculty.querySelectorAll(".planner-group-picker__course").forEach(course => {
        course.querySelectorAll(".planner-group-picker__group").forEach(group => { group.hidden = !facultyMatch && !group.textContent.toLocaleLowerCase().includes(query) && !course.querySelector(":scope > label").textContent.toLocaleLowerCase().includes(query) })
        course.hidden = ![...course.querySelectorAll(".planner-group-picker__group")].some(group => !group.hidden)
      })
      faculty.hidden = !facultyMatch && ![...faculty.querySelectorAll(".planner-group-picker__course")].some(course => !course.hidden)
    })
  }
}
