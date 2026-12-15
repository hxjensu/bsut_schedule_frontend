# frozen_string_literal: true

module Admin
  module Notice
    class ExportsController < Admin::BaseController
      def create
        teacher_id = positive_integer(params[:teacher_id])
        semester_id = positive_integer(params[:semester_id])
        period = params[:period].to_s
        query = params[:q].to_s.strip.first(120).presence
        unless teacher_id && semester_id && %w[lecture_week exam_session].include?(period)
          return redirect_to(admin_notice_path(q: query, teacher_id:, semester_id:, period:), alert: "Выберите преподавателя, семестр и период.", status: :see_other)
        end

        gateway = ScheduleWeb::Container["gateways.admin.notice"]
        queued = gateway.print(access_token: token_store.access_token, teacher_id:, semester_id:, period:)
          return redirect_to(admin_notice_path(q: query, teacher_id:, semester_id:, period:), alert: "Не удалось поставить PDF в очередь.", status: :see_other) if queued.failure?

        redirect_to admin_notice_export_status_path(queued.value!.data[:id], q: query, teacher_id:, semester_id:, period:),
                    notice: "PDF поставлен в очередь.", status: :see_other
      end

      def create_batch
        kafedra_id = positive_integer(params[:kafedra_id])
        semester_id = positive_integer(params[:semester_id])
        faculty_id = positive_integer(params[:faculty_id])
        group_ids = positive_integers(params[:groups])
        query = params[:q].to_s.strip.first(120).presence
        period = params[:period].to_s
        context = { mode: :department, kafedra_id:, semester_id:, faculty_id:, groups: group_ids, q: query }.compact
        unless kafedra_id && semester_id && %w[lecture_week exam_session].include?(period)
          return redirect_to(admin_workload_path(context), alert: "Выберите кафедру, семестр и период.", status: :see_other)
        end

        gateway = ScheduleWeb::Container["gateways.admin.notice"]
        queued = gateway.print_batch(access_token: token_store.access_token, kafedra_id:, semester_id:, period:)
        if queued.failure?
          return redirect_to(admin_workload_path(context), alert: "Не удалось поставить пакет PDF в очередь.", status: :see_other)
        end

        redirect_to admin_notice_export_status_path(queued.value!.data[:id], context.merge(period:)),
                    notice: "Пакет PDF поставлен в очередь.", status: :see_other
      end

      def show
        job_id = params[:job_id].to_s
        result = ScheduleWeb::Container["gateways.admin.notice"].export_status(
          access_token: token_store.access_token, job_id:
        )
        return expired_session if result.failure == :session_expired
        return render_export_problem(result.failure) if result.failure?

        @export = result.value!.data
        @return_path = export_return_path
          @admin_react_bootstrap = export_react_bootstrap
      end

      private

      def export_react_bootstrap
        {
          page: "notice_export",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          export: {
            id: @export[:id], status: @export[:status].to_s,
            downloadUrl: @export[:download_url],
            teacherDownloads: Array(@export[:teacher_downloads]).map do |file|
              { filename: file[:filename], downloadUrl: file[:download_url] }
            end
          },
          urls: {
            status: admin_notice_export_status_path(@export[:id], request.query_parameters),
            return: @return_path, logout: session_path
          }
        }
      end

      def export_return_path
        if positive_integer(params[:teacher_id])
          admin_notice_path(q: params[:q].to_s.strip.first(120).presence, teacher_id: positive_integer(params[:teacher_id]), semester_id: positive_integer(params[:semester_id]), period: params[:period])
        else
          admin_workload_path(
            mode: :department, kafedra_id: positive_integer(params[:kafedra_id]),
            semester_id: positive_integer(params[:semester_id]), faculty_id: positive_integer(params[:faculty_id]),
            groups: positive_integers(params[:groups]), q: params[:q].to_s.strip.first(120).presence
          )
        end
      end

      def expired_session
        token_store.clear
        session[:return_to] = request.fullpath
        redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end

      def render_export_problem(reason)
        message = case reason
                  when :forbidden then "У вас нет доступа к этому экспорту."
                  when :not_found then "Экспорт не найден или срок его хранения истёк."
                  else "Не удалось проверить состояние экспорта."
                  end
        redirect_to(export_return_path, alert: message, status: :see_other)
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def positive_integers(values)
        Array(values).filter_map { |value| positive_integer(value) }.uniq.first(50)
      end
    end
  end
end
