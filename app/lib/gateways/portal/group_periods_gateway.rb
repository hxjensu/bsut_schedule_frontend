# frozen_string_literal: true

module Gateways
  module Portal
    # GET /public/groups/:group_semester_id/periods -- public,
    # unauthenticated. Plain (non-JSON:API) hash:
    # `{ group_semester_id:, periods: [{ period_kind:, start_date:, end_date: }] }`.
    # Only the period_kinds actually configured for that group-semester are
    # returned, which is exactly what decides whether a schedule-type button
    # is offered or disabled.
    class GroupPeriodsGateway < BaseGateway
      KEY = "portal.groups.periods"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      def periods(group_semester_id:)
        params = { group_semester_id: group_semester_id }

        @call.call(params: params) do
          document = get_json("/public/groups/#{group_semester_id}/periods")
          document.deep_symbolize_keys
        end
      end
    end
  end
end
