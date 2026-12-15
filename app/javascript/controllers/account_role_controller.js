import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["role", "teacherSection", "departmentSection", "departmentResults", "facultySection", "scopeSection", "teacherId", "teacherClear", "departmentId", "facultyId", "teacherSelected", "departmentSelected"]
  static values = { current: String }

  connect() {
    this.sync()
  }

  choose(event) {
    this.roleTarget.value = event.currentTarget.value
    this.sync()
  }

  sync() {
    const role = this.hasRoleTarget ? this.roleTarget.value : this.currentValue
    if (this.hasTeacherSectionTarget) this.teacherSectionTarget.hidden = role !== "teacher"
    if (this.hasDepartmentSectionTarget) this.departmentSectionTarget.hidden = role !== "kafedra_admin"
    if (this.hasDepartmentResultsTarget) this.departmentResultsTarget.hidden = role !== "kafedra_admin"
    if (this.hasFacultySectionTarget) this.facultySectionTarget.hidden = role !== "faculty_admin"
    if (this.hasScopeSectionTarget) this.scopeSectionTarget.hidden = !["faculty_admin", "kafedra_admin"].includes(role)
    if (this.hasTeacherSelectedTarget) this.teacherSelectedTarget.hidden = role !== "teacher"
    if (this.hasDepartmentSelectedTarget) this.departmentSelectedTarget.hidden = role !== "kafedra_admin"

    if (this.hasTeacherIdTarget) this.teacherIdTarget.disabled = role !== "teacher"
    if (this.hasTeacherClearTarget) this.teacherClearTarget.disabled = role === "teacher"
    if (this.hasDepartmentIdTarget) this.departmentIdTarget.disabled = role !== "kafedra_admin"
    if (this.hasFacultyIdTarget) this.facultyIdTarget.disabled = role !== "faculty_admin"
    if (this.hasFacultySectionTarget) {
      this.facultySectionTarget.querySelectorAll('input[type="radio"]').forEach((input) => {
        input.disabled = role !== "faculty_admin"
      })
    }
    if (this.hasScopeSectionTarget) {
      const scopeKind = role === "faculty_admin" ? "faculty" : role === "kafedra_admin" ? "kafedra" : null
      this.scopeSectionTarget.querySelectorAll('input[name^="account[scopes]"]').forEach((input) => {
        input.disabled = !scopeKind || !input.name.endsWith(`[${scopeKind}_id]`)
      })
      this.scopeSectionTarget.querySelectorAll("[data-account-scope-kind]").forEach((chip) => {
        chip.hidden = chip.dataset.accountScopeKind !== scopeKind
      })
    }
  }
}
