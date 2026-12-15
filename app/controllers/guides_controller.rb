# frozen_string_literal: true

# The instructional guide: six fixed leaflets bound as a drag-flippable book.
#
# This is the one public page with no upstream call. There is no gateway, no
# Resilience::Call key and no degraded state to render, because there is
# nothing to fetch -- every string on it is reviewed copy in ru.yml and every
# table on it is an illustrative mockup, not live schedule data. Consequently
# there is no `before_action :require_account` either: nothing here is scoped
# to an account, so nothing here can leak between accounts.
#
# Not to be confused with shared/_guide_dialog, the floor-picker shortcut on
# the home page. The two share the word "guide" and nothing else.
class GuidesController < ApplicationController
  def index
    @page = Presenters::GuidePages.new
  end
end
