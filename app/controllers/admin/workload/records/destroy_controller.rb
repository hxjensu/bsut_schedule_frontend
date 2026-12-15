# frozen_string_literal: true

module Admin
  module Workload
    module Records
      class DestroyController < MutationController
        def destroy
          result = Operations::Admin::DeleteWorkloadRecord.new.call(
            access_token: token_store.access_token, account: current_account,
            requirement_id: params[:requirement_id]
          )
          finish(result, success_key: "admin.workload.mutations.deleted")
        end
      end
    end
  end
end
