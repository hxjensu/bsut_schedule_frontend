# frozen_string_literal: true

require "uri"

module Gateways
  module Portal
    # Read seam for the approved public multi-room daily occupancy contract:
    # GET /public/schedule/rooms?room_ids[]=...&date=YYYY-MM-DD.
    #
    # The current API checkout does not expose this route yet. Keeping the
    # dependency here makes the Rails page fail as unavailable rather than
    # treating a missing endpoint as an empty day. The API batch owns the
    # route, authorization (public), expansion and response serializer.
    class RoomOccupancyGateway < BaseGateway
      KEY = "portal.rooms.occupancy"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      def occupancy(room_ids:, date:)
        ids = Array(room_ids).filter_map do |value|
          id = Integer(value, exception: false)
          id if id&.positive?
        end.uniq.first(20)
        params = { room_ids: ids, date: date.to_s }

        @call.call(params: params) do
          document = get_json("/public/schedule/rooms#{room_query(ids:, date:)}")
          document.deep_symbolize_keys
        end
      end

      private

      def room_query(ids:, date:)
        pairs = ids.map { |id| ["room_ids[]", id] }
        pairs << ["date", date] if date.present?
        encoded = URI.encode_www_form(pairs)
        encoded.present? ? "?#{encoded}" : ""
      end
    end
  end
end
