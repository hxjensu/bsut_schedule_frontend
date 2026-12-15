# frozen_string_literal: true

module Admin
  class HolidaysController < BaseController
    before_action :require_super_admin

    def index
      @month = Date.iso8601("#{params[:month]}-01") if params[:month].to_s.match?(/\A\d{4}-\d{2}\z/)
      @month ||= Date.current.beginning_of_month
      @calendar_start = @month.beginning_of_week
      @calendar_end = @month.end_of_month.end_of_week
      @page = positive_integer(params[:page]) || 1
      @holidays = gateway.holidays(access_token: token_store.access_token, page: @page, per_page: 50,
                                   from: @calendar_start.iso8601, to: @calendar_end.iso8601)
      return redirect_for_session if @holidays.failure? && @holidays.failure == :session_expired
      @admin_react_bootstrap = react_admin_bootstrap
    rescue Date::Error
      redirect_to admin_holidays_path, alert: "Некорректный месяц."
    end

    def create
      attributes = holiday_attributes
      result = gateway.create_holiday(access_token: token_store.access_token, attributes:)
      respond_with_mutation(result, "Нерабочий день добавлен.", attributes:)
    end

    def destroy
      result = gateway.delete_holiday(access_token: token_store.access_token, id: params[:id])
      respond_with_mutation(result, "Нерабочий день удалён.")
    end

    def update
      attributes = holiday_attributes
      result = gateway.update_holiday(access_token: token_store.access_token, id: params[:id], attributes:)
      respond_with_mutation(result, "Нерабочий день обновлён.", attributes:, draft_id: params[:id])
    end

    private

    def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
    def require_super_admin
      return if current_account&.role == "super_admin"

      redirect_to admin_schedule_path, alert: "Раздел доступен только главному администратору.", status: :see_other
    end
    def holiday_attributes = params.require(:holiday).permit(:holiday_date, :makeup_date, :name).to_h.symbolize_keys
    def react_admin_bootstrap
      rows = @holidays.failure? ? [] : Array(@holidays.value!.data).map { |holiday| holiday.to_h.transform_keys(&:to_s) }
      {
        page: "holidays",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        calendarTabs: admin_calendar_tabs(active: :holidays),
        month: @month.strftime("%Y-%m"),
        monthLabel: "#{Admin::WeekCalendarController::MONTHS[@month.month - 1]} #{@month.year}",
        today: Date.current.iso8601,
        holidays: rows,
        failed: @holidays.failure?,
        permissions: { canEdit: current_account.role == "super_admin" },
        draft: (@holiday_draft || {}).to_h.transform_keys(&:to_s),
        draftId: @holiday_draft_id,
        formError: @holiday_form_error,
        errorField: @holiday_error_field,
        urls: { index: admin_holidays_path, create: admin_holidays_path, itemTemplate: admin_holiday_path("__id__"), logout: session_path },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def respond_with_mutation(result, success_message, attributes: nil, draft_id: nil)
      if result.failure == :session_expired
        token_store.clear
        session[:return_to] = request.fullpath
        return render(json: { message: t("auth.session_expired") }, status: :unauthorized) if request.format.json?

        return redirect_for_session
      end

      unless request.format.json?
        return redirect_with_result(result, success_message) if result.success? || attributes.nil?

        return render_failed_form(attributes, message: holiday_failure_message(result), status: :unprocessable_entity,
                                  field: (:holiday_date if result.failure == :conflict), draft_id:)
      end

      if result.success?
        flash[:notice] = success_message
        render json: { message: success_message }
      else
        status = { conflict: :conflict, forbidden: :forbidden, invalid_request: :unprocessable_entity }.fetch(result.failure, :service_unavailable)
        render json: {
          message: holiday_failure_message(result),
          field: ("holiday_date" if result.failure == :conflict)
        }.compact, status:
      end
    end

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
                { alert: "Изменение конфликтует с существующим расписанием или другой датой календаря." }
      elsif result.failure == :forbidden
                { alert: "Недостаточно прав для изменения календаря." }
      else
                { alert: "Не удалось изменить календарь." }
      end
      redirect_to admin_holidays_path(month: valid_month), **flash, status: :see_other
    end

    def render_failed_form(attributes, message:, status:, field: nil, draft_id: nil)
      return redirect_for_session if @holidays&.failure? && @holidays.failure == :session_expired

      @holiday_draft = attributes
      @holiday_draft_id = draft_id
      @holiday_form_error = message
      @holiday_error_field = field
      index
      return if performed?
      render :index, status:
    end

    def holiday_failure_message(result)
      case result.failure
      when :conflict then "Дата уже добавлена или отработка конфликтует с расписанием, бронированием либо другим нерабочим днём."
      when :forbidden then "Недостаточно прав для изменения календаря."
      when :invalid_request then "Проверьте название и даты: дата отработки должна отличаться от нерабочего дня."
      else "Не удалось добавить нерабочий день. Проверьте данные и повторите попытку."
      end
    end

    def valid_month
      params[:month].to_s.match?(/\A\d{4}-\d{2}\z/) ? params[:month] : Date.current.strftime("%Y-%m")
    end
  end
end
