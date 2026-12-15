# frozen_string_literal: true

module Operations
  module Admin
    class DeleteWorkloadRecord
      include Dry::Monads[:result]

      ALLOWED_ROLES = %w[super_admin faculty_admin kafedra_admin].freeze

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.workload"])
        @gateway = gateway
      end

      def call(access_token:, account:, requirement_id:)
        return Failure(:forbidden) unless ALLOWED_ROLES.include?(account.role)
        id = requirement_id.to_i
        return Failure(:invalid_request) unless id.positive?

        @gateway.delete_requirement(access_token:, id:)
      end
    end
  end
end
