# frozen_string_literal: true

module Presenters
  class HomePage
    def initialize(account:)
      @account = account
    end

    def floors = Policies::HomeFloors.call(account: @account)
  end
end
