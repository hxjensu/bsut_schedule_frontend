# frozen_string_literal: true

module Operations
  class SignOut
    include Dry::Monads[:result]

    def initialize(auth: ScheduleWeb::Container["gateways.auth"])
      @auth = auth
    end

    def call(session:)
      store = Session::TokenStore.new(session)
      @auth.sign_out(refresh_token: store.refresh_token) if store.refresh_token
      store.clear
      Success(true)
    end
  end
end
