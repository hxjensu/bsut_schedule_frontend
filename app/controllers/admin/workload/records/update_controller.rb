# frozen_string_literal: true

module Admin
  module Workload
    module Records
      class UpdateController < MutationController
        def update
          result = Operations::Admin::UpdateWorkloadRecord.new.call(
            access_token: token_store.access_token, account: current_account,
            params: params.permit(:requirement_id, :subject_id, :activity_type_id, :hours_assigned,
                                  :hours_per_event, :split_strategy, :semester_id, :kafedra_id,
                                  matching_requirement_ids: []).to_h
          )
          finish(result, success_key: "admin.workload.mutations.updated")
        end
      end
    end
  end
end
