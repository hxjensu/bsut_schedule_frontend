# frozen_string_literal: true

module Policies
  # Decides which lookup entry points a visitor may reach. The auditorium
  # directory is shown only after authentication.
  #
  # The view renders exactly what this returns, so an ungranted floor is absent
  # from the DOM rather than hidden with CSS.
  module HomeFloors
    PUBLIC = [
      { target: :group,   index: 2, path: "/group" },
      { target: :teacher, index: 1, path: "/teacher" }
    ].freeze

    AUTHORIZED = [
      { target: :group,   index: 3, path: "/group" },
      { target: :teacher, index: 2, path: "/teacher" },
      { target: :room,    index: 1, path: "/room" }
    ].freeze

    module_function

    def call(account:)
      account ? AUTHORIZED : PUBLIC
    end
  end
end
