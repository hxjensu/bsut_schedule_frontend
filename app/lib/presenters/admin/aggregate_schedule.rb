# frozen_string_literal: true

require "set"

module Presenters
  module Admin
    class AggregateSchedule
      DAYS = {
        1 => "Понедельник", 2 => "Вторник", 3 => "Среда",
        4 => "Четверг", 5 => "Пятница", 6 => "Суббота", 7 => "Воскресенье"
      }.freeze

      attr_reader :scope, :scope_id, :date, :view, :semester_id

      def initialize(result:)
        @result = result
        @scope = result.scope
        @scope_id = result.scope_id
        @date = result.date
        @view = result.view
        @semester_id = result.semester_id
        @schedule = Presenters::Base.new(result.schedule)
        @week_grid = Presenters::Base.new(result.week_grid)
        @week_roster = Presenters::Base.new(result.week_roster)
        @semesters = Presenters::Base.new(result.semesters)
        @time_slots = Presenters::Base.new(result.time_slots)
        @week_types = Presenters::Base.new(result.week_types)
        @analysis = Presenters::Base.new(result.analysis)
        @faculties = Presenters::Base.new(result.faculties)
        @departments = Presenters::Base.new(result.departments)
      end

      def schedule_failed? = @schedule.failed?
      def failure_reason = @schedule.failure_reason
      def faculties_failed? = @faculties.failed?
      def departments_failed? = @departments.failed?
      def week_grid_failed? = @week_grid.failed?
      def week_roster_failed? = @week_roster.failed?
      def semesters_failed? = @semesters.failed?
      def time_slots_failed? = @time_slots.failed?
      def week_types_failed? = @week_types.failed?
      def analysis_failed? = @analysis.failed?
      def analysis_error_count = recurring_analysis_findings.size

      def semester_options
        rows(@semesters.data).sort_by { |row| [-row[:start_year].to_i, row[:number].to_i] }.map do |row|
          { id: row[:id].to_i, label: "#{row[:number]} семестр · #{row[:start_year]}/#{row[:end_year]}" }
        end
      end

      def week_group_count_label
        count = week_groups.size
        form = if count % 10 == 1 && count % 100 != 11
                 "учебная группа"
        elsif (2..4).cover?(count % 10) && !(12..14).cover?(count % 100)
                 "учебные группы"
        else
                 "учебных групп"
        end
        "#{count} #{form}"
      end

      def week_groups
        return [] unless @week_grid.data.is_a?(Array)

        conflict_ids = recurring_analysis_findings.flat_map { |finding| Array(finding[:event_ids]).map(&:to_i) }.to_set
        recurring_rows = recurring_schedule_rows
        slot_ids = canonical_time_slot_ids
        rows_by_group = recurring_rows.group_by { |row| row[:group_semester_id].to_i }
        roster_by_group = roster_rows.index_by { |row| row[:group_semester_id].to_i }
        roster_by_group.each_key do |group_semester_id|
          rows_by_group[group_semester_id] ||= []
        end
        rows_by_group.map do |group_semester_id, group_rows|
          first = group_rows.first || {}
          roster_row = roster_by_group[group_semester_id]
          events = group_rows.filter_map do |row|
            day = row[:day_of_week].to_i
            slot_id = slot_ids[row[:time_slot_id].to_i]
            next unless (1..6).cover?(day) && slot_id

            additional_rooms = Array(row[:additional_rooms]).map { |room| hash(room) }
            {
              id: row[:id].to_i, conflict: conflict_ids.include?(row[:id].to_i),
              day:, time_slot_id: slot_id, week: week_code(row[:week_type_id]),
              subject: row[:subject_short_name].presence || row[:subject_name].presence || "Дисциплина не указана",
              activity: row[:activity_type_name].presence || "Занятие не указано",
              teacher: teacher_label(row[:teachers]), room: room_label(row),
              additional_rooms: additional_rooms.filter_map do |room|
                [room[:number], room[:name]].compact_blank.join(" · ").presence
              end,
              subgroup: row[:subgroup_number].to_i,
              status: row[:status].to_s
            }
          end
          {
            label: first[:group_display_name].presence || roster_group_label(roster_row) ||
              [first[:speciality_name].presence || "Группа", first[:course].presence || "—"].join("-"),
            events: events.sort_by { |event| [event[:day], event[:time_slot_id], event[:week]] }
          }
        end.sort_by { |group| group[:label].to_s }
      end

      def recurring_time_slots
        canonical_time_slot_ids
        @canonical_slots.values.sort_by { |slot| [slot[:number], slot[:start], slot[:id]] }
      end

      def faculties
        rows(@faculties.data).filter_map { |row| catalog_row(row) }
      end

      def departments
        rows(@departments.data).filter_map { |row| catalog_row(row) }
      end

      def selected_faculty
        faculties.find { |row| row[:id] == scope_id } if scope == "faculty"
      end

      def selected_department
        departments.find { |row| row[:id] == scope_id } if scope == "kafedra"
      end

      def scope_label
        selected_faculty&.dig(:label) || selected_department&.dig(:label) ||
          { "university" => "Весь университет", "faculty" => "Факультет не выбран",
            "kafedra" => "Кафедра не выбрана" }.fetch(scope, "Область не выбрана")
      end

      def generation_action
        return unless view == "week" && semester_id

        case scope
        when "university"
          { label: "Составить для университета", params: { semester_id: } }
        when "faculty"
          return unless scope_id.to_i.positive?

          { label: "Составить для факультета", params: { semester_id:, faculty_id: scope_id } }
        end
      end

      def occurrences
        return [] unless @schedule.data.is_a?(Hash)

        rows(@schedule.data[:occurrences]).filter_map do |row|
          row = row.deep_symbolize_keys
          next unless row[:date].to_s == date.iso8601

          {
            time: [format_time(row[:time_slot_start_time]), format_time(row[:time_slot_end_time])].compact.join("–"),
            group: row[:group_display_name].presence || "Группа не указана",
            subject: row[:subject_short_name].presence || row[:subject_name].presence || "Дисциплина не указана",
            activity: row[:activity_type_name].presence || "—",
            teacher: teacher_label(row[:teachers]),
            room: room_label(row),
            state: row[:state].to_s,
            change: change_label(row)
          }
        end.sort_by { |row| [row[:time].to_s, row[:group].to_s, row[:subject].to_s] }
      end

      def empty? = !schedule_failed? && occurrences.empty?
      def week_empty? = !week_grid_failed? && week_groups.empty?
      def recurring_analysis_findings
        return [] unless @analysis.data.is_a?(Hash)

        findings = rows(hash(@analysis.data)[:findings]).select do |finding|
          finding[:severity].to_s == "error" && finding[:date].blank?
        end
        # Department scope reuses the faculty-wide analyzer endpoint. Count only
        # findings that touch this department's recurring grid, while retaining
        # the other side of a cross-department clash in its detail payload.
        return findings unless scope == "kafedra"

        scoped_event_ids = recurring_schedule_rows.map { |row| row[:id].to_i }.to_set
        findings.select do |finding|
          Array(finding[:event_ids]).any? { |event_id| scoped_event_ids.include?(event_id.to_i) }
        end
      end

      def day_label = DAYS[date.cwday] || date.strftime("%A")

      private

      def rows(value) = Array(value).map { |row| row.respond_to?(:deep_symbolize_keys) ? row.deep_symbolize_keys : row }
      def hash(value) = value.respond_to?(:deep_symbolize_keys) ? value.deep_symbolize_keys : {}

      def recurring_schedule_rows
        return [] unless @week_grid.data.is_a?(Array)

        rows(@week_grid.data).select do |row|
          row[:specific_date].blank? && %w[both even odd].include?(week_code(row[:week_type_id]))
        end
      end

      def roster_rows
        return [] unless @week_roster.data.is_a?(Array)

        rows(@week_roster.data)
      end

      def roster_group_label(row)
        return unless row

        speciality = row[:speciality_name].presence || "Группа"
        course = row[:course].to_i
        course.positive? ? "#{speciality}-#{course}#{row[:funding_basis] == "paid" ? "2" : "1"}" : speciality
      end

      def catalog_row(row)
        row = row.deep_symbolize_keys
        id = row[:id].to_i
        return if id <= 0

        { id:, label: row[:short_name].presence || row[:name].presence || "Запись из каталога" }
      end

      def format_time(value) = value.to_s[/\d{2}:\d{2}/]

      def week_code(id)
        @week_codes ||= rows(@week_types.data).to_h { |row| [row[:id].to_i, row[:code].to_s] }
        @week_codes.fetch(id.to_i, "both")
      end

      def canonical_time_slot_ids
        return @canonical_slot_ids if @canonical_slot_ids

        slots = rows(@time_slots.data).map do |row|
          { id: row[:id].to_i, number: row[:call_number].to_i,
            start: format_time(row[:start_time]), end: format_time(row[:end_time]) }
        end
        grouped = slots.group_by { |row| [row[:number], row[:start], row[:end]] }
        @canonical_slot_ids = {}
        @canonical_slots = {}
        grouped.each_value do |duplicates|
          canonical = duplicates.min_by { |row| row[:id] }
          @canonical_slots[canonical[:id]] = canonical
          duplicates.each { |row| @canonical_slot_ids[row[:id]] = canonical[:id] }
        end
        @canonical_slot_ids
      end

      def teacher_label(teachers)
        labels = Array(teachers).map do |teacher|
          teacher = teacher.deep_symbolize_keys
          [teacher[:last_name], teacher[:first_name], teacher[:middle_name]].compact_blank.join(" ").presence || teacher[:name]
        end.compact_blank
        labels.presence&.join(", ") || "Преподаватель не указан"
      end

      def room_label(row)
        primary = row[:room_number].presence || row[:room_name]
        extras = Array(row[:additional_rooms]).map do |room|
          room = room.deep_symbolize_keys
          room[:number].presence || room[:name]
        end
        ([primary, *extras].compact_blank.presence || ["Аудитория не назначена"]).join(", ")
      end

      def change_label(row)
        case row[:state].to_s
        when "moved_in", "holiday_makeup" then "Перенесено на эту дату"
        when "cancelled" then "Отменено"
        else ""
        end
      end
    end
  end
end
