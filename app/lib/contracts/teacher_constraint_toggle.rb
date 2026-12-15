# frozen_string_literal: true

require "dry/validation"

module Contracts
  class TeacherConstraintToggle < Dry::Validation::Contract
    params do
      required(:teacher_id).filled(:integer, gt?: 0)
      required(:semester_id).filled(:integer, gt?: 0)
      required(:time_slot_id).filled(:integer, gt?: 0)
      required(:week_type_id).filled(:integer, gt?: 0)
      required(:day_of_week).filled(:integer, included_in?: 1..6)
      optional(:query).maybe(:string)
    end
  end
end
