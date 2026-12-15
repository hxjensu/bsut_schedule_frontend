# frozen_string_literal: true

module Gateways
  class AuthGateway < BaseGateway
    include Dry::Monads[:result]

    def sign_in(email:, password:)
      post("/auth/sessions", { email: email, password: password }, key: "auth.sessions.create", success: 201)
    end

    def refresh(refresh_token:)
      post("/auth/sessions/refresh", { refresh_token: refresh_token }, key: "auth.sessions.refresh", success: 200)
    end

    def sign_out(refresh_token:)
      protected_call("auth.sessions.destroy") do
        http.request(method: :delete, path: "/auth/sessions", body: { refresh_token: refresh_token })
      end
      Success(true)
    rescue StandardError
      # The local session is cleared regardless; a failed upstream revoke must
      # not strand the visitor in a signed-in state they cannot leave.
      Success(true)
    end

    private

    def post(path, body, key:, success:)
      result = protected_call(key) { http.request(method: :post, path: path, body: body) }
      return Failure(:upstream_unavailable) if result.failure?

      response = result.value!.data
      return Failure(:upstream_unavailable) if response.status == 429
      return Failure(:invalid_credentials) unless response.status == success

      Success(JSON.parse(response.body))
    rescue Resilience::RetryableError
      Failure(:upstream_unavailable)
    rescue StandardError
      Failure(:upstream_unavailable)
    end

    def protected_call(key, &block)
      Resilience::Call.new(key: key, cacheable: false, attempts: 1).call(&block)
    end
  end
end
