# frozen_string_literal: true

module Admin
  module Resources
    class RoomTypesController < ::Admin::BaseController
      before_action :require_reference_manager

      def index
        @page = positive_integer(params[:page]) || 1
        @per_page = 50
        @room_types = gateway.room_types(access_token: token_store.access_token, page: @page, per_page: @per_page)
        @activity_types = gateway.activity_types(access_token: token_store.access_token)
        return redirect_for_session if [@room_types, @activity_types].any? { |result| result.failure? && result.failure == :session_expired }
        @rows = @room_types.success? ? Array(@room_types.value!.data) : []
        @activities = @activity_types.success? ? Array(@activity_types.value!.data) : []
        rows = @rows.map do |room_type|
          room_type.merge(short_name: room_type.dig(:activity_type, :name).presence || "Вид занятия не загружен",
                          activity_type_id: room_type[:activity_type_id] || room_type.dig(:activity_type, :id))
        end
        mount_react_reference_page(
          title: "Типы аудиторий", singular: "Тип аудитории", resource_key: "room_types", form_key: "room_type",
          rows:, fields: [
            { name: :activity_type_id, label: "Вид занятия", type: "choice", options: @activities.map { |activity| { id: activity[:id].to_i, label: activity[:name].to_s } } },
            { name: :name, label: "Название типа аудитории", maxLength: 25 }
          ], index_path: admin_room_types_path, failed: @room_types.failure?, page: @page,
          page_size: @per_page, has_next: @rows.length == @per_page, can_edit: @activity_types.success?,
          can_create: @activity_types.success?, can_delete: true
        )
      end

      def create
        attributes = room_type_attributes
        result = gateway.create_room_type(access_token: token_store.access_token, attributes:)
        return redirect_with_result(result, "Тип аудитории создан.") if result.success?

        render_failed_form(result, attributes:, message: "Не удалось создать тип аудитории.")
      end

      def update
        attributes = room_type_attributes
        result = gateway.update_room_type(access_token: token_store.access_token, id: params[:id], attributes:)
        return redirect_with_result(result, "Тип аудитории обновлён.") if result.success?

        render_failed_form(result, attributes:, room_type_id: params[:id], message: "Не удалось сохранить тип аудитории.")
      end

      def destroy
        redirect_with_result(gateway.delete_room_type(access_token: token_store.access_token, id: params[:id]), "Тип аудитории удалён.")
      end

      private

      def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
      def require_reference_manager
        return if current_account&.manage_references?

        redirect_to admin_schedule_path, alert: "Недостаточно прав для управления справочниками.", status: :see_other
      end
      def room_type_attributes = params.require(:room_type).permit(:activity_type_id, :name).to_h.symbolize_keys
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
                  { alert: "Недостаточно прав для изменения типов аудиторий." }
                elsif result.failure == :conflict
                  { alert: "Тип аудитории используется и не может быть изменён таким образом." }
                else
                  { alert: "Не удалось изменить тип аудитории." }
                end
        redirect_to admin_room_types_path, **flash, status: :see_other
      end

      def render_failed_form(result, attributes:, room_type_id: nil, message:)
        return redirect_for_session if result.failure? && result.failure == :session_expired

        @room_type_draft = attributes
        @room_type_draft_id = room_type_id
        index
        flash.now[:alert] = message
        render :index, status: :unprocessable_entity
      end
    end
  end
end
