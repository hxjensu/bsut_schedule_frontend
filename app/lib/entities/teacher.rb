# frozen_string_literal: true

module Entities
  class Teacher < Dry::Struct
    transform_keys(&:to_sym)

    attribute :id, Types::String
    attribute :surname,     Types::String.optional.default(nil)
    attribute :name,        Types::String.optional.default(nil)
    attribute :patronymic,  Types::String.optional.default(nil)
    attribute :post_name,   Types::String.optional.default(nil)
    # Sourced from the same /public/teachers row -- used by the record page's
    # field list. Absent from the search-card view, which only reads
    # display_name/post_name, so these default to nil there without harm.
    attribute :academic_degree_name, Types::String.optional.default(nil)
    attribute :academic_title_name,  Types::String.optional.default(nil)

    # api_geteway's teacher resource ships last_name/first_name/middle_name
    # attributes (confirmed against a live GET /public/teachers response) --
    # not surname/name/patronymic. The old mapping read fields that never
    # existed, so every teacher rendered with a blank display_name.
    def self.from_json_api(hash)
      new(
        id: hash[:id],
        surname: hash[:last_name], name: hash[:first_name], patronymic: hash[:middle_name],
        post_name: hash.dig(:post, :name),
        academic_degree_name: hash.dig(:academic_degree, :name),
        academic_title_name: hash.dig(:academic_title, :name)
      )
    end

    # "Иванов И. И." — surname in full, initials abbreviated.
    def display_name
      initials = [name, patronymic].compact.reject(&:empty?).map { |part| "#{part[0]}." }
      [surname, *initials].compact.join(" ").strip
    end
  end
end
