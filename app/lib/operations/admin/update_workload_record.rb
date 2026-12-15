# frozen_string_literal: true

module Operations
  module Admin
    class UpdateWorkloadRecord
      include Dry::Monads[:result]

      ALLOWED_ROLES = %w[super_admin faculty_admin kafedra_admin].freeze

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.workload"], planner: ScheduleWeb::Container["gateways.admin.schedule_workspace"])
        @gateway = gateway
        @planner = planner
      end

      def call(access_token:, account:, params:)
        return Failure(:forbidden) unless ALLOWED_ROLES.include?(account.role)

        id = params[:requirement_id].to_i
        return Failure(:invalid_request) unless id.positive?

        attributes = {
          subject_id: params[:subject_id].to_i,
          activity_type_id: params[:activity_type_id].to_i,
          hours_assigned: params[:hours_assigned].to_i,
          hours_per_event: params[:hours_per_event].to_i,
          split_strategy: params[:split_strategy].to_s.upcase
        }
        return Failure(:invalid_request) unless attributes[:subject_id].positive? &&
          attributes[:activity_type_id].positive? &&
          attributes[:hours_assigned].positive? && attributes[:hours_per_event].positive? &&
          attributes[:split_strategy].in?(%w[TOGETHER SEPARATE])

        selected = Array(params[:matching_requirement_ids]).map { |value| Integer(value, exception: false) }
        return Failure(:invalid_request) if selected.any? { |value| !value || value <= 0 } || selected.uniq.size != selected.size || selected.size > 99 || selected.include?(id)
        return @gateway.update_requirement(access_token:, id:, attributes:) if selected.empty?

        semester_id = Integer(params[:semester_id], exception: false)
        kafedra_id = Integer(params[:kafedra_id], exception: false)
        return Failure(:invalid_request) unless semester_id&.positive? && kafedra_id&.positive?

        result = @gateway.load(access_token:, mode: :department, faculty_id: nil, semester_id:, kafedra_id:)
        return result if result.failure?

        rows = Array(result.value!.data[:data])
        source = rows.find { |row| row[:id].to_i == id }
        return Failure(:not_found) unless source

        matching = rows.select do |row|
          row.dig(:stream, :subject, :id) == source.dig(:stream, :subject, :id) &&
            row.dig(:activity_type, :id) == source.dig(:activity_type, :id) &&
            row[:hours_per_event] == source[:hours_per_event]
        end.map { |row| row[:id].to_i }
        return Failure(:invalid_request) unless (selected - matching).empty?

        commands = [id, *selected].map { |requirement_id| { operation: "load", id: requirement_id, attributes: } }
        @planner.planner(access_token:, commands:)
      end
    end
  end
end
