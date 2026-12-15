# frozen_string_literal: true

module Presenters
  # Wraps a Resilience Result so views ask `stale?` / `failed?` instead of
  # pattern-matching monads in ERB. Duck-typed against the Resilience gateway
  # objects (Result#success?/#failure?/#failure/#value!, Outcome#stale?/
  # #cached_at/#data) — this file must not `require` or reference those
  # classes directly so presenters stay usable independent of Task 3's layer.
  class Base
    def initialize(result)
      @result = result
    end

    def failed? = @result.failure?

    def failure_reason = @result.failure

    def stale? = @result.success? && @result.value!.stale?

    def cached_at = @result.success? ? @result.value!.cached_at : nil

    def data = @result.success? ? @result.value!.data : nil
  end
end
