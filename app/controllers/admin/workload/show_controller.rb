# frozen_string_literal: true

module Admin
  module Workload
    class ShowController < Admin::BaseController
      def show
        requested_requirement_id = positive_integer(params[:requirement_id])
        edit_requirement_id = positive_integer(params[:edit_requirement])
        result = Operations::Admin::LoadWorkloadWorkspace.new.call(
          access_token: token_store.access_token, mode: params[:mode],
          faculty_id: positive_integer(params[:faculty_id]), semester_id: requested_admin_semester_id,
          kafedra_id: positive_integer(params[:kafedra_id]), group_ids: positive_integers(params[:groups]),
          subject_query: params[:subject_q], room_query: params[:room_q],
          requirement_id: requested_requirement_id || edit_requirement_id,
          teacher_id: positive_integer(params[:teacher_id]), teacher_query: params[:teacher_q]
        )
        remember_admin_semester_id(result.semester_id)
        if result.failed_with?(:session_expired)
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end

        @workload = Presenters::Admin::WorkloadWorkspace.new(
          result:, account: current_account, activity_ids: positive_integers(params[:activities]),
          query: params[:q], page: positive_integer(params[:page]) || 1,
          retry_group_ids: positive_integers(params[:retry_groups]),
          requirement_id: requested_requirement_id,
          edit_requirement_id:,
          slot_day: positive_integer(params[:slot_day]), slot_group: positive_integer(params[:slot_group]),
          slot_time: positive_integer(params[:slot_time]), period: schedule_period,
          selected_room_ids: positive_integers(params[:selected_room_ids]),
          editor_draft: editor_draft_from_params,
          wish_requirement_id: positive_integer(params[:wish_requirement]),
          wish_draft: wish_draft_from_session
        )
          @admin_react_bootstrap = react_admin_bootstrap
      end

      private

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def positive_integers(values) = Array(values).filter_map { |value| positive_integer(value) }.uniq.first(50)

      def react_admin_bootstrap
        serialize_row = ->(row) { row&.to_h&.transform_keys(&:to_s) }
        {
          page: "workload",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          mode: @workload.mode.to_s,
          context: {
            semesterId: @workload.semester_id, facultyId: @workload.faculty_id, departmentId: @workload.kafedra_id,
            teacherId: @workload.teacher_id, teacherQuery: @workload.teacher_query, groupIds: @workload.group_ids,
            activityIds: @workload.activity_ids, query: @workload.query, page: @workload.current_page,
            period: @workload.period, slotDay: @workload.slot_day, slotGroup: @workload.slot_group,
            slotTime: @workload.slot_time, selectedRoomIds: @workload.selected_room_ids,
            roomQuery: @workload.room_query, subjectQuery: @workload.subject_query
          },
          catalogs: {
            semesters: @workload.semesters,
            faculties: @workload.faculties,
            departments: @workload.departments,
            groups: @workload.groups,
            activityTypes: @workload.activity_types,
            subjects: @workload.subject_matches,
            teachers: @workload.teacher_matches,
            rooms: @workload.room_matches,
            memberships: @workload.teacher_options
          },
          rows: @workload.workload_rows.map { |row| serialize_row.call(row) },
          selectedRow: serialize_row.call(@workload.selected_requirement),
          editableRow: @workload.can_create_load? ? serialize_row.call(@workload.editable_requirement) : nil,
          matchingRows: @workload.editable_matching_groups.map { |row| serialize_row.call(row) },
          wishRow: @workload.can_write_wishes? ? serialize_row.call(@workload.wish_requirement) : nil,
          wishDraft: @workload.wish_draft,
          editorDraft: @workload.editor_draft,
          retryGroupIds: @workload.retry_group_ids,
          totals: { records: @workload.total_count, pages: @workload.total_pages },
          permissions: {
            canCreate: @workload.can_create_load?, canAssign: @workload.can_assign?(nil),
            canWriteWishes: @workload.can_write_wishes?
          },
          state: {
            contextReady: @workload.context_ready?, catalogFailed: @workload.catalog_failed?,
            contextFailed: @workload.context_failed?, loadFailed: @workload.load_failed?,
            subjectsFailed: @workload.subjects_failed?, roomsFailed: @workload.rooms_failed?,
            teacherSearchReady: @workload.teacher_search_ready?, teacherSearchFailed: @workload.teacher_search_failed?,
            isCreating: params[:new].to_s == "1" && @workload.mode == :department && @workload.can_create_load?
          },
          urls: {
            workload: admin_workload_path, records: admin_workload_records_path,
            recordTemplate: "/admin/workload/records/__requirement_id__",
            assignments: admin_workload_assignments_path,
            wishes: admin_workload_teacher_wishes_path,
            noticeBatch: admin_notice_export_batch_path,
            logout: session_path
          },
          feedback: { notice: flash[:notice], alert: flash[:alert] }
        }
      end

      def editor_draft_from_params
        draft = params[:editor_draft]
        return {} unless draft.respond_to?(:permit)

        draft.permit(:subject_id, :activity_type_id, :split_strategy, :hours_assigned, :hours_per_event, :group_ids_present, group_ids: []).to_h.symbolize_keys
      end
      def wish_draft_from_session
        draft = session[:admin_workload_wish_draft]
        return {} unless draft.is_a?(Hash)

        if positive_integer(params[:wish_requirement]).to_s == draft["load_requirement_id"].to_s
          { teacher_id: draft["wish_teacher_id"], text: draft["text"] }.symbolize_keys
        else
          {}
        end
      end
      def schedule_period = %w[semester lecture_week credit_week exam_session].include?(params[:period].to_s) ? params[:period].to_s : "semester"
    end
  end
end
