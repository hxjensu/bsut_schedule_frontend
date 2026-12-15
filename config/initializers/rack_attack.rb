# frozen_string_literal: true

# Rails loads config/initializers/*.rb alphabetically, which would run this
# file ("rack_attack.rb") before settings.rb ("settings.rb"). This file reads
# ScheduleWeb::Settings at load time, so it is required explicitly rather
# than relying on load order (see config/initializers/redis.rb for the same
# pattern).
require_relative "settings"

# Rails does not call Zeitwerk::Loader#setup for the main autoloader (the one
# managing app/lib, and therefore Resilience) until the `setup_main_autoloader`
# initializer, which runs AFTER every file in config/initializers/ has already
# loaded (Rails.application.initializers.tsort confirms this: setup_main_autoloader
# is initializer #144, load_config_initializers is #103-107). Referencing
# Resilience::RackAttackStore directly at this file's top level therefore
# raised `NameError: uninitialized constant Resilience` at boot -- verified
# empirically, not assumed. `config.to_prepare` defers the block until after
# the main autoloader is ready (it runs at #149, following setup at #144), so
# the constant resolves correctly there.
Rails.application.config.to_prepare do
  Rack::Attack.cache.store = Resilience::RackAttackStore.new
end

# General per-IP ceiling. Static assets are exempt so a normal page load, which
# fetches several files at once, cannot exhaust a visitor's own budget.
Rack::Attack.throttle("requests/ip", limit: ScheduleWeb::Settings.config.rate_limit_general, period: 60) do |request|
  request.ip unless request.path.start_with?("/assets")
end

# Login is throttled far harder than general traffic: it is the one endpoint
# where an attacker gets something valuable per attempt.
Rack::Attack.throttle("login/ip", limit: ScheduleWeb::Settings.config.rate_limit_login, period: 60) do |request|
  request.ip if %w[/session /password].include?(request.path) && request.post?
end

Rack::Attack.throttled_responder = lambda do |request|
  retry_after = (request.env["rack.attack.match_data"] || {})[:period].to_i
  [429, { "content-type" => "text/plain; charset=utf-8", "retry-after" => retry_after.to_s },
    ["Слишком много попыток. Подождите минуту и повторите запрос.\n"]]
end

ActiveSupport::Notifications.subscribe("throttle.rack_attack") do |_name, _start, _finish, _id, payload|
  Rails.logger.warn({ event: "rate_limited", ip: payload[:request].ip, path: payload[:request].path }.to_json)
end
