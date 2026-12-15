# frozen_string_literal: true

module Gateways
  module Portal
    # GET /public/groups/:group_semester_id/now -- public, unauthenticated.
    # Unlike the sibling schedule endpoint this one IS JSON:API-shaped
    # (`{"data":{"id":…,"type":"group_now","attributes":{…}}}`, confirmed live
    # on 2026-08-16), so the resource attributes are unwrapped here and the
    # caller never has to know which of the two envelopes it is holding.
    #
    # Attributes: resolved_at, day_of_week, week_type_name, time_range,
    # has_class, current[] (subject/activity/room/subgroup/teachers per
    # in-progress class).
    #
    # Cacheable like every other GET, but it answers a question about *this
    # minute*: Presenters::GroupSchedule deliberately trusts only a fresh
    # outcome for the "class in progress" state, so a stale copy served during
    # an upstream outage can never claim a lesson is running hours after it
    # ended.
    class GroupNowGateway < BaseGateway
      KEY = "portal.groups.now"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      def now(group_semester_id:)
        params = { group_semester_id: group_semester_id }

        @call.call(params: params) do
          document = get_json("/public/groups/#{group_semester_id}/now")
          document.dig("data", "attributes")&.deep_symbolize_keys
        end
      end
    end
  end
end
