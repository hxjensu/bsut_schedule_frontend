# frozen_string_literal: true

module Resilience
  # The three states every presenter must handle. Modelling staleness in the
  # type — rather than as a nullable timestamp beside the data — makes it
  # impossible to render cached data without deciding what to say about its age.
  module Outcome
    Fresh = Struct.new(:data, keyword_init: true) do
      def stale? = false
      def cached_at = nil
    end

    Stale = Struct.new(:data, :cached_at, keyword_init: true) do
      def stale? = true
    end
  end
end
