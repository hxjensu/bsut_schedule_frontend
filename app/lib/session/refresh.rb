# frozen_string_literal: true

module Session
  # Rotates an expired access token exactly once per request. A page that fans
  # out four calls which all see 401 must perform one refresh, not four —
  # otherwise concurrent rotations invalidate one another and sign the visitor
  # out mid-render.
  class Refresh
    def initialize(store:, auth: ScheduleWeb::Container["gateways.auth"])
      @store = store
      @auth = auth
    end

    def call
      return false unless @store.refresh_token
      return Current.refresh_result unless Current.refresh_result.nil?

      Current.refresh_result = perform
    end

    private

    def perform
      result = @auth.refresh(refresh_token: @store.refresh_token)
      return clear_and_fail if result.failure? && result.failure == :invalid_credentials
      return false if result.failure?

      credentials = Credentials.from_tokens(result.value!, email: @store.account&.email.to_s)
      @store.write(**credentials.to_h)
      true
    rescue KeyError, ArgumentError, TypeError
      false
    end

    def clear_and_fail
      @store.clear
      false
    end
  end
end
