# frozen_string_literal: true

module Admin
  module Schedules
    class TransfersController < Admin::BaseController
      def create
        attributes = transfer_params
        result = gateway.create_transfer(access_token: token_store.access_token, event_id: params[:event_id], attributes:)
        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end
        message = result.success? ? "Изменение занятия сохранено." : "Не удалось изменить отдельное вхождение занятия. Проверьте даты и конфликт ячейки."
        flash = result.success? ? { notice: message } : { alert: message, schedule_transfer_draft: attributes }
        redirect_to admin_schedule_path(schedule_context), flash:, status: :see_other
      end

      private

      def gateway = ScheduleWeb::Container["gateways.admin.schedule_workspace"]

      def transfer_params
        params.require(:event_transfer).permit(:original_date, :transfer_type, :new_date, :new_time_slot_id, :new_room_id, :reason).to_h.symbolize_keys.compact_blank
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
