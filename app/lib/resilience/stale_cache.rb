# frozen_string_literal: true

require "digest"

module Resilience
  # Stores the last good response per key+params. Within `fresh_ttl` the copy is
  # served without touching the network; between `fresh_ttl` and `stale_ttl` it
  # is served only when the upstream call fails.
  #
  # Redis is an optimisation, not a correctness dependency: every read here
  # goes through ScheduleWeb::Redis.call, which returns nil when Redis is
  # unreachable. `fresh`/`stale` degrade to "no cached copy" and `write`
  # silently no-ops — a Redis outage removes the cache, it never breaks a call.
  class StaleCache
    def initialize(key:, settings: ScheduleWeb::Settings.config)
      @key = key
      @fresh_ttl = settings.cache_fresh_ttl
      @stale_ttl = settings.cache_stale_ttl
    end

    def fresh(params)
      entry = read(params)
      return nil unless entry
      return nil if Time.now - entry.fetch(:cached_at) > @fresh_ttl

      entry.fetch(:data)
    end

    def stale(params)
      entry = read(params)
      return nil unless entry

      [entry.fetch(:data), entry.fetch(:cached_at)]
    end

    def write(params, data)
      payload = JSON.generate({ "cached_at" => Time.now.to_i, "data" => data })
      ScheduleWeb::Redis.call { |client| client.call("SET", cache_key(params), payload, "EX", @stale_ttl) }
    end

    private

    def read(params)
      raw = ScheduleWeb::Redis.call { |client| client.call("GET", cache_key(params)) }
      return nil unless raw

      parsed = JSON.parse(raw)
      { data: parsed.fetch("data"), cached_at: Time.at(parsed.fetch("cached_at")) }
    rescue JSON::ParserError, KeyError
      nil
    end

    # Authenticated calls MUST include the account id in `params` (the
    # caller's responsibility — see Resilience::Call) so the digest below
    # never collapses two different accounts' data onto the same cache key.
    def cache_key(params)
      "cache:#{@key}:#{Digest::SHA256.hexdigest(JSON.generate(params))}"
    end
  end
end
