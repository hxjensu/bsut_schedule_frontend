# frozen_string_literal: true

module Operations
  module Admin
    class SaveWorkloadAssignment
      include Dry::Monads[:result]

      KAFEDRA_ROLES = %w[super_admin faculty_admin kafedra_admin].freeze

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.workload"], contract: Contracts::WorkloadAssignmentSave.new)
        @gateway = gateway
        @contract = contract
      end

      def call(access_token:, account:, params:)
        validation = @contract.call(params)
        return Failure(:invalid_request) if validation.failure?

        values = validation.to_h
        teacher_ids = Array(values[:teacher_on_kafedra_ids]).filter_map { |id| id.to_i if id.to_i.positive? }
        teacher_ids = [values[:teacher_on_kafedra_id].to_i] if teacher_ids.empty? && values[:teacher_on_kafedra_id]
        room_ids = Array(values[:room_ids]).filter_map { |id| id.to_i if id.to_i.positive? }
        room_ids = [values[:room_id].to_i] if room_ids.empty? && values[:room_id]
        load_result = @gateway.load(access_token:, mode: :department, faculty_id: values[:faculty_id],
                                    semester_id: values[:semester_id], kafedra_id: values[:kafedra_id])
        return load_result if load_result.failure?
        row = Array(load_result.value!.data[:data]).find { |entry| entry[:id].to_i == values[:requirement_id] }
        return Failure(:not_found) unless row

        return Failure(:forbidden) unless KAFEDRA_ROLES.include?(account.role)
        memberships = @gateway.memberships(access_token:, kafedra_id: values[:kafedra_id])
        return memberships if memberships.failure?
        valid_ids = Array(memberships.value!.data).map { |item| item[:id].to_i }
        return Failure(:forbidden) unless (teacher_ids - valid_ids).empty?

        @gateway.replace_assignments(
          access_token:,
          requirement_id: values[:requirement_id],
          teacher_ids:,
          room_ids:
        )
      end
    end
  end
end
