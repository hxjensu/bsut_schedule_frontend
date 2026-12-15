# frozen_string_literal: true

module Policies
  module AccountDestination
    module_function

    def call(account:)
      routes = Rails.application.routes.url_helpers
      return routes.admin_schedule_path if account&.staff?
      return routes.teacher_workspace_path if account&.teacher?

      routes.root_path
    end
  end
end
