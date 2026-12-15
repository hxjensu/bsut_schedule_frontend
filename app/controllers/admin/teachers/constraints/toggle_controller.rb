# frozen_string_literal: true

module Admin
  module Teachers
    module Constraints
      class ToggleController < Admin::BaseController
        def create
          result = Operations::Admin::ToggleTeacherConstraint.new.call(
            access_token: token_store.access_token, account: current_account, params: toggle_params
          )
          if result.failure? && result.failure == :session_expired
            token_store.clear
            session[:return_to] = redirect_path
            return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
          end

          redirect_to redirect_path, **flash_for(result), status: :see_other
        end

        private

        def toggle_params
          params.permit(:teacher_id, :semester_id, :time_slot_id, :week_type_id, :day_of_week, :q).to_h
        end

        def redirect_path
          admin_teachers_path(
            q: params[:q].to_s.strip.first(120).presence,
            teacher_id: positive_integer(params[:teacher_id]), semester_id: positive_integer(params[:semester_id]),
            week_type_id: positive_integer(params[:week_type_id])
          )
        end

        def flash_for(result)
          if result.success? && %i[unavailable_conflict unavailable_unchecked].include?(result.value!)
            return { alert: t("admin.teachers.constraints.#{result.value!}") }
          end
          return { notice: t("admin.teachers.constraints.#{result.value!}") } if result.success?

          key = %i[forbidden invalid_request conflict].include?(result.failure) ? result.failure : :write_unavailable
          { alert: t("admin.teachers.constraints.#{key}") }
        end

        def positive_integer(value)
          number = Integer(value, exception: false)
          number if number&.positive?
        end
      end
    end
  end
end
