# frozen_string_literal: true

module Passwords
  class BaseController < ApplicationController
    skip_before_action :require_password_change
    before_action :require_account
    before_action :prevent_caching

    private

    def prevent_caching
      response.headers["Cache-Control"] = "no-store"
    end

    def render_form(status: :ok)
      render "passwords/edit", status: status
    end
  end
end
