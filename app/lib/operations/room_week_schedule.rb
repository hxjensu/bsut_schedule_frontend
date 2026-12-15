# frozen_string_literal: true

module Operations
  # Fans out concurrently across the six weekdays of a
  # Policies::WeekWindow::Week and merges the results into one Result shaped
  # like any other Resilience::Call outcome, so Presenters::WeekSchedule can
  # wrap it exactly like the single-call teacher schedule.
  #
  # This exists because GET /admin/rooms/:id/schedule takes exactly one
  # required `date` per call (see Gateways::Admin::RoomScheduleGateway) --
  # there is no windowed equivalent of the public teacher schedule endpoint
  # for rooms. Each day still goes through its own Resilience::Call (own
  # cache entry, own breaker, own retry) -- this class owns only the fan-out
  # and the merge, never the network, per the layering rule that operations
  # (not gateways, not controllers) own concurrency fan-out.
  class RoomWeekSchedule
    include Dry::Monads[:result]

    def initialize(gateway: ScheduleWeb::Container["gateways.admin_room_schedule"])
      @gateway = gateway
    end

    def call(room_id:, week:, account_id:, access_token:)
      pairs = week.weekdays.map do |date|
        Async::Task.current.async do
          [date, @gateway.schedule(room_id: room_id, date: date.iso8601, access_token: access_token, account_id: account_id)]
        end
      end.map(&:wait)

      successes = pairs.select { |_date, result| result.success? }
      # A day that legitimately has no classes still returns Success with an
      # empty array (confirmed live) -- reaching here with zero successes
      # means every one of the six calls failed, not that the week is empty.
      return Failure(:all_days_failed) if successes.empty?

      rows = successes.flat_map { |date, result| tag(result.value!.data, date) }
      stale = successes.select { |_date, result| result.value!.stale? }

      if stale.any?
        Success(Resilience::Outcome::Stale.new(data: rows, cached_at: stale.map { |_date, result| result.value!.cached_at }.max))
      else
        Success(Resilience::Outcome::Fresh.new(data: rows))
      end
    end

    private

    # The gateway is scoped to one date per call and does not echo it back on
    # each row, so it is stamped on here before the six days are merged into
    # one flat list.
    def tag(rows, date)
      Array(rows).map { |row| row.merge(date: date.iso8601) }
    end
  end
end
