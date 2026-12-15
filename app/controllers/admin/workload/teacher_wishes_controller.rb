# frozen_string_literal: true

module Admin
  module Workload
    class TeacherWishesController < Admin::BaseController
      def create
        @wish_draft = params.permit(:wish_teacher_id, :semester_id, :load_requirement_id, :text, :mode,
                                    :faculty_id, :kafedra_id, :q, :page, :period, :room_q, :teacher_q,
                                    :subject_q, :slot_day, :slot_group, :slot_time,
                                    groups: [], activities: [], retry_groups: [], selected_room_ids: []).to_h
        result = Operations::Admin::CreateTeacherScheduleWish.new.call(
          access_token: token_store.access_token, account: current_account,
          params: { teacher_id: @wish_draft["wish_teacher_id"],
                    semester_id: @wish_draft["semester_id"],
                    load_requirement_id: @wish_draft["load_requirement_id"], text: @wish_draft["text"] }
        )
        return expired_session if result.failure == :session_expired

        if result.success?
          session.delete(:admin_workload_wish_draft)
          return redirect_to(admin_workload_path(workload_context.merge(wish_requirement: nil)),
                             notice: "Пожелание сохранено и отправлено на проверку.", status: :see_other)
        end

        session[:admin_workload_wish_draft] = @wish_draft
        message = case result.failure
                  when :forbidden then "У вас нет доступа к этой записи нагрузки."
                  when :invalid_request then "Проверьте преподавателя и текст пожелания."
                  when :assignment_invalid then "Преподаватель больше не назначен на эту запись. Обновите нагрузку и попробуйте снова."
                  when :context_changed then "Нагрузка изменилась во время сохранения. Обновите страницу и проверьте пожелание."
                  else "Не удалось сохранить пожелание. Текст остался в форме."
                  end
        redirect_to(admin_workload_path(workload_context.merge(wish_requirement: @wish_draft["load_requirement_id"])),
                    alert: message, status: :see_other)
      end

      private

      def workload_context
        {
          mode: params[:mode], faculty_id: positive_integer(params[:faculty_id]),
          semester_id: positive_integer(params[:semester_id]), kafedra_id: positive_integer(params[:kafedra_id]),
          teacher_id: positive_integer(params[:teacher_id]),
          groups: Array(params[:groups]).filter_map { |id| positive_integer(id) }.first(50),
          q: params[:q].to_s.first(120).presence, page: positive_integer(params[:page]),
          room_q: params[:room_q].to_s.first(120).presence,
          period: %w[semester lecture_week credit_week exam_session].include?(params[:period].to_s) ? params[:period].to_s : nil,
          activities: Array(params[:activities]).filter_map { |id| positive_integer(id) }.first(30),
          retry_groups: Array(params[:retry_groups]).filter_map { |id| positive_integer(id) }.first(50),
          selected_room_ids: Array(params[:selected_room_ids]).filter_map { |id| positive_integer(id) }.first(100),
          slot_day: positive_integer(params[:slot_day]), slot_group: positive_integer(params[:slot_group]),
          slot_time: positive_integer(params[:slot_time]),
          teacher_q: params[:teacher_q].to_s.first(120).presence,
          subject_q: params[:subject_q].to_s.first(120).presence
        }.compact
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def expired_session
        token_store.clear
        session[:return_to] = request.fullpath
        redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end
    end
  end
end
