# frozen_string_literal: true

module Admin
  class AggregateSchedulesController < BaseController
    def show
      @aggregate_schedule = Presenters::Admin::AggregateSchedule.new(
        result: Operations::Admin::LoadAggregateSchedule.new.call(
          access_token: token_store.access_token,
          scope: params[:scope],
          scope_id: integer_param(params[:scope_id]),
          faculty_id: integer_param(params[:faculty_id]),
          date: selected_date,
          view: params[:view],
          semester_id: integer_param(params[:semester_id])
        )
      )
      if @aggregate_schedule.failure_reason == :session_expired
        token_store.clear
        session[:return_to] = request.fullpath
        return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end
      @admin_react_bootstrap = react_admin_bootstrap
    end

    private

    def integer_param(value) = Integer(value, exception: false).to_i

    def selected_date
      value = params[:date].to_s
      Date.iso8601(value).iso8601
    rescue Date::Error
      Date.current.iso8601
    end

    def react_admin_bootstrap
      scope_options = [["Факультет", "faculty"], ["Кафедра", "kafedra"]]
      scope_options.unshift(["Университет", "university"]) if current_account&.has_role?("super_admin") || current_account&.has_role?("scheduler")
      generation = @aggregate_schedule.generation_action
      findings = @aggregate_schedule.recurring_analysis_findings.map do |finding|
        {
          code: finding[:code].to_s,
          lessons: Array(finding[:lessons]).map do |lesson|
            [lesson[:group], lesson[:subject], lesson[:time].to_s[/\d{2}:\d{2}/]].compact_blank.join(" · ")
          end.uniq
        }
      end
      {
        page: "aggregate_schedule",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        context: {
          scope: @aggregate_schedule.scope, scopeId: @aggregate_schedule.scope_id,
          facultyId: params[:faculty_id].to_i.positive? ? params[:faculty_id].to_i : nil,
          date: @aggregate_schedule.date.iso8601, view: @aggregate_schedule.view,
          semesterId: @aggregate_schedule.semester_id
        },
        scopeOptions: scope_options.map { |label, value| { label:, value: } },
        scopeLabel: @aggregate_schedule.scope_label,
        faculties: @aggregate_schedule.faculties,
        departments: @aggregate_schedule.departments,
        semesters: @aggregate_schedule.semester_options,
        slots: @aggregate_schedule.recurring_time_slots,
        groups: @aggregate_schedule.week_groups,
        occurrences: @aggregate_schedule.occurrences,
        findings:, analysisErrorCount: @aggregate_schedule.analysis_error_count,
        state: {
          scheduleFailed: @aggregate_schedule.schedule_failed?, empty: @aggregate_schedule.empty?,
          facultiesFailed: @aggregate_schedule.faculties_failed?, departmentsFailed: @aggregate_schedule.departments_failed?,
          semestersFailed: @aggregate_schedule.semesters_failed?,
          weekGridFailed: @aggregate_schedule.week_grid_failed? || @aggregate_schedule.week_roster_failed? || @aggregate_schedule.time_slots_failed? || @aggregate_schedule.week_types_failed?,
          weekEmpty: @aggregate_schedule.week_empty?, analysisFailed: @aggregate_schedule.analysis_failed?
        },
        urls: {
          index: admin_aggregate_schedule_path, generation: generation && admin_schedule_path(generation[:params]),
          logout: session_path
        },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end
  end
end
