# frozen_string_literal: true

module Session
  # Stored outside the session so a decision survives sign-out, and versioned so
  # a policy change can invalidate previous grants.
  class Consent
    COOKIE = :cookie_consent
    VERSION = "v1"
    MAX_AGE = 1.year

    def initialize(cookies)
      @cookies = cookies
    end

    def decided? = raw.present? && raw.start_with?("#{VERSION}:")

    def categories
      return [:necessary] unless decided?

      raw.split(":", 2).last.split(",").map(&:to_sym)
    end

    def allows?(category) = categories.include?(category.to_sym)

    def record(functional:, analytics:)
      granted = [:necessary]
      granted << :functional if functional
      granted << :analytics if analytics

      @cookies[COOKIE] = {
        value: "#{VERSION}:#{granted.join(',')}",
        expires: MAX_AGE.from_now,
        httponly: true,
        same_site: :lax,
        secure: ssl?
      }
    end

    private

    # Keyed to whether the app actually believes it is on HTTPS, not to the
    # environment's name. This deployment runs RAILS_ENV=production over plain
    # HTTP, and ActionDispatch::Cookies::CookieJar#write_cookie? silently drops
    # any cookie marked secure when the request is not SSL -- so `secure:
    # Rails.env.production?` meant the consent cookie was never sent at all
    # here, with no error to show for it. Mirrors the session cookie, whose
    # secure flag Rails derives from the same assume_ssl/force_ssl signal.
    def ssl?
      config = Rails.application.config
      config.assume_ssl || config.force_ssl
    end

    def raw = @cookies[COOKIE].to_s
  end
end
