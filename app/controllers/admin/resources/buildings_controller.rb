# frozen_string_literal: true

module Admin
  module Resources
    class BuildingsController < ::Admin::BaseController
      before_action :require_reference_manager

      def index
        @page = positive_integer(params[:page]) || 1
        @per_page = 50
        @buildings = gateway.buildings(access_token: token_store.access_token, page: @page, per_page: @per_page)
        @building_types = gateway.building_types(access_token: token_store.access_token)
        return redirect_for_session if [@buildings, @building_types].any? { |result| result.failure? && result.failure == :session_expired }
        @rows = @buildings.success? ? Array(@buildings.value!.data) : []
        @types = @building_types.success? ? Array(@building_types.value!.data) : []
        rows = @rows.map do |building|
          building.merge(name: "Корпус #{building[:number]}", short_name: building.dig(:building_type, :name).presence || "Тип здания не загружен",
                         building_type_id: building[:building_type_id] || building.dig(:building_type, :id))
        end
        mount_react_reference_page(
          title: "Здания", singular: "Здание", resource_key: "buildings", form_key: "building",
          rows:, fields: [
            { name: :building_type_id, label: "Тип здания", type: "choice", options: @types.map { |type| { id: type[:id].to_i, label: type[:name].to_s } } },
            { name: :number, label: "Номер здания", type: "number", required: false }
          ], index_path: admin_buildings_path, failed: @buildings.failure?, page: @page, page_size: @per_page,
          has_next: @rows.length == @per_page, can_edit: @building_types.success?,
          can_create: @building_types.success?, can_delete: true
        )
      end

      def create
        attributes = building_attributes
        result = gateway.create_building(access_token: token_store.access_token, attributes:)
        return redirect_with_result(result, "Здание создано.") if result.success?

        render_failed_form(result, attributes:, message: "Не удалось создать здание.")
      end

      def update
        attributes = building_attributes
        result = gateway.update_building(access_token: token_store.access_token, id: params[:id], attributes:)
        return redirect_with_result(result, "Здание обновлено.") if result.success?

        render_failed_form(result, attributes:, building_id: params[:id], message: "Не удалось сохранить здание.")
      end

      def destroy
        redirect_with_result(gateway.delete_building(access_token: token_store.access_token, id: params[:id]), "Здание удалено.")
      end

      private

      def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
      def require_reference_manager
        return if current_account&.manage_references?

        redirect_to admin_schedule_path, alert: "Недостаточно прав для управления справочниками.", status: :see_other
      end
      def building_attributes = params.require(:building).permit(:building_type_id, :number).to_h.symbolize_keys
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
                  { alert: "Недостаточно прав для изменения зданий." }
                elsif result.failure == :conflict
                  { alert: "Здание используется и не может быть изменено таким образом." }
                else
                  { alert: "Не удалось изменить здание." }
                end
        redirect_to admin_buildings_path, **flash, status: :see_other
      end

      def render_failed_form(result, attributes:, building_id: nil, message:)
        return redirect_for_session if result.failure? && result.failure == :session_expired

        @building_draft = attributes
        @building_draft_id = building_id
        index
        flash.now[:alert] = message
        render :index, status: :unprocessable_entity
      end
    end
  end
end
