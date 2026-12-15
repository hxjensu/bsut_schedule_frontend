# frozen_string_literal: true

module Gateways
  module Admin
    # GET /admin/rooms/:id/schedule -- staff-only, requires a Bearer token and
    # a REQUIRED `date` (422 without it). Deliberately kept out of the public
    # portal slice upstream ("operations concerns, not public information"),
    # so this gateway lives under Gateways::Admin rather than Gateways::Portal
    # to make that distinction visible at the call site.
    #
    # Unlike the public gateways this one takes no window: it returns exactly
    # the occurrences for the single `date` requested. Building a week's worth
    # of data is Operations::RoomWeekSchedule's job (fan-out), not this
    # gateway's.
    class RoomScheduleGateway < BaseGateway
      KEY = "admin.rooms.schedule"
      OCCUPANCY_KEY = "admin.rooms.occupancy"

      # Raised only for 401/403. Deliberately NOT Resilience::RetryableError:
      # RetryPolicy retries only IO faults and 5xx (see its own comment on why
      # 4xx must never retry), and retrying a request with the same rejected
      # token would just repeat the failure. Raising (rather than returning
      # the error body as data, which is the general 4xx convention here --
      # see RetryPolicy) keeps an unauthorized response from ever being
      # written into Resilience::StaleCache, where it would otherwise get
      # served back as "the room's schedule" for up to cache_stale_ttl.
      # Resilience::Call still counts it as a plain breaker failure since it
      # has no more specific bucket for "caller's token was bad" -- an
      # accepted trade-off, noted in the task report.
      Unauthorized = Class.new(StandardError)

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
        @occupancy_call = Resilience::Call.new(key: OCCUPANCY_KEY, cacheable: false)
      end

      # `account_id` is never sent upstream -- it only widens the cache key so
      # Resilience::StaleCache (which digests `params` verbatim) never serves
      # one signed-in account's view of a room's occupancy to another.
      def schedule(room_id:, date:, access_token:, account_id:)
        params = { room_id: room_id, date: date, account_id: account_id }

        @call.call(params: params) do
          response = http.request(
            method: :get,
            path: "/admin/rooms/#{room_id}/schedule#{query_string(date: date)}",
            headers: { "authorization" => "Bearer #{access_token}" }
          )
          raise Unauthorized, "status #{response.status}" if [401, 403].include?(response.status)
          raise "unexpected admin room schedule status #{response.status}" unless response.status == 200

          JsonApi.collection(JSON.parse(response.body))
        end
      end

      # A room's date-resolved occupancy includes reservations as well as class
      # occurrences. Keep it separate from #schedule: the latter is also used by
      # RoomWeekSchedule and intentionally returns only schedule-grid rows.
      def occupancy(room_id:, date:, access_token:, account_id:)
        params = { room_id: room_id, date: date, account_id: account_id }
        result = @occupancy_call.call(params: params) do
          http.request(
            method: :get,
            path: "/admin/rooms/#{room_id}/occupancy#{query_string(date: date)}",
            headers: { "authorization" => "Bearer #{access_token}" }
          )
        end
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        case response.status
        when 200
          document = JSON.parse(response.body).deep_symbolize_keys
          Success(Resilience::Outcome::Fresh.new(data: Array(document[:occurrences])))
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        when 404 then Failure(:not_found)
        when 422 then Failure(:invalid_request)
        else Failure(:upstream_unavailable)
        end
      rescue JSON::ParserError, TypeError
        Failure(:upstream_unavailable)
      end
    end
  end
end
