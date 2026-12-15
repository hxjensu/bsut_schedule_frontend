# frozen_string_literal: true

module Gateways
  class BaseGateway
    include Dry::Monads[:result]

    def initialize(http: HttpClient.new)
      @http = http
    end

    protected

    # Reshapes the `data` inside an already-fetched Result without losing its
    # Success/Failure or Fresh/Stale shape. Used by #find-style methods that
    # scan a cached #index Result for one matching row (Teachers/Rooms have no
    # by-id endpoint) and hand back just that row.
    def remap(result)
      return result if result.failure?

      outcome = result.value!
      mapped = yield outcome.data
      Success(outcome.stale? ? Resilience::Outcome::Stale.new(data: mapped, cached_at: outcome.cached_at) : Resilience::Outcome::Fresh.new(data: mapped))
    end

    private

    attr_reader :http

    def get_json(path, headers: {})
      JSON.parse(http.request(method: :get, path: path, headers: headers).body)
    end

    def query_string(params)
      filtered = params.compact.reject { |_, value| value.to_s.empty? }
      filtered.empty? ? "" : "?#{URI.encode_www_form(filtered)}"
    end
  end
end
