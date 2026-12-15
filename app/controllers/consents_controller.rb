# frozen_string_literal: true

class ConsentsController < ApplicationController
  # Cookie acceptance is deferred. A form left in a browser's page cache must
  # not record a new choice or grant optional categories after its removal.
  def create
    head :gone
  end
end
