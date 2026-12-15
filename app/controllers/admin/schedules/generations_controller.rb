# frozen_string_literal: true

module Admin
  module Schedules
    class GenerationsController < Admin::BaseController
      def create
        semester_id = positive_integer(params[:semester_id])
        scope_type = params[:scope_type].to_s
        faculty_id = positive_integer(params[:faculty_id])
        unless semester_id && %w[faculty university].include?(scope_type) && (scope_type == "university" || faculty_id)
          return redirect_to(admin_schedule_path(schedule_context_params), alert: "Выберите семестр и факультет для составления расписания.", status: :see_other)
        end

        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].create_generation(
          access_token: token_store.access_token, scope_type:, semester_id:,
          faculty_id: scope_type == "faculty" ? faculty_id : nil
        )
        return expired_session if result.failure == :session_expired
        return redirect_to(admin_schedule_path(schedule_context_params), alert: generation_error(result.failure), status: :see_other) if result.failure?

        run_id = result.value!.data.dig("data", "id")
        return redirect_to(admin_schedule_path(schedule_context_params), alert: "Сервис не вернул номер запуска.", status: :see_other) if run_id.blank?

        redirect_to admin_schedule_path(schedule_context_params.merge(generation_run_id: run_id)),
                    notice: "Расписание поставлено в очередь на составление.", status: :see_other
      end

      def progress
        after = nonnegative_integer(params[:after])
        return render json: { error: "invalid_cursor" }, status: :bad_request unless after

        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].generation_progress(
          access_token: token_store.access_token, id: params[:run_id], after:
        )
        return expired_session if result.failure == :session_expired
        if result.failure?
          status = result.failure == :forbidden ? :forbidden : :bad_gateway
          return render json: { error: "progress_unavailable" }, status:
        end

        render json: result.value!.data.dig("data")
      end

      def cancel
        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].cancel_generation(
          access_token: token_store.access_token, id: params[:run_id]
        )
        return expired_session if result.failure == :session_expired

        context = schedule_context_params.merge(generation_run_id: params[:run_id])
        if result.success?
          return redirect_to(admin_schedule_path(context), notice: "Составление остановлено; опубликованное расписание не изменилось.", status: :see_other)
        end

        message = case result.failure
                  when :forbidden then "У вас нет прав остановить это составление."
                  when :not_cancellable then "Составление уже завершилось; обновите черновик."
                  else "Не удалось остановить составление. Обновите страницу и проверьте его состояние."
                  end
        redirect_to admin_schedule_path(context), alert: message, status: :see_other
      end

      def publish
        revision = positive_integer(params[:revision])
        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].publish_generation(
          access_token: token_store.access_token, id: params[:run_id], revision:,
          accepted_keys: Array(params[:accepted_keys]).map(&:to_s).uniq
        )
        return expired_session if result.failure == :session_expired

        if result.success?
          data = result.value!.data.dig("data") || {}
          created = data["created_count"].to_i
          updated = data["updated_count"].to_i
          notice = "Добавлено занятий: #{created}; изменено существующих: #{updated}." if created.positive? || updated.positive?
          notice ||= "Изменения опубликованы."
          return redirect_to(admin_schedule_path(schedule_context_params.merge(generation_run_id: params[:run_id])),
                             notice:, status: :see_other)
        end

        message = case result.failure
                  when :forbidden then "У вас нет прав публиковать расписание в этой области."
                  when :selected_conflict then "Выбранные занятия нельзя опубликовать без связанных исправлений. Включите необходимые исправления и проверьте выбранный набор ещё раз."
                  when :schedule_changed then "Исходные данные расписания, ограничения или пожелания преподавателей изменились после составления черновика. Создайте новый черновик с актуальными данными и проверьте его перед публикацией."
                  when :draft_changed then "Черновик изменился в другой вкладке. Обновите страницу и проверьте выбранные занятия снова."
                  when :not_publishable then "В черновике больше нет выбранных занятий для публикации. Проверьте выбор и попробуйте снова."
                  when :conflict then "Не удалось подтвердить, что черновик всё ещё соответствует расписанию. Обновите страницу и проверьте его снова."
                  when :invalid_request then "Этот черновик нельзя опубликовать."
                  else "Не удалось проверить или опубликовать черновик."
                  end
        redirect_to admin_schedule_path(schedule_context_params.merge(generation_run_id: params[:run_id])),
                    alert: message, status: :see_other
      end

      def update_proposal
        attributes = params.require(:proposal_edit).permit(:revision, :weekday, :slot, :room, :week_type).to_h
        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].edit_generation_proposal(
          access_token: token_store.access_token, id: params[:run_id], proposal_key: params[:proposal_key], attributes:
        )
        return expired_session if result.failure == :session_expired

        context = schedule_context_params.merge(generation_run_id: params[:run_id], edit_proposal_key: params[:proposal_key])
        if result.success?
          errors = result.value!.data.dig("data", "error_count").to_i
          notice = errors.zero? ? "Изменение сохранено; черновик проверен повторно." : "Изменение сохранено. Проверьте отмеченные конфликты перед публикацией."
          return redirect_to admin_schedule_path(context), notice:, status: :see_other
        end

        draft = attributes.slice("weekday", "slot", "room", "week_type")
        context[:proposal_draft] = draft if draft.present?
        message = result.failure == :conflict ? "Черновик изменился или устарел. Обновите страницу и проверьте данные снова." : "Не удалось сохранить изменение черновика. Проверьте выбранные значения."
        redirect_to admin_schedule_path(context), alert: message, status: :see_other
      end

      def place_unplaced_lesson
        attributes = params.require(:unplaced_edit).permit(:revision, :weekday, :slot, :room, :week_type).to_h
        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].place_unplaced_generation_lesson(
          access_token: token_store.access_token, id: params[:run_id], requirement_key: params[:requirement_key],
          ordinal: params[:ordinal], subgroup: params[:subgroup], attributes:
        )
        return expired_session if result.failure == :session_expired

        context = schedule_context_params.merge(generation_run_id: params[:run_id])
        if result.success?
          errors = result.value!.data.dig("data", "error_count").to_i
          notice = errors.zero? ? "Занятие добавлено в черновик; расписание проверено повторно." : "Занятие добавлено в черновик. Проверьте отмеченные конфликты перед публикацией."
          return redirect_to admin_schedule_path(context), notice:, status: :see_other
        end

        context[:unplaced_edit_draft] = attributes.slice("weekday", "slot", "room", "week_type") if attributes.present?
        message = result.failure == :conflict ? "Черновик изменился или устарел. Обновите страницу и проверьте данные снова." : "Не удалось добавить занятие в черновик. Проверьте выбранные значения."
        redirect_to admin_schedule_path(context), alert: message, status: :see_other
      end

      def stage_existing_event_edit
        attributes = params.require(:existing_edit).permit(:revision, :weekday, :slot, :room, :week_type, :subgroup).to_h
        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].stage_existing_generation_event(
          access_token: token_store.access_token, id: params[:run_id], event_id: params[:event_id], attributes:
        )
        return expired_session if result.failure == :session_expired

        context = schedule_context_params.merge(generation_run_id: params[:run_id], edit_existing_event_id: params[:event_id])
        if result.success?
          errors = result.value!.data.dig("data", "error_count").to_i
          notice = errors.zero? ? "Изменение существующего занятия сохранено в черновике." : "Изменение сохранено в черновике. Проверьте конфликты перед публикацией."
          return redirect_to admin_schedule_path(context), notice:, status: :see_other
        end

        supplied = attributes.slice("weekday", "slot", "room", "week_type", "subgroup")
        context[:existing_edit_draft] = supplied if supplied.present?
        message = result.failure == :conflict ? "Черновик изменился или устарел. Обновите страницу и проверьте данные снова." : "Не удалось сохранить изменение в черновике. Проверьте выбранные значения."
        redirect_to admin_schedule_path(context), alert: message, status: :see_other
      end

      def stage_dated_event_edit
        attributes = params.require(:dated_edit).permit(:revision, :source_date, :new_date, :slot, :room, :subgroup).to_h
        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].stage_dated_generation_event(
          access_token: token_store.access_token, id: params[:run_id], event_id: params[:event_id], attributes:
        )
        return expired_session if result.failure == :session_expired

        context = schedule_context_params.merge(generation_run_id: params[:run_id],
                                                edit_dated_event_id: params[:event_id],
                                                edit_dated_event_date: attributes["source_date"])
        if result.success?
          errors = result.value!.data.dig("data", "error_count").to_i
          notice = errors.zero? ? "Изменение занятия на дату сохранено в черновике." : "Изменение сохранено в черновике. Проверьте конфликты перед публикацией."
          return redirect_to admin_schedule_path(context), notice:, status: :see_other
        end

        draft = attributes.slice("new_date", "slot", "room", "subgroup")
        context[:dated_edit_draft] = draft if draft.present?
        message = result.failure == :conflict ? "Черновик изменился или устарел. Обновите страницу и проверьте данные снова." : "Не удалось сохранить изменение в черновике. Проверьте выбранные значения."
        redirect_to admin_schedule_path(context), alert: message, status: :see_other
      end

      private

      def schedule_context_params
        { semester_id: positive_integer(params[:semester_id]), faculty_id: positive_integer(params[:faculty_id]),
          groups: Array(params[:groups]).filter_map { |id| positive_integer(id) }.first(4) }.compact
      end

      def generation_error(reason)
        case reason
        when :forbidden then "У вас нет доступа к составлению расписания в этой области."
        when :invalid_request then "Текущие данные расписания пока не поддерживаются генератором. Проверьте нагрузку и параметры занятий."
        else "Не удалось запустить составление расписания. Повторите попытку."
        end
      end

      def expired_session
        token_store.clear
        session[:return_to] = request.fullpath
        redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def nonnegative_integer(value)
        number = Integer(value, exception: false)
        number if number && number >= 0
      end
    end
  end
end
