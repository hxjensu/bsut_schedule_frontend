# frozen_string_literal: true

module Operations
  # Normalizes the public room occupancy query once at the Rails boundary.
  # The API remains responsible for resolving events, reservations and free
  # slots for the requested date.
  class PublicRoomOccupancy
    include Dry::Monads[:result]

    def initialize(gateway: ScheduleWeb::Container["gateways.room_occupancy"])
      @gateway = gateway
    end

    def call(room_ids:, date:)
      ids = Array(room_ids).filter_map do |value|
        id = Integer(value, exception: false)
        id if id&.positive?
      end.uniq.first(20)
      return Failure(:invalid_request) if ids.empty?

      @gateway.occupancy(room_ids: ids, date: date)
    end
  end
end
