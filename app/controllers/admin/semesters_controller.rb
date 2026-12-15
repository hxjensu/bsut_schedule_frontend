# frozen_string_literal: true

module Admin
  class SemestersController < BaseController
    def index
      @page = [Integer(params[:page], exception: false).to_i, 1].max
      @per_page = 20
      @result = gateway.semesters(access_token: token_store.access_token, page: @page, per_page: @per_page)
      return redirect_for_session if @result.failure? && @result.failure == :session_expired

      @semesters = @result.success? ? Array(@result.value!.data).sort_by { |row| [-row[:start_year].to_i, -row[:number].to_i] } : []
      @admin_react_bootstrap = react_admin_bootstrap
    end

    def create
      attributes = semester_params
      result = gateway.create_semester(access_token: token_store.access_token, attributes:)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      if result.success?
        remember_admin_semester_id(result.value!.data[:id])
        redirect_to admin_semesters_path(calendar_context_params), notice: "Семестр создан и выбран", status: :see_other
      else
        @semester_draft = attributes
        index
        flash.now[:alert] = semester_failure_message(result)
        @admin_react_bootstrap = react_admin_bootstrap
        render :index, status: :unprocessable_entity
      end
    end

    private

    def react_admin_bootstrap
      current_id = requested_admin_semester_id
      start_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
      {
        page: "semesters",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        calendarTabs: admin_calendar_tabs(active: :semesters),
        semesters: @semesters.map do |row|
          { id: row[:id].to_i, startYear: row[:start_year].to_i, endYear: row[:end_year].to_i,
            number: row[:number].to_i, current: row[:id].to_i == current_id }
        end,
        pageNumber: @page,
        perPage: @per_page,
        state: { failed: @result.failure?, hasPrevious: @page > 1, hasNext: @semesters.length == @per_page },
        draft: {
          startYear: (@semester_draft || {}).fetch(:start_year, start_year),
          endYear: (@semester_draft || {}).fetch(:end_year, start_year + 1),
          number: (@semester_draft || {}).fetch(:number, Date.current.month.between?(2, 8) ? 2 : 1)
        },
        urls: { index: admin_semesters_path(calendar_context_params), create: admin_semesters_path(calendar_context_params), logout: session_path },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def gateway = ScheduleWeb::Container["gateways.admin.schedule_workspace"]

    def semester_params
      params.require(:semester).permit(:start_year, :end_year, :number).to_h.symbolize_keys
    end

    def semester_failure_message(result)
      return "Недостаточно прав для изменения семестров." if result.failure == :forbidden
      return "Такой семестр уже существует." if result.failure == :conflict

      "Не удалось создать семестр. Проверьте учебный год и номер."
    end

    def redirect_for_session
      token_store.clear
      session[:return_to] = request.fullpath
      redirect_to root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other
    end
  end
end
