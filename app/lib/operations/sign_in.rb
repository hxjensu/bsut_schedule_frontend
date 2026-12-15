# frozen_string_literal: true

module Operations
  class SignIn
    include Dry::Monads[:result]

    def initialize(auth: ScheduleWeb::Container["gateways.auth"])
      @auth = auth
    end

    def call(email:, password:)
      result = @auth.sign_in(email: email, password: password)
      return Failure(result.failure) if result.failure?

      Success(Session::Credentials.from_tokens(result.value!, email: email))
    rescue KeyError, ArgumentError, TypeError
      Failure(:upstream_unavailable)
    end
  end
end
