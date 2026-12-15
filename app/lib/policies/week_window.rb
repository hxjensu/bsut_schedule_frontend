# frozen_string_literal: true

module Policies
  # Same-repo port of api_geteway's APIGeteway::WeekParity
  # (apps/api_geteway/lib/api_geteway/week_parity.rb, read read-only -- this
  # service never depends on that repo at runtime). Reproduced here because:
  #
  #   * GET /admin/rooms/:id/schedule takes exactly one required `date` and
  #     returns no window/parity meta of its own, unlike the public teacher
  #     schedule endpoint (which ships a ready-made `meta.weeks[]`). Rooms
  #     have nothing upstream to read a week window from, so
  #     Presenters::RoomRecord needs to compute one locally.
  #   * The rule is one line but easy to get backwards: Ruby's `%W` (US/UK
  #     week numbering, Monday-based) and `%V` (true ISO-8601 week numbering)
  #     disagree by exactly one week for most of the calendar. api_geteway's
  #     rule is built on `%W` (see WeekParity#code_for); using `%V` here would
  #     silently swap which week this page calls "odd" vs "even" relative to
  #     the teacher page, which trusts the upstream meta.weeks verbatim.
  #     Verified live: `%W` reproduced the upstream `iso_week`/`parity` pair
  #     exactly for four separate anchor dates spanning three semesters
  #     (2026-01-12, 2026-04-13, 2026-08-10, 2026-09-14) against
  #     GET /public/teachers/1/schedule.
  #
  # If WeekParity#code_for ever changes upstream, this needs updating to match.
  module WeekWindow
    Week = Struct.new(:start_date, :end_date, :parity, :iso_week, :is_current, keyword_init: true) do
      # Monday..Saturday -- the reference design's schedule grid has six
      # columns and excludes Sunday, matching api_geteway's own data (no
      # observed occurrence has ever fallen on day_of_week 7 in this dataset).
      def weekdays
        (0..5).map { |offset| start_date + offset }
      end
    end

    WEEKDAY_CODES = %w[mon tue wed thu fri sat].freeze

    module_function

    # ISO day of week: 1=Mon .. 7=Sun.
    def day_of_week(date) = date.wday.zero? ? 7 : date.wday

    def week_start(date) = date - (day_of_week(date) - 1)

    def parity_for(date) = (((week_start(date) - Date.new(2026, 11, 23)).to_i / 7).even? ? "even" : "odd")

    def weekday_index(date) = day_of_week(date)

    # The week containing `anchor` plus the immediately following one --
    # matching the two-week window GET /public/teachers/:id/schedule returns,
    # which is exactly what a two-button odd/even selector needs.
    def weeks_for(anchor)
      current_start = week_start(anchor)
      (0..1).map do |offset|
        start_date = current_start + (7 * offset)
        Week.new(
          start_date: start_date,
          end_date: start_date + 6,
          parity: parity_for(start_date),
          iso_week: start_date.strftime("%W").to_i,
          is_current: offset.zero?
        )
      end
    end

    # The automatic student view skips Sunday, which has no timetable column.
    # Explicit date/day URLs still take precedence at the presenter boundary.
    def preferred_date(today = Date.current)
      today.sunday? ? today + 1 : today
    end

    # Resolves the mobile agenda's selected day from a `mon`..`sat` query
    # param, falling back to "today" when today falls inside `week`, else the
    # week's first day.
    def mobile_day_for(week, day_code)
      offset = WEEKDAY_CODES.index(day_code.to_s)
      return week.start_date + offset if offset

      today = preferred_date
      week.weekdays.include?(today) ? today : week.start_date
    end
  end
end
