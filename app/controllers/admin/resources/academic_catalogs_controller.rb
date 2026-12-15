# frozen_string_literal: true

module Admin
  module Resources
    class AcademicCatalogsController < ::Admin::BaseController
      CONFIG = {
        "faculties" => { title: "Факультеты", singular: "Факультет", form_key: :faculty,
                         fields: %i[name short_name], created: "создан", saved: "сохранён", deleted: "удалён" },
        "kafedras" => { title: "Кафедры", singular: "Кафедра", form_key: :kafedra,
                         fields: %i[faculty_id name short_name], requires_faculty: true,
                         created: "создана", saved: "сохранена", deleted: "удалена" },
        "specialities" => { title: "Специальности", singular: "Специальность", form_key: :speciality,
                             fields: %i[faculty_id name duration_of_study], requires_faculty: true,
                             created: "создана", saved: "сохранена", deleted: "удалена" }
      }.freeze

      before_action :require_super_admin
      before_action :load_resource

      def index
        load_catalogs
      end

      def create
        attributes = resource_attributes
        result = gateway.public_send("create_#{resource_key.singularize}", access_token: token_store.access_token, attributes:)
        return redirect_with_result(result, "#{resource[:singular]} #{resource[:created]}.") if result.success?

        render_failed_form(result, attributes:, message: "Не удалось создать #{resource[:singular].downcase}.")
      end

      def update
        attributes = resource_attributes
        result = gateway.public_send("update_#{resource_key.singularize}", access_token: token_store.access_token, id: params[:id], attributes:)
        return redirect_with_result(result, "#{resource[:singular]} #{resource[:saved]}.") if result.success?

        render_failed_form(result, attributes:, resource_id: params[:id], message: "Не удалось сохранить #{resource[:singular].downcase}.")
      end

      def destroy
        result = gateway.public_send("delete_#{resource_key.singularize}", access_token: token_store.access_token, id: params[:id])
        redirect_with_result(result, "#{resource[:singular]} #{resource[:deleted]}.")
      end

      helper_method :resource_path, :resource_edit_path

      private

      attr_reader :resource_key, :resource

      def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]

      def require_super_admin
        return if current_account&.has_role?("super_admin")

        redirect_to admin_schedule_path, alert: "Раздел доступен только главному администратору.", status: :see_other
      end

      def load_resource
        @resource_key = params[:resource_key].to_s
        @resource = CONFIG.fetch(@resource_key) { raise ActionController::RoutingError, "Not Found" }
      end

      def load_catalogs
        @page = positive_integer(params[:page]) || 1
        @catalog_result = gateway.public_send(resource_key, access_token: token_store.access_token, page: @page, per_page: 50)
        @faculties_result = resource[:requires_faculty] ? gateway.faculties(access_token: token_store.access_token, page: 1, per_page: 100) : nil
        results = [@catalog_result, @faculties_result].compact
        return redirect_for_session if results.any? { |result| result.failure? && result.failure == :session_expired }

        @rows = @catalog_result.success? ? Array(@catalog_result.value!.data) : []
        @faculties = @faculties_result&.success? ? Array(@faculties_result.value!.data) : []
        fields = resource.fetch(:fields).map do |name|
          if name == :faculty_id
            { name:, label: "Факультет", type: "choice", options: @faculties.map { |faculty| { id: faculty[:id].to_i, label: faculty[:short_name].presence || faculty[:name].to_s } } }
          else
            label = { name: "Полное название", short_name: "Короткое название", duration_of_study: "Срок обучения (лет)" }.fetch(name, name.to_s.humanize)
            { name:, label:, type: name == :duration_of_study ? "number" : "text", maxLength: name == :short_name ? 50 : 255 }
          end
        end
        rows = @rows.map do |row|
          row.merge(faculty_id: row[:faculty_id] || row.dig(:faculty, :id))
        end
        mount_react_reference_page(
          title: resource.fetch(:title), singular: resource.fetch(:singular), resource_key:, form_key: resource.fetch(:form_key),
          rows:, fields:, index_path: resource_path, failed: results.any?(&:failure?), page: @page, page_size: @per_page,
          has_next: @rows.length == @per_page
        )
      end

      def resource_attributes
        params.require(resource.fetch(:form_key)).permit(*resource.fetch(:fields)).to_h.symbolize_keys
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def resource_path(page: nil)
        path = { "faculties" => admin_faculties_path, "kafedras" => admin_kafedras_path,
                 "specialities" => admin_specialities_path }.fetch(resource_key)
        page ? "#{path}?page=#{page}" : path
      end

      def resource_edit_path(id)
        { "faculties" => admin_faculty_path(id), "kafedras" => admin_kafedra_path(id),
          "specialities" => admin_speciality_path(id) }.fetch(resource_key)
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
                  { alert: "Недостаточно прав для изменения справочника." }
                elsif result.failure == :conflict
                  { alert: dependency_conflict_message }
                else
                  { alert: "Не удалось изменить справочник." }
                end
        redirect_to resource_path, **flash, status: :see_other
      end

      def dependency_conflict_message
        case resource_key
        when "faculties" then "Факультет нельзя удалить, пока к нему привязаны кафедры, специальности, учётные записи или история составления расписания."
        when "kafedras" then "Кафедру нельзя удалить, пока к ней привязаны преподаватели, учебные планы или учётные записи."
        when "specialities" then "Специальность нельзя удалить, пока к ней привязаны студенческие группы."
        else "Запись используется или уже существует."
        end
      end

      def render_failed_form(result, attributes:, resource_id: nil, message:)
        return redirect_for_session if result.failure? && result.failure == :session_expired

        @resource_draft = attributes
        @resource_draft_id = resource_id
        load_catalogs
        flash.now[:alert] = message
        render :index, status: :unprocessable_entity
      end
    end
  end
end
