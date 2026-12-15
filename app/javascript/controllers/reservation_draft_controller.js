import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["editor"]

  capture(event) {
    if (!this.hasEditorTarget) return

    const editor = new FormData(this.editorTarget)
    const searchForm = event.currentTarget
    ;["room_id", "teacher_id", "reserved_date", "time_slot_id", "purpose"].forEach((field) => {
      const inputName = `room_reservation[${field}]`
      let hidden = searchForm.querySelector(`[data-reservation-draft-field="${field}"]`)
      if (!hidden) {
        hidden = document.createElement("input")
        hidden.type = "hidden"
        hidden.name = `reservation_draft[${field}]`
        hidden.dataset.reservationDraftField = field
        searchForm.append(hidden)
      }
      hidden.value = editor.get(inputName) || ""
    })
  }
}
