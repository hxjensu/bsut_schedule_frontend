import { Controller } from "@hotwired/stimulus"

// The group timetable's subgroup filter.
//
// Every variant the three filters can produce is already in the DOM: the
// server tags each conditional element with data-subgroup-visible="<space
// separated filters>" (Presenters::GroupSchedule), including the desktop
// cells' empty dots, the mobile agenda's empty state and all three glance
// cards. This controller only asks whether the selected filter appears in
// that list, so what a subgroup number *means*
// (Entities::ScheduleEvent.visible_for_subgroup?) is defined once, in Ruby,
// and never restated here.
//
// Everything is enhancement: each filter button is a real GET form submit, so
// with JavaScript off the same filter is applied by an ordinary navigation.
// That is also why preventDefault comes only after the targets this needs are
// confirmed present -- a button that swallows the click and then fails would
// be a silently dead control, which is worse than no JavaScript at all.
export default class extends Controller {
  static targets = ["subgroupButton"]
  static values = { subgroup: String }

  connect() {
    this.apply(this.subgroupValue || "all")

    // Back-navigation can restore this page from the bfcache with the DOM
    // exactly as it was left. The URL is restored too, so re-applying from it
    // keeps the two in step.
    this.pageshowHandler = (event) => { if (event.persisted) this.apply(this.currentFilter()) }
    window.addEventListener("pageshow", this.pageshowHandler)
  }

  disconnect() {
    window.removeEventListener("pageshow", this.pageshowHandler)
  }

  selectSubgroup(event) {
    const value = event.currentTarget.dataset.subgroupOption
    if (!value || !this.hasSubgroupButtonTarget) return

    event.preventDefault()
    this.apply(value)
    this.remember(value)
  }

  apply(value) {
    this.element.querySelectorAll("[data-subgroup-visible]").forEach((element) => {
      element.hidden = !element.dataset.subgroupVisible.split(" ").includes(value)
    })
    this.subgroupButtonTargets.forEach((element) => {
      const selected = element.dataset.subgroupOption === value
      element.classList.toggle("is-active", selected)
      element.setAttribute("aria-pressed", String(selected))
    })
    // Date/week controls were rendered before the client-side filter changed.
    // Keep their submitted parameters and day links in step with the filter.
    this.element.querySelectorAll("form").forEach((form) => {
      if (form.querySelector('[data-schedule-target~="subgroupButton"]')) return
      let input = form.querySelector('input[name="subgroup"]')
      if (!input) {
        input = document.createElement("input")
        input.type = "hidden"
        input.name = "subgroup"
        form.append(input)
      }
      input.value = value
    })
    this.element.querySelectorAll("a[href]").forEach((link) => {
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname) return
      if (value === "all") url.searchParams.delete("subgroup")
      else url.searchParams.set("subgroup", value)
      link.href = url.href
    })
    this.subgroupValue = value
  }

  currentFilter() {
    return new URL(window.location.href).searchParams.get("subgroup") || "all"
  }

  // Keeps the address bar shareable and a reload on the same filter, without
  // a request. replaceState rather than pushState: a filter is a view of the
  // same page, and Back should leave the page rather than walk three filters.
  remember(value) {
    const url = new URL(window.location.href)
    if (value === "all") url.searchParams.delete("subgroup")
    else url.searchParams.set("subgroup", value)
    window.history.replaceState(window.history.state, "", url)
  }
}
