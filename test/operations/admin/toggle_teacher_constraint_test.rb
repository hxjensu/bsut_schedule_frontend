# frozen_string_literal: true

require "test_helper"

class ToggleTeacherConstraintTest < ActiveSupport::TestCase
  Account = Struct.new(:role)

  class UnexpectedGateway
    def method_missing(*)
      raise "gateway must not be called for a forbidden account"
    end

    def respond_to_missing?(*);
      true
    end
  end

  test "rejects staff roles that cannot edit teacher availability before calling the gateway" do
    operation = Operations::Admin::ToggleTeacherConstraint.new(gateway: UnexpectedGateway.new)

    result = operation.call(access_token: "unused", account: Account.new("scheduler"), params: {})

    assert_predicate result, :failure?
    assert_equal :forbidden, result.failure
  end
end
