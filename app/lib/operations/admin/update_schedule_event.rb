# frozen_string_literal: true

module Operations
  module Admin
    class UpdateScheduleEvent
      include Dry::Monads[:result]

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.schedule_workspace"],
                     contract: Contracts::ScheduleEventUpdate.new)
        @gateway = gateway
        @contract = contract
      end

      def call(access_token:, params:)
        validation = @contract.call(params)
        return Failure(:invalid_request) if validation.failure?

        values = validation.to_h
        room_ids = Array(values[:room_ids]).map(&:to_i).uniq.reject(&:zero?)
        attributes = {
          day_of_week: values[:day_of_week],
          time_slot_id: values[:time_slot_id],
          week_type_id: values[:week_type_id],
          subgroup_number: values[:subgroup_number],
          room_id: room_ids.first || values[:room_id],
          event_room_ids: room_ids.drop(1),
          teacher_on_kafedra_ids: Array(values[:teacher_on_kafedra_ids]).map(&:to_i).uniq.reject(&:zero?),
          status: values[:status],
          specific_date: values[:specific_date]
        }.compact
        @gateway.update_event(
          access_token:, id: values[:event_id],
          attributes:
        )
      end
    end
  end
end
