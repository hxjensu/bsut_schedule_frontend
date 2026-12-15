# frozen_string_literal: true

class SessionsController < ApplicationController
  skip_before_action :require_password_change, only: :destroy

  def create
    validation = Contracts::SignIn.new.call(sign_in_params)
    return redirect_to(root_path(auth: 1), alert: t("auth.invalid")) if validation.failure?

    result = Operations::SignIn.new.call(**validation.to_h)
    return redirect_to(root_path(auth: 1), alert: t("auth.#{result.failure}")) if result.failure?

    credentials = result.value!
    establish_session(credentials)
    destination = consume_return_to
    destination = Policies::AccountDestination.call(account: credentials.account) if destination == root_path
    redirect_to(credentials.account.must_change_password ? password_path : destination, status: :see_other)
  end

  def destroy
    Operations::SignOut.new.call(session: session)
    reset_session
    redirect_to root_path, status: :see_other
  end

  private

  def sign_in_params = params.permit(:email, :password).to_h.symbolize_keys
end
