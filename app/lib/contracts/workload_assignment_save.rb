# frozen_string_literal: true

require "dry/validation"

module Contracts
  class WorkloadAssignmentSave < Dry::Validation::Contract
    params do
      optional(:faculty_id).filled(:integer, gt?: 0)
      required(:semester_id).filled(:integer, gt?: 0)
      required(:kafedra_id).filled(:integer, gt?: 0)
      required(:requirement_id).filled(:integer, gt?: 0)
      optional(:teacher_on_kafedra_id).maybe(:integer, gt?: 0)
      optional(:room_id).maybe(:integer, gt?: 0)
      optional(:teacher_on_kafedra_ids).array(:integer).each(gt?: 0)
      optional(:room_ids).array(:integer).each(gt?: 0)
    end

  end
end
