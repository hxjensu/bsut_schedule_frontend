# frozen_string_literal: true

module Admin
  class WeekCalendarController < BaseController
    MONTHS = %w[Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь].freeze
    def index
      @month = Date.iso8601("#{params[:month]}-01") if params[:month].to_s.match?(/\A\d{4}-\d{2}\z/)
      @month ||= Date.current.beginning_of_month
      first = @month.beginning_of_week
      last = @month.end_of_month.end_of_week
      @weeks = (first..last).step(7).map do |date|
        result = gateway.week_parity(access_token: token_store.access_token, date: date.iso8601)
        [date, result]
      end
      @admin_react_bootstrap = react_admin_bootstrap
    rescue Date::Error
      redirect_to admin_week_calendar_path, alert: "Некорректный месяц."
    end

    def update
      return redirect_to admin_week_calendar_path, alert: "Недостаточно прав для изменения недель." unless current_account&.role == "super_admin"

      result = gateway.update_week_parity(access_token: token_store.access_token, date: params[:date].to_s, parity: params[:parity].to_s, mode: params[:mode].to_s)
      message = result.success? ? { notice: "Тип недели сохранён." } : { alert: "Не удалось сохранить тип недели. Обновите страницу и повторите." }
      redirect_to admin_week_calendar_path(month: params[:month].to_s), **message, status: :see_other
    end

    private

    def gateway = ScheduleWeb::Container["gateways.admin.schedule_workspace"]

    def react_admin_bootstrap
      {
        page: "week_calendar",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        calendarTabs: admin_calendar_tabs(active: :weeks),
        month: @month.strftime("%Y-%m"),
        monthLabel: "#{MONTHS[@month.month - 1]} #{@month.year}",
        today: Date.current.iso8601,
        canEdit: current_account.role == "super_admin",
        weeks: @weeks.map do |start_date, result|
          parity = result.failure? ? nil : result.value!.data["parity"]
          {
            startDate: start_date.iso8601,
            current: start_date == Date.current.beginning_of_week,
            failed: result.failure?,
            parity:,
            days: 7.times.map do |offset|
              day = start_date + offset.days
              { date: day.iso8601, day: day.day, outsideMonth: day.month != @month.month, today: day == Date.current }
            end
          }
        end,
        urls: { index: admin_week_calendar_path, logout: session_path },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end
  end
end
