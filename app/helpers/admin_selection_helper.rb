module AdminSelectionHelper
  # Keep native selection, validation and existing change handlers. A visible
  # list avoids a popup and does not introduce another submitted identifier.
  def admin_list_select_tag(name, option_tags = nil, options = {})
    count = option_tags.to_s.scan(/<option\b/).length
    count += 1 if options[:include_blank] || options[:prompt]
    select = select_tag(name, option_tags, options.merge(size: [[count, 2].max, 5].min))
    content_tag(:div, class: "admin-selection", data: { controller: "admin-selection" }) do
      safe_join([
        tag.input(type: "search", placeholder: "Поиск среди вариантов", aria: { label: "Поиск среди вариантов" },
                  hidden: count <= 5, disabled: options[:disabled], autocomplete: "off",
                  data: { action: "input->admin-selection#filter" }),
        select,
        content_tag(:p, "Ничего не найдено. Измените запрос.", hidden: true,
                    class: "admin-selection__empty", role: "status")
      ])
    end
  end
end
