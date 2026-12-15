# frozen_string_literal: true

module Admin
  class ExcelImportsController < BaseController
    MAX_UPLOAD_SIZE_BYTES = 20.megabytes

    before_action :require_super_admin

    def index
      load_workspace
      return redirect_for_session if session_expired?

      @admin_react_bootstrap = react_admin_bootstrap
    end

    def refresh
      load_workspace
      return redirect_for_session if session_expired?

      render json: { failed: @files_result.failure?, files: serialized_files }
    end

    def create
      file = params[:file]
      validation_error = upload_validation_error(file)
      return render_upload_error(validation_error) if validation_error

      result = gateway.upload(access_token: token_store.access_token, file:, semester_id: requested_admin_semester_id)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      if result.success?
        render json: { message: "Файл отправлен на обработку." }, status: :created
      else
        render_upload_error(upload_error_message(result.failure))
      end
    end

    def destroy
      result = gateway.destroy(access_token: token_store.access_token, id: params[:id])
      return redirect_for_session if result.failure? && result.failure == :session_expired

      if request.format.json?
        return render json: { message: result.success? ? "Файл удалён." : delete_error_message(result.failure) },
                      status: result.success? ? :ok : :unprocessable_entity
      end

      flash = result.success? ? { notice: "Файл удалён." } : { alert: delete_error_message(result.failure) }
      redirect_to admin_excel_imports_path(semester_id: requested_admin_semester_id), **flash, status: :see_other
    end

    private

    def react_admin_bootstrap
      {
        page: "excel_imports",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        context: { semesterLabel: @semester_label, page: @page },
        files: serialized_files,
        state: { failed: @files_result.failure?, polling: polling_files?, hasNext: @files_result.success? && @files_result.value!.data[:has_next] },
        urls: {
          index: admin_excel_imports_path(semester_id: requested_admin_semester_id),
          upload: admin_excel_imports_path(semester_id: requested_admin_semester_id),
          refresh: admin_refresh_excel_imports_path(page: @page, semester_id: requested_admin_semester_id, format: :json),
          deleteTemplate: "/admin/excel_imports/__id__",
          logout: session_path
        },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def serialized_files
      return [] if @files_result.failure?

      rows = Array(@files_result.value!.data[:rows])
      semesters = @semesters_result.success? ? Array(@semesters_result.value!) : []
      rows.map do |file|
        semester = semesters.find { |row| row[:id].to_i == file[:semester_id].to_i }
        semester_label = if semester
                           start_year = semester[:start_year].to_i
                           "#{start_year}/#{start_year + 1} · #{semester[:number].to_i}-й семестр"
                         end
        {
          id: file[:id].to_i, title: file[:title].to_s,
          originalFilename: file[:original_filename].to_s, status: file[:status].to_s,
          semesterId: file[:semester_id], semesterLabel: semester_label, updatedAt: file[:updated_at].to_s,
          syncQuality: file[:sync_quality].to_s.presence,
          diagnostics: file[:sync_diagnostics].is_a?(Hash) ? file[:sync_diagnostics] : {}
        }
      end
    end

    def polling_files?
      serialized_files.any? { |file| %w[uploaded processing].include?(file[:status]) }
    end

    def gateway = ScheduleWeb::Container["gateways.admin.excel_imports"]

    def require_super_admin
      return if current_account&.role == "super_admin"

      redirect_to admin_schedule_path, alert: "Раздел доступен только главному администратору.", status: :see_other
    end

    def load_workspace
      requested_page = Integer(params[:page], exception: false)
      @page = requested_page&.positive? ? requested_page : 1
      @files_result = gateway.index(access_token: token_store.access_token, page: @page)
      @semesters_result = gateway.semesters(access_token: token_store.access_token)
      @semester_label = selected_semester_label
    end

    def selected_semester_label
      return nil unless requested_admin_semester_id
      return nil if @semesters_result.failure?

      semester = Array(@semesters_result.value!).find { |row| row[:id].to_i == requested_admin_semester_id }
      return nil unless semester

      start_year = semester[:start_year].to_i
      number = semester[:number].to_i
      "#{start_year}/#{start_year + 1} · #{number}-й семестр"
    end

    def session_expired?
      [@files_result, @semesters_result].any? { |result| result.failure? && result.failure == :session_expired }
    end

    def redirect_for_session
      token_store.clear
      session[:return_to] = request.fullpath
      redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
    end

    def upload_validation_error(file)
      return "Выберите файл Excel в формате .xls или .xlsx." unless file.respond_to?(:tempfile)
      return "Поддерживаются только файлы .xls и .xlsx." unless %w[.xls .xlsx].include?(File.extname(file.original_filename.to_s).downcase)
      return "Выберите непустой файл." unless file.size.positive?
      return "Размер файла не должен превышать 20 МБ." if file.size > MAX_UPLOAD_SIZE_BYTES

      nil
    end

    def render_upload_error(message)
      render json: { message: }, status: :unprocessable_entity
    end

    def upload_error_message(reason)
      case reason
      when :forbidden then "Недостаточно прав для загрузки файла."
      when :invalid_request then "Не удалось принять файл. Проверьте его формат и содержимое."
      else "Сервис загрузки временно недоступен. Повторите попытку позже."
      end
    end

    def delete_error_message(reason)
      case reason
      when :forbidden then "Недостаточно прав для удаления файла."
      when :not_found then "Файл уже был удалён."
      else "Не удалось удалить файл. Повторите попытку позже."
      end
    end
  end
end
