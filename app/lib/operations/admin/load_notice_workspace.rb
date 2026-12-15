# frozen_string_literal: true

module Operations
  module Admin
    class LoadNoticeWorkspace
      include Dry::Monads[:result]

      PERIODS = %w[semester lecture_week credit_week exam_session].freeze
      Result = Data.define(:semesters, :teacher_matches, :teacher, :report, :query,
                           :teacher_id, :semester_id, :period) do
        def all_results = [semesters, teacher_matches, teacher, report]
        def failed_with?(reason) = all_results.any? { |result| result.failure? && result.failure == reason }
      end

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.notice"])
        @gateway = gateway
      end

      def call(access_token:, query:, teacher_id:, semester_id:, period:)
        query = query.to_s.strip.first(120)
        base = parallel(
          semesters: -> { @gateway.semesters(access_token:) },
          teacher_matches: -> { query.length >= 3 ? @gateway.search_teachers(access_token:, query:) : empty_collection },
          teacher: -> { teacher_id ? @gateway.teacher(access_token:, id: teacher_id) : empty_resource }
        )
        resolved_teacher_id = base[:teacher].success? ? base[:teacher].value!.data[:id].to_i : 0
        teacher_id = resolved_teacher_id.positive? ? resolved_teacher_id : nil
        semester_id = select_semester(base[:semesters], semester_id)
        # A teacher selection is already enough context for the normal notice.
        # Keep the period rail available for a later change, but do not make an
        # operator perform a second, otherwise empty, navigation before seeing
        # either the timetable or its truthful empty-state.
        period = PERIODS.include?(period.to_s) ? period.to_s : (teacher_id ? "semester" : nil)
        report = if teacher_id && semester_id && period
                   @gateway.report(access_token:, teacher_id:, semester_id:, period:)
        else
                   empty_report
        end

        Result.new(**base, report:, query:, teacher_id:, semester_id:, period:)
      end

      private

      def parallel(calls)
        calls.transform_values { |callable| Async::Task.current.async { callable.call } }.transform_values(&:wait)
      end

      def select_semester(result, requested)
        rows = result.success? ? Array(result.value!.data) : []
        return requested if requested && rows.any? { |row| row[:id].to_i == requested }

        current = rows.find do |row|
          row[:start_year].to_i == academic_start_year && row[:number].to_i == current_semester_number
        end
        (current || rows.max_by { |row| [row[:start_year].to_i, row[:number].to_i] })&.dig(:id)&.to_i
      end

      def empty_collection = Success(Resilience::Outcome::Fresh.new(data: []))
      def empty_resource = Success(Resilience::Outcome::Fresh.new(data: {}))
      def empty_report = Success(Resilience::Outcome::Fresh.new(data: nil))
      def academic_start_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
      def current_semester_number = Date.current.month.between?(2, 8) ? 2 : 1
    end
  end
end
