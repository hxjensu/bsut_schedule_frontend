# frozen_string_literal: true

module Gateways
  module Admin
    class AuditLogsGateway < BaseGateway
      KEY = "admin.audit_logs.index"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY, cacheable: false))
        super(http: http)
        @call = call
      end

      def index(access_token:, page: 1, per_page: 12, entity_type: nil)
        params = { page:, per_page:, entity_type: entity_type.to_s.strip.presence }
        result = @call.call do
          http.request(method: :get, path: "/admin/audit_logs#{query_string(params)}",
                       headers: { "authorization" => "Bearer #{access_token}" })
        end
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        case response.status
        when 200
          rows = JsonApi.collection(JSON.parse(response.body)).map { |row| Entities::AuditLog.from_json_api(row).to_h }
          Success(Resilience::Outcome::Fresh.new(data: rows))
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        else Failure(:upstream_unavailable)
        end
      rescue JSON::ParserError, KeyError, TypeError, Dry::Struct::Error
        Failure(:upstream_unavailable)
      end
    end
  end
end
