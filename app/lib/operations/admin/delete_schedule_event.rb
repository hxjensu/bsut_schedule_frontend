# frozen_string_literal: true

module Operations
  module Admin
    class DeleteScheduleEvent
      include Dry::Monads[:result]

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.schedule_workspace"])
        @gateway = gateway
      end

      def call(access_token:, event_id:)
        id = Integer(event_id, exception: false)
        return Failure(:invalid_request) unless id&.positive?

        @gateway.delete_event(access_token:, id:)
      end
    end
  end
end
