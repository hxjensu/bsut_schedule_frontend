# frozen_string_literal: true

module Resilience
  # Counts consecutive failures per key. Past the threshold the circuit opens
  # and calls fail immediately for `cooldown` seconds, sparing a struggling
  # upstream the additional load of a retry storm. After that window one
  # caller is admitted as a half-open probe.
  #
  # State lives in Redis, not process memory: Falcon forks one process per
  # core, so a process-local breaker would let every fork independently burn
  # through its own threshold's worth of failures before anything opened.
  #
  # Redis is an optimisation, not a correctness dependency (see
  # ScheduleWeb::Redis). When Redis is unreachable, `state` reads nil and the
  # breaker reports :closed — it fails OPEN (allows traffic) rather than
  # failing shut, so a monitoring outage never blocks the whole service.
  class Breaker
    def initialize(key:, settings: ScheduleWeb::Settings.config)
      @key = key
      @threshold = settings.breaker_threshold
      @window = settings.breaker_window
      @cooldown = settings.breaker_cooldown
    end

    def allow?
      opened_at = ScheduleWeb::Redis.call { |client| client.call("GET", open_key) }
      return true unless opened_at

      # Keep the open marker until a successful probe clears it. This makes
      # the cooldown observable even after the marker's original TTL would
      # have disappeared.
      opened_at = begin
        Float(opened_at)
      rescue ArgumentError, TypeError
        # A marker written by an older version or corrupted outside the app is
        # still an open circuit. Start a fresh cooldown instead of raising from
        # the availability guard.
        Time.now.to_f
      end
      return false if (Time.now.to_f - opened_at) < @cooldown

      # The open key has a TTL. Once the cooldown has elapsed, admit exactly
      # one probe instead of letting every concurrent request hit the failing
      # upstream at once. Redis.call returns nil when Redis itself is
      # unavailable; the sentinel preserves the distinction from a rejected
      # NX write so the existing fail-open policy applies only to an outage.
      result = ScheduleWeb::Redis.call do |client|
        client.call("SET", probe_key, "1", "NX", "EX", @cooldown) || :rejected
      end
      result.nil? ? true : result == "OK"
    end

    def state
      opened = ScheduleWeb::Redis.call { |client| client.call("GET", open_key) }
      opened ? :open : :closed
    end

    def record_success
      ScheduleWeb::Redis.call do |client|
        client.call("DEL", failure_key)
        client.call("DEL", open_key)
        client.call("DEL", probe_key)
      end
    end

    def record_failure
      ScheduleWeb::Redis.call do |client|
        count = client.call("INCR", failure_key).to_i
        client.call("EXPIRE", failure_key, @window) if count == 1
        if count >= @threshold
          client.call("SET", open_key, Time.now.to_f.to_s)
          client.call("DEL", failure_key)
        end
        client.call("DEL", probe_key)
      end
    end

    private

    def failure_key = "breaker:#{@key}:failures"
    def open_key    = "breaker:#{@key}:open"
    def probe_key   = "breaker:#{@key}:probe"
  end
end
