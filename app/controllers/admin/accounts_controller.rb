# frozen_string_literal: true

module Admin
  class AccountsController < BaseController
    before_action :require_account_manager

    def index
      @page = [params[:page].to_i, 1].max
      @result = ScheduleWeb::Container["gateways.admin.accounts"].index(
        access_token: token_store.access_token, page: @page, per_page: 20,
        query: params[:q], role: params[:role], status: params[:status]
      )
      return redirect_for_session if @result.failure? && @result.failure == :session_expired

      @accounts = @result.success? ? Array(@result.value!.data) : []
      @query = params[:q].to_s.strip.first(120)
      @role = %w[super_admin faculty_admin kafedra_admin scheduler teacher student].include?(params[:role].to_s) ? params[:role].to_s : nil
      @status = %w[active disabled].include?(params[:status].to_s) ? params[:status].to_s : nil
      @faculties = faculty_options
      @departments = department_options
      @admin_react_bootstrap = react_admin_bootstrap
    end

    def search
      query = params[:q].to_s.strip.first(120)
      return render json: { items: [] } if query.length < 3

      result = case params[:kind].to_s
               when "teacher"
                 ScheduleWeb::Container["gateways.admin.teachers_workspace"].search(access_token: token_store.access_token, query:)
               when "department"
                 ScheduleWeb::Container["gateways.admin.teachers_workspace"].search_departments(access_token: token_store.access_token, query:)
               else
                 return render json: { message: "Неизвестный тип поиска." }, status: :bad_request
               end
      if result.failure? && result.failure == :session_expired
        token_store.clear
        session[:return_to] = request.fullpath
        return render json: { message: t("auth.session_expired") }, status: :unauthorized
      end
      return render json: { message: "Поиск временно недоступен." }, status: :service_unavailable if result.failure?

      items = Array(result.value!.data).map(&:deep_symbolize_keys).filter_map do |row|
        label = if params[:kind] == "teacher"
                  row[:name].presence || [row[:last_name], row[:first_name], row[:middle_name]].compact.join(" ").strip
                else
                  row[:name].presence || row[:short_name]
                end
        { id: row[:id].to_i, label: label.to_s.first(240) } if row[:id].to_i.positive? && label.present?
      end.first(12)
      render json: { items: }
    end

    def create
      attrs = account_params
      result = ScheduleWeb::Container["gateways.admin.accounts"].create(access_token: token_store.access_token, attributes: attrs)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      if result.success?
        initial = result.value!.data[:initial_password]
        return render_one_time_credential(initial, "Учётная запись создана.") if initial.present?

        redirect_to account_return_path, notice: "Учётная запись создана.", status: :see_other
      else
      render_failed_form(
        attrs,
        fio: params[:account_fio],
        message: account_failure_message(result),
        status: :unprocessable_entity
      )
      end
    end

    def update
      attrs = account_params
      result = ScheduleWeb::Container["gateways.admin.accounts"].update(access_token: token_store.access_token, id: params[:id], attributes: attrs)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      if result.success?
        initial = result.value!.data[:initial_password]
        return render_one_time_credential(initial, "Пароль сгенерирован.") if initial.present?

        redirect_to account_return_path, notice: "Учётная запись обновлена.", status: :see_other
      else
      render_failed_form(
        attrs,
        account_id: params[:id],
        login_fio: params[:account_login_fio],
        message: account_failure_message(result),
        status: :unprocessable_entity
      )
      end
    end

    private

    def require_account_manager
      return if current_account&.has_role?("super_admin")

      redirect_to admin_schedule_path, alert: t("admin.access_denied"), status: :see_other
    end

    def account_params
      raw = params.fetch(:account, {})
      raw.permit(:email, :password, :generate_password, :role, :teacher_id, :status, :permission_grants_present, :scopes_present, roles: [],
                 permission_grants: %i[permission scope_type scope_id]).to_h.symbolize_keys.tap do |attrs|
        attrs.delete(:permission_grants_present)
        attrs.delete(:scopes_present)
        if raw[:permission_grants_present].present?
          submitted_grants = raw[:permission_grants]
          submitted_grants = submitted_grants.values if submitted_grants.respond_to?(:values) && !submitted_grants.is_a?(Array)
          attrs[:permission_grants] = Array(submitted_grants).filter_map do |grant|
            grant.permit(:permission, :scope_type, :scope_id).to_h.symbolize_keys if grant.respond_to?(:permit)
          end
        end
        attrs.delete(:password) if attrs[:password].blank?
        if attrs[:teacher_id].blank?
          action_name == "update" && raw.key?(:teacher_id) ? attrs[:teacher_id] = nil : attrs.delete(:teacher_id)
        end
        attrs[:generate_password] = %w[1 true].include?(attrs[:generate_password].to_s.downcase) if attrs.key?(:generate_password)
        if raw.key?(:scopes) || raw[:scopes_present].present?
          attrs[:scopes] = Array(raw[:scopes]).filter_map do |scope|
            scope.permit(:faculty_id, :kafedra_id).to_h.symbolize_keys if scope.respond_to?(:permit)
          end.reject { |scope| scope[:faculty_id].blank? && scope[:kafedra_id].blank? }
            .uniq { |scope| [scope[:faculty_id].to_s, scope[:kafedra_id].to_s] }
        end
      end
    end

    def redirect_for_session
      token_store.clear
      session[:return_to] = request.fullpath
      redirect_to root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other
    end

    def render_one_time_credential(password, message)
      response.headers["Cache-Control"] = "no-store, max-age=0"
      response.headers["Pragma"] = "no-cache"
      @credential_message = message
      @initial_password = password
      @account_return_path = account_return_path
      @admin_react_bootstrap = {
        page: "account_credential",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        credential: { message:, password:, returnPath: @account_return_path },
        urls: { logout: session_path }
      }
      render :credential, status: :created
    end

    def react_admin_bootstrap
      accounts = @accounts.map do |account|
        row = account.to_h.deep_symbolize_keys
        {
          id: row[:id].to_s, email: row[:email].to_s, role: row[:role].to_s,
          roles: Array(row[:roles]).presence || [row[:role].to_s],
          roleLabel: (Array(row[:roles]).presence || [row[:role]]).map { |role| role_label(role) }.join(", "), status: row[:status].to_s,
          teacherId: row[:teacher_id], teacherName: row[:teacher_name].to_s,
          scopes: Array(row[:scopes]).map do |scope|
            scope = scope.to_h.deep_symbolize_keys
            { facultyId: scope[:faculty_id], facultyName: scope[:faculty_name].to_s,
              departmentId: scope[:kafedra_id], departmentName: scope[:kafedra_name].to_s }
          end,
          permissionGrants: Array(row[:permission_grants]).map do |grant|
            grant = grant.to_h.deep_symbolize_keys
            { permission: grant[:permission].to_s, scopeType: grant[:scope_type].to_s,
              scopeId: grant[:scope_id].to_i, scopeName: grant[:scope_name].to_s }
          end
        }
      end
      {
        page: "accounts",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        context: { page: @page, query: @query, role: @role, status: @status },
        accounts:,
        faculties: @faculties.map { |label, id| { id: id.to_i, label: label.to_s } },
        departments: @departments,
        draft: (@account_draft || {}).deep_stringify_keys,
        draftId: @account_draft_id.to_s.presence,
        draftName: @account_fio_draft.to_s,
        draftLoginName: @account_login_fio_draft.to_s,
        search: {
          selectedTeacherLabel: params[:account_teacher_label].to_s.first(240),
          selectedDepartmentLabel: params[:account_department_label].to_s.first(240)
        },
        state: {
          failed: @result.failure?, facultiesFailed: @faculty_options_failed,
          departmentsFailed: @departments_failed,
          canEditRole: current_account.has_role?("super_admin"), canSetFacultyScope: current_account.has_role?("super_admin"),
          canManageScopes: current_account.has_role?("super_admin"), canManagePermissions: current_account.has_role?("super_admin"),
          createOpen: params[:new_account].to_s == "1" || @account_draft.present?
        },
        urls: { index: admin_accounts_path, search: admin_accounts_search_path, itemTemplate: "/admin/accounts/__id__", logout: session_path },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def account_return_path
      page = [params[:page].to_i, 1].max
      query = params[:q].to_s.strip.first(120).presence
      role = params[:role].to_s.presence if %w[super_admin faculty_admin kafedra_admin scheduler teacher student].include?(params[:role].to_s)
      status = params[:status].to_s.presence if %w[active disabled].include?(params[:status].to_s)
      admin_accounts_path(page: (page if page > 1), q: query, role:, status:)
    end

    def faculty_options
      result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].faculties(
        access_token: token_store.access_token
      )
      @faculty_options_failed = result.failure?
      return [] unless result.success?

      Array(result.value!.data).map(&:deep_symbolize_keys).filter_map do |faculty|
        label = faculty[:name].presence || faculty[:short_name].presence
        [label, faculty[:id]] if label.present? && faculty[:id].to_i.positive?
      end
    end

    def department_options
      @departments_failed = false
      gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
      rows = []
      page = 1
      loop do
        result = gateway.kafedras(access_token: token_store.access_token, page:, per_page: 100)
        if result.failure?
          @departments_failed = true
          break
        end

        entries = Array(result.value!.data).map(&:deep_symbolize_keys)
        rows.concat(entries.filter_map do |row|
          label = row[:name].presence || row[:short_name].presence
          { id: row[:id].to_i, label: label.to_s } if row[:id].to_i.positive? && label.present?
        end)
        break if entries.length < 100
        page += 1
      end
      rows
    end

    def render_failed_form(attributes, account_id: nil, fio: nil, login_fio: nil, message:, status:)
      @account_draft = attributes.except(:password, :generate_password)
      @account_draft_id = account_id
      @account_fio_draft = fio.to_s.first(240).presence
      @account_login_fio_draft = login_fio.to_s.first(240).presence
      flash.now[:alert] = message
      index
      render :index, status:
    end

    def account_failure_message(result)
      case result.failure
      when :forbidden then "Недостаточно прав для изменения этой учётной записи."
      when :email_taken then "Аккаунт с таким email уже существует."
      when :invalid_request then "Проверьте email, пароль, выбранные роли и области доступа. Для роли преподавателя выберите преподавателя."
      when :not_found then "Учётная запись не найдена. Обновите список."
      else "Не удалось сохранить учётную запись. Проверьте данные и повторите попытку."
      end
    end
  end
end
