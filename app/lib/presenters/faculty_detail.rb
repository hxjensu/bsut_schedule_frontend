# frozen_string_literal: true

module Presenters
  # Backs GET /group/:faculty_id -- the opened detail panel. Two upstream
  # reads (the catalog, this faculty's groups) fanned out by
  # Operations::FacultyCatalogWithGroups and wrapped independently, so a
  # degraded groups list still leaves a usable carousel and vice versa.
  class FacultyDetail
    attr_reader :catalog, :groups_region, :faculty_id, :requested_course

    def initialize(faculty_id:, course: nil, date: nil,
                   operation: Operations::FacultyCatalogWithGroups.new)
      @faculty_id = faculty_id.to_s
      @requested_course = course.presence&.to_i
      catalog_result, groups_result = operation.call(faculty_id: @faculty_id, date: date)
      @catalog = FacultyCatalog.new(result: catalog_result)
      @groups_region = Base.new(groups_result)
    end

    def faculty = catalog.find(faculty_id)

    def found? = !catalog.failed? && faculty.present?

    def faculties = catalog.faculties

    def active_index = catalog.index_of(faculty_id)

    def previous_faculty = catalog.neighbour(faculty_id, -1)

    def next_faculty = catalog.neighbour(faculty_id, 1)

    # Grouped by course ascending, mirroring `groupByCourse` in the React
    # picker. => [[course, [row, ...]], ...]
    def groups_by_course
      @groups_by_course ||= rows.group_by { |row| row[:course].to_i }.sort_by(&:first)
    end

    def courses = groups_by_course.map(&:first)

    # The course whose groups are revealed on first paint. Only a course that
    # actually exists in this faculty is honoured, so a hand-edited ?course=
    # cannot produce a selected-but-empty state.
    def active_course = courses.include?(requested_course) ? requested_course : nil

    # No groups at all for the anchor date. Distinct from a failed fetch: the
    # endpoint returns groups whose own semester window contains today, so an
    # empty array is a normal, expected answer.
    def empty? = !groups_region.failed? && rows.empty?

    def group_label(row) = "#{row[:speciality_name]}-#{row[:course]}#{row[:funding_basis] == "paid" ? "2" : "1"}"

    def group_id(row) = row[:group_semester_id].to_s

    private

    # Resilience::StaleCache round-trips through JSON, so a cache hit hands
    # back string keys where the gateway block built symbols on a miss.
    # Symbolizing on read is what makes both paths behave the same.
    def rows
      return @rows if defined?(@rows)

      payload = groups_region.data
      @rows = payload.nil? ? [] : Array(payload.deep_symbolize_keys[:groups]).map(&:deep_symbolize_keys)
    end
  end
end
