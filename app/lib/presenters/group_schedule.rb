# frozen_string_literal: true

module Presenters
  # Backs GET /schedule?group=<group_semester_id>. Group mode only: the
  # teacher and room timetables already have their own record pages
  # (/teacher/:id, /room/:id) with a schedule section built in, so this route
  # deliberately has no ?teacher=/?room= handling.
  #
  # Two independent upstream calls, fanned out by
  # Operations::GroupScheduleWindow and -- exactly like
  # Presenters::TeacherRecord -- wrapped separately, so a failed "what is on
  # right now" snapshot costs the mobile glance card and nothing else.
  #
  # Everything the page renders conditionally is decided here, including the
  # subgroup filter. The three filters are all rendered at once and the
  # browser only flips which of the pre-computed variants is visible (see
  # #visibility_for and friends), so the subgroup rule itself
  # (Entities::ScheduleEvent.visible_for_subgroup?) exists in exactly one
  # place and is never restated in JavaScript.
  class GroupSchedule
    include Dry::Monads[:result]

    # Order fixed by the design; "all" is also the fallback for any junk in
    # the query string.
    SUBGROUPS = %w[all 1 2].freeze

    # `state` drives which copy the glance partial renders:
    #   :now        a class is running right now (only ever set from a *fresh*
    #               /public/groups/:id/now -- see #current_now_event)
    #   :next       nothing running, something still to come today
    #   :done       today's classes are over
    #   :day        some other day, which has classes
    #   :empty_day  some other day, which has none
    Glance = Struct.new(:state, :subject, :activity, :rooms, :time, :count, :date, :iso_week, :parity,
                        keyword_init: true)

    Transfer = Struct.new(:added, :subject, :reason, :original_date, :new_date, :time_start, keyword_init: true) do
      def added? = added
    end

    # One period the group-semester actually has configured, offered as a way
    # out of the out-of-period state.
    Period = Struct.new(:kind, :start_date, :path, keyword_init: true)

    attr_reader :schedule, :now, :group_semester_id, :subgroup, :anchor_date, :mode

    def initialize(group_semester_id:, date: nil, week_param: nil, day_param: nil, subgroup_param: nil, mode_param: nil, period_param: nil,
                   operation: Operations::GroupScheduleWindow.new,
                   periods_gateway: ScheduleWeb::Container["gateways.group_periods"])
      @group_semester_id = group_semester_id.to_s
      @subgroup = SUBGROUPS.include?(subgroup_param.to_s) ? subgroup_param.to_s : SUBGROUPS.first
      @mode = mode_param.to_s == "day" ? :day : :week
      @period_kind = %w[lecture_week credit_week exam_session].include?(period_param.to_s) ? period_param.to_s : nil
      @periods_gateway = periods_gateway
      # A non-numeric id is answered by upstream with 422; not worth a round
      # trip, and skipping it keeps a hand-typed URL from burning a breaker slot.
      return unless valid_id?

      @anchor_date = parse_date(date)
      @raw_result, now_result = operation.call(group_semester_id: @group_semester_id, date: @anchor_date.iso8601)
      @now = Presenters::Base.new(now_result)
      anchor = @anchor_date

      weeks = weeks_from(@raw_result, anchor)
      week = weeks.find { |candidate| candidate.start_date.iso8601 == week_param } || weeks.find { |candidate| candidate.parity == week_param } ||
             weeks.find { |candidate| candidate.weekdays.include?(anchor) } || weeks.find(&:is_current) || weeks.first
      @schedule = WeekSchedule.new(
        occurrences_result(@raw_result),
        week: week, weeks: weeks, mobile_day: (@mode == :day ? @anchor_date : Policies::WeekWindow.mobile_day_for(week, day_param)),
        mode: @mode, selected_date: @anchor_date
      )
    end

    def day_mode? = mode == :day

    # `meta.semester: null` is NOT by itself a not-found signal. Upstream
    # returns it for two different situations (both verified live on
    # 2026-08-16):
    #
    #   * a group_semester_id it does not know at all (id 999999), and
    #   * a perfectly real group whose anchor date falls outside every period
    #     it has configured (id 513 at ?date=2026-12-15).
    #
    # Treating both as 404 was wrong in a way that got worse with time: since
    # `?group=X` with no date anchors on today, every group would have started
    # 404ing the moment its semester ended, with no way to reach the schedule
    # it does have.
    #
    # GET /public/groups/:id/periods disambiguates them date-independently --
    # it returns `periods: []` only for a genuinely unknown id (513 -> 2
    # periods, 999999 -> []). A *failed* schedule call is still not a 404: that
    # is a degraded upstream, rendered through shared/_region_error at 200, the
    # same rule GroupsController#status_for applies.
    def found?
      return false unless valid_id?
      return true if schedule.failed? || semester.present? || dated_occurrences? || selected_period_range

      group_known?
    end

    # Valid group, but the requested date has no period configured. A real
    # state with its own copy and its own way out (see #available_periods), not
    # the "no classes this week" empty state and not a 404.
    def out_of_period?
      return false unless valid_id?
      return false if schedule.failed? || semester.present? || dated_occurrences? || selected_period_range

      group_known?
    end

    # The periods this group-semester does have, each linking to its own start
    # date, so the out-of-period page is a junction rather than a dead end.
    def available_periods
      @available_periods ||= configured_periods.filter_map do |period|
        start_date = period[:start_date].presence
        next if start_date.nil?

        Period.new(
          kind: period[:period_kind].to_s,
          start_date: start_date,
          path: Rails.application.routes.url_helpers.schedule_path(group: group_semester_id, date: start_date, period: period[:period_kind])
        )
      end
    end

    def semester = payload&.dig(:meta, :semester)

    def semester_label = semester&.dig(:label)

    def period_label
      I18n.t("group_picker.schedule_types.#{@period_kind}") if @period_kind
    end

    # meta carries no group-identity field, only `semester`; every occurrence
    # in a group's own window necessarily belongs to that group and carries
    # `group_display_name`, so the first one is a reliable source. Falls back
    # to the semester label for a window with zero occurrences -- the one case
    # with no group-identifying data at all.
    def identity
      occurrences.first&.dig(:group_display_name).presence || semester_label.to_s
    end

    def transfers
      @transfers ||= Array(payload&.dig(:transfers)).filter_map do |row|
        item = row.deep_symbolize_keys
        next if @period_kind && ![item[:original_date], item[:new_date]].any? { |date| selected_period_covers?(date) }
        build_transfer(item)
      end
    end

    def today = clock.to_date

    # ---- subgroup filter -------------------------------------------------
    # Each of these answers "for which of the three filters is this thing
    # visible?" as a space-separated list. The page renders every variant and
    # schedule_controller.js only compares the selected filter against these
    # lists, so it never needs to know what a subgroup number means.

    def visibility_for(event) = filters_for { |filter| event.visible_for_subgroup?(filter) }

    def cell_empty_for(date, time_start) = filters_none_of(schedule.cell(date, time_start))

    def mobile_empty_for = filters_none_of(schedule.mobile_events)

    # ---- mobile glance ---------------------------------------------------

    def glances = @glances ||= SUBGROUPS.index_with { |filter| build_glance(filter) }

    def viewing_today? = schedule.week.is_current && schedule.mobile_day == today

    # ---- event dialogs ---------------------------------------------------
    # Occurrences have no upstream id, so each one gets a page-local handle.
    # WeekSchedule#events memoizes its entity list and #cell/#mobile_events
    # both select from that same array, so identity is stable across every
    # place an event is rendered.
    def key_for(event) = event_keys[event.object_id]

    private

    def valid_id? = @group_semester_id.match?(/\A\d+\z/)

    # Deliberately lazy rather than fanned out alongside the other two calls:
    # it is only needed when the window came back without a semester, which is
    # the rare path. Fetching it eagerly would add a third upstream call to
    # every ordinary page view to answer a question that view never asks.
    # Mission §7's "fan out rather than serialize" is about calls you know you
    # need; the cheapest call is the one not made.
    def periods_result
      @periods_result ||= @periods_gateway.periods(group_semester_id: @group_semester_id)
    end

    def configured_periods
      @configured_periods ||= begin
        payload = periods_result.success? ? periods_result.value!.data : nil
        Array(payload&.deep_symbolize_keys&.dig(:periods)).map(&:deep_symbolize_keys)
      end
    end

    def selected_period_range
      return nil unless @period_kind
      return @selected_period_range if defined?(@selected_period_range)

      row = configured_periods.find { |item| item[:period_kind].to_s == @period_kind }
      @selected_period_range = Date.iso8601(row[:start_date].to_s)..Date.iso8601(row[:end_date].to_s) if row
    rescue Date::Error, TypeError
      @selected_period_range = nil
    end

    def selected_period_covers?(date)
      selected_period_range&.cover?(Date.iso8601(date.to_s)) || false
    rescue Date::Error, TypeError
      false
    end

    # When the periods call itself fails there is no way to tell the two cases
    # apart. Assume the group is real: showing a live group an "out of period"
    # page with working navigation is a far smaller error than hiding it behind
    # a 404, and a bogus id lands on the same page rather than a wrong one.
    def group_known?
      return @group_known if defined?(@group_known)

      @group_known = periods_result.failure? || configured_periods.any?
    end

    def event_keys
      @event_keys ||= schedule.events.each_with_index.to_h { |event, index| [event.object_id, "event-#{index}"] }
    end

    def occurrences = @occurrences ||= Array(payload&.dig(:occurrences))

    def dated_occurrences? = occurrences.any? { |event| %w[holiday_makeup moved_in cancelled].include?(event[:state]) }

    def filters_for(&predicate) = SUBGROUPS.select(&predicate).join(" ")

    def filters_none_of(events)
      filters_for { |filter| events.none? { |event| event.visible_for_subgroup?(filter) } }
    end

    def build_transfer(row)
      Transfer.new(
        added: row[:transfer_type].to_s == "moved",
        subject: row[:subject_short_name].presence || row[:subject_name],
        reason: row[:reason].presence,
        original_date: row[:original_date]&.to_s.presence,
        new_date: row[:new_date]&.to_s.presence,
        time_start: Entities::ScheduleEvent.extract_time(row[:time_slot_start_time])
      )
    end

    # A cancelled occurrence is still listed in the agenda (struck through),
    # but it is not what the group is doing next, so the glance ignores it --
    # same rule the reference implementation applies
    # (schedule_home/schedule.js's `actualItems`).
    def build_glance(filter)
      events = schedule.mobile_events.select { |event| event.visible_for_subgroup?(filter) && !event.removed? }
      return other_day_glance(events) unless viewing_today?

      current = current_now_event(filter)
      return Glance.new(state: :now, subject: current[:subject], activity: current[:activity],
                        rooms: current[:rooms], time: current[:time]) if current

      upcoming = events.find { |event| minutes(event.time_start) > clock_minutes }
      return event_glance(:next, upcoming, upcoming.time_start) if upcoming

      Glance.new(state: :done, iso_week: schedule.week.iso_week)
    end

    def other_day_glance(events)
      first = events.first
      return Glance.new(state: :empty_day, date: schedule.mobile_day, parity: schedule.week.parity) if first.nil?

      Glance.new(state: :day, date: schedule.mobile_day, count: events.size,
                 subject: first.label, time: first.time_start)
    end

    def event_glance(state, event, time)
      Glance.new(state: state, subject: event.label, activity: event.activity_type_name,
                 rooms: event.rooms, time: time)
    end

    # /now already resolves "is a class running for this group at this instant"
    # server-side, timezone and all, so that judgement is taken from upstream
    # rather than recomputed here. Only a *fresh* outcome is trusted: a stale
    # cached copy of a question about this minute would happily claim a lesson
    # is in progress hours after it ended, so on stale/failed the glance simply
    # falls through to the "next class" branch.
    def current_now_event(filter)
      attributes = fresh_now_attributes
      return nil unless attributes && attributes[:has_class]

      row = Array(attributes[:current]).map(&:deep_symbolize_keys).find do |candidate|
        Entities::ScheduleEvent.visible_for_subgroup?(candidate[:subgroup_number], filter)
      end
      return nil unless row

      { subject: row[:subject_short_name].presence || row[:subject_name],
        activity: row[:activity_type_name],
        rooms: now_rooms(row),
        time: attributes[:time_range].to_s.split("-").last&.strip.presence }
    end

    def now_rooms(row)
      primary = row[:room_number].presence || row[:room_name]
      extra = Array(row[:additional_rooms]).map { |room| Entities::ScheduleEvent.additional_room_label(room) }
      [primary, *extra].compact.uniq
    end

    def fresh_now_attributes
      return @fresh_now_attributes if defined?(@fresh_now_attributes)

      @fresh_now_attributes = (now.data&.deep_symbolize_keys if now && !now.failed? && !now.stale?)
    end

    # Upstream's own clock (Europe/Moscow, resolved server-side) when it is
    # available, so "next class" is judged against the same instant the
    # timetable was resolved for. Time.current is the fallback and agrees --
    # config.time_zone is Europe/Moscow too.
    def clock
      return @clock if defined?(@clock)

      raw = fresh_now_attributes&.dig(:resolved_at)
      @clock = (Time.zone.parse(raw.to_s) if raw.present?) || Time.current
    rescue ArgumentError
      @clock = Time.current
    end

    def clock_minutes = (clock.hour * 60) + clock.min

    def minutes(value)
      hours, mins = value.to_s.split(":")
      (hours.to_i * 60) + mins.to_i
    end

    def parse_date(value)
      Date.parse(value.to_s)
    rescue ArgumentError, TypeError
      Policies::WeekWindow.preferred_date
    end

    # Identical to Presenters::TeacherRecord's -- deep_symbolize_keys is not
    # style here: Resilience::StaleCache round-trips every cached value through
    # JSON, so a cache hit hands back string keys where a miss built symbols.
    def weeks_from(result, anchor)
      raw = payload_of(result)&.dig(:meta, :weeks)
      return Policies::WeekWindow.weeks_for(anchor) if raw.blank?

      raw.map do |week|
        Policies::WeekWindow::Week.new(
          start_date: Date.parse(week[:start_date].to_s), end_date: Date.parse(week[:end_date].to_s),
          parity: week[:parity], iso_week: week[:iso_week], is_current: week[:is_current]
        )
      end
    end

    def occurrences_result(result)
      return result if result.failure?
      return periods_result if @period_kind && periods_result.failure?

      outcome = result.value!
      rows = Array(payload_of(result)&.dig(:occurrences))
      rows = rows.select { |row| selected_period_covers?(row[:date]) } if @period_kind
      Success(
        if outcome.stale?
          Resilience::Outcome::Stale.new(data: rows, cached_at: outcome.cached_at)
        else
          Resilience::Outcome::Fresh.new(data: rows)
        end
      )
    end

    def payload = @payload ||= payload_of(@raw_result)

    def payload_of(result)
      return nil unless result&.success?

      result.value!.data.deep_symbolize_keys
    end
  end
end
