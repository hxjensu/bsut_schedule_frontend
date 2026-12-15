# frozen_string_literal: true

module Admin
  module Teachers
    class UpdateController < MutationController
      def update
        attributes = params.permit(:teacher_id, :last_name, :first_name, :middle_name, :post_id,
                                   :academic_degree_id, :academic_title_id, :sovmestitel).to_h
        submitted_attributes = attributes.dup
        attributes.delete("middle_name") if attributes["middle_name"].blank?

        result = Operations::Admin::UpdateTeacher.new.call(
          access_token: token_store.access_token, account: current_account,
          params: attributes
        )
        identity_query = [attributes["last_name"], attributes["first_name"]].compact.join(" ").presence
        finish_mutation(result, success_key: "admin.teachers.profile.updated",
                        context_query: result.success? ? identity_query : nil,
                        draft: submitted_attributes.except("teacher_id"), draft_key: :teacher_profile_draft)
      end
    end
  end
end
