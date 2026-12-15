# frozen_string_literal: true

module Presenters
  module Admin
    class TeachersWorkspace
      DAYS = { 1 => "Понедельник", 2 => "Вторник", 3 => "Среда", 4 => "Четверг", 5 => "Пятница", 6 => "Суббота" }.freeze
      WEEK_LABELS = { "both" => "Каждую неделю", "odd" => "Нечётная неделя", "even" => "Чётная неделя" }.freeze
      ConstraintCell = Data.define(:state, :inherited) do
        def inherited_block? = inherited && state == :blocked
      end

      WorkloadRow = Data.define(:id, :subject, :activity, :group, :hours, :actual_hours,
                                :remaining_hours, :room, :kafedra_id)

      attr_reader :query, :department_query, :teacher_id, :semester_id, :week_type_id, :account, :tab

      def initialize(result:, account:, tab: nil)
        @result = result
        @query = result.query
        @department_query = result.department_query
        @teacher_id = result.teacher_id
        @semester_id = result.semester_id
        @week_type_id = result.week_type_id
        @account = account
        @tab = tab.to_s == "load" ? :load : :profile
      end

      def teachers
        @teachers ||= teacher_rows.map do |row|
          post_name = row.dig(:post, :name).to_s.strip
          post_name = nil if post_name.casecmp?("unknown")
          { id: row[:id].to_i, name: teacher_name(row), role: post_name.presence || "Преподаватель" }
        end
      end

      def selected_teacher = teachers.find { |teacher| teacher[:id] == teacher_id }
      def teacher_form
        row = teacher_rows.find { |teacher| teacher[:id].to_i == teacher_id }
        return {} unless row

        {
          last_name: row[:last_name].to_s, first_name: row[:first_name].to_s, middle_name: row[:middle_name].to_s,
          post_id: row.dig(:post, :id).to_i, academic_degree_id: row.dig(:academic_degree, :id).to_i,
          academic_title_id: row.dig(:academic_title, :id).to_i, sovmestitel: row[:sovmestitel].to_i
        }
      end
      def search_ready? = query.length >= 3
      def search_failed? = @result.teachers.failure?
      def catalog_failed? = [@result.semesters, @result.time_slots, @result.week_types].any?(&:failure?)
      def constraint_context_failed? = [@result.semesters, @result.time_slots, @result.week_types].any?(&:failure?) || semester_id.nil? || week_type_id.nil?
      def schedule_context_failed? = @result.semesters.failure? || semester_id.nil?
      def constraints_failed? = @result.constraints.failure?
      def schedule_failed? = @result.schedule.failure?
      def workload_failed? = @result.workload.failure?
      def editable? = account.has_role?("super_admin") || account.has_role?("faculty_admin") || account.has_role?("kafedra_admin")
      def wish_reviewable? = account.has_role?("super_admin") || account.has_role?("scheduler")
      def identity_editable? = account.has_role?("super_admin") || account.has_role?("faculty_admin")
      def departments_editable? = account.has_role?("super_admin") || account.has_role?("faculty_admin")
      def profile_failed? = [@result.posts, @result.academic_degrees, @result.academic_titles].any?(&:failure?)
      def departments_failed? = @result.departments.failure?
      def department_search_failed? = @result.department_matches.failure?

      def posts = reference_options(@result.posts, "Должность")
      def academic_degrees = reference_options(@result.academic_degrees, "Учёная степень")
      def academic_titles = reference_options(@result.academic_titles, "Учёное звание")

      def departments
        @departments ||= rows(@result.departments).map do |row|
          kafedra = row[:kafedra] || {}
          { membership_id: row[:id].to_i, id: kafedra[:id].to_i, name: kafedra[:name].presence || kafedra[:short_name].presence || "Кафедра", hourly: row[:pochasovoy].to_i == 1 }
        end
      end

      def department_matches
        current_ids = departments.map { |department| department[:id] }
        rows(@result.department_matches).filter_map do |row|
          id = row[:id].to_i
          next if current_ids.include?(id)

          { id:, name: row[:name].presence || row[:short_name].presence || "Кафедра из каталога" }
        end.first(20)
      end

      def semesters
        @semesters ||= rows(@result.semesters).map do |row|
          {
            id: row[:id].to_i, number: row[:number].to_i, start_year: row[:start_year].to_i,
            label: "#{row[:number]} семестр · #{row[:start_year]}/#{row[:end_year]}"
          }
        end.sort_by { |row| [row[:id] == semester_id ? 0 : 1, -row[:start_year], -row[:number]] }
      end

      def week_types
        @week_types ||= rows(@result.week_types).filter_map do |row|
          code = row[:code].to_s
          next unless WEEK_LABELS.key?(code)

          { id: row[:id].to_i, code:, label: WEEK_LABELS.fetch(code) }
        end.sort_by { |row| %w[both odd even].index(row[:code]) }
      end

      def selected_week_type = week_types.find { |week| week[:id] == week_type_id }

      def time_slots
        @time_slots ||= begin
          source = rows(@result.time_slots)
          duplicate_numbers = source.group_by { |row| row[:call_number].to_i }.transform_values(&:length)
          duplicate_indexes = Hash.new(0)
          source.map do |row|
            number = row[:call_number].to_i
            duplicate_indexes[number] += 1
            suffix = duplicate_numbers[number] > 1 ? " · Вариант #{duplicate_indexes[number]}" : ""
            { id: row[:id].to_i, number:, label: "#{short_time(row[:start_time])}–#{short_time(row[:end_time])}#{suffix}" }
          end.sort_by { |row| [row[:number], row[:id]] }
        end
      end

      def constraint_cell(time_slot_id, day)
        slot_id = time_slot_id.to_i
        day_number = day.to_i
        exact = constraint_index[[slot_id, week_type_id.to_i, day_number]]
        return ConstraintCell.new(state: exact || :neutral, inherited: false) if week_type_id == both_week_type_id

        every_week = constraint_index[[slot_id, both_week_type_id, day_number]]
        return ConstraintCell.new(state: :blocked, inherited: true) if every_week == :blocked

        ConstraintCell.new(state: exact || every_week || :neutral, inherited: exact.nil? && every_week.present?)
      end

      def constraint_count = constraints.length

      def scheduled_in_cell?(time_slot_id, day)
        both_id = both_week_type_id
        events.any? do |event|
          next false unless event[:time_slot_id] == time_slot_id.to_i && event[:day] == day.to_i

          week_type_id == both_id || [both_id, week_type_id].include?(event[:week_type_id])
        end
      end

      def events
        @events ||= rows(@result.schedule).map do |row|
          {
            id: row[:id].to_i, day: row[:day_of_week].to_i,
            time_slot_id: row[:time_slot_id].to_i, week_type_id: row[:week_type_id].to_i,
            time: "#{short_time(row[:time_slot_start_time])}–#{short_time(row[:time_slot_end_time])}",
            subject: row[:subject_short_name].presence || row[:subject_name].presence || "Занятие",
            activity: row[:activity_type_name].presence || "",
            group: row[:group_display_name].presence || row[:speciality_name].presence || "Группа",
            room: row[:room_number].presence || row[:room_name].presence || "Без аудитории",
            week: row[:week_type_name].presence || "Каждую неделю"
          }
        end.sort_by { |event| [event[:day], event[:time], event[:subject]] }
      end

      def events_for(day) = events.select { |event| event[:day] == day }

      def workload_rows
        return [] if workload_failed?

        raw = @result.workload.value!.data
        Array(raw.is_a?(Hash) ? raw[:data] || raw["data"] : raw).filter_map do |entry|
          entry = entry.deep_symbolize_keys
          stream = entry[:stream] || {}
          group_semester = stream[:student_group_semester] || {}
          student_group = group_semester[:student_group] || {}
          speciality = student_group[:speciality] || {}
          activity = entry[:activity_type] || {}
          rooms = Array(entry[:reservations]).filter_map do |reservation|
            room = reservation[:room] || {}
            [room[:name], room[:number]].compact_blank.join(" · ").presence
          end.uniq

          id = entry[:id].to_i
          kafedra_id = stream.dig(:kafedra, :id).to_i
          next unless id.positive? && kafedra_id.positive?

          WorkloadRow.new(
            id:, subject: stream.dig(:subject, :name).presence || stream.dig(:subject, :short_name).presence || "Дисциплина",
            activity: activity[:name].presence || activity[:short_name].presence || "Занятие",
            group: [speciality[:name].presence || "Группа", "#{group_semester[:course_number].presence || "—"}#{student_group[:funding_basis] == "paid" ? "2" : "1"}"].join("-"),
            hours: entry[:hours_assigned].to_f, actual_hours: entry[:actual_hours].to_f,
            remaining_hours: entry[:control_sum].to_f, room: rooms.presence&.join(" · ") || "Без аудитории",
            kafedra_id:
          )
        end.sort_by { |row| [row.subject, row.activity, row.group] }
      end

      def context_params(overrides = {})
        { q: query.presence, department_q: department_query.presence, teacher_id:, semester_id:, week_type_id:,
          teacher_tab: ("load" if tab == :load) }.merge(overrides).compact
      end

      private

      def rows(result)
        result.success? ? Array(result.value!.data).map { |row| row.is_a?(Hash) ? row.deep_symbolize_keys : {} } : []
      end

      def teacher_rows = @teacher_rows ||= rows(@result.teachers)
      def reference_options(result, fallback)
        rows(result).map do |row|
          { id: row[:id].to_i, label: row[:name].presence || row[:short_name].presence || "#{fallback} из каталога" }
        end.sort_by { |row| [row[:id].zero? ? 0 : 1, row[:label]] }
      end

      def constraints = @constraints ||= rows(@result.constraints)
      def constraint_index
        @constraint_index ||= constraints.to_h do |row|
          state = row[:is_available] == true ? :available : :blocked
          [[row[:time_slot_id].to_i, row[:week_type_id].to_i, row[:day_of_week].to_i], state]
        end
      end

      def both_week_type_id = week_types.find { |week| week[:code] == "both" }&.dig(:id).to_i

      def teacher_name(row)
        [row[:last_name], row[:first_name], row[:middle_name]].compact_blank.join(" ").presence || "Преподаватель из каталога"
      end

      def short_time(value) = value.to_s[/\d{2}:\d{2}/] || "—"
    end
  end
end
