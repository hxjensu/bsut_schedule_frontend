# frozen_string_literal: true

module Gateways
  module Portal
    # /public/rooms takes `q` (min 2 chars), page and per_page. Unlike the
    # teachers endpoint -- whose search branch ignores pagination and returns
    # every match -- room search paginates in SQL, so Prev/Next works on a
    # filtered result set without any client-side slicing.
    class RoomsGateway < BaseGateway
      KEY = "portal.rooms.index"

      # No GET /public/rooms/:id exists upstream, so #find below scans the
      # index instead -- same trade-off as Portal::TeachersGateway#find.
      PER_PAGE_MAX = 100
      MAX_LOOKUP_PAGES = 5

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      # `query` shorter than the upstream 2-character minimum is dropped rather
      # than sent, which would earn a 422. Mirrors Portal::TeachersGateway#index.
      def index(query: nil, page: 1, per_page: 20)
        normalized = query.to_s.strip
        normalized = nil if normalized.length < 2
        params = { q: normalized, page: page, per_page: per_page }

        @call.call(params: params) do
          document = get_json("/public/rooms#{query_string(params)}")
          JsonApi.collection(document).map { |row| Entities::Room.from_json_api(row).to_h }
        end
      end

      def find(id)
        target = id.to_s
        page = 1
        result = index(page: page, per_page: PER_PAGE_MAX)

        loop do
          return result if result.failure?

          rows = Array(result.value!.data)
          # See Portal::TeachersGateway#find for why .symbolize_keys is
          # required here (Resilience::StaleCache round-trips through JSON).
          match = rows.find { |row| row.symbolize_keys[:id].to_s == target }
          return remap(result) { match } if match
          break if rows.size < PER_PAGE_MAX || page >= MAX_LOOKUP_PAGES

          page += 1
          result = index(page: page, per_page: PER_PAGE_MAX)
        end

        remap(result) { nil }
      end
    end
  end
end
