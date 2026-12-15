# frozen_string_literal: true

module Presenters
  module Admin
    class NoticeWorkspace
      PERIODS = {
        "semester" => "Учебный семестр",
        "lecture_week" => "Лекционная неделя",
        "credit_week" => "Зачётная неделя",
        "exam_session" => "Экзаменационная сессия"
      }.freeze
      WEEKDAYS = %w[Пн Вт Ср Чт Пт Сб Вс].freeze
      Row = Data.define(:date, :day, :hours, :groups, :activity, :rooms)

      attr_reader :query, :teacher_id, :semester_id, :period

      def initialize(result:)
        @result = result
        @query = result.query
        @teacher_id = result.teacher_id
        @semester_id = result.semester_id
        @period = result.period
      end

      def semesters
        rows(@result.semesters).filter_map do |row|
          id = row[:id].to_i
          next unless id.positive?

          {
            id:, number: row[:number].to_i, start_year: row[:start_year].to_i,
            label: "#{row[:number]} семестр · #{row[:start_year]}/#{row[:end_year]}"
          }
        end.sort_by { |row| [row[:id] == semester_id ? 0 : 1, -row[:start_year], -row[:number]] }
      end

      def teacher_matches
        rows(@result.teacher_matches).first(20).map do |row|
          { id: row[:id].to_i, name: teacher_name(row) }
        end
      end

      def selected_teacher
        return unless @result.teacher.success?

        row = @result.teacher.value!.data
        { id: row[:id].to_i, name: teacher_name(row) } if row[:id].to_i.positive?
      end

      def periods = PERIODS
      def selected_semester = semesters.find { |semester| semester[:id] == semester_id }
      def search_failed? = @result.teacher_matches.failure?
      def semesters_failed? = @result.semesters.failure?
      def teacher_not_found? = @result.teacher.failure? && @result.teacher.failure == :not_found
      def teacher_failed? = @result.teacher.failure? && !teacher_not_found?
      def report_failed? = @result.report.failure?
      def report_loaded? = selected_teacher.present? && @result.report.success? && @result.report.value!.data.is_a?(Hash)

      def report_meta = report_loaded? ? @result.report.value!.data[:meta] : {}
      def report_rows
        return [] unless report_loaded?

        Array(@result.report.value!.data[:rows]).map do |raw|
          row = raw.deep_symbolize_keys
          Row.new(
            date: short_date(row[:date]),
            day: "#{WEEKDAYS.fetch([[row[:weekday].to_i - 1, 0].max, 6].min)} #{short_date(row[:date])}",
            hours: "#{row[:call_number].presence && "#{row[:call_number]}. "}#{short_time(row[:time_slot_start_time])}–#{short_time(row[:time_slot_end_time])}",
            groups: Array(row[:groups]).compact_blank.join(", ").presence || "—",
            activity: row[:activity_type_name].presence || "—",
            rooms: Array(row[:rooms]).compact_blank.join(", ").presence || "—"
          )
        end
      end

      def period_label = report_meta[:period_label].presence || PERIODS[period]
      def range_label
        start_date = full_date(report_meta[:start_date])
        end_date = full_date(report_meta[:end_date])
        "#{start_date} — #{end_date}" if start_date && end_date
      end
      def configured_period? = report_meta[:start_date].present? && report_meta[:end_date].present?

      def context_params(overrides = {})
        { q: query.presence, teacher_id:, semester_id:, period: }.merge(overrides).compact
      end

      private

      def rows(result) = result.success? ? Array(result.value!.data).map(&:deep_symbolize_keys) : []
      def teacher_name(row) = [row[:last_name], row[:first_name], row[:middle_name]].compact_blank.join(" ").presence || "Преподаватель из каталога"
      def short_time(value) = value.to_s[/\d{2}:\d{2}/] || "—"
      def short_date(value) = parse_date(value)&.strftime("%d.%m") || value.to_s
      def full_date(value) = parse_date(value)&.strftime("%d.%m.%Y")
      def parse_date(value)
        Date.iso8601(value.to_s)
      rescue Date::Error
        nil
      end
    end
  end
end
