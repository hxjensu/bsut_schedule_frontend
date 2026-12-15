# frozen_string_literal: true

module Gateways
  module Portal
    # GET /public/faculties/:faculty_id/groups -- public, unauthenticated.
    # Returns a plain (non-JSON:API) hash: `meta` (resolved_at, anchor_date,
    # timezone) plus `groups[]`, each row carrying group_semester_id, course,
    # speciality_name and its own resolved `semester`. Passed through
    # deep-symbolized rather than flattened through Gateways::JsonApi, which
    # does not apply -- same shape and same treatment as
    # Portal::TeacherScheduleGateway.
    #
    # Not paginated upstream (Portal::Contracts::Faculties::GroupsContract
    # accepts only faculty_id and an optional date), so the whole faculty
    # arrives in one response and the picker can filter by course client-side.
    #
    # An empty `groups` array is a normal result, not an error: the endpoint
    # returns only groups whose own semester window contains the anchor date.
    class GroupsGateway < BaseGateway
      KEY = "portal.groups.by_faculty"

      def initialize(http: HttpClient.new, call: Resilience::Call.new(key: KEY))
        super(http: http)
        @call = call
      end

      # `date` is optional upstream (defaults to Moscow "today" there) and is
      # passed through unchanged, so the cache key is identical whether the
      # caller resolved "today" itself or left it off.
      def for_faculty(faculty_id:, date: nil)
        params = { faculty_id: faculty_id, date: date }

        @call.call(params: params) do
          document = get_json("/public/faculties/#{faculty_id}/groups#{query_string(date: date)}")
          document.deep_symbolize_keys
        end
      end
    end
  end
end
