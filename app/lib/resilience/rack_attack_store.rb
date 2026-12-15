# frozen_string_literal: true

module Resilience
  # Rack::Attack requires a store responding to read/write/increment/delete.
  # Its bundled stores all use blocking clients, which under a fiber reactor
  # would serialize every request in the process — so this adapter wraps
  # async-redis instead, the same way Breaker and StaleCache do.
  #
  # ScheduleWeb::Redis.call returns nil when Redis is unreachable rather than
  # raising, so every method here degrades to nil on an outage. Rack::Attack's
  # own Cache#do_count treats a nil #increment result as "counter not seen
  # yet" and falls back to writing 1 — which also silently no-ops against a
  # dead Redis — so every request during an outage reads as a fresh count of
  # 1 and never trips a throttle. Rate limiting therefore fails OPEN (allows
  # traffic) when Redis is down, matching Breaker's documented choice to
  # never let a monitoring/state-store outage take down request handling.
  class RackAttackStore
    def read(key)
      ScheduleWeb::Redis.call { |client| client.call("GET", key) }
    end

    def write(key, value, expires_in: nil)
      ScheduleWeb::Redis.call do |client|
        expires_in ? client.call("SET", key, value.to_s, "EX", expires_in.to_i) : client.call("SET", key, value.to_s)
      end
    end

    def increment(key, amount = 1, expires_in: nil)
      ScheduleWeb::Redis.call do |client|
        count = client.call("INCRBY", key, amount).to_i
        client.call("EXPIRE", key, expires_in.to_i) if expires_in && count == amount
        count
      end
    end

    def delete(key)
      ScheduleWeb::Redis.call { |client| client.call("DEL", key) }
    end
  end
end
