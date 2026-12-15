# frozen_string_literal: true

require_relative "boot"

require "rails"
require "action_controller/railtie"
require "action_view/railtie"
require "rails/health_controller"

Bundler.require(*Rails.groups)

module ScheduleWeb
  class Application < Rails::Application
    config.load_defaults 8.0

    # Every request is a Fiber under Falcon, so per-request isolated state must
    # key off the Fiber rather than the Thread. Without this, CurrentAttributes
    # set in one request can leak into another running on the same thread.
    config.active_support.isolation_level = :fiber

    config.api_only = false
    config.time_zone = "Europe/Moscow"
    config.i18n.default_locale = :ru
    config.i18n.available_locales = [:ru]

    # Domain layers live under app/lib so that each one is a *namespace* rather
    # than an autoload root. Every direct subdirectory of app/ is itself a root,
    # so app/resilience/breaker.rb would have to define a top-level Breaker;
    # app/lib/resilience/breaker.rb correctly defines Resilience::Breaker.
    # app/lib is picked up automatically -- no autoload_paths entry required.

    config.generators do |g|
      g.assets false
      g.helper false
    end

    config.middleware.use Rack::Deflater
    config.middleware.use Rack::Attack

    # trusted_proxies wants ScheduleWeb::Settings, which is not defined yet
    # when this class body is evaluated (config/initializers/settings.rb runs
    # later, during the initializer sequence) -- see
    # config/initializers/logging.rb, which sets
    # config.action_dispatch.trusted_proxies once Settings is safe to read.
  end
end
