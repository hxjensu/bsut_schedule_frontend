# frozen_string_literal: true

# Authoritative CSP source for this service. config/initializers/content_security_policy.rb
# is the stock Rails scaffold and ships fully commented out — it contributes
# nothing at boot, so there is only one active CSP definition, here.
#
# Manrope and Unbounded are served from local, licensed WOFF2 assets; external
# font hosts are not needed by the application.
Rails.application.configure do
  config.content_security_policy do |policy|
    policy.default_src :self
    policy.base_uri    :self
    policy.form_action :self
    policy.frame_ancestors :none
    policy.object_src  :none
    policy.img_src     :self, :data
    policy.script_src  :self
    policy.style_src   :self
    policy.font_src    :self
    policy.connect_src :self
  end

  # A nonce beats 'unsafe-inline': inline <script> and <style> emitted by Rails
  # helpers still work, but an injected one without the per-response nonce does not.
  config.content_security_policy_nonce_generator = ->(request) { request.session.id.to_s.presence || SecureRandom.base64(16) }
  config.content_security_policy_nonce_directives = %w[script-src style-src]

  config.action_dispatch.default_headers.merge!(
    "X-Frame-Options" => "DENY",
    "X-Content-Type-Options" => "nosniff",
    "Referrer-Policy" => "strict-origin-when-cross-origin",
    "Permissions-Policy" => "camera=(), microphone=(), geolocation=(), interest-cohort=()"
  )
end
