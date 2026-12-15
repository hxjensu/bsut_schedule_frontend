# frozen_string_literal: true

class ApplicationController < ActionController::Base
  protect_from_forgery with: :exception

  before_action :assign_request_id
  before_action :require_password_change

  helper_method :current_account, :signed_in?, :cookie_consent

  private

  def assign_request_id
    Current.request_id = request.request_id
  end

  def token_store = @token_store ||= Session::TokenStore.new(session)

  def current_account = token_store.account

  def signed_in? = token_store.signed_in?

  def cookie_consent = @cookie_consent ||= Session::Consent.new(cookies)

  # Guards routes that expose non-public data. Stashes where the visitor was
  # heading so the post-login redirect lands there instead of the home page.
  def require_account
    return if signed_in?

    session[:return_to] = request.fullpath
    redirect_to root_path(auth: 1)
  end

  def require_password_change
    redirect_to password_path if current_account&.must_change_password
  end

  def establish_session(credentials)
    destination = consume_return_to
    reset_session
    @token_store = Session::TokenStore.new(session)
    token_store.write(**credentials.to_h)
    session[:return_to] = destination
  end

  def ensure_fresh_token
    return true unless current_account&.expiring_soon?

    refreshed = Session::Refresh.new(store: token_store).call
    return true if refreshed || signed_in?

    session[:return_to] = request.fullpath
    redirect_to root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other
    false
  end

  def consume_return_to
    destination = session.delete(:return_to)
    return root_path unless destination.is_a?(String) && destination.match?(%r{\A/(?![/\\])[^\r\n\\]*\z})

    destination
  end
end
