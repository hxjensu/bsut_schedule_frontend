# frozen_string_literal: true

module Operations
  module Teacher
    class LoadWorkspace
      include Dry::Monads[:result]

      Result = Data.define(:profile, :semesters, :departments, :content, :section, :semester_id) do
        def all_results = [profile, semesters, departments, content]
        def failed_with?(reason) = all_results.any? { |result| result.failure? && result.failure == reason }
      end

      def initialize(gateway: ScheduleWeb::Container["gateways.teacher.workspace"])
        @gateway = gateway
      end

      def call(access_token:, section:, semester_id:)
        base = parallel(
          profile: -> { @gateway.profile(access_token:) },
          semesters: -> { @gateway.semesters(access_token:) },
          departments: -> { @gateway.departments(access_token:) }
        )
        selected_id = select_semester(base[:semesters], semester_id)
        content = load_content(access_token:, section:, semester_id: selected_id)

        Result.new(**base, content:, section:, semester_id: selected_id)
      end

      private

      def parallel(calls)
        calls.transform_values { |callable| Async::Task.current.async { callable.call } }.transform_values(&:wait)
      end

      def select_semester(result, requested_id)
        rows = result.success? ? Array(result.value!.data) : []
        ids = rows.map { |row| row[:id].to_i }
        return requested_id if requested_id && ids.include?(requested_id)

        current = rows.find do |row|
          row[:start_year].to_i == academic_start_year && row[:number].to_i == current_semester_number
        end
        (current || rows.max_by { |row| [row[:start_year].to_i, row[:number].to_i] })&.dig(:id)&.to_i
      end

      def load_content(access_token:, section:, semester_id:)
        return empty_result if section == :departments
        return @gateway.room_reservations(access_token:) if section == :reservations
        return @gateway.schedule_wishes(access_token:, semester_id:) if section == :wishes
        return empty_result if semester_id.nil?
        return @gateway.load(access_token:, semester_id:) if section == :load

        @gateway.schedule(access_token:, semester_id:)
      end

      def academic_start_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
      def current_semester_number = Date.current.month.between?(2, 8) ? 2 : 1
      def empty_result = Success(Resilience::Outcome::Fresh.new(data: []))
    end
  end
end
