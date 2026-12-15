# frozen_string_literal: true

require "dry/monads"

module Resilience
  # Every outbound call goes through here. Gateways receive an instance by
  # injection and have no other way to reach the network, so timeouts, retry,
  # breaker and cache cannot be forgotten at a call site.
  class Call
    include Dry::Monads[:result]

    DeadlineExceeded = Class.new(StandardError)

    # Upstream keys this service is known to depend on, declared up front.
    #
    # Gateways build a Resilience::Call lazily (on first use), so REGISTRY
    # below only gains an entry once something has actually been called. On a
    # freshly booted process — before any request has exercised a given
    # gateway — REGISTRY is empty, which would make /readyz report an empty
    # breaker map. An empty map reads as "nothing is broken" when the truth is
    # "I haven't looked yet", which is a monitoring lie a readiness probe must
    # never tell.
    #
    # Declaring the keys here means /readyz always reports a real, current
    # breaker state for every known upstream, from the very first request.
    # REGISTRY is still merged in (see .breaker_states) so a key introduced
    # later without updating this list is not silently dropped from
    # monitoring — it just doesn't appear until first exercised, same as
    # before this fix.
    KNOWN_KEYS = %w[
      portal.teachers.index
      portal.teachers.schedule
      portal.rooms.index
      portal.faculties.index
      portal.groups.by_faculty
      portal.groups.periods
      portal.groups.schedule
      portal.groups.now
      admin.rooms.schedule
      admin.audit_logs.index
      admin.schedule.semesters
      admin.schedule.faculties
      admin.schedule.groups
      admin.schedule.time_slots
      admin.schedule.week_types
      admin.schedule.group_load
      admin.schedule.group_grid
      admin.schedule.recommendations
      admin.schedule.placements
      admin.teachers.search
      admin.teachers.semesters
      admin.teachers.time_slots
      admin.teachers.week_types
      admin.teachers.constraints
      admin.teachers.schedule
      admin.teachers.write
      admin.teachers.posts
      admin.teachers.academic_degrees
      admin.teachers.academic_titles
      admin.teachers.departments
      admin.teachers.department_search
      admin.workload.semesters
      admin.workload.faculties
      admin.workload.departments
      admin.workload.groups
      admin.workload.faculty_load
      admin.workload.department_load
      admin.workload.teacher_load
      admin.workload.teachers
      admin.workload.activity_types
      admin.workload.subjects
      admin.workload.memberships
      admin.workload.rooms
      admin.workload.write
      admin.notice.semesters
      admin.notice.teacher_search
      admin.notice.teacher
      admin.notice.report
      teacher.workspace.profile
      teacher.workspace.semesters
      teacher.workspace.departments
      teacher.workspace.schedule
      teacher.workspace.load
      auth.sessions.create
      auth.sessions.refresh
      auth.sessions.destroy
      auth.password.update
    ].freeze

    REGISTRY = {}
    REGISTRY_MUTEX = Mutex.new

    def self.register(key)
      REGISTRY_MUTEX.synchronize { REGISTRY[key] = true }
    end

    def self.breaker_states
      discovered = REGISTRY_MUTEX.synchronize { REGISTRY.keys }
      (KNOWN_KEYS | discovered).to_h { |key| [key, Breaker.new(key: key).state] }
    end

    def initialize(key:, cacheable: true, attempts: 2, settings: ScheduleWeb::Settings.config, timeout_total: nil)
      @key = key
      @cacheable = cacheable
      @settings = settings
      @timeout_total = timeout_total || settings.timeout_total
      @breaker = Breaker.new(key: key, settings: settings)
      @cache = StaleCache.new(key: key, settings: settings)
      @retry_policy = RetryPolicy.new(attempts: attempts)
      self.class.register(key)
    end

    # `params` identifies the request for caching and MUST include the account
    # id for authenticated calls. The block performs the actual request and
    # returns a parsed Ruby value, or raises RetryableError / StandardError.
    def call(params: {})
      if @cacheable && (hit = @cache.fresh(params))
        return Success(Outcome::Fresh.new(data: hit))
      end

      return degraded(params, :circuit_open) unless @breaker.allow?

      data = nil
      Async::Task.current.with_timeout(@timeout_total, DeadlineExceeded) do
        @retry_policy.each_attempt { data = yield }
      end

      @breaker.record_success
      @cache.write(params, data) if @cacheable
      Success(Outcome::Fresh.new(data: data))
    rescue DeadlineExceeded, Async::TimeoutError
      @breaker.record_failure
      degraded(params, :timeout)
    rescue RetryableError
      @breaker.record_failure
      degraded(params, :upstream_error)
    rescue StandardError => error
      @breaker.record_failure
      log_failure(error)
      degraded(params, :transport_error)
    end

    private

    # A cached copy, however old, beats an error region — as long as the view
    # says how old it is.
    def degraded(params, reason)
      if @cacheable && (cached = @cache.stale(params))
        data, cached_at = cached
        return Success(Outcome::Stale.new(data: data, cached_at: cached_at))
      end

      Failure(reason)
    end

    def log_failure(error)
      Rails.logger.warn({
        event: "upstream_failure", key: @key, error: error.class.name,
        request_id: (::Current.request_id if defined?(::Current) && ::Current.respond_to?(:request_id))
      }.compact.to_json)
    end
  end

  # Module-level convenience matching the interface documented in the plan
  # (`Resilience.breaker_states`); delegates to Call, the object that
  # actually owns the registry and breaker instances.
  def self.breaker_states
    Call.breaker_states
  end
end
