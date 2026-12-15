# frozen_string_literal: true

module Admin
  class ObservabilityController < BaseController
    before_action :require_super_admin

    def show
      @request_metrics, @duration_metrics = Observability::Metrics.snapshot
      @breaker_states = Resilience::Call.breaker_states
      audit_result = Operations::Admin::LoadOverview.new.call(
        access_token: token_store.access_token, page: 1, entity_type: nil
      )
      if audit_result.failure? && audit_result.failure == :session_expired
        token_store.clear
        session[:return_to] = request.fullpath
        return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end

      @audit_logs = Presenters::Admin::Overview.new(result: audit_result, page: 1, entity_type: nil)
      @admin_react_bootstrap = react_admin_bootstrap
    end

    private

    def react_admin_bootstrap
      {
        page: "observability",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        breakers: @breaker_states.map { |key, state| { key: key.to_s, open: state.to_sym == :open } },
        requests: @request_metrics.map do |(controller, action, status), count|
          { controller: controller.to_s, action: action.to_s, status: status.to_i, count: count.to_i }
        end,
        durations: @duration_metrics.map do |(controller, action, status), (count, sum)|
          count = count.to_i
          sum = sum.to_f
          { controller: controller.to_s, action: action.to_s, status: status.to_i, count:, sum:, average: count.positive? ? sum / count : 0 }
        end,
        audit: @audit_logs.events.first(12).map do |event|
          {
            id: event.id.to_s, happenedAt: @audit_logs.happened_at(event).to_s,
            action: @audit_logs.action_label(event).to_s, subject: @audit_logs.subject_label(event).to_s,
            actor: @audit_logs.actor_label(event).to_s, ip: event.ip_address.presence
          }
        end,
        state: { auditFailed: @audit_logs.failed?, auditEmpty: @audit_logs.empty? },
        urls: { overview: admin_overview_path, retry: request.fullpath, logout: session_path },
        services: admin_monitoring_links.map { |service| { label: service[:label], url: service[:url] } },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def require_super_admin
      return if current_account&.role == "super_admin"

      redirect_to admin_schedule_path, alert: t("admin.access_denied"), status: :see_other
    end
  end
end
