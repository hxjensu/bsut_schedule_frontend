# frozen_string_literal: true

module Operations
  class ChangePassword
    include Dry::Monads[:result]

    def initialize(gateway: ScheduleWeb::Container["gateways.password"])
      @gateway = gateway
    end

    def call(access_token:, email:, current_password:, new_password:)
      result = @gateway.update(access_token: access_token, current_password: current_password, new_password: new_password)
      return result if result.failure?

      credentials = Session::Credentials.from_tokens(result.value!, email: email)
      return Failure(:upstream_unavailable) if credentials.account.must_change_password

      Success(credentials)
    rescue KeyError, ArgumentError, TypeError
      Failure(:upstream_unavailable)
    end
  end
end
