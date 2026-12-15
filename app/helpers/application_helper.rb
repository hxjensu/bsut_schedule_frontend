module ApplicationHelper
  # Russian has three plural forms and this service does not depend on
  # rails-i18n, so I18n's `count:` interpolation would fall back to the English
  # one/other rule and render "2 занятий". Returns the sub-key to look up
  # ("one" / "few" / "many"); same rule as the React page's own `plural()`.
  def russian_plural_key(count)
    number = count.to_i.abs
    return "many" if (number % 100).between?(11, 14)

    case number % 10
    when 1 then "one"
    when 2, 3, 4 then "few"
    else "many"
    end
  end

  # The one-line status an occurrence carries in a cell, in the agenda and at
  # the top of its dialog. Kept here rather than on Entities::ScheduleEvent
  # because it is display copy: the entity states the fact (added?/removed?/
  # subgroup_number), this chooses the words. Returns nil when there is
  # nothing to say.
  def schedule_event_note(event)
    return t("schedule.legend.added") if event.added?
    return t("schedule.legend.removed") if event.removed?
    return t("schedule.event.subgroup_short", number: event.subgroup_number) if event.subgroup_number.positive?

    nil
  end

  # Accepts a Date or an ISO "YYYY-MM-DD" string (occurrence payloads carry the
  # latter) and renders the reference's short "10.08" form.
  def short_date(value)
    date = value.is_a?(Date) ? value : (Date.parse(value.to_s) rescue nil)
    return t("schedule.dash") if date.nil?

    l(date, format: :day_month)
  end
end
