# frozen_string_literal: true

module Presenters
  # Keeps the public occupancy view tolerant of the approved plain response
  # shape while leaving domain expansion to the API. A room row contains its
  # room identity and event/reservation collections; optional `slots` are
  # passed through when the API supplies them so free slots can be labelled.
  class RoomOccupancy < Base
    Room = Data.define(:id, :label, :building)
    Entry = Data.define(:kind, :start_time, :end_time, :label, :detail, :occupied)

    attr_reader :date, :room_ids

    def initialize(result:, date:, room_ids:)
      super(result)
      @date = date
      @room_ids = room_ids
    end

    def rooms
      return [] unless data

      rows.filter_map do |row|
        room = hash(row[:room])
        id = room[:id].to_i
        next unless id.positive?

        Room.new(
          id:, label: [room[:name], room[:number]].compact_blank.join(" · ").presence || "Аудитория",
          building: room[:building_name].presence || room[:building_number]
        )
      end
    end

    def entries_for(room_row)
      row = rows.find { |candidate| hash(hash(candidate)[:room])[:id].to_i == room_row.id }
      return [] unless row

      event_entries(row).concat(reservation_entries(row)).sort_by { |entry| entry.start_time.to_s }
    end

    def slots_for(room_row)
      row = rows.find { |candidate| hash(hash(candidate)[:room])[:id].to_i == room_row.id }
      return [] unless row

      occupied_by_slot = (event_entries(row) + reservation_entries(row)).index_by do |entry|
        [entry.start_time, entry.end_time]
      end
      Array(row[:slots]).map do |slot|
        item = hash(slot)
        time_slot = hash(item[:time_slot])
        key = [time(time_slot[:start_time]), time(time_slot[:end_time])]
        entry = occupied_by_slot[key]
        Entry.new(kind: entry&.kind || :free, start_time: key.first, end_time: key.last,
                  label: entry&.label || "Свободно", detail: entry&.detail, occupied: entry&.occupied || false)
      end
    end

    def free_day?(room_row) = entries_for(room_row).none?(&:occupied)

    private

    def rows = Array(data.deep_symbolize_keys[:data]).map { |row| hash(row) }

    def event_entries(row)
      Array(row[:events]).map do |event|
        item = hash(event)
        slot = hash(item[:time_slot])
        Entry.new(kind: :lesson, start_time: time(slot[:start_time]), end_time: time(slot[:end_time]),
                  label: item[:subject_name].presence || "Занятие",
                  detail: [hash(item[:student_group])[:display_name], teacher_names(item[:teachers])].compact_blank.join(" · "), occupied: true)
      end
    end

    def reservation_entries(row)
      Array(row[:reservations]).map do |reservation|
        item = hash(reservation)
        slot = hash(item[:time_slot])
        Entry.new(kind: :reservation, start_time: time(slot[:start_time]), end_time: time(slot[:end_time]),
                  label: item[:purpose].presence || "Бронирование", detail: hash(item[:teacher])[:full_name].to_s, occupied: true)
      end
    end

    def teacher_names(teachers)
      Array(teachers).filter_map { |teacher| hash(teacher)[:full_name].presence || hash(teacher)[:display_name].presence }.join(", ").presence
    end

    def time(value) = value.to_s[/\d{2}:\d{2}/] || value.to_s.presence || "—"
    def hash(value) = value.is_a?(Hash) ? value.deep_symbolize_keys : {}
  end
end
