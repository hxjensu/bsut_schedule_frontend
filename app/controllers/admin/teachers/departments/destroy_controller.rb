# frozen_string_literal: true

module Admin
  module Teachers
    module Departments
      class DestroyController < MutationController
        def destroy
          result = Operations::Admin::ChangeTeacherDepartment.new.remove(
            access_token: token_store.access_token, account: current_account,
            params: params.permit(:teacher_id, :membership_id).to_h
          )
          finish_mutation(result, success_key: "admin.teachers.departments.removed")
        end
      end
    end
  end
end
