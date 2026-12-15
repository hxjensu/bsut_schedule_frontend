# frozen_string_literal: true

module Presenters
  # The guide is the only page in this service with no upstream resource: its
  # six leaflets are fixed instructional copy in ru.yml. So this is
  # deliberately NOT a Presenters::Base subclass -- there is no Result to wrap,
  # nothing that can be stale and nothing that can fail, and inheriting
  # `data`/`stale?`/`failed?` would advertise states this page cannot reach.
  #
  # What it does own is the one thing the view must not re-derive: the book's
  # physical structure. The book is three double-sided sheets, and the 3D flip
  # transform targets `.book-sheet`, not the individual page -- so the pairing
  # (front = 2i, back = 2i + 1) has to be exactly this or the animation moves
  # the wrong element. Keeping it here means the view loops over sheets it was
  # handed instead of doing index arithmetic in ERB, and adding or removing a
  # leaflet is a change to PAGE_COUNT plus one partial plus one locale block.
  class GuidePages
    PAGE_COUNT = 6
    SHEET_COUNT = (PAGE_COUNT / 2.0).ceil

    # `number` is the printed two-digit numeral and `scope` the page's locale
    # prefix. Both are derived from `index` rather than stored per page, so the
    # numeral printed on a leaflet cannot disagree with its position in the
    # book and a locale block cannot be wired to the wrong page.
    Page = Struct.new(:index, keyword_init: true) do
      def number = format("%02d", index + 1)

      def partial = "guides/page_#{index}"

      def scope = "guide_page.pages.p#{index}"

      # Lets a partial write t(page.key(:section)) instead of interpolating the
      # prefix at every one of its dozen-odd call sites.
      def key(name) = "#{scope}.#{name}"
    end

    Sheet = Struct.new(:index, :front, :back, keyword_init: true)

    def sheets
      @sheets ||= Array.new(SHEET_COUNT) do |i|
        Sheet.new(index: i, front: page(i * 2), back: page(i * 2 + 1))
      end
    end

    def pages = sheets.flat_map { |sheet| [sheet.front, sheet.back] }.compact

    def page_count = PAGE_COUNT

    # The left placeholder's range label ("01—06"), i.e. what the closed book
    # says it contains. Derived so it tracks PAGE_COUNT.
    def range_label = "#{pages.first.number}—#{pages.last.number}"

    private

    # An odd PAGE_COUNT would leave the last sheet's back blank rather than
    # drop the sheet, which is what a real book does.
    def page(index)
      return nil if index >= PAGE_COUNT

      Page.new(index: index)
    end
  end
end
