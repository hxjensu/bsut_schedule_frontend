# frozen_string_literal: true

module Gateways
  module Portal
    # GET /public/groups/:group_semester_id/schedule -- public,
    # unauthenticated. Same plain (non-JSON:API) envelope as
    # TeacherScheduleGateway: `meta` (anchor_date, window, weeks[], semester),
    # `occurrences[]`, `transfers[]` and `holidays[]`, passed through as-is
    # (deep-symbolized) rather than flattened through Gateways::JsonApi, which
    # does not apply here.
    #
    # `meta.semester` is null for a group_semester_id that does not exist --
    # upstream answers 200 with an empty window rather than 404 (verified live
    # on 2026-08-16 with id 999999), so that null is what Presenters::
    # GroupSchedule reads to decide between "not found" and "degraded".
    class GroupScheduleGateway < BaseGateway
      KEY = "portal.groups.schedule"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      # `date` is optional upstream (defaults to today there); passed through
      # unchanged so the cache key is the same whether the caller resolved
      # "today" itself or left it off.
      def schedule(group_semester_id:, date: nil)
        params = { group_semester_id: group_semester_id, date: date }

        @call.call(params: params) do
          document = get_json("/public/groups/#{group_semester_id}/schedule#{query_string(date: date)}")
          document.deep_symbolize_keys
        end
      end
    end
  end
end
