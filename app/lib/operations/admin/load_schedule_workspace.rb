# frozen_string_literal: true

require "set"

module Operations
  module Admin
    class LoadScheduleWorkspace
      include Dry::Monads[:result]
      Result = Data.define(:semesters, :faculties, :groups, :time_slots, :week_types, :loads, :grids, :periods, :recommendations, :semester_id) do
        def all_results = [semesters, faculties, groups, time_slots, week_types, *loads.values, *grids.values, *periods.values, recommendations]
        def failed_with?(reason) = all_results.any? { |result| result.failure? && result.failure == reason }
      end

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.schedule_workspace"])
        @gateway = gateway
      end

      def call(access_token:, faculty_id:, semester_id:, group_ids:, slot: nil, period: "semester")
        base = parallel(
          semesters: -> { @gateway.semesters(access_token:) }, faculties: -> { @gateway.faculties(access_token:) },
          time_slots: -> { @gateway.time_slots(access_token:) }, week_types: -> { @gateway.week_types(access_token:) }
        )
        semester_id = selected_semester(base[:semesters], semester_id)
        # Faculty reads retain API scope checks; a failed catalog is never an empty success.
        faculty_rows = success_data(base[:faculties])
        group_results = semester_id ? faculty_rows.each_slice(8).flat_map do |batch|
          parallel(batch.to_h { |faculty| [faculty[:id], -> { @gateway.groups(access_token:, faculty_id: faculty[:id], semester_id:) }] }).map do |id, result|
            [id, result]
          end
        end : []
        failed = group_results.find { |_, result| result.failure? }
        groups = if failed
                   failed.last
                 else
                   Success(Resilience::Outcome::Fresh.new(data: group_results.flat_map do |id, result|
                     success_data(result).map { |row| row.merge(faculty_id: id.to_i) }
                   end))
                 end
        allowed_ids = success_data(groups).map { |row| row[:group_semester_id].to_i }.to_set
        selected = group_ids.select { |id| allowed_ids.include?(id) }
        planning = selected.each_slice(4).flat_map do |batch|
          parallel(batch.to_h do |id|
            [id, -> { parallel(
              load: -> { @gateway.group_load(access_token:, group_semester_id: id) },
              grid: -> { @gateway.group_grid(access_token:, group_semester_id: id, period:) },
              periods: -> { @gateway.group_periods(access_token:, group_semester_id: id) }
            ) }]
          end).to_a
        end.to_h
        # Placement recommendations are intentionally disabled. The cell editor
        # now creates events from the selected workload and keeps the request
        # contract explicit.
        recommendations = empty_result

        Result.new(
          semesters: base[:semesters], faculties: base[:faculties], groups:,
          time_slots: base[:time_slots], week_types: base[:week_types],
          loads: planning.transform_values { |pair| pair[:load] },
          grids: planning.transform_values { |pair| pair[:grid] },
          periods: planning.transform_values { |pair| pair[:periods] }, recommendations:, semester_id:
        )
      end

      private

      def parallel(calls)
        calls.transform_values { |callable| Async::Task.current.async { callable.call } }.transform_values(&:wait)
      end

      def empty_result
        Success(Resilience::Outcome::Fresh.new(data: []))
      end

      def success_data(result)
        result.success? ? Array(result.value!.data) : []
      end

      def selected_semester(result, requested)
        semesters = success_data(result)
        return requested if requested && semesters.any? { |row| row[:id].to_i == requested }

        start_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
        number = Date.current.month.between?(2, 8) ? 2 : 1
        current = semesters.find { |row| row[:start_year].to_i == start_year && row[:number].to_i == number }
        (current || semesters.max_by { |row| [row[:start_year].to_i, row[:number].to_i] })&.dig(:id)&.to_i
      end
    end
  end
end
