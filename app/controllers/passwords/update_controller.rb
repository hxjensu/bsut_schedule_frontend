# frozen_string_literal: true

module Passwords
  class UpdateController < BaseController
    def create
      validation = Contracts::PasswordChange.new.call(password_params)
      if validation.failure?
        @errors = validation.errors.to_h.keys.to_h { |key| [key, t("password_change.errors.#{key}")] }
        return render_form(status: :unprocessable_entity)
      end

      return unless refresh_access

      result = Operations::ChangePassword.new.call(
        **validation.to_h.slice(:current_password, :new_password),
        access_token: token_store.access_token, email: current_account.email
      )
      return handle_failure(result.failure) if result.failure?

      establish_session(result.value!)
      redirect_to password_path, notice: t("password_change.success"), status: :see_other
    end

    private

    def password_params
      params.permit(:current_password, :new_password, :password_confirmation).to_h.symbolize_keys
    end

    def refresh_access
      return true unless current_account.expiring_soon?
      return true if Session::Refresh.new(store: token_store).call

      handle_failure(signed_in? ? :upstream_unavailable : :session_expired)
      false
    end

    def handle_failure(reason)
      if reason == :session_expired
        reset_session
        redirect_to root_path(auth: 1), alert: t("password_change.session_expired"), status: :see_other
      else
        @error = t("password_change.#{reason}")
        render_form(status: reason == :upstream_unavailable ? :service_unavailable : :unprocessable_entity)
      end
    end
  end
end
