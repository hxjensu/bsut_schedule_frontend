# frozen_string_literal: true

module Passwords
  class EditController < BaseController
    def show
      @continue_path = consume_return_to if flash[:notice].present?
      if [nil, root_path, password_path].include?(@continue_path)
        @continue_path = Policies::AccountDestination.call(account: current_account)
      end
      render_form
    end
  end
end
