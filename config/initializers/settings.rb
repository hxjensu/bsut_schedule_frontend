require "milk_discovery" if ENV["DISCOVERY_ENABLED"] == "1"
# frozen_string_literal: true

require "dry/configurable"
require "dry/types"

module ScheduleWeb
  module Types
    include Dry.Types()
  end

  # Reads and coerces every environment variable the service depends on.
  # Raises at boot when one is missing or malformed.
  class Settings
    extend Dry::Configurable

    setting :api_geteway_url,    default: (MilkDiscovery.endpoint("api-geteway") if ENV["DISCOVERY_ENABLED"] == "1") || ENV["API_GETEWAY_URL"],  constructor: Types::String.constrained(filled: true)
    setting :redis_url,          default: (MilkDiscovery.redis_url if ENV["DISCOVERY_ENABLED"] == "1") || ENV["REDIS_URL"],        constructor: Types::String.constrained(filled: true)

    setting :timeout_connect,    default: ENV.fetch("UPSTREAM_TIMEOUT_CONNECT", "1.0"),  constructor: Types::Coercible::Float.constrained(gt: 0)
    setting :timeout_read,       default: ENV.fetch("UPSTREAM_TIMEOUT_READ", "3.0"),     constructor: Types::Coercible::Float.constrained(gt: 0)
    setting :timeout_total,      default: ENV.fetch("UPSTREAM_TIMEOUT_TOTAL", "5.0"),    constructor: Types::Coercible::Float.constrained(gt: 0)

    setting :breaker_threshold,  default: ENV.fetch("BREAKER_THRESHOLD", "5"),  constructor: Types::Coercible::Integer.constrained(gt: 0)
    setting :breaker_window,     default: ENV.fetch("BREAKER_WINDOW", "30"),    constructor: Types::Coercible::Integer.constrained(gt: 0)
    setting :breaker_cooldown,   default: ENV.fetch("BREAKER_COOLDOWN", "15"),  constructor: Types::Coercible::Integer.constrained(gt: 0)

    setting :cache_fresh_ttl,    default: ENV.fetch("CACHE_FRESH_TTL", "60"),      constructor: Types::Coercible::Integer.constrained(gt: 0)
    setting :cache_stale_ttl,    default: ENV.fetch("CACHE_STALE_TTL", "86400"),   constructor: Types::Coercible::Integer.constrained(gt: 0)

    setting :rate_limit_general, default: ENV.fetch("RATE_LIMIT_GENERAL", "300"), constructor: Types::Coercible::Integer.constrained(gt: 0)
    setting :rate_limit_login,   default: ENV.fetch("RATE_LIMIT_LOGIN", "10"),    constructor: Types::Coercible::Integer.constrained(gt: 0)

    setting :redis_pool_size,    default: ENV.fetch("REDIS_POOL_SIZE", "16"),     constructor: Types::Coercible::Integer.constrained(gt: 0)

    setting :trusted_proxies,    default: ENV.fetch("TRUSTED_PROXIES", ""),
            constructor: ->(value) { value.to_s.split(",").map(&:strip).reject(&:empty?) }
  end
end

  # Touch every setting so a bad value raises here rather than mid-request.
  ScheduleWeb::Settings.config.values.each_key { |key| ScheduleWeb::Settings.config.public_send(key) }

  timeout = ScheduleWeb::Settings.config
  unless [timeout.timeout_connect, timeout.timeout_read, timeout.timeout_total].all?(&:finite?)
    raise ArgumentError, "upstream timeouts must be finite"
  end

  unless timeout.timeout_total >= [timeout.timeout_connect, timeout.timeout_read].max
    raise ArgumentError, "UPSTREAM_TIMEOUT_TOTAL must be at least connect and read timeouts"
  end

  if timeout.cache_stale_ttl < timeout.cache_fresh_ttl
    raise ArgumentError, "CACHE_STALE_TTL must be at least CACHE_FRESH_TTL"
  end
