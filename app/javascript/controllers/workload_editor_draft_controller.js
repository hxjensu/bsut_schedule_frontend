import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["editor"]

  capture(event) {
    if (!this.hasEditorTarget) return

    event.currentTarget.querySelectorAll("input[name^='editor_draft[']").forEach((input) => input.remove())
    const fields = ["subject_id", "activity_type_id", "split_strategy", "hours_assigned", "hours_per_event"]
    fields.forEach((field) => {
      const source = this.editorTarget.querySelector(`[name='${field}']:checked`) || this.editorTarget.querySelector(`[name='${field}']`)
      if (!source || source.value === "") return

      const hidden = document.createElement("input")
      hidden.type = "hidden"
      hidden.name = `editor_draft[${field}]`
      hidden.value = source.value
      event.currentTarget.append(hidden)
    })

    this.editorTarget.querySelectorAll("input[name='group_ids[]']:checked").forEach((input) => {
      const hidden = document.createElement("input")
      hidden.type = "hidden"
      hidden.name = "editor_draft[group_ids][]"
      hidden.value = input.value
      event.currentTarget.append(hidden)
    })
    if (this.editorTarget.querySelector("input[name='group_ids[]']")) {
      const marker = document.createElement("input")
      marker.type = "hidden"
      marker.name = "editor_draft[group_ids_present]"
      marker.value = "1"
      event.currentTarget.append(marker)
    }
  }
}
