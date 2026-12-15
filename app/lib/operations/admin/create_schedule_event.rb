# frozen_string_literal: true

module Operations
  module Admin
    class CreateScheduleEvent
      include Dry::Monads[:result]

      def initialize(gateway: ScheduleWeb::Container["gateways.admin.schedule_workspace"])
        @gateway = gateway
      end

      def call(access_token:, params:)
        values = params.to_h.symbolize_keys
        required = %i[load_requirement_id day_of_week time_slot_id week_type_id status]
        return Failure(:invalid_request) unless required.all? { |key| positive?(values[key]) || (key == :status && values[key].to_s.in?(%w[scheduled modified cancelled])) }
        return Failure(:invalid_request) unless (0..2).cover?(values[:subgroup_number].to_i)

        teacher_ids = Array(values[:teacher_on_kafedra_ids]).filter_map { |id| id.to_i if positive?(id) }
        room_ids = Array(values[:room_ids]).filter_map { |id| id.to_i if positive?(id) }
        room_ids = [values[:room_id].to_i] if room_ids.empty? && positive?(values[:room_id])
        @gateway.create_event(access_token:, attributes: {
          load_requirement_id: values[:load_requirement_id].to_i,
          day_of_week: values[:day_of_week].to_i,
          time_slot_id: values[:time_slot_id].to_i,
          week_type_id: values[:week_type_id].to_i,
          status: values[:status].to_s,
          subgroup_number: values[:subgroup_number].to_i,
          room_id: room_ids.first,
          event_room_ids: room_ids.drop(1),
          teacher_on_kafedra_ids: teacher_ids,
          specific_date: values[:specific_date]
        }.compact)
      end

      private

      def positive?(value)
        value.to_i.positive?
      end
    end
  end
end
