# frozen_string_literal: true

module Gateways
  module Admin
    # Staff-only date-resolved aggregate timetable reads. The API returns the
    # same occurrence window used by the public group and teacher schedules,
    # including moved and cancelled occurrences.
    class AggregateScheduleGateway < BaseGateway
      KEY = "admin.aggregate_schedule"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY, cacheable: false))
        super(http:)
        @call = call
      end

      def faculty(access_token:, faculty_id:, date:)
        fetch(access_token:, path: "/admin/faculties/#{Integer(faculty_id)}/schedule/occurrences", date:)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def kafedra(access_token:, kafedra_id:, date:)
        fetch(access_token:, path: "/admin/kafedras/#{Integer(kafedra_id)}/schedule/occurrences", date:)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def university(access_token:, date:)
        fetch(access_token:, path: "/admin/schedule/occurrences", date:)
      end

      private

      def fetch(access_token:, path:, date:)
        result = @call.call(params: { path:, date: }) do
          http.request(method: :get, path: "#{path}#{query_string(date:)}",
                       headers: { "authorization" => "Bearer #{access_token}" })
        end
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        case response.status
        when 200
          Success(Resilience::Outcome::Fresh.new(data: JSON.parse(response.body).deep_symbolize_keys))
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
