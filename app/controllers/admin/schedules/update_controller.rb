# frozen_string_literal: true

module Admin
  module Schedules
    class UpdateController < Admin::BaseController
      def update
        attributes = params.permit(:event_id, :day_of_week, :time_slot_id, :week_type_id, :subgroup_number, :room_id, :status, :specific_date, teacher_on_kafedra_ids: [], room_ids: []).to_h
        result = Operations::Admin::UpdateScheduleEvent.new.call(
          access_token: token_store.access_token,
          params: attributes
        )

        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end

        if result.success?
          redirect_to admin_schedule_path(schedule_context), notice: t("admin.schedule.mutations.updated"), status: :see_other
        else
          message = case result.failure
                    when :conflict then t("admin.schedule.mutations.conflict")
                    when :hours_exceeded then "Недостаточно часов в нагрузке для выбранного типа недели."
                    when :room_capacity then "Вместимость выбранных аудиторий меньше числа студентов."
                    else t("admin.schedule.mutations.update_failed")
                    end
          redirect_to admin_schedule_path(schedule_context), flash: {
            alert: message,
            schedule_edit_draft: attributes.except("event_id")
          }, status: :see_other
        end
      end

      private

      def schedule_context
        groups = Array(params[:groups]).filter_map { |value| positive_integer(value) }.uniq
        {
          semester_id: positive_integer(params[:semester_id]),
          faculty_id: positive_integer(params[:faculty_id]),
          groups:, focus_group: positive_integer(params[:focus_group]) || groups.first,
          event: positive_integer(params[:event]) || positive_integer(params[:event_id]),
          period: schedule_period
        }.compact
      end

      def schedule_period
        value = params[:period].to_s
        %w[semester lecture_week credit_week exam_session].include?(value) ? value : "semester"
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end
    end
  end
end
