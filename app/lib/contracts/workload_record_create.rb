# frozen_string_literal: true

require "dry/validation"

module Contracts
  class WorkloadRecordCreate < Dry::Validation::Contract
    params do
      required(:faculty_id).filled(:integer, gt?: 0)
      required(:semester_id).filled(:integer, gt?: 0)
      required(:kafedra_id).filled(:integer, gt?: 0)
      required(:group_ids).array(:integer, min_size?: 1).each(gt?: 0)
      required(:subject_id).filled(:integer, gt?: 0)
      required(:activity_type_id).filled(:integer, gt?: 0)
      required(:hours_assigned).filled(:integer, gt?: 0)
      required(:hours_per_event).filled(:integer, gt?: 0)
      optional(:split_strategy).filled(:string, included_in?: %w[TOGETHER SEPARATE])
    end
  end
end
