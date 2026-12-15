# frozen_string_literal: true

module Presenters
  # Backs GET /group/:faculty_id/groups/:group_semester_id/periods -- the four
  # schedule-type buttons and the confirm control, i.e. the last step of the
  # picker. A type is offered only when the group-semester actually has that
  # period configured; the rest render disabled rather than being dropped, so
  # the row keeps the reference's fixed four-item vocabulary.
  class GroupPeriods < Base
    # Order and identity fixed by the design, not by the payload.
    KINDS = %w[semester lecture_week credit_week exam_session].freeze

    Type = Struct.new(:kind, :available, :start_date, :selected, :confirm_path, keyword_init: true) do
      def available? = available
      def selected? = selected
    end

    attr_reader :group_semester_id

    def initialize(group_semester_id:, gateway: ScheduleWeb::Container["gateways.group_periods"])
      @group_semester_id = group_semester_id.to_s
      super(gateway.periods(group_semester_id: @group_semester_id))
    end

    def types
      @types ||= KINDS.map do |kind|
        period = period_for(kind)
        Type.new(
          kind: kind,
          available: period.present?,
          start_date: period&.dig(:start_date),
          selected: kind == default_kind,
          confirm_path: confirm_path(period)
        )
      end
    end

    # `semester` when the group has one, otherwise the first period the API
    # returned -- the React picker's rule, kept verbatim.
    def default_kind
      return "semester" if period_for("semester")

      periods.first&.dig(:period_kind)
    end

    # The href the confirm control carries before any type button is clicked.
    def default_confirm_path = confirm_path(period_for(default_kind))

    def periods
      return @periods if defined?(@periods)

      payload = data
      @periods = payload.nil? ? [] : Array(payload.deep_symbolize_keys[:periods]).map(&:deep_symbolize_keys)
    end

    private

    def period_for(kind) = periods.find { |period| period[:period_kind].to_s == kind.to_s }

    # Resolved through the real named route (added with SchedulesController),
    # not a literal path. Looked up per call rather than by including
    # Rails.application.routes.url_helpers at class-definition time, because
    # config/routes.rb is loaded *after* eager loading in production -- the
    # same load-order rule that keeps initializers off app/lib constants.
    def confirm_path(period)
      query = { group: group_semester_id }
      if period
        query[:period] = period[:period_kind]
        start_date = Date.iso8601(period[:start_date].to_s)
        end_date = period[:end_date].present? ? Date.iso8601(period[:end_date].to_s) : start_date
        preferred = Policies::WeekWindow.preferred_date
        # A semester active today opens today, not its historical first day.
        # A deliberately selected future/past period keeps its own first date.
        active_today = Date.current.between?(start_date, end_date)
        query[:date] = (active_today || preferred.between?(start_date, end_date)) ? preferred : start_date
      end
      Rails.application.routes.url_helpers.schedule_path(**query)
    rescue ArgumentError
      Rails.application.routes.url_helpers.schedule_path(group: group_semester_id, date: period&.dig(:start_date))
    end
  end
end
