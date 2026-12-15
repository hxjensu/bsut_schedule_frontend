# frozen_string_literal: true

module Admin
  class OverviewController < BaseController
    before_action :require_super_admin

    def show
      result = Operations::Admin::LoadOverview.new.call(
        access_token: token_store.access_token, page: safe_page, entity_type: params[:entity_type]
      )
      if result.failure? && result.failure == :session_expired
        token_store.clear
        session[:return_to] = request.fullpath
        return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end

      @overview = Presenters::Admin::Overview.new(
        result:, page: safe_page, entity_type: params[:entity_type], selected_id: params[:event]
      )
      @admin_react_bootstrap = react_admin_bootstrap
    end

    private

    def require_super_admin
      return if current_account&.role == "super_admin"

      redirect_to admin_schedule_path, alert: t("admin.access_denied"), status: :see_other
    end

    def safe_page = [params[:page].to_i, 1].max

    def react_admin_bootstrap
      events = @overview.events
      selected = @overview.selected
      {
        page: "overview",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        context: { page: @overview.page, entityType: @overview.entity_type },
        entityOptions: @overview.entity_options.map { |label, value| { label:, value: } },
        events: events.map do |event|
          {
            id: event.id, action: @overview.action_label(event), subject: @overview.subject_label(event),
            actor: @overview.actor_label(event), happenedAt: @overview.happened_at(event),
            createdAt: event.created_at
          }
        end,
        selected: selected && {
          id: selected.id, subject: @overview.subject_label(selected), action: @overview.action_label(selected),
          happenedAt: @overview.happened_at(selected), actor: @overview.actor_label(selected),
          ip: selected.ip_address, changedFields: @overview.changed_fields(selected),
          payload: @overview.sanitized_payload(selected)
        },
        state: { failed: @overview.failed?, forbidden: @overview.failure_reason == :forbidden, empty: @overview.empty?, previous: @overview.previous?, next: @overview.next? },
        urls: { index: admin_overview_path, logout: session_path },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end
  end
end
