# frozen_string_literal: true

class RoomsController < ApplicationController
  before_action :require_account, only: :show
  before_action :ensure_fresh_token, only: :show

  PER_PAGE = 12

  def index
    @page = Presenters::RoomSearch.new(query: params[:query], page: safe_page, per_page: PER_PAGE)
  end

  def show
    @page = Presenters::RoomRecord.new(
      room_id: params[:id], date: params[:date], week_param: params[:week], day_param: params[:day],
      account: current_account, access_token: token_store.access_token
    )
    return render plain: "Не удалось загрузить календарь недель. Повторите попытку.", status: :service_unavailable if @page.parity_failure
    render status: (@page.found? ? :ok : :not_found)
  end

  private

  def safe_page
    [params[:page].to_i, 1].max
  end
end
