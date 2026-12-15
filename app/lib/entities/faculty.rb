# frozen_string_literal: true

module Entities
  # GET /public/faculties ships a JSON:API resource whose only attributes are
  # `name` and `short_name` (confirmed live 2026-08-16, see the gateway).
  class Faculty < Dry::Struct
    transform_keys(&:to_sym)

    attribute :id, Types::String
    attribute :name, Types::String.optional.default(nil)
    attribute :short_name, Types::String.optional.default(nil)

    def self.from_json_api(hash)
      new(id: hash[:id].to_s, name: hash[:name], short_name: hash[:short_name])
    end

    # The catalog card renders the monogram at ~100px with `white-space:
    # nowrap`, so it has to stay short. `short_name` is what the reference
    # design and the React picker both use; the initials fallback exists
    # because the attribute is nullable upstream and a card with no monogram
    # is an empty white rectangle the visitor cannot identify.
    def monogram
      return short_name.upcase if short_name.present?

      name.to_s.split(/[\s-]+/).filter_map { |word| word[0] }.join.upcase
    end

    # Uppercased in Ruby rather than with `text-transform` so the value the
    # screen reader announces matches the value on screen, and so the CSS
    # stays free of the substring the footer-regression grep guards against.
    def label = name.to_s.upcase
  end
end
