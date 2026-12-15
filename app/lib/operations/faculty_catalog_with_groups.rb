# frozen_string_literal: true

module Operations
  # The faculty detail panel needs two independent upstream reads: the whole
  # faculty catalog (for the carousel's neighbours, its dots and the active
  # faculty's own name) and the groups of one faculty. Neither depends on the
  # other, so they are fanned out concurrently -- one reactor tick instead of
  # two serialized round trips (mission §7).
  #
  # Unlike Operations::RoomWeekSchedule the two Results are deliberately NOT
  # merged: a stale or failed groups list must not drag the catalog into the
  # same degraded state (and vice versa), exactly as Presenters::TeacherRecord
  # keeps its two calls independent. The caller therefore gets the pair back
  # untouched and wraps each in its own Presenters::Base.
  class FacultyCatalogWithGroups
    def initialize(faculties_gateway: ScheduleWeb::Container["gateways.faculties"],
                   groups_gateway: ScheduleWeb::Container["gateways.groups"])
      @faculties_gateway = faculties_gateway
      @groups_gateway = groups_gateway
    end

    # => [faculties_result, groups_result]
    def call(faculty_id:, date: nil)
      [
        Async::Task.current.async { @faculties_gateway.index },
        Async::Task.current.async { @groups_gateway.for_faculty(faculty_id: faculty_id, date: date) }
      ].map(&:wait)
    end
  end
end
