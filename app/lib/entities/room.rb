# frozen_string_literal: true

module Entities
  class Room < Dry::Struct
    transform_keys(&:to_sym)

    attribute :id, Types::String
    attribute :number,          Types::String.optional.default(nil)
    attribute :name,            Types::String.optional.default(nil)
    attribute :building_number, Types::String.optional.default(nil)
    attribute :room_type_name,  Types::String.optional.default(nil)

    def self.from_json_api(hash)
      new(
        id: hash[:id], number: hash[:number]&.to_s, name: hash[:name],
        building_number: hash.dig(:building, :number)&.to_s,
        room_type_name: hash.dig(:room_type, :name)
      )
    end

    def display_number = number.presence || name.to_s
  end
end
