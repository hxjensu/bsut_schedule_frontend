# frozen_string_literal: true

module Session
  Credentials = Struct.new(:access_token, :refresh_token, :account, keyword_init: true) do
    def self.from_tokens(tokens, email:)
      raise ArgumentError, "Invalid token response" unless tokens.is_a?(Hash)

      access_token = tokens.fetch("access_token")
      refresh_token = tokens.fetch("refresh_token")
      unless [access_token, refresh_token].all? { |token| token.is_a?(String) && token.present? }
        raise ArgumentError, "Invalid token response"
      end

      account = Entities::Account.from_access_token(access_token, email)
      if account.id.blank? || account.role == "unknown" || account.expires_at <= Time.now.to_i
        raise ArgumentError, "Invalid account response"
      end

      new(access_token: access_token, refresh_token: refresh_token, account: account)
    end
  end
end
