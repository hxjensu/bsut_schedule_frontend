# frozen_string_literal: true

class MetricsController < ApplicationController
  skip_forgery_protection
  skip_before_action :require_password_change

  def show
    requests, durations = Observability::Metrics.snapshot
    lines = [
      "# HELP schedule_web_requests_total HTTP requests handled by controller, action and status.",
      "# TYPE schedule_web_requests_total counter"
    ]

    requests.each do |(controller, action, status), count|
      labels = %(controller="#{controller}",action="#{action}",status="#{status}")
      lines << "schedule_web_requests_total{#{labels}} #{count}"
    end

    lines << "# HELP schedule_web_request_duration_seconds_sum Total request time in seconds."
    lines << "# TYPE schedule_web_request_duration_seconds_sum counter"
    lines << "# HELP schedule_web_request_duration_seconds_count Number of recorded request durations."
    lines << "# TYPE schedule_web_request_duration_seconds_count counter"
    durations.each do |(controller, action, status), (count, sum)|
      labels = %(controller="#{controller}",action="#{action}",status="#{status}")
      lines << "schedule_web_request_duration_seconds_sum{#{labels}} #{format('%.6f', sum)}"
      lines << "schedule_web_request_duration_seconds_count{#{labels}} #{count}"
    end

    lines << "# HELP schedule_web_breaker_open Whether an upstream circuit is open (1) or closed (0)."
    lines << "# TYPE schedule_web_breaker_open gauge"
    Resilience::Call.breaker_states.each do |key, state|
      safe_key = Observability::Metrics.label_value(key)
      lines << %(schedule_web_breaker_open{key="#{safe_key}"} #{state == :open ? 1 : 0})
    end

    render plain: lines.join("\n") + "\n", content_type: "text/plain; version=0.0.4"
  end
end
