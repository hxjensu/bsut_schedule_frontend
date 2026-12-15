# frozen_string_literal: true

module Admin
  module Workload
    module Assignments
      class SaveController < MutationController
        def create
          result = Operations::Admin::SaveWorkloadAssignment.new.call(
            access_token: token_store.access_token, account: current_account,
            params: params.permit(:faculty_id, :semester_id, :kafedra_id, :requirement_id,
                                  :teacher_on_kafedra_id, :room_id, :subject_q, :room_q,
                                  teacher_on_kafedra_ids: [], room_ids: [], groups: []).to_h
          )
          finish(result, success_key: "admin.workload.mutations.assignment_saved")
        end
      end
    end
  end
end
