# frozen_string_literal: true

module Presenters
  # Backs GET /group -- the faculty catalog grid -- and is reused by
  # Presenters::FacultyDetail, which needs the same list for the carousel's
  # neighbours and dots. `result:` exists for that reuse: the detail panel has
  # already paid for the call (fanned out by
  # Operations::FacultyCatalogWithGroups) and must not fire a second one.
  class FacultyCatalog < Base
    def initialize(result: nil, gateway: ScheduleWeb::Container["gateways.faculties"])
      super(result || gateway.index)
    end

    def faculties
      # No .symbolize_keys needed despite Resilience::StaleCache's JSON round
      # trip: Entities::Faculty declares transform_keys(&:to_sym), so a
      # string-keyed cache hit and a symbol-keyed cache miss both construct.
      @faculties ||= Array(data).map { |row| Entities::Faculty.new(row) }
    end

    def empty? = !failed? && faculties.empty?

    def find(faculty_id) = faculties.find { |faculty| faculty.id == faculty_id.to_s }

    def index_of(faculty_id) = faculties.index { |faculty| faculty.id == faculty_id.to_s }

    # Cyclic, matching the React picker's `(current + direction + length) %
    # length`. Returns nil for a catalog too small to cycle so the view can
    # drop the arrows entirely rather than render two controls that navigate
    # to the page they are already on.
    def neighbour(faculty_id, offset)
      return nil if faculties.size < 2

      position = index_of(faculty_id)
      return nil if position.nil?

      faculties[(position + offset) % faculties.size]
    end
  end
end
