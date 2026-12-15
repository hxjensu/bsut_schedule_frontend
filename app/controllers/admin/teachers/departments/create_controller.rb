# frozen_string_literal: true

module Admin
  module Teachers
    module Departments
      class CreateController < MutationController
        def create
          result = Operations::Admin::ChangeTeacherDepartment.new.add(
            access_token: token_store.access_token, account: current_account,
            params: params.permit(:teacher_id, :kafedra_id).to_h
          )
          finish_mutation(result, success_key: "admin.teachers.departments.added")
        end
      end
    end
  end
end
