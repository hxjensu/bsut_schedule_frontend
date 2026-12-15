# frozen_string_literal: true

module Resilience
  # Raised by Resilience::Call's block for conditions worth another attempt:
  # connection resets and 5xx responses. 4xx is never retryable. Defined
  # ahead of RetryPolicy below because RetryPolicy::RETRYABLE_ERRORS
  # references this constant at class-body evaluation time.
  class RetryableError < StandardError; end

  # Exponential backoff with full jitter. Jitter matters more than the base
  # delay: without it, every fiber that failed at the same instant retries at
  # the same instant, reproducing the spike that caused the failure.
  #
  # Retryable conditions are exactly: IO timeouts (Async::TimeoutError, raised
  # by Resilience::Call's with_timeout boundary) and connection
  # faults / 5xx responses (Resilience::RetryableError, raised by the HTTP
  # gateway layer). A 4xx response is a normal return value from that layer,
  # never an exception, so it can never reach — and never retries — here.
  class RetryPolicy
    BASE_DELAY = 0.1
    RETRYABLE_ERRORS = [Resilience::RetryableError, Async::TimeoutError].freeze

    def initialize(attempts: 2)
      @attempts = attempts
    end

    def each_attempt
      attempt = 0
      begin
        attempt += 1
        yield attempt
      rescue *RETRYABLE_ERRORS
        raise if attempt >= @attempts

        sleep(rand * BASE_DELAY * (2**(attempt - 1)))
        retry
      end
    end
  end
end
