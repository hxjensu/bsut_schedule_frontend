# frozen_string_literal: true

module Gateways
  class PasswordGateway < BaseGateway
    KEY = "auth.password.update"

    def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY, cacheable: false, attempts: 1))
      super(http: http)
      @call = call
    end

    def update(access_token:, current_password:, new_password:)
      result = @call.call do
        http.request(
          method: :post, path: "/auth/password", headers: { "authorization" => "Bearer #{access_token}" },
          body: { current_password: current_password, new_password: new_password }
        )
      end
      return Failure(:upstream_unavailable) if result.failure?

      response = result.value!.data
      case response.status
      when 200 then Success(JSON.parse(response.body))
      when 401, 403 then Failure(:session_expired)
      when 422 then Failure(:invalid_password)
      else Failure(:upstream_unavailable)
      end
    rescue JSON::ParserError
      Failure(:upstream_unavailable)
    end
  end
end
