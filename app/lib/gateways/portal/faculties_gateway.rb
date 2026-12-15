# frozen_string_literal: true

module Gateways
  module Portal
    # GET /public/faculties -- public, unauthenticated, JSON:API collection.
    #
    # The endpoint IS paginated (Portal::Contracts::Faculties::IndexContract
    # allows page/per_page, per_page capped at 100 upstream) but ships no
    # `meta` totals, so there is no way to tell "one full page" from "the last
    # page" other than by count. The faculty catalog is a fixed, small,
    # non-paginated grid in the design, so one request at the upstream maximum
    # is asked for and the whole catalog is rendered. A university with more
    # than 100 faculties would silently lose the tail -- see the report; the
    # clean fix is a `meta.total` upstream, not a client-side page loop.
    class FacultiesGateway < BaseGateway
      KEY = "portal.faculties.index"
      PER_PAGE_MAX = 100

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      def index(per_page: PER_PAGE_MAX)
        params = { page: 1, per_page: per_page }

        @call.call(params: params) do
          document = get_json("/public/faculties#{query_string(params)}")
          JsonApi.collection(document).map { |row| Entities::Faculty.from_json_api(row).to_h }
        end
      end
    end
  end
end
