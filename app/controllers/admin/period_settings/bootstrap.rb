# frozen_string_literal: true

module Admin
  module PeriodSettings
    module Bootstrap
      extend ActiveSupport::Concern

      private

      def react_admin_bootstrap
        {
          page: "period_settings",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          calendarTabs: admin_calendar_tabs(active: :periods),
          faculties: @faculties.filter_map do |row|
            label = row[:name].presence || row[:short_name].presence
            { id: row[:id].to_i, label: } if label.present?
          end,
          semesters: @semesters.filter_map do |row|
            label = [row[:number].presence && "#{row[:number]} семестр", row[:start_year].presence && "#{row[:start_year]}/#{row[:end_year]}"].compact.join(" · ")
            { id: row[:id].to_i, label: } if label.present?
          end,
          groups: @groups.map { |row| client_group(row) },
          periods: @periods.map do |row|
            { id: row[:id], kind: row[:period_kind].to_s, startDate: row[:start_date].to_s, endDate: row[:end_date].to_s }
          end,
          context: {
            facultyId: @faculty_id,
            semesterId: @semester_id,
            groupId: @group_id,
            bulkGroupIds: @group_ids,
            ready: @faculty_id.present? && @semester_id.present? && @group_id.to_i.positive?
          },
          state: {
            facultiesFailed: @faculties_result.failure?,
            semestersFailed: @semesters_result.failure?,
            groupsFailed: @groups_result&.failure? || false,
            periodsFailed: @periods_unavailable || false
          },
          draft: (@period_drafts || {}).transform_keys(&:to_s).transform_values { |row| row.to_h.transform_keys(&:to_s) },
          formError: @period_form_error,
          failedKind: @failed_period_kind,
          dateError: @period_date_error || false,
          urls: {
            index: admin_operations_path,
            create: admin_operation_periods_path,
            bulkCreate: admin_batch_operation_periods_path,
            periodTemplate: admin_operation_period_path("__id__"),
            schedule: admin_schedule_path,
            logout: session_path
          },
          feedback: { notice: flash[:notice], alert: flash[:alert] }
        }
      end

      def client_group(row)
        faculty = @faculties.find { |item| item[:id].to_i == row[:faculty_id].to_i }
        {
          id: row[:group_semester_id].to_i,
          label: row[:display_name].presence || row[:group_name].presence || "Группа-семестр",
          facultyId: row[:faculty_id].to_i,
          facultyLabel: faculty&.dig(:name).presence || faculty&.dig(:short_name).presence || "Факультет",
          course: row[:course].to_i
        }
      end
    end
  end
end
