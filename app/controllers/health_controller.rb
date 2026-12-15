# frozen_string_literal: true

# /up reports liveness; /readyz reports dependency readiness. Neither endpoint
# restarts containers by itself. Readiness must check the API in direct-DNS
# deployments too; disabling discovery does not make dependencies optional.
class HealthController < ApplicationController
  skip_forgery_protection
  skip_before_action :require_password_change

  def readyz
    redis_ok = ScheduleWeb::Redis.available?
    api_ok = begin
      task = Async::Task.current
      task.with_timeout(2) do
        Gateways::HttpClient.new.request(method: :get, path: "/readyz").status == 200
      end
    rescue StandardError
      false
    end
    breakers = Resilience::Call.breaker_states

    render json: {
      status: redis_ok && api_ok ? "ready" : "degraded",
      redis: redis_ok,
      api: api_ok,
      breakers: breakers,
      request_id: Current.request_id
    }, status: redis_ok && api_ok ? :ok : :service_unavailable
  end
end
