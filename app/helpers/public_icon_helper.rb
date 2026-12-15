# frozen_string_literal: true

module PublicIconHelper
  PATHS = {
    back: "M15 5l-7 7 7 7",
    next: "M9 5l7 7-7 7",
    arrow: "M5 19L19 5M5 5h14v14",
    forward: "M4 12h16m-7-7 7 7-7 7",
    close: "M6 6l12 12M6 18L18 6",
    search: "M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    person: "M20 21a8 8 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    book: "M12 5v15M12 5C8 2 4 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-2-1-6-2-10 1",
    room: "M3 21h18M5 21V3h14v18M14 12h1"
  }.freeze

  def public_icon(name)
    tag.svg(viewBox: "0 0 24 24", width: 24, height: 24, fill: "none",
            stroke: "currentColor", "stroke-width": 1.5, "stroke-linecap": "round",
            "stroke-linejoin": "round", class: "public-icon", "aria-hidden": true,
            focusable: false) { tag.path(d: PATHS.fetch(name.to_sym)) }
  end
end
