# frozen_string_literal: true

class RoomOccupancyController < ApplicationController
  before_action :require_account
  before_action :ensure_fresh_token

  PER_PAGE = 20

  def show
    @date = parse_date(params[:date])
    @selected_room_ids = normalized_ids(params[:room_ids])
    @rooms_page = Presenters::RoomSearch.new(query: params[:query], page: safe_page, per_page: PER_PAGE)
    result = if @selected_room_ids.any?
               Operations::PublicRoomOccupancy.new.call(room_ids: @selected_room_ids, date: @date.iso8601)
             end
    @occupancy = Presenters::RoomOccupancy.new(result:, date: @date, room_ids: @selected_room_ids) if result
  end

  private

  def parse_date(value)
    Date.iso8601(value.to_s)
  rescue ArgumentError, TypeError
    Date.current
  end

  def normalized_ids(values)
    Array(values).filter_map do |value|
      id = Integer(value, exception: false)
      id if id&.positive?
    end.uniq.first(20)
  end

  def safe_page
    [params[:page].to_i, 1].max
  end
end
