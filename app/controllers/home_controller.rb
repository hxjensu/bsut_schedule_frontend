# frozen_string_literal: true

class HomeController < ApplicationController
  def index
    @page = Presenters::HomePage.new(account: current_account)
  end
end
