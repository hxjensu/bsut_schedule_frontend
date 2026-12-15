# frozen_string_literal: true

module Admin
  class WeekdayTransfersController < BaseController
    before_action :require_super_admin

    def index
      redirect_to admin_transfers_path(calendar_context_params.merge(mode: "days")), status: :see_other
    end

    def create
      attributes = transfer_attributes
      unless positive_integer(attributes[:student_group_id])
        return redirect_to admin_transfers_path(calendar_context_params.merge(mode: "days")), status: :see_other,
          flash: { alert: "Выберите группу, для которой переносится день.", weekday_transfer_draft: attributes }
      end

      redirect_with_result(gateway.create_weekday_transfer(access_token: token_store.access_token, attributes:), "Перенос дня добавлен.")
    end

    def destroy
      redirect_with_result(gateway.delete_weekday_transfer(access_token: token_store.access_token, id: params[:id]), "Перенос дня удалён.")
    end

    private

    def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
    def require_super_admin
      return if current_account&.role == "super_admin"

      redirect_to admin_schedule_path, alert: "Раздел доступен только главному администратору.", status: :see_other
    end
    def transfer_attributes = params.require(:weekday_transfer).permit(:transfer_date, :follows_weekday, :student_group_id, :reason).to_h.symbolize_keys.compact_blank
    def positive_integer(value)
      number = Integer(value, exception: false)
      number if number&.positive?
    end
    helper_method :positive_integer
    def redirect_for_session
      token_store.clear
      session[:return_to] = request.fullpath
      redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
    end
    def redirect_with_result(result, success_message)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      flash = if result.success?
                { notice: success_message }
      elsif result.failure == :conflict
                { alert: "Для этой даты уже задан перенос." }
      elsif result.failure == :forbidden
                { alert: "Недостаточно прав для изменения переносов." }
      else
                { alert: "Не удалось изменить перенос дня." }
      end
      flash[:weekday_transfer_draft] = transfer_attributes if result.failure? && params[:weekday_transfer].present?
      flash[:weekday_transfer_error_field] = "transfer_date" if result.failure? && result.failure == :conflict && params[:weekday_transfer].present?
      redirect_to admin_transfers_path(calendar_context_params.merge(mode: "days")), flash:, status: :see_other
    end
  end
end
