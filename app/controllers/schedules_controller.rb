# frozen_string_literal: true

# GET /schedule?group=<group_semester_id>&date=&week=&day=&subgroup=
#
# The group timetable. Group mode only -- the React page this replaces also
# served ?teacher= and ?room=, but both of those already have dedicated Rails
# record pages that embed their own schedule section, so there is nothing left
# for this route to do for them.
#
# A missing or unknown group answers 404 with the page's own not-found copy,
# following TeachersController#show rather than redirecting: a hand-edited or
# stale URL should say what is wrong, not silently bounce somewhere else.
class SchedulesController < ApplicationController
  def show
    @page = Presenters::GroupSchedule.new(
      group_semester_id: params[:group], date: params[:date],
      week_param: params[:week], day_param: params[:day], subgroup_param: params[:subgroup],
      mode_param: params[:mode], period_param: params[:period]
    )
    render status: (@page.found? ? :ok : :not_found)
  end
end
