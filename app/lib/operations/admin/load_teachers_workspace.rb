# frozen_string_literal: true

module Operations
  module Admin
    class LoadTeachersWorkspace
      include Dry::Monads[:result]

      Result = Data.define(:teachers, :semesters, :time_slots, :week_types, :constraints, :schedule, :workload,
                           :posts, :academic_degrees, :academic_titles, :departments, :department_matches,
                           :query, :department_query, :teacher_id, :semester_id, :week_type_id) do
        def all_results = [teachers, semesters, time_slots, week_types, constraints, schedule, posts,
                           workload, academic_degrees, academic_titles, departments, department_matches]
        def failed_with?(reason) = all_results.any? { |result| result.failure? && result.failure == reason }
      end

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.teachers_workspace"],
                     workload_gateway: ScheduleWeb::Container["gateways.admin.workload"])
        @gateway = gateway
        @workload_gateway = workload_gateway
      end

      def call(access_token:, query:, department_query:, teacher_id:, semester_id:, week_type_id:)
        query = query.to_s.strip.first(120)
        department_query = department_query.to_s.strip.first(120)
        base = parallel(
          teachers: -> { query.length >= 3 ? @gateway.search(access_token:, query:) : empty_result },
          semesters: -> { @gateway.semesters(access_token:) },
          time_slots: -> { @gateway.time_slots(access_token:) },
          week_types: -> { @gateway.week_types(access_token:) },
          posts: -> { @gateway.posts(access_token:) },
          academic_degrees: -> { @gateway.academic_degrees(access_token:) },
          academic_titles: -> { @gateway.academic_titles(access_token:) },
          department_matches: -> { department_query.length >= 3 ? @gateway.search_departments(access_token:, query: department_query) : empty_result }
        )
        selected_teacher_id = select_teacher(base[:teachers], teacher_id)
        selected_semester_id = select_semester(base[:semesters], semester_id)
        selected_week_type_id = select_week_type(base[:week_types], week_type_id)
        detail = load_detail(access_token:, teacher_id: selected_teacher_id, semester_id: selected_semester_id)

        Result.new(**base, **detail, query:, department_query:, teacher_id: selected_teacher_id,
                   semester_id: selected_semester_id, week_type_id: selected_week_type_id)
      end

      private

      def parallel(calls)
        calls.transform_values { |callable| Async::Task.current.async { callable.call } }.transform_values(&:wait)
      end

      def load_detail(access_token:, teacher_id:, semester_id:)
        return empty_detail unless teacher_id

        parallel(
          departments: -> { @gateway.departments(access_token:, teacher_id:) },
          constraints: -> { semester_id ? @gateway.constraints(access_token:, teacher_id:, semester_id:) : empty_result },
          schedule: -> { semester_id ? @gateway.schedule(access_token:, teacher_id:, semester_id:) : empty_result },
          workload: -> { semester_id ? @workload_gateway.load(access_token:, mode: :teacher, faculty_id: nil, semester_id:, teacher_id:) : empty_plain_result }
        )
      end

      def empty_detail
        { departments: empty_result, constraints: empty_result, schedule: empty_result,
          workload: empty_plain_result }
      end

      def select_teacher(result, requested_id)
        ids = rows(result).map { |row| row[:id].to_i }
        requested_id if requested_id && ids.include?(requested_id)
      end

      def select_semester(result, requested_id)
        semesters = rows(result)
        ids = semesters.map { |row| row[:id].to_i }
        return requested_id if requested_id && ids.include?(requested_id)

        current = semesters.find do |row|
          row[:start_year].to_i == academic_start_year && row[:number].to_i == current_semester_number
        end
        (current || semesters.max_by { |row| [row[:start_year].to_i, row[:number].to_i] })&.dig(:id)&.to_i
      end

      def select_week_type(result, requested_id)
        week_types = rows(result).select { |row| %w[both odd even].include?(row[:code].to_s) }
        ids = week_types.map { |row| row[:id].to_i }
        return requested_id if requested_id && ids.include?(requested_id)

        (week_types.find { |row| row[:code].to_s == "both" } || week_types.first)&.dig(:id)&.to_i
      end

      def rows(result) = result.success? ? Array(result.value!.data) : []
      def academic_start_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
      def current_semester_number = Date.current.month.between?(2, 8) ? 2 : 1
      def empty_result = Success(Resilience::Outcome::Fresh.new(data: []))
      def empty_plain_result = Success(Resilience::Outcome::Fresh.new(data: { data: [] }))
    end
  end
end
