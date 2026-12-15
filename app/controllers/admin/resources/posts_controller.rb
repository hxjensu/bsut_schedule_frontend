# frozen_string_literal: true

module Admin
  module Resources
    class PostsController < ::Admin::BaseController
      before_action :require_reference_manager
      before_action :load_resource

      def index
        @page = positive_integer(params[:page]) || 1
        @per_page = 50
        @query = params[:q].to_s.strip.first(120)
        @search_active = @resource_key == "subjects" && @query.length >= 3
        @result = case @resource_key
                  when "academic_titles" then gateway.academic_titles(access_token: token_store.access_token, page: @page, per_page: @per_page)
                  when "academic_degrees" then gateway.academic_degrees(access_token: token_store.access_token, page: @page, per_page: @per_page)
                  when "activity_types" then gateway.activity_types(access_token: token_store.access_token, page: @page, per_page: @per_page)
                  when "building_types" then gateway.building_types(access_token: token_store.access_token, page: @page, per_page: @per_page)
                  when "subjects"
                    @search_active ? gateway.search_subjects(access_token: token_store.access_token, query: @query) : gateway.subjects(access_token: token_store.access_token, page: @page, per_page: @per_page)
                  when "time_slots" then gateway.time_slots_catalog(access_token: token_store.access_token, page: @page, per_page: @per_page)
                  when "week_types" then gateway.week_types_catalog(access_token: token_store.access_token, page: @page, per_page: @per_page)
                  else gateway.posts(access_token: token_store.access_token, page: @page, per_page: @per_page)
                  end
        return if handle_session_expiry
        @posts = @result.success? ? Array(@result.value!.data) : []
          @admin_react_bootstrap = react_admin_bootstrap
      end

      helper_method :resource_page_path, :resource_path

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def resource_page_path(page)
        resource_path(page:)
      end

      def create
        attributes = post_attributes
        result = create_resource(attributes)
        return redirect_with_result(result, @resource_config[:created_message], operation: :create) if result.success?

        render_failed_resource(result, attributes:, message: "Не удалось создать #{@resource_config[:singular].downcase}.")
      end

      def update
        attributes = post_attributes
        result = update_resource(attributes)
        return redirect_with_result(result, @resource_config[:updated_message], operation: :update) if result.success?

        render_failed_resource(result, attributes:, resource_id: params[:id], message: "Не удалось сохранить #{@resource_config[:singular].downcase}.")
      end

      def destroy
        result = delete_resource
        redirect_with_result(result, @resource_config[:deleted_message], operation: :delete)
      end

      private

      def require_reference_manager
        return if current_account&.manage_references?

        redirect_to admin_schedule_path, alert: "Недостаточно прав для управления справочниками.", status: :see_other
      end

      def react_admin_bootstrap
        fields = if @resource_config[:kind] == :time_slot
                   [[:call_number, "Номер пары", nil], [:start_time, "Начало", nil], [:end_time, "Окончание", nil]]
                 elsif @resource_key == "week_types"
                   [[:name, "Название", 20], [:code, "Код", 50]]
                 else
                   name_limit = { "subjects" => 50, "activity_types" => 30, "building_types" => 30, "posts" => 255, "academic_titles" => 50, "academic_degrees" => 50 }.fetch(@resource_key, 50)
                   short_limit = { "subjects" => 50, "activity_types" => 10, "building_types" => 30, "posts" => 10, "academic_titles" => 50, "academic_degrees" => 50 }.fetch(@resource_key, 50)
                   values = [[:name, "Полное название", name_limit]]
                   values << [:short_name, "Короткое название", short_limit] unless @resource_config[:requires_short_name] == false
                   values
                 end
        path = resource_path
        mount_react_reference_page(
          title: @resource_config.fetch(:title), singular: @resource_config.fetch(:singular),
          resource_key: @resource_key, form_key: @resource_config.fetch(:param, "post"),
          rows: @posts, fields: fields.map { |name, label, max_length| { name:, label:, maxLength: max_length, required: !(name == :short_name && @resource_config[:requires_short_name] == false) } },
          index_path: path, failed: @result.failure?, page: @page, page_size: @per_page,
          has_next: !@search_active && @posts.length == @per_page, query: @query
        )
      end

      def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]

      def load_resource
        @resource_key = %w[posts academic_titles academic_degrees activity_types building_types subjects time_slots week_types].include?(params[:resource_key].to_s) ? params[:resource_key].to_s : "posts"
        @resource_config = {
          "posts" => { title: "Должности", singular: "Должность", create_label: "должность", plural: "должности", created_message: "Должность создана.", updated_message: "Должность обновлена.", deleted_message: "Должность удалена." },
          "academic_titles" => { title: "Учёные звания", singular: "Учёное звание", create_label: "учёное звание", plural: "учёные звания", created_message: "Учёное звание создано.", updated_message: "Учёное звание обновлено.", deleted_message: "Учёное звание удалено." },
          "academic_degrees" => { title: "Учёные степени", singular: "Учёная степень", create_label: "учёную степень", plural: "учёные степени", created_message: "Учёная степень создана.", updated_message: "Учёная степень обновлена.", deleted_message: "Учёная степень удалена." },
          "activity_types" => { title: "Виды занятий", singular: "Вид занятия", create_label: "вид занятия", plural: "виды занятий", requires_short_name: false, created_message: "Вид занятия создан.", updated_message: "Вид занятия обновлён.", deleted_message: "Вид занятия удалён." },
          "building_types" => { title: "Типы зданий", singular: "Тип здания", create_label: "тип здания", plural: "типы зданий", created_message: "Тип здания создан.", updated_message: "Тип здания обновлён.", deleted_message: "Тип здания удалён." },
          "subjects" => { title: "Дисциплины", singular: "Дисциплина", create_label: "дисциплину", plural: "дисциплины", param: "subject", delete_confirmation: "Удалить дисциплину? Если она включена в учебные потоки, API отклонит удаление.", created_message: "Дисциплина создана.", updated_message: "Дисциплина обновлена.", deleted_message: "Дисциплина удалена." },
          "time_slots" => { title: "Временные слоты", singular: "Временной слот", create_label: "временной слот", plural: "временные слоты", param: "time_slot", kind: :time_slot, created_message: "Временной слот создан.", updated_message: "Временной слот обновлён.", deleted_message: "Временной слот удалён." },
          "week_types" => { title: "Типы недели", singular: "Тип недели", create_label: "тип недели", plural: "типы недели", param: "week_type", kind: :week_type, created_message: "Тип недели создан.", updated_message: "Тип недели обновлён.", deleted_message: "Тип недели удалён." }
        }.fetch(@resource_key)
      end

      def create_resource(attributes)
        case @resource_key
        when "academic_titles" then gateway.create_academic_title(access_token: token_store.access_token, attributes:)
        when "academic_degrees" then gateway.create_academic_degree(access_token: token_store.access_token, attributes:)
        when "activity_types" then gateway.create_activity_type(access_token: token_store.access_token, attributes:)
        when "building_types" then gateway.create_building_type(access_token: token_store.access_token, attributes:)
        when "subjects" then gateway.create_subject(access_token: token_store.access_token, attributes:)
        when "time_slots" then gateway.create_time_slot(access_token: token_store.access_token, attributes:)
        when "week_types" then gateway.create_week_type(access_token: token_store.access_token, attributes:)
        else gateway.create_post(access_token: token_store.access_token, attributes:)
        end
      end

      def update_resource(attributes)
        case @resource_key
        when "academic_titles" then gateway.update_academic_title(access_token: token_store.access_token, id: params[:id], attributes:)
        when "academic_degrees" then gateway.update_academic_degree(access_token: token_store.access_token, id: params[:id], attributes:)
        when "activity_types" then gateway.update_activity_type(access_token: token_store.access_token, id: params[:id], attributes:)
        when "building_types" then gateway.update_building_type(access_token: token_store.access_token, id: params[:id], attributes:)
        when "subjects" then gateway.update_subject(access_token: token_store.access_token, id: params[:id], attributes:)
        when "time_slots" then gateway.update_time_slot(access_token: token_store.access_token, id: params[:id], attributes:)
        when "week_types" then gateway.update_week_type(access_token: token_store.access_token, id: params[:id], attributes:)
        else gateway.update_post(access_token: token_store.access_token, id: params[:id], attributes:)
        end
      end

      def render_failed_resource(result, attributes:, resource_id: nil, message:)
        return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other) if result.failure? && result.failure == :session_expired

        @resource_draft = attributes
        @resource_draft_id = resource_id
        @resource_field_error = missing_resource_field(result, attributes)
        index
        flash.now[:alert] = message unless @resource_field_error
        render :index, status: :unprocessable_entity
      end

      def missing_resource_field(result, attributes)
        return unless result.failure == :invalid_request

        if @resource_key == "subjects"
          return "Полное название дисциплины должно содержать не более 50 символов." if attributes[:name].to_s.length > 50
          return "Короткое название дисциплины должно содержать не более 50 символов." if attributes[:short_name].to_s.length > 50
        elsif @resource_key == "activity_types"
          return "Название вида занятия должно содержать не более 30 символов." if attributes[:name].to_s.length > 30
          return "Короткое название вида занятия должно содержать не более 10 символов." if attributes[:short_name].to_s.length > 10
        elsif @resource_key == "building_types"
          return "Название типа здания должно содержать не более 30 символов." if attributes[:name].to_s.length > 30
          return "Короткое название типа здания должно содержать не более 30 символов." if attributes[:short_name].to_s.length > 30
        elsif @resource_key == "week_types"
          return "Название типа недели должно содержать не более 20 символов." if attributes[:name].to_s.length > 20
          return "Код типа недели должен содержать не более 50 символов." if attributes[:code].to_s.length > 50
        elsif @resource_key == "posts"
          return "Название должности должно содержать не более 255 символов." if attributes[:name].to_s.length > 255
          return "Короткое название должности должно содержать не более 10 символов." if attributes[:short_name].to_s.length > 10
        elsif @resource_key == "academic_titles"
          return "Название учёного звания должно содержать не более 50 символов." if attributes[:name].to_s.length > 50
          return "Короткое название учёного звания должно содержать не более 50 символов." if attributes[:short_name].to_s.length > 50
        elsif @resource_key == "academic_degrees"
          return "Название учёной степени должно содержать не более 50 символов." if attributes[:name].to_s.length > 50
          return "Короткое название учёной степени должно содержать не более 50 символов." if attributes[:short_name].to_s.length > 50
        end

        required_fields = case @resource_config[:kind]
                          when :time_slot then { start_time: "Укажите время начала.", end_time: "Укажите время окончания." }
                          when :week_type then { name: "Укажите полное название.", code: "Укажите код типа недели." }
                          else
                            fields = { name: "Укажите полное название." }
                            fields[:short_name] = "Укажите короткое название." if @resource_config.fetch(:requires_short_name, true)
                            fields
                          end
        required_fields.find { |field, _| attributes[field].blank? }&.last
      end

      def delete_resource
        case @resource_key
        when "academic_titles" then gateway.delete_academic_title(access_token: token_store.access_token, id: params[:id])
        when "academic_degrees" then gateway.delete_academic_degree(access_token: token_store.access_token, id: params[:id])
        when "activity_types" then gateway.delete_activity_type(access_token: token_store.access_token, id: params[:id])
        when "building_types" then gateway.delete_building_type(access_token: token_store.access_token, id: params[:id])
        when "subjects" then gateway.delete_subject(access_token: token_store.access_token, id: params[:id])
        when "time_slots" then gateway.delete_time_slot(access_token: token_store.access_token, id: params[:id])
        when "week_types" then gateway.delete_week_type(access_token: token_store.access_token, id: params[:id])
        else gateway.delete_post(access_token: token_store.access_token, id: params[:id])
        end
      end

      def post_attributes
        fields = case @resource_config[:kind]
                 when :time_slot then %i[call_number start_time end_time]
                 else %i[name short_name code]
                 end
        params.require(@resource_config.fetch(:param, "post")).permit(*fields).to_h.symbolize_keys
      end

      def handle_session_expiry
        return unless @result.failure? && @result.failure == :session_expired

        token_store.clear
        session[:return_to] = request.fullpath
        redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end

      def redirect_with_result(result, success_message, operation: :update)
        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end

        flash = if result.success?
                  { notice: success_message }
                elsif result.failure == :forbidden
                  { alert: "Недостаточно прав для изменения #{@resource_config[:plural]}." }
                elsif result.failure == :conflict
                  { alert: conflict_message(operation) }
                else
                  verb = operation == :delete ? "удалить" : operation == :create ? "создать" : "изменить"
                  { alert: "Не удалось #{verb} #{@resource_config[:singular].downcase}." }
                end
        redirect_to resource_return_path, **flash, status: :see_other
      end

      def conflict_message(operation)
        return "Тип здания нельзя удалить, пока к нему привязаны здания." if operation == :delete && @resource_key == "building_types"
        return "Вид занятия нельзя удалить, пока он используется в учебных планах, правилах периодов или типах аудиторий." if operation == :delete && @resource_key == "activity_types"
        return "Должность нельзя удалить, пока она назначена преподавателям." if operation == :delete && @resource_key == "posts"
        return "Учёное звание нельзя удалить, пока оно назначено преподавателям." if operation == :delete && @resource_key == "academic_titles"
        return "Учёную степень нельзя удалить, пока она назначена преподавателям." if operation == :delete && @resource_key == "academic_degrees"
        return "Дисциплину нельзя удалить, пока она включена в учебные потоки." if operation == :delete && @resource_key == "subjects"
        return "Тип недели нельзя удалить, пока к нему привязаны занятия или ограничения преподавателей." if operation == :delete && @resource_key == "week_types"
        return "Временной слот нельзя удалить, пока он используется в занятиях, бронированиях или ограничениях преподавателей." if operation == :delete && @resource_key == "time_slots"

        "Такая запись уже существует или используется."
      end

      def resource_return_path
        page = positive_integer(params[:page])
        return admin_subjects_path(page:, q: params[:q].to_s.strip.first(120).presence) if @resource_key == "subjects"

        resource_path(page:)
      end

      def resource_path(page: nil)
        { "academic_titles" => admin_academic_titles_path, "academic_degrees" => admin_academic_degrees_path,
          "activity_types" => admin_activity_types_path, "building_types" => admin_building_types_path,
          "subjects" => admin_subjects_path,
          "time_slots" => admin_time_slots_path, "week_types" => admin_week_types_path,
          "posts" => admin_posts_path }.fetch(@resource_key).then { |path| page ? "#{path}?page=#{page}" : path }
      end
    end
  end
end
