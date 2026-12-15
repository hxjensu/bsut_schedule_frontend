# frozen_string_literal: true

module Operations
  module Admin
    class ChangeTeacherDepartment
      include Dry::Monads[:result]

      ALLOWED_ROLES = %w[super_admin faculty_admin].freeze

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.teachers_workspace"], contract: Contracts::TeacherDepartmentChange.new)
        @gateway = gateway
        @contract = contract
      end

      def add(access_token:, account:, params:)
        return Failure(:forbidden) unless ALLOWED_ROLES.include?(account.role)

        values = validate(params, required: :kafedra_id)
        return values if values.failure?

        @gateway.add_department(access_token:, teacher_id: values.value![:teacher_id], kafedra_id: values.value![:kafedra_id])
      end

      def remove(access_token:, account:, params:)
        return Failure(:forbidden) unless ALLOWED_ROLES.include?(account.role)

        values = validate(params, required: :membership_id)
        return values if values.failure?

        memberships = @gateway.departments(access_token:, teacher_id: values.value![:teacher_id])
        return memberships if memberships.failure?

        membership_id = values.value![:membership_id]
        return Failure(:invalid_request) unless Array(memberships.value!.data).any? { |row| row[:id].to_i == membership_id }

        result = @gateway.remove_department(access_token:, membership_id:)
        return Failure(:membership_in_use) if result.failure? && result.failure == :conflict

        result
      end

      private

      def validate(params, required:)
        validation = @contract.call(params)
        return Failure(:invalid_request) if validation.failure? || validation.to_h[required].nil?

        Success(validation.to_h)
      end
    end
  end
end
