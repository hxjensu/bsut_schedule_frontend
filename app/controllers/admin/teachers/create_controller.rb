# frozen_string_literal: true

module Admin
  module Teachers
    class CreateController < MutationController
      def create
        attributes = teacher_params
        kafedra_ids = Array(params[:kafedra_ids]).filter_map { |value| positive_integer(value) }.uniq.first(10)
        result = gateway.create_teacher(
          access_token: token_store.access_token,
          attributes:,
          kafedra_ids:
        )
        finish_mutation(result, success_key: "admin.teachers.mutations.created", context_query: teacher_name,
                        draft: attributes.merge(kafedra_ids:), reopen: true)
      end

      private

      def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
      def teacher_params = params.require(:teacher).permit(:last_name, :first_name, :middle_name, :post_id, :academic_degree_id, :academic_title_id, :sovmestitel).to_h.symbolize_keys
      def teacher_name = teacher_params.values_at(:last_name, :first_name, :middle_name).join(" ").strip
    end
  end
end
