# frozen_string_literal: true

module Operations
  module Admin
    class ToggleTeacherConstraint
      include Dry::Monads[:result]

      ALLOWED_ROLES = %w[super_admin faculty_admin kafedra_admin].freeze

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.teachers_workspace"],
                     contract: Contracts::TeacherConstraintToggle.new)
        @gateway = gateway
        @contract = contract
      end

      def call(access_token:, account:, params:)
        return Failure(:forbidden) unless ALLOWED_ROLES.include?(account.role)

        validation = @contract.call(params)
        return Failure(:invalid_request) if validation.failure?

        attributes = validation.to_h.slice(:teacher_id, :semester_id, :time_slot_id, :week_type_id, :day_of_week)
        current = @gateway.constraints(access_token:, teacher_id: attributes[:teacher_id], semester_id: attributes[:semester_id])
        return current if current.failure?

        existing = Array(current.value!.data).find do |row|
          attributes.all? { |key, value| row[key].to_i == value.to_i }
        end
        if existing
          @gateway.delete_constraint(access_token:, id: existing[:id]).fmap { :available }
        else
          schedule = @gateway.schedule(access_token:, teacher_id: attributes[:teacher_id], semester_id: attributes[:semester_id])
          week_types = @gateway.week_types(access_token:)
          return Failure(:session_expired) if [schedule, week_types].any? { |result| result.failure? && result.failure == :session_expired }

          conflict = scheduled_conflict(schedule, week_types, attributes)
          @gateway.create_constraint(access_token:, attributes: attributes.merge(is_available: false)).fmap do
            conflict.nil? ? :unavailable_unchecked : conflict ? :unavailable_conflict : :unavailable
          end
        end
      end

      private

      def scheduled_conflict(schedule, week_types, attributes)
        return nil if schedule.failure? || week_types.failure?

        codes = Array(week_types.value!.data).to_h { |row| [row[:id].to_i, row[:code].to_s] }
        selected = codes[attributes[:week_type_id].to_i]
        return nil unless %w[both odd even].include?(selected)

        Array(schedule.value!.data).any? do |event|
          next false unless event[:time_slot_id].to_i == attributes[:time_slot_id].to_i &&
                            event[:day_of_week].to_i == attributes[:day_of_week].to_i

          event_code = codes[event[:week_type_id].to_i]
          selected == "both" || event_code == "both" || event_code == selected
        end
      end
    end
  end
end
