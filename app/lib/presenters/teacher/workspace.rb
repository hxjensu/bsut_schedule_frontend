# frozen_string_literal: true

module Presenters
  module Teacher
    class Workspace
      DAYS = (1..6).freeze
      Semester = Data.define(:id, :number, :start_year, :end_year) do
        def label = "#{number} семестр · #{start_year}/#{end_year}"
      end
      Event = Data.define(:id, :day, :start_time, :end_time, :subject, :activity, :group, :room, :week_type, :status, :manual, :subgroup) do
        def changed? = manual || %w[modified cancelled transferred].include?(status.to_s)
      end
      LoadRow = Data.define(:id, :subject, :activity, :assigned, :actual, :remaining, :context, :room)
      Department = Data.define(:id, :name, :short_name, :hourly)
      Reservation = Data.define(:id, :reserved_date, :purpose, :room_label, :time_slot_label, :created_at)
      Wish = Data.define(:id, :text, :status, :proposals, :findings, :submitted_at, :requirement_label)

      attr_reader :section, :selected_semester_id, :account

      def initialize(result:, account:)
        @result = result
        @account = account
        @section = result.section
        @selected_semester_id = result.semester_id
        @profile = Base.new(result.profile)
        @semester_result = Base.new(result.semesters)
        @department_result = Base.new(result.departments)
        @content_result = Base.new(result.content)
      end

      def profile_name
        parts = %i[last_name first_name middle_name].filter_map { |key| profile&.dig(key).presence }
        parts.join(" ").presence || account.email
      end

      def teacher_id = profile&.dig(:teacher_id)
      def profile_failed? = @profile.failed?
      def semesters_failed? = @semester_result.failed?
      def departments_failed? = @department_result.failed?
      def content_failed? = @content_result.failed?
      def content_failure_reason = @content_result.failure_reason

      def semesters
        @semesters ||= Array(@semester_result.data).map do |row|
          Semester.new(id: row[:id].to_i, number: row[:number].to_i, start_year: row[:start_year].to_i, end_year: row[:end_year].to_i)
        end.sort_by { |semester| [-semester.start_year, -semester.number] }
      end

      def selected_semester = semesters.find { |semester| semester.id == selected_semester_id }
      def semester_required? = section != :departments && section != :reservations

      def reservations
        @reservations ||= Array(@content_result.data).map do |row|
          Reservation.new(id: row[:id].to_i, reserved_date: row[:reserved_date].to_s, purpose: row[:purpose].presence,
                          room_label: row[:room_label].presence, time_slot_label: row[:time_slot_label].presence,
                          created_at: row[:created_at].to_s)
        end.sort_by { |reservation| reservation.reserved_date }.reverse
      end

      def wishes
        @wishes ||= Array(@content_result.data).map do |row|
          Wish.new(id: row[:id], text: row[:text].to_s, status: row[:status].to_s,
                   proposals: Array(row[:proposals]), findings: Array(row[:findings]),
                   submitted_at: row[:submitted_at].to_s, requirement_label: row[:requirement_label].presence)
        end
      end

      def events
        @events ||= Array(@content_result.data).map do |row|
          additional = Array(row[:additional_rooms]).filter_map { |room| room[:number].presence || room[:name].presence }
          primary = row[:room_number].presence || row[:room_name].presence
          Event.new(
            id: row[:id], day: row[:day_of_week].to_i,
            start_time: short_time(row[:time_slot_start_time]), end_time: short_time(row[:time_slot_end_time]),
            subject: row[:subject_name].presence || row[:subject_short_name].presence || "—",
            activity: row[:activity_type_name].presence || "—",
            group: row[:group_display_name].presence || group_fallback(row),
            room: ([primary] + additional).compact.join(" · ").presence || "—",
            week_type: row[:week_type_name].presence || "Обе недели", status: row[:status],
            manual: row[:is_manual_change] == true, subgroup: row[:subgroup_number].to_i
          )
        end.sort_by { |event| [event.day, event.start_time, event.subject] }
      end

      def events_for(day) = events.select { |event| event.day == day }
      def today
        return unless selected_semester_current?

        Date.current.cwday if Date.current.cwday.between?(1, 6)
      end
      def event_count = events.length

      def load_rows
        @load_rows ||= Array(@content_result.data).map do |row|
          stream = row[:stream] || {}
          group = stream[:student_group_semester] || {}
          student_group = group[:student_group] || {}
          speciality = student_group[:speciality] || {}
          assigned = decimal(row[:hours_assigned])
          actual = decimal(row[:actual_hours])
          remaining = decimal(row[:control_sum])
          LoadRow.new(
            id: row[:id], subject: stream.dig(:subject, :name).presence || "—",
            activity: row.dig(:activity_type, :name).presence || "—", assigned:, actual:, remaining:,
            context: load_context(group, student_group, speciality),
            room: Array(row[:reservations]).filter_map { |reservation| reservation.dig(:room, :name).presence }.uniq.join(" · ").presence || "—"
          )
        end
      end

      def total_assigned = load_rows.sum(&:assigned)
      def total_actual = load_rows.sum(&:actual)
      def total_remaining = load_rows.sum(&:remaining)

      def departments
        @departments ||= Array(@department_result.data).map do |row|
          kafedra = row[:kafedra] || {}
          Department.new(
            id: kafedra[:id] || row[:id], name: kafedra[:name].presence || "—",
            short_name: kafedra[:short_name].presence || "Кафедра", hourly: row[:pochasovoy] == true
          )
        end
      end

      private

      def profile = @profile.data
      def decimal(value)
        BigDecimal(value.to_s.presence || "0")
      rescue ArgumentError, TypeError
        BigDecimal("0")
      end
      def short_time(value)
        value.to_s.match(/(?:T|\s)(\d{2}:\d{2})/)&.captures&.first || value.to_s.sub(/:\d{2}\z/, "")
      end

      def group_fallback(row)
        [row[:speciality_name], ("#{row[:course]} курс" if row[:course].present?)].compact.join(" · ").presence || "—"
      end

      def load_context(group, student_group, speciality)
        name = speciality[:name].presence
        course = group[:course_number].to_i
        return "—" unless name
        return name unless course.positive?

        "#{name}-#{course}#{student_group[:funding_basis] == 'paid' ? 2 : 1}"
      end

      def selected_semester_current?
        return false unless selected_semester

        start_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
        number = Date.current.month.between?(2, 8) ? 2 : 1
        selected_semester.start_year == start_year && selected_semester.number == number
      end
    end
  end
end
