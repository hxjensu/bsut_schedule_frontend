# frozen_string_literal: true

module Gateways
  module Portal
    class TeachersGateway < BaseGateway
      KEY = "portal.teachers.index"

      # No GET /public/teachers/:id exists upstream, so #find below scans the
      # index instead. per_page is capped at 100 upstream; MAX_LOOKUP_PAGES
      # bounds the worst case to 500 rows scanned rather than looping forever
      # against a growing roster. Confirmed live 2026-08-15: the current
      # roster is 5 teachers, i.e. today this is always exactly one request.
      PER_PAGE_MAX = 100
      MAX_LOOKUP_PAGES = 5

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      # `q` shorter than 2 characters is rejected upstream, so it is dropped here.
      def index(query: nil, page: 1, per_page: 20)
        normalized = query.to_s.strip
        normalized = nil if normalized.length < 2
        params = { q: normalized, page: page, per_page: per_page }

        @call.call(params: params) do
          document = get_json("/public/teachers#{query_string(params)}")
          JsonApi.collection(document).map { |row| Entities::Teacher.from_json_api(row).to_h }
        end
      end

      # Returns a Result whose data is the matching teacher hash, or nil when
      # no page contains it. See PER_PAGE_MAX/MAX_LOOKUP_PAGES above for the
      # known inefficiency this trades off against not having a real show
      # endpoint.
      def find(id)
        target = id.to_s
        page = 1
        result = index(query: nil, page: page, per_page: PER_PAGE_MAX)

        loop do
          return result if result.failure?

          rows = Array(result.value!.data)
          # .symbolize_keys, not a bare row[:id]: a cache HIT round-trips this
          # same data through JSON (see Resilience::StaleCache), which turns
          # the symbol keys the block below built into strings. A miss
          # returns the symbol-keyed hash directly. Both must resolve here.
          match = rows.find { |row| row.symbolize_keys[:id].to_s == target }
          return remap(result) { match } if match
          break if rows.size < PER_PAGE_MAX || page >= MAX_LOOKUP_PAGES

          page += 1
          result = index(query: nil, page: page, per_page: PER_PAGE_MAX)
        end

        remap(result) { nil }
      end
    end
  end
end
