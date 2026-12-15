# frozen_string_literal: true

module Admin
  module Teachers
    class MutationController < Admin::BaseController
      private

      def finish_mutation(result, success_key:, context_query: nil, draft: nil, draft_key: :teacher_create_draft, reopen: false)
        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = teacher_context_path
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end

        flash = if result.success?
                  { notice: t(success_key) }
        else
                  reason = %i[forbidden invalid_request conflict not_found membership_in_use].include?(result.failure) ? result.failure : :unavailable
                  { alert: t("admin.teachers.mutations.#{reason}") }
        end
        if draft && result.failure?
          flash[draft_key] = draft
        end
        redirect_to teacher_context_path(query: context_query, new_teacher: (reopen && result.failure?)), **flash, status: :see_other
      end

      def teacher_context_path(query: nil, new_teacher: false)
        admin_teachers_path(
          q: query.to_s.strip.first(120).presence || params[:q].to_s.strip.first(120).presence,
          department_q: params[:department_q].to_s.strip.first(120).presence,
          teacher_id: positive_integer(params[:teacher_id]), semester_id: positive_integer(params[:semester_id]), new_teacher: (new_teacher ? 1 : nil),
          week_type_id: positive_integer(params[:week_type_id])
        )
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end
    end
  end
end
