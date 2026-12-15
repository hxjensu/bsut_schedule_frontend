# frozen_string_literal: true

module Admin
  module PeriodSettings
    class PeriodsController < ::Admin::BaseController
      include Bootstrap

      ALLOWED = %w[semester lecture_week credit_week exam_session].freeze

      def create
        period_kind = params[:period_kind].to_s
        unless ALLOWED.include?(period_kind) && positive_integer(params[:group_id])
          return render_failed_period(period_kind, "Выберите группу и вид периода.")
        end
        unless valid_date_range?
          return render_failed_period(period_kind, "Проверьте даты: окончание должно быть не раньше начала.", inline: true, date_error: true)
        end
        result = gateway.update_group_period(
          access_token: token_store.access_token, group_semester_id: positive_integer(params[:group_id]),
          period_kind:, start_date: params[:start_date].to_s,
          end_date: params[:end_date].to_s
        )
        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end
        return redirect_to(admin_operations_path(context_params), notice: "Период сохранён.", status: :see_other) if result.success?

        message = result.failure == :forbidden ? "Недостаточно прав для изменения периода." : "Не удалось сохранить период. Повторите попытку."
        render_failed_period(period_kind, message, inline: true)
      end

      def bulk_create
        period_kind = params[:period_kind].to_s
        ids = Array(params[:bulk_group_ids]).map { |value| positive_integer(value) }
        unless ALLOWED.include?(period_kind) && ids.any? && ids.size <= 300 && ids.all? && ids.uniq.size == ids.size && valid_date_range?
          return redirect_to admin_operations_path(context_params), alert: "Выберите до 300 групп и проверьте вид и даты периода.", status: :see_other
        end
        semester_id = positive_integer(params[:semester_id])
        return redirect_to admin_operations_path(context_params), alert: "Выберите семестр.", status: :see_other unless semester_id
        groups = gateway.groups(access_token: token_store.access_token, faculty_id: nil, semester_id:)
        return redirect_to admin_operations_path(context_params), alert: "Не удалось проверить список групп. Изменения не сохранены.", status: :see_other if groups.failure?
        available = Array(groups.value!.data).to_h { |row| [row[:group_semester_id].to_i, row] }
        return redirect_to admin_operations_path(context_params), alert: "Некоторые группы отсутствуют в выбранном семестре. Изменения не сохранены.", status: :see_other unless ids.all? { |id| available.key?(id) }

        succeeded = []
        failed = []
        ids.each_with_index do |id, index|
          result = gateway.update_group_period(access_token: token_store.access_token, group_semester_id: id, period_kind:,
            start_date: params[:start_date].to_s, end_date: params[:end_date].to_s)
          result.success? ? succeeded << id : failed << id
          if result.failure? && result.failure == :session_expired
            failed.concat(ids.drop(index + 1))
            break
          end
        end
        message = if failed.empty?
                    { notice: "Период сохранён для групп: #{succeeded.size}." }
        else
                    names = failed.map { |id| decorate_group(available[id].deep_symbolize_keys)[:display_name].presence || "Группа #{id}" }
                    shown = names.first(10).join(", ")
                    suffix = names.size > 10 ? " и ещё #{names.size - 10}" : ""
                    { alert: "Сохранено: #{succeeded.size}. Не удалось сохранить: #{failed.size}. Группы: #{shown}#{suffix}." }
        end
        redirect_to admin_operations_path(context_params), **message, status: :see_other
      end

      def destroy
        period_id = positive_integer(params[:period_id])
        unless period_id
          return redirect_to admin_operations_path(context_params), alert: "Период не найден.", status: :see_other
        end

        result = gateway.delete_group_period(access_token: token_store.access_token, id: period_id)
        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end

        flash = if result.success?
                  { notice: "Период удалён." }
        elsif result.failure == :forbidden
                  { alert: "Недостаточно прав для удаления периода." }
        else
                  { alert: "Не удалось удалить период." }
        end
        redirect_to admin_operations_path(context_params), **flash, status: :see_other
      end

      private

      def gateway = ScheduleWeb::Container["gateways.admin.schedule_workspace"]
      def valid_date_range?
        start_date = Date.iso8601(params[:start_date].to_s)
        end_date = Date.iso8601(params[:end_date].to_s)
        start_date <= end_date
      rescue Date::Error
        false
      end

      def context_params
        { faculty_id: positive_integer(params[:faculty_id]), semester_id: positive_integer(params[:semester_id]),
          group_id: positive_integer(params[:group_id]), groups: Array(params[:groups]).filter_map { |id| positive_integer(id) } }.compact
      end

      def render_failed_period(period_kind, message, inline: false, date_error: false)
        @period_drafts = {
          period_kind => { start_date: params[:start_date].to_s, end_date: params[:end_date].to_s }
        }
        @failed_period_kind = period_kind
        @period_form_error = message if inline
        @period_date_error = date_error
        load_period_context
          @admin_react_bootstrap = react_admin_bootstrap
        flash.now[:alert] = message unless inline
        render "admin/period_settings/show/show", status: :unprocessable_entity
      end

      def load_period_context
        @faculty_id = positive_integer(params[:faculty_id])
        @group_ids = Array(params[:groups]).filter_map { |id| positive_integer(id) }.uniq.first(300)
        @faculties_result = gateway.faculties(access_token: token_store.access_token)
        @semesters_result = gateway.semesters(access_token: token_store.access_token)
        @faculties = catalog_rows(@faculties_result)
        @semesters = catalog_rows(@semesters_result)
        @semester_id = selected_semester_id(@semesters)
        @groups_result = gateway.groups(access_token: token_store.access_token, faculty_id: @faculty_id, semester_id: @semester_id) if @faculty_id && @semester_id
        @groups = @groups_result&.success? ? Array(@groups_result.value!.data).map { |row| decorate_group(row.deep_symbolize_keys) } : []
        available_group_ids = @groups.filter_map { |group| positive_integer(group[:group_semester_id]) }
        @group_ids &= available_group_ids
        requested_group_id = positive_integer(params[:group_id])
        @group_id = requested_group_id if requested_group_id && available_group_ids.include?(requested_group_id)
        @group_id ||= 0
        @periods_result = gateway.group_periods(access_token: token_store.access_token, group_semester_id: @group_id) if @group_id.positive?
        @periods_unavailable = @periods_result&.failure?
        @periods = @periods_result&.success? ? Array(@periods_result.value!.data).map(&:deep_symbolize_keys) : []
      end

      def catalog_rows(result)
        result.success? ? Array(result.value!.data).map(&:deep_symbolize_keys) : []
      end

      def decorate_group(group)
        return group if group[:display_name].present? || group[:group_name].present?

        code = group[:speciality_name].presence || "Группа"
        label = group[:course].to_i.positive? ? "#{code}-#{group[:course]}#{group[:funding_basis] == 'paid' ? '2' : '1'} · #{group[:course]} курс" : code
        group.merge(display_name: label.presence)
      end

      def selected_semester_id(semesters)
        requested = positive_integer(params[:semester_id])
        return requested if requested && semesters.any? { |semester| semester[:id].to_s == requested.to_s }

        resolve_admin_semester(semesters)
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end
    end
  end
end
