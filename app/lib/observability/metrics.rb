# frozen_string_literal: true

# Small in-process Prometheus collector. Labels are deliberately limited to
# controller/action and status so a query string or request id can never create
# unbounded time-series cardinality. Each Falcon worker exposes its own counters;
# Prometheus should scrape the service through the container endpoint.
module Observability
  module Metrics
    MUTEX = Mutex.new
    REQUESTS = Hash.new(0)
    DURATIONS = Hash.new { |hash, key| hash[key] = [0, 0.0] }

    module_function

    def record_request(controller:, action:, status:, duration_ms:)
      key = [label_value(controller), label_value(action), status.to_i]
      MUTEX.synchronize do
        REQUESTS[key] += 1
        count, sum = DURATIONS[key]
        DURATIONS[key] = [count + 1, sum + (duration_ms.to_f / 1000.0)]
      end
    end

    def snapshot
      MUTEX.synchronize { [REQUESTS.dup, DURATIONS.transform_values(&:dup)] }
    end

    def label_value(value)
      value.to_s.gsub(/[^a-zA-Z0-9_:.-]/, "_").first(80).presence || "unknown"
    end
  end
end
