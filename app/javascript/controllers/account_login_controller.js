import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["name", "email"]

  connect() {
    this.generatedEmail = ""
  }

  manual() {
    if (this.emailTarget.value !== this.generatedEmail) this.generatedEmail = ""
  }

  generate() {
    const parts = this.nameTarget.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (parts.length === 0) return

    if (this.emailTarget.value.trim() && !this.generatedEmail) return

    const surname = this.transliterate(parts[0])
    const initials = parts.slice(1, 3).map(part => this.transliterate(part).charAt(0)).filter(Boolean)
    const login = [surname, ...initials].filter(Boolean).join(".").replace(/[^a-z0-9.]+/g, "")
    if (login) {
      this.emailTarget.value = `${login}@milk-schedule.local`
      this.generatedEmail = this.emailTarget.value
    }
  }

  transliterate(value) {
    const letters = {
      а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "i",
      к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
      х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya"
    }
    return Array.from(value).map(letter => letters[letter] ?? letter).join("")
  }
}
