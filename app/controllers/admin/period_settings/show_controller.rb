# frozen_string_literal: true

module Admin
  module PeriodSettings
    class ShowController < ::Admin::BaseController
      include Bootstrap

      PERIODS = %w[semester lecture_week credit_week exam_session].freeze

      def show
        @faculty_id = positive_integer(params[:faculty_id])
        @group_ids = positive_integers(params[:groups])
        @faculties_result = gateway.faculties(access_token: token_store.access_token)
        @semesters_result = gateway.semesters(access_token: token_store.access_token)
        @faculties = catalog_rows(@faculties_result)
        @semesters = catalog_rows(@semesters_result)
        @semester_id = selected_semester_id(@semesters)
        @groups_result = gateway.groups(access_token: token_store.access_token, faculty_id: @faculty_id, semester_id: @semester_id) if @faculty_id && @semester_id
        @groups = @groups_result&.success? ? Array(@groups_result.value!.data).map { |row| decorate_group(row.deep_symbolize_keys) } : []
        available_group_ids = @groups.filter_map { |group| positive_integer(group[:group_semester_id]) }
        @group_ids &= available_group_ids
        requested_group_id = positive_integer(params[:group_id])
        @group_id = requested_group_id if requested_group_id && available_group_ids.include?(requested_group_id)
        @group_id ||= 0
        @periods_result = gateway.group_periods(access_token: token_store.access_token, group_semester_id: @group_id) if @group_id.positive?
        @periods_unavailable = @periods_result&.failure?
        @periods = @periods_result&.success? ? Array(@periods_result.value!.data).map(&:deep_symbolize_keys) : []
          @admin_react_bootstrap = react_admin_bootstrap
      end

      private

      def gateway = ScheduleWeb::Container["gateways.admin.schedule_workspace"]
      def catalog_rows(result)
        result.success? ? Array(result.value!.data).map(&:deep_symbolize_keys) : []
      end

      def decorate_group(group)
        return group if group[:display_name].present? || group[:group_name].present?

        code = group[:speciality_name].presence || "Группа"
        label = group[:course].to_i.positive? ? "#{code}-#{group[:course]}#{group[:funding_basis] == 'paid' ? '2' : '1'} · #{group[:course]} курс" : code
        group.merge(display_name: label.presence)
      end
      def selected_semester_id(semesters)
        requested = positive_integer(params[:semester_id])
        return requested if requested && semesters.any? { |semester| semester[:id].to_s == requested.to_s }

        resolve_admin_semester(semesters)
      end
      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end
      def positive_integers(values) = Array(values).filter_map { |value| positive_integer(value) }.uniq.first(300)
    end
  end
end
