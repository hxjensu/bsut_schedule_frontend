# frozen_string_literal: true

module Admin
  module Schedules
    class TeacherWishesController < Admin::BaseController
      def update
        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].review_teacher_wish(
          access_token: token_store.access_token, id: params[:wish_id],
          decision: params[:decision].to_s, revision: nonnegative_integer(params[:revision])
        )
        return expired_session if result.failure == :session_expired

        if result.success?
          message = if params[:decision] == "approved"
            "Пожелание одобрено и может учитываться при составлении."
          elsif params[:withdraw_approval] == "1"
            "Одобрение пожелания отозвано. Попросите преподавателя отправить уточнённый вариант."
          else
            "Пожелание отклонено."
          end
          return redirect_to(admin_schedule_path(context_params), notice: message, status: :see_other)
        end

        message = case result.failure
                  when :forbidden then "Одобрять и отклонять пожелания может только администратор высшего уровня."
                  when :contradiction then "Это пожелание противоречит другому активному пожеланию преподавателя. Обновите список и разрешите противоречие перед одобрением."
                  when :recompiled then "Нагрузка, ограничения или правила разбора изменились. Пожелание разобрано заново; проверьте обновлённые данные перед повторным одобрением."
                  when :context_changed then "Нагрузка или ограничения изменились во время проверки. Обновите список и повторите одобрение."
                  when :conflict then "Пожелание уже изменилось. Обновите список и проверьте его снова."
                  when :invalid_request then "Это пожелание нельзя одобрить: проверьте сообщение парсера и разрешите неоднозначность."
                  when :not_found then "Пожелание не найдено."
                  else "Не удалось сохранить решение по пожеланию."
                  end
        redirect_to admin_schedule_path(context_params), alert: message, status: :see_other
      end

      private

      def context_params
        { semester_id: positive_integer(params[:semester_id]), faculty_id: positive_integer(params[:faculty_id]),
          groups: Array(params[:groups]).filter_map { |id| positive_integer(id) }.first(4),
          teacher_id: positive_integer(params[:teacher_id]),
          teacher_wishes: 1 }.compact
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
