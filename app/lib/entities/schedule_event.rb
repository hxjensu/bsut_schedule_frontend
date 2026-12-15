# frozen_string_literal: true

module Entities
  # One lesson occurrence on a specific calendar date. Normalizes two upstream
  # shapes into one:
  #   * GET /public/teachers/:id/schedule -- a plain (non-JSON:API) hash per
  #     occurrence, with a `date` field and a "HH:MM:SS" time-only string.
  #   * GET /admin/rooms/:id/schedule -- a JSON:API resource per row (already
  #     flattened by Gateways::JsonApi), with no `date` of its own (the caller
  #     requested one specific date and Operations::RoomWeekSchedule stamps it
  #     back on before this class ever sees the row) and a full
  #     "YYYY-MM-DD HH:MM:SS +0000" datetime string.
  # Both otherwise carry the same attribute names (subject_name, room_number,
  # teachers[], ...), confirmed live against both endpoints on 2026-08-15.
  class ScheduleEvent < Dry::Struct
    transform_keys(&:to_sym)

    attribute :date,               Types::String
    attribute :time_start,         Types::String
    attribute :time_end,           Types::String
    attribute :week_type_name,     Types::String.optional.default(nil)
    attribute :subject_name,       Types::String.optional.default(nil)
    attribute :subject_short_name, Types::String.optional.default(nil)
    attribute :activity_type_name, Types::String.optional.default(nil)
    attribute :room_number,        Types::String.optional.default(nil)
    attribute :room_name,          Types::String.optional.default(nil)
    attribute :additional_rooms,   Types::Array.of(Types::String).default([].freeze)
    attribute :group_display_name, Types::String.optional.default(nil)
    # Array<{id: String, name: String}> -- kept as plain hashes (not a nested
    # struct) since the view only ever reads these two keys.
    attribute :teachers,           Types::Array.of(Types::Hash).default([].freeze)
    attribute :status,             Types::String.optional.default(nil)
    # Added for the group timetable (/schedule), which is the first page to
    # need them. The teacher/room record pages simply never read them, so this
    # is additive: every attribute below is optional and every existing caller
    # keeps working unchanged.
    #
    # subgroup_number: 0 is the "shared with every subgroup" sentinel, 1/2 are
    # subgroup-specific. Confirmed live against
    # GET /public/groups/:id/schedule on 2026-08-16.
    attribute :subgroup_number,    Types::Integer.default(0)
    # "scheduled" | "moved_in" | "cancelled" | "reserved" -- the upstream enum
    # (APIGeteway::Queries::ScheduleOccurrences, read read-only). `status` above
    # is a different field (the template's own workflow status) and the two must
    # not be conflated.
    attribute :state,              Types::String.optional.default(nil)
    attribute :original_date,      Types::String.optional.default(nil)
    attribute :transfer_reason,    Types::String.optional.default(nil)

    # "Все" (0) is shared across subgroups and is always visible; 1/2 show only
    # under their own filter or under "all". This is the single definition of
    # that rule -- the presenter derives every rendered visibility list from it
    # and the browser only reads the lists back, so the predicate is never
    # restated in JavaScript.
    def self.visible_for_subgroup?(number, filter)
      filter.to_s == "all" || number.to_i.zero? || number.to_i.to_s == filter.to_s
    end

    def self.from_row(hash)
      row = hash.transform_keys(&:to_sym)
      new(
        date: row[:date].to_s,
        time_start: extract_time(row[:time_slot_start_time]),
        time_end: extract_time(row[:time_slot_end_time]),
        week_type_name: row[:week_type_name],
        subject_name: row[:subject_name],
        subject_short_name: row[:subject_short_name],
        activity_type_name: row[:activity_type_name],
        room_number: row[:room_number]&.to_s,
        room_name: row[:room_name],
        additional_rooms: Array(row[:additional_rooms]).map { |room| additional_room_label(room) }.compact,
        group_display_name: row[:group_display_name],
        teachers: Array(row[:teachers]).map { |teacher| teacher_ref(teacher) },
        status: row[:status],
        subgroup_number: row[:subgroup_number].to_i,
        state: row[:state],
        original_date: row[:original_date]&.to_s.presence,
        transfer_reason: row[:transfer_reason]
      )
    end

    def self.teacher_ref(row)
      teacher = row.transform_keys(&:to_sym)
      { id: teacher[:id].to_s, name: display_teacher_name(teacher) }
    end

    # additional_rooms rows are {id:, name:, number:} objects (confirmed
    # against apps/api_geteway/lib/api_geteway/queries/schedule_grid.rb,
    # read read-only), not plain strings -- same number-over-name preference
    # as the primary room.
    def self.additional_room_label(room)
      r = room.transform_keys(&:to_sym)
      (r[:number].presence || r[:name]).presence&.to_s
    rescue NoMethodError
      nil
    end

    def self.display_teacher_name(teacher)
      initials = [teacher[:first_name], teacher[:middle_name]].compact.reject(&:empty?).map { |part| "#{part[0]}." }
      [teacher[:last_name], *initials].compact.join(" ").strip
    end

    # Both upstream time formats ("08:30:00" and "2026-06-27 08:30:00 +0000")
    # contain exactly one HH:MM substring, so a regex sidesteps parsing two
    # different formats.
    def self.extract_time(value)
      value.to_s[/\d{2}:\d{2}/].to_s
    end

    def rooms
      primary = room_number.presence || room_name
      ([primary, *additional_rooms]).compact.uniq
    end

    def label
      subject_short_name.presence || subject_name
    end

    def added? = %w[moved_in holiday_makeup].include?(state)

    def removed? = state == "cancelled"

    # "" rather than nil so a view can interpolate it into a class list without
    # a conditional.
    def state_class
      return "is-added" if added?
      return "is-removed" if removed?

      ""
    end

    def visible_for_subgroup?(filter) = self.class.visible_for_subgroup?(subgroup_number, filter)
  end
end
