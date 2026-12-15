# frozen_string_literal: true

module Presenters
  module Admin
    class ScheduleWorkspace
      DAYS = { 1 => "Понедельник", 2 => "Вторник", 3 => "Среда", 4 => "Четверг", 5 => "Пятница", 6 => "Суббота" }.freeze

      attr_reader :semester_id, :faculty_id, :group_ids, :focus_group_id, :faculty_query, :slot, :event_id, :selected_load_id, :period

      def initialize(result:, semester_id:, faculty_id:, group_ids:, focus_group_id:, faculty_query:, slot:, event_id:, selected_load_id:, period: "semester")
        @result = result
        @semester_id = semester_id
        @faculty_id = faculty_id
        @faculty_query = faculty_query.to_s.strip
        @slot = slot
        @event_id = event_id.to_s
        @selected_load_id = selected_load_id
        @period = period
        valid_ids = groups.map { |group| group[:id] }
        @group_ids = group_ids.select { |id| valid_ids.include?(id) }
        @focus_group_id = @group_ids.include?(focus_group_id) ? focus_group_id : @group_ids.first
      end

      def semesters
        academic_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
        semester_number = Date.current.month.between?(2, 8) ? 2 : 1
        rows(@result.semesters).sort_by do |row|
          year = row[:start_year].to_i
          number = row[:number].to_i
          [(year - academic_year).abs, year == academic_year ? (number - semester_number).abs : 0, -year, number]
        end.map do |row|
          { id: row[:id].to_i, label: "#{row[:number]} семестр · #{row[:start_year]}/#{row[:end_year]}" }
        end
      end

      def faculties
        collection = rows(@result.faculties).filter_map do |row|
          id = row[:id].to_i
          label = row[:name].presence || row[:short_name].presence
          { id:, label: } if id.positive? && label.present? && label.casecmp("unknown") != 0
        end
        return collection if faculty_query.blank?

        collection.select { |row| row[:label].downcase.include?(faculty_query.downcase) }
      end

      def groups
        @groups ||= rows(@result.groups).map do |row|
          { id: row[:group_semester_id].to_i, base_group_id: row[:id].to_i, speciality_id: row[:speciality_id].to_i, year_of_admission: row[:year_of_admission], funding_basis: row[:funding_basis].presence || "free", label: "#{row[:speciality_name].presence || "Группа"}-#{row[:course] || "—"}#{row[:funding_basis] == "paid" ? "2" : "1"}", students: row[:students_now], faculty_id: row[:faculty_id].to_i, course: row[:course].to_i }
        end
      end

      def time_slots
        @time_slots ||= raw_time_slots.group_by { |row| time_slot_signature(row) }.values.map do |duplicates|
          row = duplicates.min_by { |item| item[:id].to_i }
          { id: row[:id].to_i, call_number: row[:call_number].to_i, label: "#{time(row[:start_time])}–#{time(row[:end_time])}" }
        end.sort_by { |row| [row[:call_number], row[:id]] }
      end

      def selected_groups = groups.select { |group| group_ids.include?(group[:id]) }
      def selected_semester = semesters.find { |semester| semester[:id] == semester_id }
      def selected_faculty = faculties.find { |faculty| faculty[:id] == faculty_id }

      def period_options
        labels = {
          "semester" => "Учебный семестр", "lecture_week" => "Лекционная неделя",
          "credit_week" => "Зачётная неделя", "exam_session" => "Экзаменационная сессия"
        }
        configured = rows(@result.periods[focus_group_id]).filter_map do |row|
          kind = row[:period_kind].to_s
          next unless labels.key?(kind)
          { kind:, label: labels[kind], start: row[:start_date], end: row[:end_date], available: kind == "semester" || (row[:start_date].present? && row[:end_date].present?) }
        end
        configured_by_kind = configured.index_by { |item| item[:kind] }
        %w[semester lecture_week credit_week exam_session].map do |kind|
          option = configured_by_kind[kind] || { kind:, label: labels[kind], start: nil, end: nil, available: kind == "semester" }
          option.merge(range: [option[:start], option[:end]].compact.join(" — ").presence)
        end
      end
      def period_dates
        row = rows(@result.periods[focus_group_id]).find { |item| item[:period_kind].to_s == period.to_s }
        [row&.dig(:start_date), row&.dig(:end_date)]
      end

      def focused_group = groups.find { |group| group[:id] == focus_group_id }
      def selection_ready? = semester_id && focus_group_id && focused_group
      def generation_ready? = semester_id
      def group_failure? = @result.groups.failure?
      def catalog_failure? = [@result.semesters, @result.faculties, @result.time_slots].any?(&:failure?)
      def week_failure? = failed_result?(@result.week_types)
      def group_load_failure?(id) = failed_result?(@result.loads[id])
      def group_grid_failure?(id) = week_failure? || failed_result?(@result.grids[id])
      def load_failure? = failed_result?(@result.loads[focus_group_id])
      def grid_failure? = week_failure? || failed_result?(@result.grids[focus_group_id])
      def recommendation_failure? = slot.present? && failed_result?(@result.recommendations)
      def grid_period_not_configured? = period_failure?(@result.grids[focus_group_id])
      def recommendation_period_not_configured? = period_failure?(@result.recommendations)

      def load_entries(group_id = focus_group_id)
        result = @result.loads[group_id]
        @load_entries_by_group ||= {}
        @load_entries_by_group[group_id] ||= plain_rows(result).map do |row|
          stream = hash(row[:stream])
          subject = hash(stream[:subject])
          department = hash(stream[:kafedra])
          activity = hash(row[:activity_type])
          teachers = Array(row[:teachers]).map { |entry| teacher_name(hash(hash(entry)[:teacher])) }.reject(&:blank?)
          teacher_ids = Array(row[:teachers]).filter_map { |entry| item = hash(entry); (item[:teacher_on_kafedra_id] || item[:id]).to_i.presence }
          reservations = Array(row[:reservations])
          room = reservations.map { |entry| hash(hash(entry)[:room]) }.find { |entry| entry[:id].to_i.positive? }
          teacher_assigned = teachers.any?
          room_assigned = room.present?
          control = row[:control_sum].to_f
          actual = row[:actual_hours].to_f
          subgroup_hours = hash(row[:subgroup_hours])
          if row[:split_strategy].to_s.upcase == "SEPARATE" && subgroup_hours.present?
            actual = subgroup_hours.values.sum { |value| hash(value)[:actual_hours].to_f }
            control = subgroup_hours.values.sum { |value| [hash(value)[:control_sum].to_f, 0].max }
          end
          remaining = [control, 0].max
          {
            id: row[:id].to_i, group_id: group_id, subject_id: subject[:id].to_i, activity_type_id: activity[:id].to_i, hours_assigned: row[:hours_assigned].to_i,
            subject: subject[:name].presence || subject[:short_name].presence || "Дисциплина",
            activity: activity[:short_name].presence || activity[:name].presence || "Занятие",
            department_id: department[:id].to_i,
            teachers: teachers.join(", ").presence || "Преподаватель не назначен",
            teacher_ids:, room_id: room&.dig(:id)&.to_i,
            room_ids: reservations.filter_map { |entry| hash(hash(entry)[:room])[:id].to_i if hash(hash(entry)[:room])[:id].to_i.positive? }.uniq,
            teacher_options: Array(row[:teachers]).filter_map do |entry|
              item = hash(entry); teacher = hash(item[:teacher]); id = (item[:teacher_on_kafedra_id] || item[:id]).to_i
              { id:, label: teacher_name(teacher) } if id.positive? && teacher_name(teacher).present?
            end,
            room_options: reservations.filter_map do |entry|
              item = hash(hash(entry)[:room]); id = item[:id].to_i
              { id:, label: [item[:name], item[:number]].compact_blank.join(" · ") } if id.positive?
            end.uniq { |item| item[:id] },
            room_label: [room&.dig(:name), room&.dig(:number)].compact_blank.join(" · ").presence || "Аудитория не назначена",
            needs_assignment: !teacher_assigned || !room_assigned,
            split_strategy: row[:split_strategy].to_s.upcase.presence || "TOGETHER",
            subgroup_hours: subgroup_hours,
            actual: actual, control: [actual + control, 0].max, remaining:,
            hours_per_event: row[:hours_per_event].to_i,
            complete: remaining.zero?
          }
        end
      end

      def selectable_load_entries
        load_entries.reject { |entry| entry[:complete] }
      end

      def events(group_id = focus_group_id)
        @events_by_group ||= {}
        @events_by_group[group_id] ||= rows(@result.grids[group_id]).map do |row|
          teacher_rows = Array(row[:teachers]).map { |teacher| hash(teacher) }
          teachers = teacher_rows.map { |teacher| teacher_name(hash(teacher[:teacher] || teacher)) }.reject(&:blank?)
          teacher_ids = teacher_rows.filter_map { |teacher| (teacher[:teacher_on_kafedra_id] || teacher[:id]).to_i if (teacher[:teacher_on_kafedra_id] || teacher[:id]).to_i.positive? }
          additional_room_rows = Array(row[:additional_rooms]).map { |room| hash(room) }
          {
            id: row[:id].to_s, group_id: group_id, load_requirement_id: row[:load_requirement_id].to_i, specific_date: row[:specific_date],
            department_id: row[:kafedra_id].to_i,
            day: row[:day_of_week].to_i, day_of_week: row[:day_of_week].to_i,
            time_slot_id: canonical_time_slot_id(row[:time_slot_id]), week_type_id: row[:week_type_id].to_i,
            room_id: row[:room_id]&.to_i,
            room_ids: [row[:room_id].to_i, *additional_room_rows.map { |item| item[:id].to_i }].reject(&:zero?).uniq,
            teacher_ids: teacher_ids,
            additional_rooms: additional_room_rows.filter_map do |item|
              [item[:name], item[:number]].compact_blank.join(" · ").presence
            end,
            subject: row[:subject_name].presence || row[:subject_short_name].presence || "Занятие",
            activity: row[:activity_type_name].presence || "", room: row[:room_number].presence || row[:room_name].presence || "Без аудитории",
            teachers: teachers.join(", "), subgroup: row[:subgroup_number].to_i,
            week: week_code(row[:week_type_id]), status: row[:status].to_s
          }
        end
      end

      def events_for(day, slot_id, group_id = focus_group_id) = events(group_id).select { |event| event[:day] == day && event[:time_slot_id] == slot_id }
      def selected_event = selected_groups.flat_map { |group| events(group[:id]) }.find { |event| event[:id] == event_id }
      def selected_load_entry = selected_groups.flat_map { |group| load_entries(group[:id]) }.find { |entry| entry[:id] == selected_load_id }
      def load_entry_for(id) = selected_groups.flat_map { |group| load_entries(group[:id]) }.find { |entry| entry[:id] == id.to_i }
      def subgroup_options(entry = nil, current = nil)
        separate = entry && entry[:split_strategy].to_s.upcase == "SEPARATE"
        split = separate || [1, 2].include?(current.to_i)
        options = [["Вся группа", 0]]
        options += [["Подгруппа 1", 1], ["Подгруппа 2", 2]] if split
        options
      end

      def default_subgroup_for(entry, draft_value: nil)
        options = subgroup_options(entry, draft_value)
        draft_value = draft_value.to_i if draft_value.present?
        return draft_value if options.any? { |_, value| value == draft_value }

        entry && entry[:split_strategy].to_s.upcase == "SEPARATE" ? 1 : 0
      end
      def selected_load_department_id = selected_load_entry&.dig(:department_id).presence

      def recommendation_groups
        groups = plain_rows(@result.recommendations).map do |row|
          subject = hash(row[:subject])
          activity = hash(row[:activity_type])
          {
            id: row[:load_requirement_id].to_i,
            subject: subject[:name].presence || subject[:short_name].presence || "Дисциплина",
            activity: activity[:short_name].presence || activity[:name].presence || "Занятие",
            remaining: [row[:control_sum].to_f, 0].max,
            placements: Array(row[:placements]).filter_map { |placement| signed_placement(hash(placement)) }
          }
        end
        groups.sort_by { |group| group[:id] == selected_load_id ? 0 : 1 }
      end

      def context_params(overrides = {})
        params = {
          semester_id:, faculty_id:, groups: group_ids, focus_group: focus_group_id,
          faculty_query: faculty_query.presence, selected_load: selected_load_id, period:
        }
        if slot
          params.merge!(slot_day: slot[:day], slot_group: slot[:group_id], slot_time: slot[:time_slot_id])
        end
        params.merge(overrides).compact
      end

      def slot_label
        return nil unless slot
        time_slot = time_slots.find { |item| item[:id] == slot[:time_slot_id] }
        "#{DAYS[slot[:day]]} · #{time_slot&.dig(:label)}"
      end

      def day_options = DAYS.map { |id, label| { id:, label: } }

      def week_type_options
        rows(@result.week_types).filter_map do |row|
          id = row[:id].to_i
          code = row[:code].presence
          { id:, code:, label: row[:name].presence || code } if id.positive? && code.present?
        end
      end

      def week_type_options_for(entry, draft_week_type_id: nil)
        remaining = entry[:remaining].to_i
        hours_per_event = entry[:hours_per_event].to_i
        options = week_type_options.select do |week|
          case week[:code]
          when "both" then remaining >= hours_per_event
          when "even", "odd" then remaining >= hours_per_event / 2
          else true
          end
        end
        draft_option = week_type_options.find { |week| week[:id] == draft_week_type_id.to_i } if draft_week_type_id.present?
        (options + (draft_option ? [draft_option] : [])).uniq { |week| week[:id] }
      end

      def default_week_type_for(entry, draft_week_type_id: nil)
        options = week_type_options_for(entry, draft_week_type_id:)
        draft_option = options.find { |week| week[:id] == draft_week_type_id.to_i } if draft_week_type_id.present?
        return draft_option if draft_option

        options.find { |week| week[:code] == "both" } || options.find { |week| %w[even odd].include?(week[:code]) } || options.first
      end

      private

      def failed_result?(result) = result && result.failure?
      def period_failure?(result) = result&.failure? && result.failure == :period_not_configured
      def outcome(result) = result&.success? ? result.value!.data : []
      def rows(result) = Array(outcome(result)).map { |row| hash(row) }
      def plain_rows(result) = Array(hash(outcome(result))[:data]).map { |row| hash(row) }
      def hash(value) = value.is_a?(Hash) ? value.deep_symbolize_keys : {}
      def time(value) = value.to_s[/\d{2}:\d{2}/] || "—"
      def raw_time_slots = @raw_time_slots ||= rows(@result.time_slots)
      def time_slot_signature(row) = [row[:call_number].to_i, time(row[:start_time]), time(row[:end_time])]

      def canonical_time_slot_id(id)
        row = raw_time_slots.find { |item| item[:id].to_i == id.to_i }
        return id.to_i unless row

        signature = time_slot_signature(row)
        raw_time_slots.select { |item| time_slot_signature(item) == signature }.map { |item| item[:id].to_i }.min
      end

      def week_code(id)
        @week_codes ||= rows(@result.week_types).to_h { |row| [row[:id].to_i, row[:code].presence || "both"] }
        @week_codes.fetch(id.to_i, "both")
      end

      def teacher_name(teacher)
        initials = [teacher[:first_name], teacher[:middle_name]].compact_blank.map { |name| "#{name.to_s.first}." }
        [teacher[:last_name], *initials].compact_blank.join(" ")
      end

      def signed_placement(placement)
        required = %i[day_of_week time_slot_id call_number week_type_id week_type_code teacher_on_kafedra_ids load_requirement_ids]
        return nil unless required.all? { |key| placement.key?(key) }

        token = Rails.application.message_verifier(:schedule_recommendation).generate(
          placement.stringify_keys, purpose: "schedule-placement", expires_in: 10.minutes
        )
        { token:, room: placement[:room_number].presence || placement[:room_name].presence || "Без аудитории", score: placement[:score].to_f }
      end
    end
  end
end
