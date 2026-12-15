# frozen_string_literal: true

module Operations
  # The group timetable needs two independent upstream reads: the two-week
  # occurrence window and the "what is this group doing right now" snapshot
  # that backs the mobile glance card. Neither depends on the other, so they
  # are fanned out concurrently -- one reactor tick instead of two serialized
  # round trips (mission §7).
  #
  # Same shape and reasoning as Operations::FacultyCatalogWithGroups: the two
  # Results are deliberately NOT merged, so a failed /now degrades the glance
  # card alone and never takes the timetable down with it.
  class GroupScheduleWindow
    def initialize(schedule_gateway: ScheduleWeb::Container["gateways.group_schedule"],
                   now_gateway: ScheduleWeb::Container["gateways.group_now"])
      @schedule_gateway = schedule_gateway
      @now_gateway = now_gateway
    end

    # => [schedule_result, now_result]
    def call(group_semester_id:, date: nil)
      [
        Async::Task.current.async { @schedule_gateway.schedule(group_semester_id: group_semester_id, date: date) },
        Async::Task.current.async { @now_gateway.now(group_semester_id: group_semester_id) }
      ].map(&:wait)
    end
  end
end
