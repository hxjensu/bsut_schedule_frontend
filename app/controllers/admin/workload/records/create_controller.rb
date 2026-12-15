# frozen_string_literal: true

module Admin
  module Workload
    module Records
      class CreateController < MutationController
        def create
          result = Operations::Admin::CreateWorkloadRecord.new.call(
            access_token: token_store.access_token, account: current_account,
            params: params.permit(:faculty_id, :semester_id, :kafedra_id, :subject_id,
                                  :activity_type_id, :hours_assigned, :hours_per_event,
                                  :split_strategy,
                                  group_ids: []).to_h
          )
          finish(result, success_key: "admin.workload.mutations.created", preserve_creation_form: true)
        end
      end
    end
  end
end
