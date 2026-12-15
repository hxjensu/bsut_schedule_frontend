# frozen_string_literal: true

module Presenters
  # Backs GET /teacher/:id. Two independent upstream calls -- the teacher's
  # own record (via Gateways::Portal::TeachersGateway#find, see its comment on
  # why that scans the index) and their schedule window -- each wrapped and
  # degraded independently, so a stale/failed schedule never hides a perfectly
  # good record sheet and vice versa.
  class TeacherRecord
    include Dry::Monads[:result]

    attr_reader :teacher_result, :schedule, :mode, :selected_date

    def initialize(teacher_id:, date:, week_param:, day_param:, mode_param: nil,
                    teachers_gateway: Gateways::Portal::TeachersGateway.new,
                    schedule_gateway: Gateways::Portal::TeacherScheduleGateway.new)
      @teacher_id = teacher_id.to_s
      @teacher_result = Presenters::Base.new(teachers_gateway.find(@teacher_id))

      anchor = parse_date(date)
      @mode = mode_param.to_s == "day" ? :day : :week
      @selected_date = anchor
      raw_result = schedule_gateway.schedule(teacher_id: @teacher_id, date: anchor.iso8601)
      weeks = weeks_from(raw_result, anchor)
      week = weeks.find { |w| w.start_date.iso8601 == week_param } || weeks.find { |w| w.parity == week_param } || weeks.find(&:is_current) || weeks.first

      @schedule = WeekSchedule.new(
        occurrences_result(raw_result),
        week: week, weeks: weeks, mobile_day: (@mode == :day ? anchor : Policies::WeekWindow.mobile_day_for(week, day_param)),
        mode: @mode, selected_date: @selected_date
      )
    end

    def day_mode? = mode == :day

    def teacher
      return @teacher if defined?(@teacher)

      @teacher = teacher_result.data ? Entities::Teacher.new(teacher_result.data) : nil
    end

    def found? = !teacher_result.failed? && teacher.present?

    private

    def parse_date(value)
      Date.parse(value.to_s)
    rescue ArgumentError, TypeError
      Date.today
    end

    # meta.weeks comes from the upstream response, so it is only available
    # when that call actually returned something (fresh or stale). On a hard
    # failure (no cache to fall back on either) there is nothing to read a
    # window from, so the same local computation Presenters::RoomRecord uses
    # for rooms (which never gets a meta.weeks at all) covers that gap --
    # verified to agree with the upstream weeks exactly, see
    # Policies::WeekWindow's comment.
    #
    # deep_symbolize_keys matters here, not just style: Resilience::StaleCache
    # round-trips every cached value through JSON, so a *cache hit* (fresh or
    # stale) hands back string keys even though the gateway block that ran on
    # a miss built this hash with symbol keys. Indexing with a bare symbol
    # would silently return nil half the time depending on cache state.
    def weeks_from(result, anchor)
      raw = payload(result)&.dig(:meta, :weeks)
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

      outcome = result.value!
      occurrences = Array(payload(result)&.dig(:occurrences))
      Success(outcome.stale? ? Resilience::Outcome::Stale.new(data: occurrences, cached_at: outcome.cached_at) : Resilience::Outcome::Fresh.new(data: occurrences))
    end

    def payload(result)
      return nil unless result.success?

      result.value!.data.deep_symbolize_keys
    end
  end
end
