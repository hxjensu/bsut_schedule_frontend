# frozen_string_literal: true

module Admin
  module Teachers
    class ShowController < Admin::BaseController
      def show
        result = Operations::Admin::LoadTeachersWorkspace.new.call(
          access_token: token_store.access_token,
          query: params[:q], department_query: params[:department_q], teacher_id: positive_integer(params[:teacher_id]),
          semester_id: requested_admin_semester_id, week_type_id: positive_integer(params[:week_type_id])
        )
        if result.failed_with?(:session_expired)
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end

        remember_admin_semester_id(result.semester_id)

        @teachers_workspace = Presenters::Admin::TeachersWorkspace.new(
          result:, account: current_account, tab: params[:teacher_tab]
        )
          @admin_react_bootstrap = react_admin_bootstrap
      end

      private

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def react_admin_bootstrap
        days = Presenters::Admin::TeachersWorkspace::DAYS
        profile_draft = (flash[:teacher_profile_draft] || {}).to_h.symbolize_keys
        create_draft = (flash[:teacher_create_draft] || {}).to_h.symbolize_keys
        {
          page: "teachers",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          context: {
            query: @teachers_workspace.query, departmentQuery: @teachers_workspace.department_query,
            teacherId: @teachers_workspace.teacher_id, semesterId: @teachers_workspace.semester_id,
            weekTypeId: @teachers_workspace.week_type_id, tab: @teachers_workspace.tab.to_s
          },
          teacher: @teachers_workspace.selected_teacher,
          teacherForm: @teachers_workspace.teacher_form,
          teachers: @teachers_workspace.teachers.first(30),
          departments: @teachers_workspace.departments,
          departmentMatches: @teachers_workspace.department_matches,
          semesters: @teachers_workspace.semesters,
          weekTypes: @teachers_workspace.week_types,
          profileOptions: {
            posts: @teachers_workspace.posts, degrees: @teachers_workspace.academic_degrees,
            titles: @teachers_workspace.academic_titles
          },
          profileDraft: profile_draft,
          createDraft: create_draft,
          createDepartmentIds: Array(create_draft[:kafedra_ids]).map(&:to_i),
          timeSlots: @teachers_workspace.time_slots,
          days: days.map { |number, label| { id: number, label: } },
          constraints: @teachers_workspace.time_slots.map do |slot|
            {
              id: slot[:id], number: slot[:number], label: slot[:label],
              cells: days.map do |day_number, day_label|
                cell = @teachers_workspace.constraint_cell(slot[:id], day_number)
                { day: day_number, dayLabel: day_label, state: cell.state.to_s, inherited: cell.inherited,
                  scheduled: @teachers_workspace.scheduled_in_cell?(slot[:id], day_number) }
              end
            }
          end,
          events: @teachers_workspace.events,
          workloadRows: @teachers_workspace.workload_rows.map { |row| row.to_h.transform_keys(&:to_s) },
          permissions: {
            editable: @teachers_workspace.editable?, identityEditable: @teachers_workspace.identity_editable?,
            departmentsEditable: @teachers_workspace.departments_editable?, wishReviewable: @teachers_workspace.wish_reviewable?
          },
          state: {
            searchReady: @teachers_workspace.search_ready?, searchFailed: @teachers_workspace.search_failed?,
            catalogFailed: @teachers_workspace.catalog_failed?, constraintContextFailed: @teachers_workspace.constraint_context_failed?,
            constraintsFailed: @teachers_workspace.constraints_failed?, scheduleContextFailed: @teachers_workspace.schedule_context_failed?,
            scheduleFailed: @teachers_workspace.schedule_failed?, workloadFailed: @teachers_workspace.workload_failed?,
            profileFailed: @teachers_workspace.profile_failed?, departmentsFailed: @teachers_workspace.departments_failed?,
            departmentSearchFailed: @teachers_workspace.department_search_failed?, isCreating: params[:new_teacher].to_s == "1" && @teachers_workspace.editable?
          },
          urls: {
            teachers: admin_teachers_path, create: admin_teachers_path, profileTemplate: "/admin/teachers/__teacher_id__",
            departmentsTemplate: "/admin/teachers/__teacher_id__/departments",
            departmentTemplate: "/admin/teachers/__teacher_id__/departments/__membership_id__",
            constraintTemplate: "/admin/teachers/__teacher_id__/constraints/toggle",
            workload: admin_workload_path, schedule: admin_schedule_path,
            notice: admin_notice_path, logout: session_path
          },
          feedback: { notice: flash[:notice], alert: flash[:alert] }
        }
      end
    end
  end
end
