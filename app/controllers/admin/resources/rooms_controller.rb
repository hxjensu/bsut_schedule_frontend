# frozen_string_literal: true

module Admin
  module Resources
    class RoomsController < ::Admin::BaseController
      before_action :require_reference_manager

      def index
        @page = positive_integer(params[:page]) || 1
        @per_page = 50
        @rooms = gateway.rooms(access_token: token_store.access_token, page: @page, per_page: @per_page)
        @buildings = gateway.buildings(access_token: token_store.access_token)
        @room_types = gateway.room_types(access_token: token_store.access_token)
        return redirect_for_session if [@rooms, @buildings, @room_types].any? { |result| result.failure? && result.failure == :session_expired }
        @rows = @rooms.success? ? Array(@rooms.value!.data) : []
        @building_rows = @buildings.success? ? Array(@buildings.value!.data) : []
        @room_type_rows = @room_types.success? ? Array(@room_types.value!.data) : []
        rows = @rows.map do |room|
          label = [room[:number], room[:name]].compact.reject(&:blank?).join(" / ")
          room.merge(name: label.presence || "Аудитория без номера",
                     short_name: [room.dig(:building, :number).presence && "Корпус #{room.dig(:building, :number)}", room.dig(:room_type, :name)].compact.join(" · "),
                     building_id: room[:building_id] || room.dig(:building, :id),
                     room_type_id: room[:room_type_id] || room.dig(:room_type, :id))
        end
        mount_react_reference_page(
          title: "Аудитории", singular: "Аудитория", resource_key: "rooms", form_key: "room",
          rows:, fields: [
            { name: :building_id, label: "Здание", type: "choice", options: @building_rows.map { |building| { id: building[:id].to_i, label: "Корпус #{building[:number].presence || 'из каталога'}" } } },
            { name: :room_type_id, label: "Тип аудитории", type: "choice", options: @room_type_rows.map { |type| { id: type[:id].to_i, label: type[:name].to_s } } },
            { name: :number, label: "Номер аудитории", maxLength: 20, required: false },
            { name: :name, label: "Название аудитории", maxLength: 30, required: false },
            { name: :capacity, label: "Вместимость, человек", type: "number", required: false }
          ], index_path: admin_rooms_path, failed: [@rooms, @buildings, @room_types].any?(&:failure?),
          page: @page, page_size: @per_page, has_next: @rows.length == @per_page
        )
      end

      def create
        attributes = room_attributes
        result = gateway.create_room(access_token: token_store.access_token, attributes:)
        return redirect_with_result(result, "Аудитория создана.") if result.success?

        render_failed_form(result, attributes:, message: room_failure_message(result, action: :create))
      end

      def update
        attributes = room_attributes
        result = gateway.update_room(access_token: token_store.access_token, id: params[:id], attributes:)
        return redirect_with_result(result, "Аудитория обновлена.") if result.success?

        render_failed_form(result, attributes:, room_id: params[:id], message: room_failure_message(result, action: :update))
      end

      def destroy
        redirect_with_result(gateway.delete_room(access_token: token_store.access_token, id: params[:id]), "Аудитория удалена.")
      end

      private

      def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
      def require_reference_manager
        return if current_account&.manage_references?

        redirect_to admin_schedule_path, alert: "Недостаточно прав для управления справочниками.", status: :see_other
      end
      def room_attributes = params.require(:room).permit(:building_id, :room_type_id, :name, :number, :capacity).to_h.symbolize_keys
      def room_failure_message(result, action:)
        operation = action == :create ? "создать" : "сохранить"
        case result.failure
        when :invalid_request
          "Проверьте номер (до 20 символов), название (до 30 символов), здание, тип и вместимость аудитории."
        when :forbidden
          "Недостаточно прав для изменения аудиторий."
        when :conflict
          "Аудитория используется в расписании или связана с другими данными. Проверьте изменения и повторите попытку."
        else
          "Не удалось #{operation} аудиторию. Проверьте подключение и повторите попытку; введённые данные сохранены."
        end
      end
      helper_method :positive_integer
      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end
      def redirect_for_session
        token_store.clear
        session[:return_to] = request.fullpath
        redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end
      def redirect_with_result(result, success_message)
        return redirect_for_session if result.failure? && result.failure == :session_expired

        flash = if result.success?
                  { notice: success_message }
                elsif result.failure == :forbidden
                  { alert: "Недостаточно прав для изменения аудиторий." }
                elsif result.failure == :conflict
                  { alert: "Аудитория используется и не может быть изменена таким образом." }
                else
                  { alert: "Не удалось изменить аудиторию." }
                end
        redirect_to admin_rooms_path, **flash, status: :see_other
      end

      def render_failed_form(result, attributes:, room_id: nil, message:)
        return redirect_for_session if result.failure? && result.failure == :session_expired

        @room_draft = attributes
        @room_draft_id = room_id
        index
        flash.now[:alert] = message
        render :index, status: :unprocessable_entity
      end
    end
  end
end
