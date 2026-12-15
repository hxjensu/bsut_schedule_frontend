# frozen_string_literal: true

module Operations
  module Admin
    class LoadAggregateSchedule
      include Dry::Monads[:result]
      Result = Data.define(:schedule, :week_grid, :week_roster, :semesters, :time_slots, :week_types, :analysis,
                           :scope, :scope_id, :date, :view, :semester_id, :faculties, :departments)

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.aggregate_schedule"],
                     catalog_gateway: ScheduleWeb::Container["gateways.admin.schedule_workspace"])
        @gateway = gateway
        @catalog_gateway = catalog_gateway
      end

      def call(access_token:, scope:, scope_id:, date:, faculty_id: nil, view: "date", semester_id: nil)
        scope = %w[university faculty kafedra].include?(scope.to_s) ? scope.to_s : "faculty"
        view = view.to_s == "week" ? "week" : "date"
        date = Date.iso8601(date.to_s)
        faculties = @catalog_gateway.faculties(access_token:)
        scope_id = faculty_id.to_i if scope_id.to_i <= 0 && scope == "faculty" && faculty_id.to_i.positive?
        scope_id = first_id(faculties) if scope_id.to_i <= 0 && scope == "faculty"
        faculty_id ||= scope == "faculty" ? scope_id : nil
        departments = faculty_id.to_i.positive? && scope == "kafedra" ? @catalog_gateway.departments(access_token:, faculty_id:) : empty_result
        scope_id = first_id(departments) if scope_id.to_i <= 0 && scope == "kafedra"
        if view == "week"
          semesters = @catalog_gateway.semesters(access_token:)
          semester_id = selected_semester_id(semesters, semester_id)
          time_slots = @catalog_gateway.time_slots(access_token:)
          week_types = @catalog_gateway.week_types(access_token:)
          analysis = if semester_id && (scope == "university" || faculty_id.to_i.positive?)
                       @catalog_gateway.analysis(
                         access_token:, semester_id:,
                         faculty_id: scope == "university" ? nil : faculty_id
                       )
                     else
                       empty_result
                     end
          week_grid = if semester_id
                        if scope == "university"
                          @catalog_gateway.aggregate_university_grid(access_token:, semester_id:)
                        elsif scope == "kafedra"
                          @catalog_gateway.aggregate_kafedra_grid(access_token:, kafedra_id: scope_id, semester_id:)
                        else
                          @catalog_gateway.aggregate_faculty_grid(access_token:, faculty_id: scope_id, semester_id:)
                        end
                      else
                        Failure(:not_found)
                      end
          week_roster = if semester_id
                          @catalog_gateway.aggregate_group_roster(
                            access_token:, semester_id:,
                            faculty_id: scope == "faculty" ? scope_id : nil,
                            kafedra_id: scope == "kafedra" ? scope_id : nil
                          )
                        else
                          Failure(:not_found)
                        end
          Result.new(schedule: empty_result, week_grid:, week_roster:, semesters:, time_slots:, week_types:, analysis:,
                     scope:, scope_id: scope_id.to_i, date:, view:, semester_id:, faculties:, departments:)
        else
          schedule = if scope == "university"
                       @gateway.university(access_token:, date: date.iso8601)
                     elsif scope == "kafedra"
                       @gateway.kafedra(access_token:, kafedra_id: scope_id, date: date.iso8601)
                     else
                       @gateway.faculty(access_token:, faculty_id: scope_id, date: date.iso8601)
                     end
          Result.new(schedule:, week_grid: empty_result, week_roster: empty_result, semesters: empty_result, time_slots: empty_result,
                     analysis: empty_result,
                     week_types: empty_result, scope:, scope_id: scope_id.to_i, date:, view:, semester_id: nil,
                     faculties:, departments:)
        end
      rescue Date::Error, ArgumentError, TypeError
        Result.new(schedule: Failure(:invalid_request), week_grid: Failure(:invalid_request), week_roster: Failure(:invalid_request),
                   semesters: empty_result, time_slots: empty_result, week_types: empty_result,
                   analysis: Failure(:invalid_request),
                   scope:, scope_id: scope_id.to_i, date: Date.current, view:, semester_id: nil,
                   faculties: empty_result, departments: empty_result)
      end

      private

      def first_id(result)
        return 0 if result.failure?

        Array(result.value!.data).map { |row| row[:id].to_i }.find(&:positive?).to_i
      end

      def selected_semester_id(result, requested)
        rows = result.success? ? Array(result.value!.data) : []
        ids = rows.map { |row| row[:id].to_i }
        requested_id = Integer(requested, exception: false)
        return requested_id if requested_id&.positive? && ids.include?(requested_id)

        academic_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
        semester_number = Date.current.month.between?(2, 8) ? 2 : 1
        current = rows.find do |row|
          row[:start_year].to_i == academic_year && row[:number].to_i == semester_number
        end
        (current || rows.max_by { |row| [row[:start_year].to_i, row[:number].to_i] })&.dig(:id)&.to_i
      end

      def empty_result
        Success(Resilience::Outcome::Fresh.new(data: []))
      end
    end
  end
end
