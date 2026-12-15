# frozen_string_literal: true

require "dry/validation"

module Contracts
  class TeacherDepartmentChange < Dry::Validation::Contract
    params do
      required(:teacher_id).filled(:integer, gt?: 0)
      optional(:kafedra_id).filled(:integer, gt?: 0)
      optional(:membership_id).filled(:integer, gt?: 0)
    end
  end
end
