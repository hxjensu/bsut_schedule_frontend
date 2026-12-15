# frozen_string_literal: true

module Gateways
  module Admin
    class AccountsGateway < BaseGateway
      KEY = "auth.accounts.index"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY, cacheable: false))
        super(http:)
        @call = call
      end

      def index(access_token:, page: 1, per_page: 20, query: nil, role: nil, status: nil)
        result = @call.call do
          http.request(method: :get, path: "/auth/accounts#{query_string(page:, per_page:, q: query, role:, status:)}",
                       headers: { "authorization" => "Bearer #{access_token}" })
        end
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        case response.status
        when 200
          rows = JsonApi.collection(JSON.parse(response.body)).map do |row|
            row = row.deep_symbolize_keys
            row.slice(:id, :email, :role, :roles, :status, :teacher_id, :teacher_name, :scopes, :permission_grants)
          end
          Success(Resilience::Outcome::Fresh.new(data: rows))
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        else Failure(:upstream_unavailable)
        end
      rescue JSON::ParserError, KeyError, TypeError
        Failure(:upstream_unavailable)
      end

      def create(access_token:, attributes:)
        result = @call.call do
          http.request(method: :post, path: "/auth/accounts", headers: { "authorization" => "Bearer #{access_token}" }, body: { account: attributes })
        end
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return failure_for(response) unless response.status == 201

        document = JSON.parse(response.body)
        row = JsonApi.resource(document)
        Success(Resilience::Outcome::Fresh.new(data: row))
      rescue JSON::ParserError, KeyError, TypeError
        Failure(:upstream_unavailable)
      end

      def update(access_token:, id:, attributes:)
        result = @call.call do
          http.request(method: :patch, path: "/auth/accounts/#{id}", headers: { "authorization" => "Bearer #{access_token}" }, body: { account: attributes })
        end
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return failure_for(response) unless response.status == 200

        Success(Resilience::Outcome::Fresh.new(data: JsonApi.resource(JSON.parse(response.body))))
      rescue ArgumentError, JSON::ParserError, TypeError
        Failure(:invalid_request)
      end

      private

      def failure_for(response)
        case response.status
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        when 404 then Failure(:not_found)
        when 422
          code = JSON.parse(response.body).fetch("code", nil)
          Failure(code == "email_taken" ? :email_taken : :invalid_request)
        else Failure(:upstream_unavailable)
        end
      rescue JSON::ParserError, TypeError
        Failure(:invalid_request)
      end
    end
  end
end
