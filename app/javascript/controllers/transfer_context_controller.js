import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  reload(event) {
    const form = event.currentTarget.form
    if (!form) return
    form.querySelectorAll('input[name="group_semester_id"]').forEach((input) => {
      input.checked = false
      input.required = false
    })
    form.requestSubmit()
  }
}
