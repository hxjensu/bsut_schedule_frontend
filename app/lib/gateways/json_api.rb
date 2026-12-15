# frozen_string_literal: true

module Gateways
  # Flattens a JSON:API document into plain hashes, resolving each
  # relationship from `included` and merging it under a symbol key. Entities
  # never see JSON:API structure.
  module JsonApi
    module_function

    def collection(document)
      data = document["data"] || []
      included = index_included(document["included"])
      data.map { |resource| flatten(resource, included) }
    end

    def resource(document)
      return nil unless document["data"]

      flatten(document["data"], index_included(document["included"]))
    end

    def flatten(resource, included)
      base = { id: resource["id"].to_s }.merge((resource["attributes"] || {}).symbolize_keys)

      (resource["relationships"] || {}).each do |name, relationship|
        ref = relationship.dig("data")
        next if ref.nil? || ref.is_a?(Array)

        related = included[[ref["type"], ref["id"].to_s]]
        base[name.to_sym] = related ? flatten(related, included) : nil
      end

      base
    end

    def index_included(included)
      (included || []).to_h { |item| [[item["type"], item["id"].to_s], item] }
    end
  end
end
