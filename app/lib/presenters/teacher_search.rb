# frozen_string_literal: true

module Presenters
  # Backs GET /teacher. Wraps a Resilience Result the same way Base does, plus
  # the pagination bookkeeping the view needs to build Prev/Next links: the
  # portal index endpoint returns no total count (see Task 4 gateway), so
  # "is there a next page" can only be inferred from "did this page come back
  # full".
  class TeacherSearch < Base
    attr_reader :query, :page, :per_page

    def initialize(query:, page:, per_page:, gateway: Gateways::Portal::TeachersGateway.new)
      @query = query.to_s.strip
      @page = page
      @per_page = per_page

      super(gateway.index(query: @query, page: @page, per_page: @per_page))
    end

    def teachers
      paged_rows.map { |row| Entities::Teacher.new(row) }
    end

    def empty? = !failed? && teachers.empty?

    def prev_page? = page > 1

    def next_page?
      return Array(data).size == per_page if query.blank?

      Array(data).size > page * per_page
    end

    private

    # Portal::Actions::Teachers::Index (api_geteway) ignores page/per_page
    # entirely once `q` is present -- it calls repo.search_by_fio(q), ignoring
    # the pagination branch used for the unfiltered browse case, and returns
    # every match in one response (confirmed by reading
    # slices/portal/{actions,repos}/teachers/*.rb and live requests). Browsing
    # (blank query) is genuinely paginated server-side, so it is returned
    # as-is; a search response is a full result set that must be sliced here
    # or every match would render on page 1 with Prev/Next never appearing.
    def paged_rows
      rows = Array(data)
      return rows if query.blank?

      rows[((page - 1) * per_page), per_page] || []
    end
  end
end
