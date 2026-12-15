# frozen_string_literal: true

module Admin
  module Notice
    class ShowController < Admin::BaseController
      def show
        result = Operations::Admin::LoadNoticeWorkspace.new.call(
          access_token: token_store.access_token, query: params[:q],
          teacher_id: positive_integer(params[:teacher_id]),
          semester_id: requested_admin_semester_id, period: params[:period]
        )
        if result.failed_with?(:session_expired)
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end

        remember_admin_semester_id(result.semester_id)

        @notice = Presenters::Admin::NoticeWorkspace.new(result:)
          @admin_react_bootstrap = notice_react_bootstrap
      end

      private

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def notice_react_bootstrap
        {
          page: "notice",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          context: { query: @notice.query, teacherId: @notice.teacher_id, semesterId: @notice.semester_id, period: @notice.period },
          semesters: @notice.semesters.map { |semester| { id: semester[:id], label: semester[:label] } },
          teacherMatches: @notice.teacher_matches.map { |teacher| { id: teacher[:id], name: teacher[:name] } },
          selectedTeacher: @notice.selected_teacher,
          selectedSemester: @notice.selected_semester&.slice(:id, :label),
          periods: @notice.periods.map { |key, label| { key:, label: } },
          reportRows: @notice.report_rows.map { |row| row.to_h.transform_keys(&:to_s) },
          periodLabel: @notice.period_label,
          rangeLabel: @notice.range_label,
          state: {
            searchFailed: @notice.search_failed?, teacherNotFound: @notice.teacher_not_found?,
            teacherFailed: @notice.teacher_failed?, semestersFailed: @notice.semesters_failed?,
            reportFailed: @notice.report_failed?, reportLoaded: @notice.report_loaded?,
            configuredPeriod: @notice.configured_period?
          },
          urls: { index: admin_notice_path, export: admin_notice_export_path, operations: admin_operations_path, logout: session_path },
          feedback: { notice: flash[:notice], alert: flash[:alert] }
        }
      end
    end
  end
end
