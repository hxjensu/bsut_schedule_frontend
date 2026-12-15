# frozen_string_literal: true

module Gateways
  module Portal
    # GET /public/teachers/:id/schedule -- public, unauthenticated. Returns a
    # plain (non-JSON:API) hash with `meta` (anchor_date, window, weeks[],
    # semesters[]) and `occurrences[]`; passed through as-is (deep-symbolized)
    # rather than flattened through Gateways::JsonApi, which does not apply
    # here.
    class TeacherScheduleGateway < BaseGateway
      KEY = "portal.teachers.schedule"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      # `date` is optional upstream (defaults to today there); passed through
      # unchanged so the cache key is the same whether the caller resolved
      # "today" itself or left it off.
      def schedule(teacher_id:, date: nil)
        params = { teacher_id: teacher_id, date: date }

        @call.call(params: params) do
          document = get_json("/public/teachers/#{teacher_id}/schedule#{query_string(date: date)}")
          document.deep_symbolize_keys
        end
      end
    end
  end
end
