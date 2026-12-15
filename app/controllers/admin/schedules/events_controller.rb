# frozen_string_literal: true

module Admin
  module Schedules
    class EventsController < Admin::BaseController
      def create
        attributes = event_params
        result = Operations::Admin::CreateScheduleEvent.new.call(
          access_token: token_store.access_token,
          params: attributes
        )

        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end

        flash_key = result.success? ? :notice : :alert
        message = if result.success?
                    "Занятие создано."
                  elsif result.failure == :conflict
                    "Ячейка уже занята или это занятие уже создано. Изменения не сохранены."
                  elsif result.failure == :forbidden
                    "Недостаточно прав для создания занятия в выбранной группе."
                  elsif result.failure == :hours_exceeded
                    "Недостаточно часов в нагрузке для выбранного типа недели."
                  elsif result.failure == :subgroup_strategy
                    "Для этой нагрузки выберите подгруппу 1 или 2."
                  elsif result.failure == :room_capacity
                    "Вместимость выбранных аудиторий меньше числа студентов."
                  else
                    "Занятие не создано. Проверьте нагрузку, преподавателя, аудиторию и ячейку."
                  end
        flash = { flash_key => message }
        flash[:schedule_create_draft] = attributes.except("load_requirement_id") unless result.success?
        destination_context = result.success? ? schedule_context : schedule_context(selected_load: positive_integer(attributes["load_requirement_id"]))
        redirect_to admin_schedule_path(destination_context), flash:, status: :see_other
      end

      def destroy
        result = Operations::Admin::DeleteScheduleEvent.new.call(
          access_token: token_store.access_token, event_id: params[:event_id]
        )
        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end
        if result.success?
          redirect_to admin_schedule_path(schedule_context), notice: "Занятие удалено.", status: :see_other
        else
          message = case result.failure
                    when :forbidden then "Недостаточно прав для удаления связанных групп."
                    when :conflict then "Занятие уже изменено другим администратором. Обновите расписание."
                    else "Не удалось удалить занятие."
                    end
          redirect_to admin_schedule_path(schedule_context), alert: message, status: :see_other
        end
      end

      private

      def event_params
        params.permit(:load_requirement_id, :day_of_week, :time_slot_id, :week_type_id, :subgroup_number, :room_id, :status, :specific_date,
                      teacher_on_kafedra_ids: [], room_ids: []).to_h
      end

      def schedule_context(overrides = {})
        groups = Array(params[:groups]).filter_map { |value| positive_integer(value) }.uniq
        { semester_id: positive_integer(params[:semester_id]), faculty_id: positive_integer(params[:faculty_id]),
          groups:, focus_group: positive_integer(params[:focus_group]) || groups.first,
          slot_group: positive_integer(params[:slot_group]), slot_day: positive_integer(params[:slot_day]),
          slot_time: positive_integer(params[:slot_time]), period: schedule_period }.merge(overrides).compact
      end

      def schedule_period
        value = params[:period].to_s
        %w[semester lecture_week credit_week exam_session].include?(value) ? value : "semester"
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end
    end
  end
end

