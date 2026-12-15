# frozen_string_literal: true

module Teacher
  class BaseController < ApplicationController
    layout "teacher"

    before_action :require_account
    before_action :ensure_fresh_token
    before_action :require_teacher_account
    before_action :disable_private_caching

    private

    def require_teacher_account
      return if current_account&.teacher?

      redirect_to root_path, alert: t("teacher.access_denied"), status: :see_other
    end

    def disable_private_caching
      response.headers["Cache-Control"] = "no-store, private"
      response.headers["Pragma"] = "no-cache"
    end
  end
end
