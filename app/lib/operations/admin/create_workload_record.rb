# frozen_string_literal: true

module Operations
  module Admin
    class CreateWorkloadRecord
      include Dry::Monads[:result]

      ALLOWED_ROLES = %w[super_admin faculty_admin kafedra_admin].freeze
      BatchFailure = Data.define(:succeeded_ids, :failed_ids, :reasons)

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.workload"], contract: Contracts::WorkloadRecordCreate.new)
        @gateway = gateway
        @contract = contract
      end

      def call(access_token:, account:, params:)
        return Failure(:forbidden) unless ALLOWED_ROLES.include?(account.role)
        validation = @contract.call(params)
        return Failure(:invalid_request) if validation.failure?

        values = validation.to_h
        departments = @gateway.departments(access_token:, faculty_id: values[:faculty_id])
        groups = @gateway.groups(access_token:, faculty_id: nil, semester_id: values[:semester_id])
        return departments if departments.failure?
        return groups if groups.failure?
        return Failure(:forbidden) unless rows(departments).any? { |row| row[:id].to_i == values[:kafedra_id] }

        valid_groups = rows(groups).to_h { |row| [row[:group_semester_id].to_i, row] }
        return Failure(:invalid_request) unless values[:group_ids].all? { |id| valid_groups.key?(id) }

        succeeded = []
        failures = []
        values[:group_ids].each do |group_id|
          result = @gateway.create_group_load(
            access_token:, group_id:,
            stream: {
              subject_id: values[:subject_id], kafedra_id: values[:kafedra_id],
              course: valid_groups[group_id][:course].to_i,
              requirements: [{
                activity_type_id: values[:activity_type_id], hours_assigned: values[:hours_assigned],
                hours_per_event: values[:hours_per_event],
                split_strategy: values[:split_strategy].presence || "TOGETHER"
              }]
            }
          )
          if result.success?
            succeeded << group_id
          else
            failures << [group_id, result.failure]
          end
        end
        return Success(succeeded.length) if failures.empty?

        Failure(BatchFailure.new(
          succeeded_ids: succeeded,
          failed_ids: failures.map(&:first),
          reasons: failures.map(&:last)
        ))
      end

      private

      def rows(result) = Array(result.value!.data)
    end
  end
end
