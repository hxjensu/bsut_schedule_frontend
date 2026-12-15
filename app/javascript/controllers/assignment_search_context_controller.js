import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["editor"]

  capture(event) {
    if (!this.hasEditorTarget) return

    event.currentTarget.querySelectorAll("input[name='selected_room_ids[]']").forEach((input) => input.remove())
    this.editorTarget.querySelectorAll("input[name='room_ids[]']:checked").forEach((input) => {
      const hidden = document.createElement("input")
      hidden.type = "hidden"
      hidden.name = "selected_room_ids[]"
      hidden.value = input.value
      event.currentTarget.append(hidden)
    })
  }
}
