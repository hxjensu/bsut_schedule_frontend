# frozen_string_literal: true

require "ipaddr"

# Rails loads config/initializers/*.rb alphabetically, which would run this
# file ("logging.rb") before settings.rb ("settings.rb"). The trusted_proxies
# assignment below reads ScheduleWeb::Settings at load time, so it is
# required explicitly rather than relying on load order (see
# config/initializers/redis.rb for the same pattern).
require_relative "settings"
require Rails.root.join("app/lib/observability/metrics").to_s

# The plan for this initializer originally put `config.action_dispatch.trusted_proxies`
# in config/application.rb, inside the Application class body. That body is
# evaluated when config/application.rb is required -- before Bundler.require
# has even run and long before config/initializers/settings.rb defines
# ScheduleWeb::Settings -- so it raised `NameError: uninitialized constant
# ScheduleWeb::Settings` at boot. Initializers run after the application
# class is fully loaded, so this is where Settings is safe to read.
#
# Without a declared proxy chain, Rack::Attack throttles the proxy's IP and
# one noisy visitor takes down everyone behind the same hop.
Rails.application.config.action_dispatch.trusted_proxies =
  ScheduleWeb::Settings.config.trusted_proxies.map { |proxy| IPAddr.new(proxy) }
  .presence || ActionDispatch::RemoteIp::TRUSTED_PROXIES

# One JSON line per request. Includes the request id that is forwarded to
# api_geteway as X-Request-Id, so a single trace spans both services.
ActiveSupport::Notifications.subscribe("process_action.action_controller") do |*args|
  event = ActiveSupport::Notifications::Event.new(*args)
  payload = event.payload

  Rails.logger.info({
    event: "request",
    method: payload[:method],
    path: payload[:path],
    status: payload[:status],
    duration_ms: event.duration.round(2),
    request_id: payload[:headers]&.env&.dig("action_dispatch.request_id"),
    controller: payload[:controller],
    action: payload[:action]
  }.compact.to_json)

  Observability::Metrics.record_request(
    controller: payload[:controller], action: payload[:action],
    status: payload[:status], duration_ms: event.duration
  )
end
