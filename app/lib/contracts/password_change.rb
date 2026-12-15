# frozen_string_literal: true

require "dry/validation"

module Contracts
  class PasswordChange < Dry::Validation::Contract
    params do
      required(:current_password).filled(:string, max_size?: 1_024)
      required(:new_password).filled(:string, min_size?: 8, max_size?: 72)
      required(:password_confirmation).filled(:string, max_size?: 72)
    end

    rule(:new_password, :current_password) do
      password = values[:new_password]
      if password == values[:current_password] || password.bytesize > 72 ||
          !password.match?(/[[:alpha:]]/) || !password.match?(/[[:digit:]]/)
        key(:new_password).failure("invalid password")
      end
    end

    rule(:password_confirmation, :new_password) do
      key(:password_confirmation).failure("password mismatch") unless values[:password_confirmation] == values[:new_password]
    end
  end
end
