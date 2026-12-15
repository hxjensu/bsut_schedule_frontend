# frozen_string_literal: true

require "dry/validation"

module Contracts
  class ScheduleEventUpdate < Dry::Validation::Contract
    params do
      required(:event_id).filled(:integer, gt?: 0)
      required(:day_of_week).filled(:integer, included_in?: 1..6)
      required(:time_slot_id).filled(:integer, gt?: 0)
      required(:week_type_id).filled(:integer, gt?: 0)
      optional(:subgroup_number).filled(:integer, included_in?: 0..2)
      optional(:room_id).maybe(:integer, gt?: 0)
      optional(:status).filled(:string, included_in?: %w[scheduled modified cancelled])
      optional(:teacher_on_kafedra_ids).array(:integer)
      optional(:room_ids).array(:integer)
      optional(:specific_date).maybe(:date)
    end
  end
end
