# frozen_string_literal: true

module Admin
  module Workload
    class MutationController < Admin::BaseController
      private

      def finish(result, success_key:, preserve_creation_form: false)
        failure = result.failure if result.failure?
        batch_failure = failure if failure.is_a?(Operations::Admin::CreateWorkloadRecord::BatchFailure)
        retry_params = if batch_failure
                         { new: 1, retry_groups: batch_failure.failed_ids }
        elsif preserve_creation_form && result.failure?
                         { new: 1, retry_groups: selected_group_ids }
        else
                         {}
        end
        session_failure = failure == :session_expired || batch_failure&.reasons&.include?(:session_expired)

        if session_failure
          token_store.clear
          session[:return_to] = workload_path(retry_params)
          alert = if batch_failure&.succeeded_ids&.any?
                    t("admin.workload.mutations.partial_failure")
          else
                    t("auth.session_expired")
          end
          return redirect_to(root_path(auth: 1), alert:, status: :see_other)
        end

        key = if result.success?
                success_key
        elsif batch_failure
                batch_failure.succeeded_ids.any? ? "admin.workload.mutations.partial_failure" : "admin.workload.mutations.create_failed"
        else
                reason = %i[forbidden invalid_request not_found conflict partial_failure assignment_saved_room_failed].include?(result.failure) ? result.failure : :unavailable
                "admin.workload.mutations.#{reason}"
        end
        flash = result.success? ? { notice: t(key) } : { alert: t(key) }
        destination = if result.success? && schedule_return?
                        admin_schedule_path(schedule_context)
        elsif result.success?
                        workload_path(retry_params.merge(requirement_id: nil, room_q: nil))
        else
                        workload_path(retry_params)
        end
        redirect_to destination, **flash, status: :see_other
      end

      def schedule_return?
        positive_integer(params[:slot_day]) && positive_integer(params[:slot_group]) && positive_integer(params[:slot_time])
      end

      def schedule_context
        {
          semester_id: positive_integer(params[:semester_id]), faculty_id: positive_integer(params[:faculty_id]),
          focus_group: positive_integer(params[:slot_group]), groups: selected_group_ids,
          slot_group: positive_integer(params[:slot_group]), slot_day: positive_integer(params[:slot_day]),
          slot_time: positive_integer(params[:slot_time]), selected_load: positive_integer(params[:requirement_id]), period: schedule_period
        }.compact
      end

      def workload_path(overrides = {})
        admin_workload_path({
          mode: params[:mode].presence || "department", faculty_id: positive_integer(params[:faculty_id]),
          semester_id: positive_integer(params[:semester_id]), kafedra_id: positive_integer(params[:kafedra_id]),
          teacher_id: positive_integer(params[:teacher_id]), teacher_q: params[:teacher_q].to_s.strip.first(120).presence,
          groups: selected_group_ids, subject_q: params[:subject_q].to_s.strip.first(120).presence,
          split_strategy: params[:split_strategy].to_s.upcase.in?(%w[TOGETHER SEPARATE]) ? params[:split_strategy].to_s.upcase : nil,
          room_q: params[:room_q].to_s.strip.first(120).presence,
          requirement_id: positive_integer(params[:requirement_id]), slot_day: positive_integer(params[:slot_day]),
          slot_group: positive_integer(params[:slot_group]), slot_time: positive_integer(params[:slot_time]), period: schedule_period
        }.merge(overrides))
      end

      def selected_group_ids
        Array(params[:group_ids].presence || params[:groups]).filter_map { |value| positive_integer(value) }.uniq.first(50)
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def schedule_period = %w[semester lecture_week credit_week exam_session].include?(params[:period].to_s) ? params[:period].to_s : "semester"
    end
  end
end
