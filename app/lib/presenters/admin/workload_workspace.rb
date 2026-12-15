# frozen_string_literal: true

module Presenters
  module Admin
    class WorkloadWorkspace
      Row = Data.define(:id, :subject, :activity, :department, :group_id, :group, :students,
                        :planned, :actual, :remaining, :teachers, :room, :assignment_id,
                        :room_reference_id, :teacher_on_kafedra_id, :room_id, :stream_groups,
                        :teacher_options, :room_options, :subject_id, :activity_type_id,
                        :hours_per_event, :split_strategy, :stream_id)

      PAGE_SIZE = 30

      attr_reader :mode, :faculty_id, :semester_id, :kafedra_id, :group_ids, :subject_query,
                  :room_query, :requirement_id, :edit_requirement_id, :activity_ids, :account, :query, :page,
                  :retry_group_ids, :slot_day, :slot_group, :slot_time, :period, :teacher_id, :teacher_query,
                  :selected_room_ids, :editor_draft

      def initialize(result:, account:, activity_ids:, query:, page:, retry_group_ids:, requirement_id: nil, edit_requirement_id: nil, slot_day: nil, slot_group: nil, slot_time: nil, period: "semester", selected_room_ids: [], editor_draft: {}, wish_requirement_id: nil, wish_draft: {})
        @result = result
        @account = account
        @mode = result.mode
        @faculty_id = result.faculty_id
        @semester_id = result.semester_id
        @kafedra_id = result.kafedra_id
        @group_ids = result.group_ids
        @subject_query = result.subject_query
        @room_query = result.room_query
        @teacher_id = result.teacher_id
        @teacher_query = result.teacher_query
        @requirement_id = requirement_id.to_i.positive? ? requirement_id.to_i : nil
        @edit_requirement_id = edit_requirement_id.to_i.positive? ? edit_requirement_id.to_i : nil
        @wish_requirement_id = wish_requirement_id.to_i.positive? ? wish_requirement_id.to_i : nil
        @wish_draft = wish_draft.to_h.symbolize_keys
        @activity_ids = activity_ids
        @query = query.to_s.strip.first(120)
        @page = [page.to_i, 1].max
        @retry_group_ids = retry_group_ids & groups.map { |group| group[:id] }
        @slot_day = slot_day
        @slot_group = slot_group
        @slot_time = slot_time
        @period = period
        @selected_room_ids = Array(selected_room_ids).filter_map { |id| Integer(id, exception: false) }.select(&:positive?).uniq
        @editor_draft = editor_draft.to_h.symbolize_keys
      end

      def semesters = rows(@result.semesters).sort_by { |row| [row[:id].to_i == semester_id ? 0 : 1, -row[:start_year].to_i, -row[:number].to_i] }
      def period_label
        {
          "semester" => "Учебный семестр", "lecture_week" => "Лекционная неделя",
          "credit_week" => "Зачётная неделя", "exam_session" => "Экзаменационная сессия"
        }.fetch(period, "Учебный семестр")
      end
      def faculties = rows(@result.faculties).select { |row| positive_named?(row) }
      def departments = rows(@result.departments).select { |row| positive_named?(row) }
      def groups = rows(@result.groups).filter_map do |row|
        id = row[:group_semester_id].to_i
        { id:, label: group_label(row), students: row[:students_now].to_i, course: row[:course].to_i, faculty_id: row[:faculty_id].to_i } if id.positive?
      end
      def activity_types = rows(@result.activity_types).select { |row| positive_named?(row) }
      def subject_matches = rows(@result.subject_matches)
      def room_matches = rows(@result.room_matches)
      def teacher_matches
        rows(@result.teacher_matches).filter_map do |row|
          id = row[:id].to_i
          next unless id.positive?

          { id:, name: teacher_name(row), role: teacher_role(row) }
        end.first(20)
      end

      def selected_teacher
        teacher_matches.find { |teacher| teacher[:id] == teacher_id } ||
          ({ id: teacher_id, name: "Преподаватель из каталога", role: nil } if teacher_id)
      end

      def all_workload_rows
        @all_workload_rows ||= plain_rows(@result.load).filter_map do |raw|
          stream = hash(raw[:stream])
          group_semester = hash(stream[:student_group_semester])
          teacher_rows = Array(raw[:teachers]).map { |item| hash(item) }
          assignment = teacher_rows.first
          reservations = Array(raw[:reservations]).map { |item| hash(item) }
          reservation = reservations.find do |item|
            assignment && hash(item)[:teaching_assignment_id].to_i == assignment[:teaching_assignment_id].to_i
          end&.deep_symbolize_keys
          subject = hash(stream[:subject])
          activity = hash(raw[:activity_type])
          group_id = group_semester[:id].to_i
          next if mode == :faculty && group_ids.any? && !group_ids.include?(group_id)
          next if activity_ids.any? && !activity_ids.include?(activity[:id].to_i)

          assigned = raw[:hours_assigned].to_f
          actual = raw[:actual_hours].to_f
          Row.new(
            id: raw[:id].to_i,
            subject: subject[:name].presence || subject[:short_name].presence || "Дисциплина",
            activity: activity[:name].presence || activity[:short_name].presence || "Занятие",
            department: hash(stream[:kafedra])[:short_name].presence || hash(stream[:kafedra])[:name].presence || "—",
            group_id:, group: group_label_from_semester(group_semester), students: group_semester[:students_now].to_i,
            planned: assigned, actual:, remaining: [raw[:control_sum].to_f, 0].max,
            teachers: Array(raw[:teachers]).filter_map { |item| teacher_name(hash(hash(item)[:teacher])) }.join(", ").presence || "Не назначен",
            room: room_name(hash(reservation && reservation[:room])),
            assignment_id: assignment&.dig(:teaching_assignment_id)&.to_i,
            room_reference_id: reservation&.dig(:id)&.to_i,
            teacher_on_kafedra_id: assignment&.dig(:teacher_on_kafedra_id)&.to_i,
            room_id: hash(reservation && reservation[:room])[:id]&.to_i,
            stream_groups: Array(raw[:stream_sibling_groups]).map { |item| group_label_from_semester(hash(item)) },
            teacher_options: teacher_rows.filter_map do |item|
              teacher = hash(item[:teacher])
              id = item[:teacher_on_kafedra_id].to_i
              label = teacher_name(teacher)
              { id:, teacher_id: teacher[:id].to_i, label: } if id.positive? && teacher[:id].to_i.positive? && label.present?
            end,
            room_options: reservations.filter_map do |item|
              room = hash(item[:room])
              id = room[:id].to_i
              { id:, label: room_name(room) } if id.positive?
            end.uniq { |item| item[:id] },
            subject_id: subject[:id].to_i,
            activity_type_id: activity[:id].to_i,
            hours_per_event: raw[:hours_per_event].to_i,
            split_strategy: raw[:split_strategy].to_s.upcase.presence || "TOGETHER",
            stream_id: stream[:id].to_i
          )
        end
      end

      def filtered_workload_rows
        @filtered_workload_rows ||= begin
          needle = query.downcase
          needle.blank? ? all_workload_rows : all_workload_rows.select do |row|
            [row.subject, row.activity, row.department, row.group, row.teachers, row.room]
              .compact.join(" ").downcase.include?(needle)
          end
        end
      end

      def workload_rows = filtered_workload_rows.slice((current_page - 1) * PAGE_SIZE, PAGE_SIZE) || []
      def total_count = filtered_workload_rows.size
      def total_pages = [(total_count.to_f / PAGE_SIZE).ceil, 1].max
      def current_page = [page, total_pages].min
      def selected_requirement = all_workload_rows.find { |row| row.id == requirement_id }
      def editable_requirement = all_workload_rows.find { |row| row.id == edit_requirement_id }
      def editable_matching_groups
        source = editable_requirement
        return [] unless source

        all_workload_rows.select do |row|
          row.id != source.id && row.subject_id == source.subject_id &&
            row.activity_type_id == source.activity_type_id && row.hours_per_event == source.hours_per_event
        end.sort_by { |row| row.group.downcase }
      end
      def wish_requirement = all_workload_rows.find { |row| row.id == @wish_requirement_id }
      def wish_requirement_id = @wish_requirement_id
      def wish_draft = @wish_draft

      def creation_group_selected?(group_id)
        selected = if editor_draft[:group_ids_present].to_s == "1"
                     Array(editor_draft[:group_ids]).filter_map { |id| Integer(id, exception: false) }
                   elsif retry_group_ids.any?
                     retry_group_ids
                   else
                     group_ids
                   end
        selected.include?(group_id.to_i)
      end

      def teacher_options
        rows(@result.memberships).filter_map do |row|
          teacher = hash(row[:teacher])
          label = teacher_name(teacher)
          { id: row[:id].to_i, label: } if label.present?
        end
      end

      def selected_faculty = faculties.find { |row| row[:id].to_i == faculty_id }
      def selected_department = departments.find { |row| row[:id].to_i == kafedra_id }
      def teacher_search_ready? = teacher_query.length >= 3
      def teacher_search_failed? = @result.teacher_matches.failure?
      def context_ready? = semester_id && (mode == :teacher ? teacher_id : mode == :department && requirement_id ? kafedra_id : faculty_id && (mode == :faculty || kafedra_id))
      def context_hint
        return "Сначала укажите семестр и преподавателя." if mode == :teacher

        "Сначала укажите семестр и факультет#{", затем кафедру" if mode == :department}."
      end
      def catalog_failed? = [@result.semesters, @result.activity_types, (@result.faculties unless mode == :teacher)].compact.any?(&:failure?)
      def context_failed? = [@result.departments, @result.groups].any?(&:failure?)
      def load_failed? = @result.load.failure?
      def subjects_failed? = @result.subject_matches.failure?
      def rooms_failed? = @result.room_matches.failure?
      def can_create_load? = account.has_role?("super_admin") || account.has_role?("faculty_admin") || account.has_role?("kafedra_admin")
      def can_assign?(_row) = can_create_load?
      def can_write_wishes? = account.has_role?("super_admin") || account.has_role?("faculty_admin") || account.has_role?("kafedra_admin")

      def context_params(overrides = {})
        {
          mode:, faculty_id:, semester_id:, kafedra_id:, teacher_id:, teacher_q: teacher_query, groups: group_ids,
          subject_q: subject_query.presence, room_q: room_query.presence,
          activities: activity_ids, requirement_id:, q: query.presence, page: current_page,
          retry_groups: retry_group_ids, slot_day:, slot_group:, slot_time:, period:
        }.merge(overrides).compact
      end

      def hidden_context(overrides = {})
        context_params(overrides).flat_map do |key, value|
          value.is_a?(Array) ? value.map { |entry| ["#{key}[]", entry] } : [[key, value]]
        end
      end

      private

      def rows(result)
        return [] unless result.success?

        Array(result.value!.data).map do |raw|
          row = hash(raw)
          id = Integer(row[:id], exception: false)
          id ? row.merge(id:) : row
        end
      end
      def plain_rows(result) = result.success? ? Array(hash(result.value!.data)[:data]).map { |row| hash(row) } : []
      def hash(value) = value.is_a?(Hash) ? value.deep_symbolize_keys : {}

      def group_label(row)
        row[:display_name].presence || "#{row[:speciality_name].presence || "Группа"}-#{row[:course].presence || "—"}#{row[:funding_basis] == "paid" ? "2" : "1"}"
      end

      def group_label_from_semester(group)
        student_group = hash(group[:student_group])
        speciality = hash(student_group[:speciality])
        [speciality[:name].presence || "Группа", group[:course_number].presence || "—"].join("-") + (student_group[:funding_basis] == "paid" ? "2" : "1")
      end

      def teacher_name(teacher)
        [teacher[:last_name], teacher[:first_name], teacher[:middle_name]].compact_blank.join(" ").presence || "Преподаватель из каталога"
      end

      def teacher_role(teacher)
        role = hash(teacher[:post])[:name].presence
        role if role && role.casecmp("unknown") != 0
      end

      def room_name(room)
        [room[:name], room[:number]].compact_blank.join(" · ").presence || "Не назначена"
      end

      def positive_named?(row)
        row[:id].to_i.positive? && (row[:name].presence || row[:short_name].presence).to_s.casecmp("unknown") != 0
      end
    end
  end
end
