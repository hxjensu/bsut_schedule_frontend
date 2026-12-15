# frozen_string_literal: true

module Presenters
  # Wraps the Resilience Result the same way Base does (stale?/failed?/
  # cached_at, so shared/_stale_banner and shared/_region_error work
  # unchanged), plus the day x time-slot grid the schedule table and mobile
  # agenda render from. Shared by Presenters::TeacherRecord and
  # Presenters::RoomRecord -- the two upstream shapes have already been
  # normalized into Entities::ScheduleEvent by the time either one builds
  # this.
  class WeekSchedule < Base
    attr_reader :week, :weeks, :mobile_day, :mode, :selected_date

    def initialize(result, week:, weeks:, mobile_day:, mode: :week, selected_date: nil)
      super(result)
      @week = week
      @weeks = weeks
      @mobile_day = mobile_day
      @mode = mode.to_sym
      @selected_date = selected_date
    end

    def day_mode? = mode == :day

    # Scoped to `week`'s own six dates. This matters for the teacher page:
    # GET /public/teachers/:id/schedule returns occurrences for its whole
    # two-week window in one payload (both weeks at once), so switching the
    # selector to the *other* week without this filter would still see the
    # first week's events -- an empty week would render a (harmlessly)
    # near-empty grid instead of the proper empty state. Rooms are unaffected
    # (Operations::RoomWeekSchedule already fetches exactly this week's six
    # dates), so this filter is a no-op there.
    def events
      return [] unless data

      @events ||= begin
        in_range = if day_mode? && selected_date
                      [selected_date.iso8601].to_set
                    else
                      week.weekdays.map(&:iso8601).to_set
                    end
        Array(data).map { |row| Entities::ScheduleEvent.from_row(row) }.select { |event| in_range.include?(event.date) }
      end
    end

    def days = day_mode? && selected_date ? [selected_date] : week.weekdays

    # Time rows are whatever slot times are actually present in this week's
    # data, not a hardcoded bell schedule -- the reference design's fixed
    # 6-row table assumes a bell schedule this app has no source for.
    def time_slots
      events.map { |event| [event.time_start, event.time_end] }.uniq.sort_by(&:first)
    end

    def cell(date, time_start)
      iso = date.iso8601
      events.select { |event| event.date == iso && event.time_start == time_start }
    end

    def mobile_events
      iso = mobile_day.iso8601
      events.select { |event| event.date == iso }.sort_by(&:time_start)
    end

    def empty? = !failed? && events.empty?
  end
end
