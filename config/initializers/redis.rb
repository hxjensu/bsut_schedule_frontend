# frozen_string_literal: true

require "async/redis"

# Rails loads config/initializers/*.rb in alphabetical order, which would run
# this file before settings.rb (container.rb, redis.rb, settings.rb). This
# initializer needs ScheduleWeb::Settings already configured, so it is
# required explicitly rather than relying on load order.
require_relative "settings"

module ScheduleWeb
  # A capped pool of async-redis clients. Blocking Redis clients would park the
  # whole reactor on every round-trip, so every Redis access goes through here.
  module Redis

    LIMIT = Async::Semaphore.new(ScheduleWeb::Settings.config.redis_pool_size)

    module_function

    # Yields a client. Returns the block's value, or nil when Redis is
    # unreachable — callers treat Redis as an optimisation, never a dependency
    # for correctness (see Resilience::StaleCache).
    # Bounded on purpose. A *refused* connection raises promptly, but a server
    # that has vanished from the network (or accepts and then stalls) neither
    # succeeds nor fails — the fiber simply waits. Since Redis here is an
    # optimisation and never a correctness dependency, no Redis access may park
    # a request: it must fail fast and let the caller carry on without a cache.
    def call(timeout: ScheduleWeb::Settings.config.timeout_connect)
      LIMIT.acquire do
        client = Async::Redis::Client.new(Async::Redis::Endpoint.parse(ENV["DISCOVERY_ENABLED"] == "1" ? MilkDiscovery.redis_url : ScheduleWeb::Settings.config.redis_url))
        begin
          with_deadline(timeout) { yield client }
        ensure
          client.close
        end
      end
    rescue StandardError => error
      Rails.logger.warn({ event: "redis_unavailable", error: error.class.name }.to_json)
      nil
    end

    # True when a PING round-trips. Used by /readyz, which must always answer
    # within its own deadline — a readiness probe that hangs gives an
    # orchestrator no signal at all, which is strictly worse than reporting
    # "not ready".
    def available?
      call { |client| client.call("PING") } == "PONG"
    end

    # Async::Task.current? is nil outside a reactor (rails runner, rake, boot),
    # where there is no fiber to time out; the call still works, just unbounded.
    def with_deadline(timeout)
      task = Async::Task.current?
      return yield unless task && timeout.to_f.positive?

      task.with_timeout(timeout) { yield }
    end
  end
end
