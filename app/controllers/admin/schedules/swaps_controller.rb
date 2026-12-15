# frozen_string_literal: true

module Admin
  module Schedules
    class SwapsController < Admin::BaseController
      def create
        attributes = swap_params
        result = gateway.swap_event(access_token: token_store.access_token, event_id: params[:event_id], attributes:)
        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end
        flash_key = result.success? ? :notice : :alert
        message = result.success? ? "Занятия обменены местами." : "Не удалось обменять занятия. Проверьте даты, права и конфликты."
        flash = { flash_key => message }
        flash[:schedule_swap_draft] = attributes unless result.success?
        redirect_to admin_schedule_path(schedule_context), flash:, status: :see_other
      end

      private

      def swap_params
        params.require(:swap).permit(:source_date, :target_event_id, :target_date, :reason).to_h.symbolize_keys
      end

      def schedule_context
        groups = Array(params[:groups]).filter_map { |value| positive_integer(value) }.uniq
        { semester_id: positive_integer(params[:semester_id]), faculty_id: positive_integer(params[:faculty_id]), groups:, focus_group: positive_integer(params[:focus_group]) || groups.first, event: positive_integer(params[:event_id]), period: schedule_period }.compact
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
