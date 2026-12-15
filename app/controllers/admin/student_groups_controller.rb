# frozen_string_literal: true

module Admin
  class StudentGroupsController < BaseController
    before_action :require_super_admin

    def index
      @page = positive_integer(params[:page]) || 1
      @group_filters = group_filter_params
      @groups = gateway.student_groups(access_token: token_store.access_token, page: @page, per_page: 50,
        faculty_id: @group_filters[:faculty_id], admission_date: @group_filters[:admission_date], query: @group_filters[:q])
      @specialities = gateway.all_specialities(access_token: token_store.access_token)
      @faculties = gateway.faculties(access_token: token_store.access_token, page: 1, per_page: 100)
      @admission_years_result = gateway.admission_years(access_token: token_store.access_token)
      @admission_years = @admission_years_result.success? ? Array(@admission_years_result.value!.data).map { |row| row[:year].to_i }.select(&:positive?) : []
      return redirect_for_session if [@groups, @specialities, @faculties, @admission_years_result].any? { |result| result.failure? && result.failure == :session_expired }
      @admin_react_bootstrap = react_admin_bootstrap
    end

    def create
      attributes = group_attributes
      students_now = integer_or_default(params[:students_now], default: 1)
      semester_duration = integer_or_default(params[:semester_duration], default: 18)
      auto_provision = params[:auto_provision] == "1"
      result = gateway.create_student_group(access_token: token_store.access_token, attributes:, auto_provision:, students_now:, semester_duration:)
      return redirect_with_result(result, "Группа создана.", "Не удалось создать группу.") if result.success?

      return redirect_for_session if result.failure? && result.failure == :session_expired

      @group_draft = attributes.merge(students_now:, semester_duration:, auto_provision:)
      index
      flash.now[:alert] = group_failure_message(result, attributes)
      @admin_react_bootstrap[:feedback][:alert] = flash.now[:alert]
      render :index, status: :unprocessable_entity
    end

    def update
      attributes = group_attributes
      result = gateway.update_student_group(access_token: token_store.access_token, id: params[:id], attributes:)
      return redirect_with_result(result, "Группа обновлена.", "Не удалось обновить группу.") if result.success?
      return redirect_for_session if result.failure? && result.failure == :session_expired

      @group_draft_id = params[:id]
      @group_draft = attributes
      index
      flash.now[:alert] = group_update_failure_message(result, attributes)
      @admin_react_bootstrap[:feedback][:alert] = flash.now[:alert]
      render :index, status: :unprocessable_entity
    end

    def destroy
      result = gateway.delete_student_group(access_token: token_store.access_token, id: params[:id])
      return redirect_for_session if result.failure? && result.failure == :session_expired

      alert = case result.failure
              when :forbidden then "Недостаточно прав для удаления группы."
              when :conflict then "Группу нельзя удалить: к ней привязаны семестры, нагрузка или переносы."
              else "Не удалось удалить группу. Проверьте связанные данные."
              end
      return redirect_to admin_student_groups_path(group_filter_params), notice: "Группа удалена.", status: :see_other if result.success?

      redirect_to admin_student_groups_path(group_filter_params), alert:, status: :see_other
    end

    def update_semester
      attributes = params.require(:student_group_semester).permit(:students_now, :duration).to_h.symbolize_keys
      result = gateway.update_student_group_semester(access_token: token_store.access_token, id: params[:id], attributes:)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      if result.success?
        redirect_to admin_student_group_semesters_path(params[:group_id]), notice: "Параметры семестра группы обновлены.", status: :see_other
      else
        @group_id = positive_integer(params[:group_id])
        @semesters = gateway.student_group_semesters(access_token: token_store.access_token, group_id: @group_id)
        return redirect_for_session if @semesters.failure? && @semesters.failure == :session_expired
        @student_group = gateway.student_group(access_token: token_store.access_token, id: @group_id) if @group_id
        return redirect_for_session if @student_group&.failure? && @student_group.failure == :session_expired

        @group_draft_id = params[:id]
        @group_semester_draft = attributes
        flash.now[:alert] = semester_failure_message(result)
        @admin_react_bootstrap = group_semesters_bootstrap
          render :semesters, status: :unprocessable_entity
      end
    end

    def semesters
      @group_id = positive_integer(params[:id])
      return redirect_to admin_student_groups_path(group_filter_params), alert: "Группа не найдена.", status: :see_other unless @group_id
      @semesters = gateway.student_group_semesters(access_token: token_store.access_token, group_id: @group_id)
      return redirect_for_session if @semesters.failure? && @semesters.failure == :session_expired
      @student_group = gateway.student_group(access_token: token_store.access_token, id: @group_id)
      return redirect_for_session if @student_group.failure? && @student_group.failure == :session_expired
      @admin_react_bootstrap = group_semesters_bootstrap
    end

    private

    def react_admin_bootstrap
      groups = @groups.success? ? Array(@groups.value!.data) : []
      specialities = @specialities.success? ? Array(@specialities.value!.data) : []
      faculties = @faculties.success? ? Array(@faculties.value!.data) : []
      today = Date.current
      serialized_groups = groups.map do |group|
        raw_date = group[:year_of_admission].to_s
        admission_year = Date.iso8601(raw_date).year if valid_iso_date_input?(raw_date)
        course = admission_year ? today.year - (today.month < 9 ? 1 : 0) - admission_year + 1 : nil
        duration = group.dig(:speciality, :duration_of_study).to_i
        course = nil unless duration.positive? && course&.between?(1, duration)
        base_name = [group[:display_name], group[:group_display_name], group[:speciality_name], group.dig(:speciality, :name)].compact.reject(&:blank?).first || "Специальность не указана"
        suffix = group[:funding_basis] == "paid" ? "2" : "1"
        {
          id: group[:id].to_i, name: "#{base_name}#{course ? "-#{course}" : "-"}#{suffix}",
          specialityId: group[:speciality_id] || group.dig(:speciality, :id),
          speciality: group[:speciality_name].presence || group.dig(:speciality, :name).presence || "Специальность не указана",
          year: admission_year ? admission_year.to_s : raw_date, fundingBasis: group[:funding_basis].to_s,
          course:, duration: duration.positive? ? duration : nil, students: group[:students_now] || group[:students_count],
          semesterUrl: admin_student_group_semesters_path(group[:id])
        }
      end
      year_options = ((1900..(Date.current.year + 10)).to_a + @admission_years).uniq.sort.reverse
      filter_years = @admission_years.uniq.sort.reverse
      {
        page: "student_groups",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        context: { query: @group_filters[:q].to_s, facultyId: @group_filters[:faculty_id], admissionDate: @group_filters[:admission_date], page: @page },
        groups: serialized_groups,
        faculties: faculties.map { |faculty| { id: faculty[:id].to_i, name: faculty[:short_name].presence || faculty[:name].to_s } },
        specialities: specialities.map { |speciality| { id: speciality[:id].to_i, name: speciality[:name].to_s } },
        years: year_options.map { |year| { year:, value: format("%04d-09-01", year) } },
        filterYears: filter_years.map { |year| { year:, value: format("%04d-09-01", year) } },
        draft: (@group_draft || {}).to_h.symbolize_keys,
        draftId: positive_integer(@group_draft_id),
        state: {
          failed: [@groups, @specialities, @faculties, @admission_years_result].any?(&:failure?),
          hasNext: @groups.success? && groups.length == 50,
          canEdit: current_account.role == "super_admin",
          isCreating: params[:new_group].to_s == "1" || (@group_draft.present? && @group_draft_id.blank?)
        },
        urls: {
          index: admin_student_groups_path, itemTemplate: "/admin/student_groups/__id__",
          semesterTemplate: "/admin/student_groups/__id__/semesters", logout: session_path
        },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def group_semesters_bootstrap
      rows = @semesters.success? ? Array(@semesters.value!.data) : []
      group = @student_group&.success? ? @student_group.value!.data.to_h : {}
      base_name = [group[:display_name], group[:group_display_name], group[:speciality_name], group.dig(:speciality, :name)].compact.reject(&:blank?).first
      admission_year = Date.iso8601(group[:year_of_admission].to_s).year if valid_iso_date_input?(group[:year_of_admission].to_s)
      course = admission_year ? Date.current.year - (Date.current.month < 9 ? 1 : 0) - admission_year + 1 : nil
      duration = group.dig(:speciality, :duration_of_study).to_i
      course = nil unless duration.positive? && course&.between?(1, duration)
      group_name = base_name.present? ? "#{base_name}#{course ? "-#{course}" : "-"}#{group[:funding_basis] == "paid" ? "2" : "1"}" : "Группа № #{@group_id}"
      {
        page: "student_group_semesters",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        groupId: @group_id,
        groupName: group_name,
        rows: rows.map do |row|
          row_id = row[:id] || row[:student_group_semester_id]
          semester_number = row.dig(:semester, :number) || row[:number]
          faculty_id = row.dig(:student_group, :speciality, :faculty, :id)
          semester_id = row.dig(:semester, :id) || row[:semester_id]
          {
            id: row_id.to_i, semesterNumber: semester_number,
            students: row[:students_now], duration: row[:duration],
            calendarUrl: admin_operations_path(group_id: row_id, semester_id:, faculty_id:)
          }
        end,
        state: { failed: @semesters.failure?, canEdit: current_account.role == "super_admin" },
        draft: (@group_semester_draft || {}).to_h.symbolize_keys,
        draftId: positive_integer(@group_draft_id),
        urls: {
          index: admin_student_groups_path,
          updateTemplate: "/admin/student_group_semesters/__id__",
          logout: session_path
        },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
    def require_super_admin
      return if current_account&.role == "super_admin"

      redirect_to admin_schedule_path, alert: "Раздел доступен только главному администратору.", status: :see_other
    end
    def group_attributes = params.require(:student_group).permit(:speciality_id, :year_of_admission, :funding_basis).to_h.symbolize_keys
    def group_filter_params
      { faculty_id: positive_integer(params[:faculty_id]), admission_date: params[:admission_date].to_s.presence,
        q: params[:q].to_s.strip.first(120).presence }.compact
    end
    def positive_integer(value)
      number = Integer(value, exception: false)
      number if number&.positive?
    end
    def integer_or_default(value, default:)
      return default if value.blank?

      Integer(value, exception: false) || value
    end
    def valid_iso_date_input?(value)
      Date.iso8601(value.to_s)
      true
    rescue ArgumentError, TypeError
      false
    end
    def admission_year_options(selected = nil)
      years = ((1900..(Date.current.year + 10)).to_a + @admission_years.to_a).uniq.sort.reverse
      options = years.map { |year| [year.to_s, format("%04d-09-01", year)] }
      if selected.present? && options.none? { |_, value| value == selected.to_s }
        options.unshift(["Текущее значение: #{selected}", selected.to_s])
      end
      options
    end
    helper_method :positive_integer, :valid_iso_date_input?, :admission_year_options
    def redirect_for_session
      token_store.clear
      session[:return_to] = request.fullpath
      redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
    end
    def redirect_with_result(result, success_message, generic_failure_message)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      flash = if result.success?
                { notice: success_message }
              elsif result.failure == :forbidden
                { alert: "Недостаточно прав для создания группы." }
              elsif result.failure == :conflict
                { alert: "Запись используется или уже существует." }
              else
                { alert: generic_failure_message }
              end
      redirect_to admin_student_groups_path(group_filter_params), **flash, status: :see_other
    end

    def group_failure_message(result, attributes)
      return "Недостаточно прав для создания группы." if result.failure == :forbidden
      return "Такая учебная группа уже существует." if result.failure == :conflict
      return "Укажите корректную дату набора в формате ГГГГ-ММ-ДД." if invalid_admission_date?(attributes)

      "Не удалось создать группу. Проверьте специальность, год набора и числовые параметры."
    end

    def semester_failure_message(result)
      return "Недостаточно прав для изменения семестра группы." if result.failure == :forbidden
      return "Значения студентов и длительности конфликтуют с расписанием." if result.failure == :conflict

      "Не удалось обновить параметры семестра группы. Проверьте значения."
    end

    def group_update_failure_message(result, attributes)
      return "Недостаточно прав для изменения группы." if result.failure == :forbidden
      return "Такая учебная группа уже существует." if result.failure == :conflict
      return "Укажите корректную дату набора в формате ГГГГ-ММ-ДД." if invalid_admission_date?(attributes)

      "Не удалось обновить группу. Проверьте специальность и год набора."
    end

    def invalid_admission_date?(attributes)
      value = attributes[:year_of_admission]
      value.present? && !valid_iso_date_input?(value)
    end
  end
end
