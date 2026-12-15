# frozen_string_literal: true

module Admin
  module Placements
    class CreateController < Admin::BaseController
      def create
        result = Operations::Admin::PlaceRecommendation.new.call(
          access_token: token_store.access_token, signed_recommendation: params[:recommendation].to_s
        )
        if result.failure? && result.failure == :session_expired
          token_store.clear
          session[:return_to] = admin_schedule_path(context_params)
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end
        outcome = result.success? ? :created : result.failure
        known = %i[conflict forbidden invalid_request]
        outcome = :upstream_unavailable unless outcome == :created || known.include?(outcome)
        message = t("admin.schedule.placement.#{outcome}")
        flash = result.success? ? { notice: message } : { alert: message }
        redirect_to admin_schedule_path(context_params), **flash, status: :see_other
      end

      private

      def context_params
        permitted = params.permit(
          :semester_id, :faculty_id, :focus_group, :selected_load, :slot_group, :slot_day, :slot_time, :period, groups: []
        )
        permitted.to_h.compact_blank
      end
    end
  end
end
