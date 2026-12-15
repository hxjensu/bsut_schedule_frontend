# frozen_string_literal: true

class Current < ActiveSupport::CurrentAttributes
  attribute :request_id, :refresh_result
end
