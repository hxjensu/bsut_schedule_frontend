# frozen_string_literal: true

module Teacher
  class WorkspaceController < BaseController
    SECTIONS = %w[schedule load wishes departments reservations].freeze

    def show
      load_workspace
    end

    def create_reservation
      @reservation_draft = reservation_attributes
      result = workspace_gateway.create_room_reservation(access_token: token_store.access_token, attributes: @reservation_draft)
      return redirect_to(teacher_workspace_path(section: :reservations, semester_id: semester_id), notice: t("teacher.reservations.created"), status: :see_other) if result.success?

      return expired_session if result.failure == :session_expired

      @reservation_error = reservation_failure(result.failure)
      load_workspace
      render :show, status: :unprocessable_entity
    end

    def destroy_reservation
      result = workspace_gateway.delete_room_reservation(access_token: token_store.access_token, id: params[:id])
      return redirect_to(teacher_workspace_path(section: :reservations, semester_id: semester_id), notice: t("teacher.reservations.cancelled"), status: :see_other) if result.success?

      return expired_session if result.failure == :session_expired

      redirect_to teacher_workspace_path(section: :reservations, semester_id: semester_id), alert: reservation_failure(result.failure), status: :see_other
    end

    def create_wish
      @wish_draft = wish_attributes
      result = workspace_gateway.create_schedule_wish(
        access_token: token_store.access_token, semester_id: @wish_draft[:semester_id], text: @wish_draft[:text],
        load_requirement_ids: @wish_draft[:load_requirement_ids]
      )
      target = @wish_draft[:load_requirement_ids].nil? ? :wishes : :load
      return redirect_to(teacher_workspace_path(section: target, semester_id: @wish_draft[:semester_id]), notice: t("teacher.wishes.submitted"), status: :see_other) if result.success?
      return expired_session if result.failure == :session_expired

      @wish_error = wish_failure(result.failure)
      load_workspace
      render :show, status: :unprocessable_entity
    end

    private

    def section
      return :reservations if action_name.in?(%w[create_reservation destroy_reservation])
      return (@wish_draft && !@wish_draft[:load_requirement_ids].nil?) ? :load : :wishes if action_name == "create_wish"

      SECTIONS.include?(params[:section]) ? params[:section].to_sym : :schedule
    end

    def workspace_gateway = ScheduleWeb::Container["gateways.teacher.workspace"]

    def load_workspace
      result = Operations::Teacher::LoadWorkspace.new.call(access_token: token_store.access_token, section: section, semester_id: semester_id)
      return expired_session if result.failed_with?(:session_expired)

      @workspace = Presenters::Teacher::Workspace.new(result:, account: current_account)
      @wish_draft ||= { semester_id: @workspace.selected_semester_id, text: params.dig(:wish, :text).to_s }
      load_reservation_picker if section == :reservations
    end

    def load_reservation_picker
      @reservation_draft ||= reservation_draft_from_params
      @room_query = params[:room_query].to_s.strip.first(120)
      @room_search = @room_query.length >= 2 ? ScheduleWeb::Container["gateways.rooms"].index(query: @room_query, page: 1, per_page: 20) : nil
      @selected_room_id = @reservation_draft[:room_id].to_i
      @selected_date = @reservation_draft[:reserved_date].presence || Date.current.iso8601
      @occupancy = if @selected_room_id.positive? && Date.iso8601(@selected_date)
                     ScheduleWeb::Container["gateways.room_occupancy"].occupancy(room_ids: [@selected_room_id], date: @selected_date)
                   end
    rescue ArgumentError
      @selected_date = Date.current.iso8601
    end

    def reservation_draft_from_params
      params.fetch(:reservation, {}).permit(:room_id, :reserved_date, :time_slot_id, :purpose).to_h.symbolize_keys
    end

    def reservation_attributes
      attributes = reservation_draft_from_params
      attributes[:room_id] = Integer(attributes[:room_id], exception: false)
      attributes[:time_slot_id] = Integer(attributes[:time_slot_id], exception: false)
      attributes[:reserved_date] = Date.iso8601(attributes[:reserved_date].to_s).iso8601
      attributes[:purpose] = attributes[:purpose].to_s.strip.presence
      attributes
    rescue ArgumentError, TypeError
      attributes.merge(reserved_date: nil)
    end

    def reservation_failure(reason)
      key = { conflict: :conflict, invalid_request: :invalid, forbidden: :forbidden }.fetch(reason, :unavailable)
      t("teacher.reservations.errors.#{key}")
    end

    def wish_attributes
      attributes = params.fetch(:wish, {}).permit(:semester_id, :text, load_requirement_ids: []).to_h.symbolize_keys
      ids = attributes.key?(:load_requirement_ids) ? Array(attributes[:load_requirement_ids]).map { |id| Integer(id, exception: false) } : nil
      ids = [] if params[:wish_scope] == "load" && ids.nil?
      { semester_id: Integer(attributes[:semester_id], exception: false), text: attributes[:text].to_s, load_requirement_ids: ids }
    end

    def wish_failure(reason)
      return "Выберите от 1 до 50 записей нагрузки и проверьте текст пожелания." if reason == :invalid_request && @wish_draft && !@wish_draft[:load_requirement_ids].nil?
      return "Нагрузка изменилась. Обновите страницу и проверьте выбранные записи." if reason == :conflict

      key = { invalid_request: :invalid, forbidden: :forbidden, upstream_unavailable: :unavailable }.fetch(reason, :unavailable)
      t("teacher.wishes.errors.#{key}")
    end

    def expired_session
      token_store.clear
      session[:return_to] = request.fullpath
      redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
    end

    def semester_id
      value = (@wish_draft&.dig(:semester_id) || params[:semester_id]).to_i
      value.positive? ? value : nil
    end
  end
end
