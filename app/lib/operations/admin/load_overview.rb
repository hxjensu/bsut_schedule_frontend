# frozen_string_literal: true

module Operations
  module Admin
    class LoadOverview
      def initialize(gateway: ScheduleWeb::Container["gateways.admin.audit_logs"])
        @gateway = gateway
      end

      def call(access_token:, page:, entity_type:)
        @gateway.index(access_token:, page:, entity_type:)
      end
    end
  end
end
