# frozen_string_literal: true

module Operations
  module Admin
    class UpdateTeacher
      include Dry::Monads[:result]

      IDENTITY_FIELDS = %i[last_name first_name middle_name].freeze
      METADATA_FIELDS = %i[post_id academic_degree_id academic_title_id sovmestitel].freeze

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.teachers_workspace"], contract: Contracts::TeacherUpdate.new)
        @gateway = gateway
        @contract = contract
      end

      def call(access_token:, account:, params:)
        validation = @contract.call(params)
        return Failure(:invalid_request) if validation.failure?

        values = validation.to_h
        allowed = allowed_fields(account.role)
        return Failure(:forbidden) if allowed.empty? || (values.keys & IDENTITY_FIELDS).any? && (IDENTITY_FIELDS - allowed).any?

        attributes = values.slice(*allowed)
        return Failure(:invalid_request) if attributes.empty?

        @gateway.update_teacher(access_token:, teacher_id: values[:teacher_id], attributes:)
      end

      private

      def allowed_fields(role)
        case role
        when "super_admin", "faculty_admin" then IDENTITY_FIELDS + METADATA_FIELDS
        when "kafedra_admin" then METADATA_FIELDS
        else []
        end
      end
    end
  end
end
