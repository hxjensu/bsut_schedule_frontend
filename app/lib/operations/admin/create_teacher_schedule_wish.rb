# frozen_string_literal: true

module Operations
  module Admin
    class CreateTeacherScheduleWish
      include Dry::Monads[:result]

      ALLOWED_ROLES = %w[super_admin faculty_admin kafedra_admin scheduler].freeze

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.schedule_workspace"],
                     contract: Contracts::AdminTeacherWishCreate.new)
        @gateway = gateway
        @contract = contract
      end

      def call(access_token:, account:, params:)
        return Failure(:forbidden) unless ALLOWED_ROLES.include?(account.role)

        validation = @contract.call(params)
        return Failure(:invalid_request) if validation.failure?

        @gateway.create_teacher_wish(access_token:, **validation.to_h)
      end
    end
  end
end
