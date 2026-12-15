# frozen_string_literal: true

require "dry/validation"

module Contracts
  class TeacherUpdate < Dry::Validation::Contract
    params do
      required(:teacher_id).filled(:integer, gt?: 0)
      optional(:last_name).filled(:string, max_size?: 50)
      optional(:first_name).filled(:string, max_size?: 50)
      optional(:middle_name).filled(:string, max_size?: 50)
      optional(:post_id).filled(:integer, gteq?: 0)
      optional(:academic_degree_id).filled(:integer, gteq?: 0)
      optional(:academic_title_id).filled(:integer, gteq?: 0)
      optional(:sovmestitel).filled(:integer, included_in?: 0..1)
    end
  end
end
