# frozen_string_literal: true

module Presenters
  # Backs GET /room/:id (staff-only, guarded by RoomsController's
  # require_account). Room attributes come from Gateways::Portal::RoomsGateway
  # #find (public index scan, same trade-off as the teacher page); the
  # schedule comes from Operations::RoomWeekSchedule, which fans out across
  # the admin per-day endpoint under the signed-in account's own token.
  class RoomRecord
    attr_reader :room_result, :schedule, :parity_failure

    def initialize(room_id:, date:, week_param:, day_param:, account:, access_token:,
                    rooms_gateway: Gateways::Portal::RoomsGateway.new,
                    schedule_operation: Operations::RoomWeekSchedule.new,
                    calendar_gateway: ScheduleWeb::Container["gateways.admin.schedule_workspace"])
      @room_id = room_id.to_s
      @room_result = Presenters::Base.new(rooms_gateway.find(@room_id))

      anchor = parse_date(date)
      weeks = Policies::WeekWindow.weeks_for(anchor)
      weeks.each do |week|
        result = calendar_gateway.week_parity(access_token:, date: week.start_date.iso8601)
        if result.failure?
          @parity_failure = result.failure
          return
        end
        week.parity = result.value!.data.fetch("parity")
      end
      week = weeks.find { |w| w.start_date.iso8601 == week_param } || weeks.find { |w| w.parity == week_param } || weeks.find(&:is_current) || weeks.first

      result = schedule_operation.call(room_id: @room_id, week: week, account_id: account.id, access_token: access_token)
      @schedule = WeekSchedule.new(result, week: week, weeks: weeks, mobile_day: Policies::WeekWindow.mobile_day_for(week, day_param))
    end

    def room
      return @room if defined?(@room)

      @room = room_result.data ? Entities::Room.new(room_result.data) : nil
    end

    def found? = !room_result.failed? && room.present?

    private

    def parse_date(value)
      Date.parse(value.to_s)
    rescue ArgumentError, TypeError
      Date.today
    end
  end
end
