# frozen_string_literal: true

class TeachersController < ApplicationController
  PER_PAGE = 12

  def index
    @page = Presenters::TeacherSearch.new(
      query: params[:query],
      page: safe_page,
      per_page: PER_PAGE
    )
  end

  def show
    @page = Presenters::TeacherRecord.new(
      teacher_id: params[:id], date: params[:date], week_param: params[:week], day_param: params[:day],
      mode_param: params[:mode]
    )
    render status: (@page.found? ? :ok : :not_found)
  end

  private

  def safe_page
    [params[:page].to_i, 1].max
  end
end
