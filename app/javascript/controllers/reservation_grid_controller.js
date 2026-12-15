import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  prepare(event) {
    const date = event.currentTarget.dataset.reservationDate
    const slot = event.currentTarget.dataset.reservationSlot
    const dialog = this.element.querySelector("#new-reservation-editor")
    const dateInput = dialog?.querySelector('[name="room_reservation[reserved_date]"]')
    const slotInput = dialog?.querySelector('input[name="room_reservation[time_slot_id]"]')
    if (!dateInput || !slotInput || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d+$/.test(slot)) {
      event.stopImmediatePropagation()
      return
    }
    dateInput.value = date
    slotInput.value = slot
    queueMicrotask(() => {
      if (dialog.open) dialog.querySelector('input[name="teacher_query"]')?.focus()
    })
  }
}
