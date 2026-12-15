# frozen_string_literal: true

module Entities
  class AuditLog < Dry::Struct
    transform_keys(&:to_sym)

    attribute :id, Types::String
    attribute :user_id, Types::String.optional.default(nil)
    attribute :action, Types::String
    attribute :entity_type, Types::String
    attribute :entity_id, Types::Integer.optional.default(nil)
    attribute :before_data, Types::Hash.optional.default(nil)
    attribute :after_data, Types::Hash.optional.default(nil)
    attribute :ip_address, Types::String.optional.default(nil)
    attribute :created_at, Types::String

    def self.from_json_api(row)
      values = row.transform_keys(&:to_sym)
      new(
        id: values[:id].to_s, user_id: values[:user_id]&.to_s,
        action: values[:action].to_s, entity_type: values[:entity_type].to_s,
        entity_id: values[:entity_id]&.to_i,
        before_data: object_snapshot(values[:before_data]),
        after_data: object_snapshot(values[:after_data]),
        ip_address: values[:ip_address]&.to_s, created_at: values[:created_at].to_s
      )
    end

    def self.object_snapshot(value)
      parsed = value.is_a?(String) ? JSON.parse(value) : value
      parsed.is_a?(Hash) ? parsed : nil
    rescue JSON::ParserError, TypeError
      nil
    end
  end
end
