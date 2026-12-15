# frozen_string_literal: true

require "set"

module Operations
  module Admin
    class LoadWorkloadWorkspace
      include Dry::Monads[:result]

      Result = Data.define(:semesters, :faculties, :departments, :groups, :activity_types, :load,
                           :subject_matches, :memberships, :room_matches, :mode, :faculty_id,
                           :semester_id, :kafedra_id, :group_ids, :subject_query, :room_query,
                           :requirement_id, :teacher_matches, :teacher_id, :teacher_query) do
        def all_results = [semesters, faculties, departments, groups, activity_types, load, subject_matches, memberships, room_matches, teacher_matches]
        def failed_with?(reason) = all_results.any? { |result| result.failure? && result.failure == reason }
      end

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.workload"])
        @gateway = gateway
      end

      def call(access_token:, mode:, faculty_id:, semester_id:, kafedra_id:, group_ids:, subject_query:, room_query:, requirement_id:, teacher_id: nil, teacher_query: nil)
        mode = case mode.to_s
               when "department" then :department
               when "teacher" then :teacher
               else :faculty
               end
        subject_query = subject_query.to_s.strip.first(120)
        room_query = room_query.to_s.strip.first(120)
        teacher_query = teacher_query.to_s.strip.first(120)
        base = parallel(
          semesters: -> { @gateway.semesters(access_token:) },
          faculties: -> { @gateway.faculties(access_token:) },
          activity_types: -> { @gateway.activity_types(access_token:) },
          teacher_matches: -> { mode == :teacher && teacher_query.length >= 3 ? @gateway.search_teachers(access_token:, query: teacher_query) : empty_result },
          subject_matches: -> { subject_query.length >= 3 ? @gateway.search_subjects(access_token:, query: subject_query) : empty_result },
          room_matches: -> { room_query.length >= 3 ? @gateway.search_rooms(access_token:, query: room_query) : empty_result }
        )
        faculty_id = member_id(base[:faculties], faculty_id)
        semester_id = selected_semester(base[:semesters], semester_id)
        departments = faculty_id ? @gateway.departments(access_token:, faculty_id:) : empty_result
        requested_kafedra_id = kafedra_id
        kafedra_id = if mode == :department
                       member_id(departments, requested_kafedra_id) || (requested_kafedra_id if requirement_id)
                     end
        groups = faculty_id && semester_id ? @gateway.groups(access_token:, faculty_id: (mode == :department ? nil : faculty_id), semester_id:) : empty_result
        valid_group_ids = rows(groups).map { |row| row[:group_semester_id].to_i }.to_set
        group_ids = group_ids.select { |id| valid_group_ids.include?(id) }
        load_result = case mode
                      when :teacher
                        teacher_id && semester_id ? @gateway.load(access_token:, mode:, faculty_id:, semester_id:, kafedra_id:, teacher_id:) : empty_plain_result
                      when :department
                        semester_id && kafedra_id ? @gateway.load(access_token:, mode:, faculty_id:, semester_id:, kafedra_id:) : empty_plain_result
                      else
                        faculty_id && semester_id ? @gateway.load(access_token:, mode:, faculty_id:, semester_id:, kafedra_id:) : empty_plain_result
                      end
        valid_requirement_ids = plain_rows(load_result).map { |row| row[:id].to_i }.to_set
        requirement_id = nil unless valid_requirement_ids.include?(requirement_id)
        memberships = mode == :department && kafedra_id && requirement_id ? @gateway.memberships(access_token:, kafedra_id:) : empty_result

        Result.new(**base, departments:, groups:, load: load_result, memberships:, mode:, faculty_id:, semester_id:,
                   kafedra_id:, group_ids:, subject_query:, room_query:, requirement_id:, teacher_id:, teacher_query:)
      end

      private

      def parallel(calls)
        calls.transform_values { |callable| Async::Task.current.async { callable.call } }.transform_values(&:wait)
      end

      def member_id(result, requested)
        requested if requested && rows(result).any? { |row| row[:id].to_i == requested }
      end

      def selected_semester(result, requested)
        semesters = rows(result)
        return requested if requested && semesters.any? { |row| row[:id].to_i == requested }

        current = semesters.find { |row| row[:start_year].to_i == academic_start_year && row[:number].to_i == current_semester_number }
        (current || semesters.max_by { |row| [row[:start_year].to_i, row[:number].to_i] })&.dig(:id)&.to_i
      end

      def rows(result) = result.success? ? Array(result.value!.data) : []
      def plain_rows(result) = result.success? ? Array(result.value!.data[:data]) : []
      def empty_result = Success(Resilience::Outcome::Fresh.new(data: []))
      def empty_plain_result = Success(Resilience::Outcome::Fresh.new(data: { data: [] }))
      def academic_start_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
      def current_semester_number = Date.current.month.between?(2, 8) ? 2 : 1
    end
  end
end
