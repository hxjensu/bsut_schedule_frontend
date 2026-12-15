# frozen_string_literal: true

module Session
  # The only object permitted to touch `session`. This isolation is what
  # makes a future swap to a Redis-backed session store a one-file change if
  # the 4KB cookie budget is exceeded.
  class TokenStore
    KEY = "auth"
    SIZE_WARN_BYTES = 3_072

    def initialize(session)
      @session = session
    end

    def write(access_token:, refresh_token:, account:)
      payload = {
        "access_token" => access_token,
        "refresh_token" => refresh_token,
        "account" => {
          "id" => account.id, "email" => account.email, "role" => account.role, "roles" => account.effective_roles,
          "must_change_password" => account.must_change_password, "expires_at" => account.expires_at
        }
      }
      warn_if_large(payload)
      @session[KEY] = payload
    end

    def clear = @session.delete(KEY)

    def signed_in? = data.present?

    def access_token  = data&.dig("access_token")
    def refresh_token = data&.dig("refresh_token")

    def account
      raw = data&.dig("account")
      return nil unless raw

      return Entities::Account.from_access_token(access_token, raw["email"]) unless raw.key?("expires_at")

      Entities::Account.new(
        id: raw["id"], email: raw["email"], role: raw["role"], roles: raw["roles"] || [raw["role"]],
        must_change_password: raw["must_change_password"] == true, expires_at: raw["expires_at"]
      )
    end

    private

    def data = @session[KEY]

    # A cookie is capped at 4KB and encryption inflates the payload ~1.4x. An
    # oversized Set-Cookie is silently dropped by the browser, which looks
    # exactly like a successful login that did not stick.
    def warn_if_large(payload)
      size = JSON.generate(payload).bytesize
      return if size < SIZE_WARN_BYTES

      Rails.logger.warn({ event: "session_payload_large", bytes: size }.to_json)
    end
  end
end
