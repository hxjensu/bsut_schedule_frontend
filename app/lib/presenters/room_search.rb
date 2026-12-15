# frozen_string_literal: true

module Presenters
  # Backs GET /room. `/public/rooms` now takes `q` (min 2 chars), matching the
  # teachers endpoint. Unlike TeacherSearch this needs no client-side slicing:
  # room search paginates in SQL, so a filtered result set pages correctly on
  # its own -- see Gateways::Portal::RoomsGateway.
  class RoomSearch < Base
    attr_reader :query, :page, :per_page

    def initialize(query: nil, page:, per_page:, gateway: Gateways::Portal::RoomsGateway.new)
      @query = query.to_s.strip
      @page = page
      @per_page = per_page

      super(gateway.index(query: @query, page: @page, per_page: @per_page))
    end

    def rooms
      Array(data).map { |row| Entities::Room.new(row) }
    end

    def empty? = !failed? && rooms.empty?

    def prev_page? = page > 1

    def next_page? = Array(data).size == per_page
  end
end
