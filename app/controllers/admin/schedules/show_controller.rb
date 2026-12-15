# frozen_string_literal: true

module Admin
  module Schedules
    class ShowController < Admin::BaseController
      def conflicts
        semester_id = positive_integer(params[:semester_id])
        faculty_id = positive_integer(params[:faculty_id])
        return render(json: { error: "invalid_context" }, status: :unprocessable_entity) unless semester_id && faculty_id

        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].analysis(
          access_token: token_store.access_token, semester_id:, faculty_id:
        )
        if result.failure?
          status = case result.failure
          when :session_expired then :unauthorized
          when :forbidden then :forbidden
          else :service_unavailable
          end
          return render json: { error: "analysis_unavailable" }, status:
        end

        findings = Array(result.value!.data["findings"]).filter_map do |finding|
          next unless finding.is_a?(Hash) && finding["severity"] == "error"

          { code: finding["code"].to_s, event_ids: Array(finding["event_ids"]).filter_map { |id| positive_integer(id) },
            date: finding["date"].presence }
        end
        render json: { findings: }
      end

      def show
        context = schedule_context
        result = Operations::Admin::LoadScheduleWorkspace.new.call(
          access_token: token_store.access_token, faculty_id: context[:faculty_id], semester_id: context[:semester_id],
          group_ids: context[:group_ids], slot: context[:slot], period: context[:period]
        )
        if result.failed_with?(:session_expired)
          token_store.clear
          session[:return_to] = request.fullpath
          return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
        end
        @schedule = Presenters::Admin::ScheduleWorkspace.new(
          result:, semester_id: result.semester_id, faculty_id: context[:faculty_id], group_ids: context[:group_ids],
          focus_group_id: context[:focus_group_id], faculty_query: context[:faculty_query], slot: context[:slot],
          event_id: params[:event], selected_load_id: positive_integer(params[:selected_load]), period: context[:period]
        )
        @can_review_teacher_wishes = current_account&.has_role?("super_admin") || current_account&.has_role?("scheduler")
        if params[:analysis].to_s == "1" && @schedule.semester_id && @schedule.faculty_id
          @analysis_result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].analysis(
            access_token: token_store.access_token, semester_id: @schedule.semester_id,
            faculty_id: @schedule.faculty_id
          )
          if @analysis_result.success?
            report = @analysis_result.value!.data
            @analysis_findings = Array(report["findings"])
            @analysis_coverage = report["coverage"] || {}
            @analysis_event_ids = @analysis_findings.flat_map { |item| Array(item["event_ids"]) }.map(&:to_i).uniq
          end
        end
        if params[:generation_run_id].present?
          @generation_result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].generation(
            access_token: token_store.access_token, id: params[:generation_run_id]
          )
          if @generation_result.success?
            @generation_run = @generation_result.value!.data.dig("data")
            @proposal_edit_draft = proposal_edit_draft(@generation_run)
            @existing_event_edit_draft = existing_event_edit_draft(@generation_run)
            @dated_event_edit_draft = dated_event_edit_draft(@generation_run)
          elsif @generation_result.failure == :session_expired
            token_store.clear
            session[:return_to] = request.fullpath
            return redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
          end
        end
        if params[:teacher_wishes].to_s == "1" && @schedule.semester_id
          if @can_review_teacher_wishes
            @teacher_wishes_result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].teacher_wishes(
              access_token: token_store.access_token, semester_id: @schedule.semester_id
            )
            return expired_session if @teacher_wishes_result.failure == :session_expired
            @teacher_wishes = @teacher_wishes_result.success? ? Array(@teacher_wishes_result.value!.data["data"]) : []
            if (wish_teacher_id = positive_integer(params[:teacher_id]))
              @teacher_wishes = @teacher_wishes.select { |wish| wish["teacher_id"].to_i == wish_teacher_id }
            end
          else
            @teacher_wishes_access_denied = true
          end
        end
        remember_admin_semester_id(result.semester_id)
          active_reviews = [params[:generation_run_id].present?, params[:analysis].to_s == "1", params[:teacher_wishes].to_s == "1"].count(true)
        @admin_react_bootstrap = if active_reviews > 1
          schedule_combined_review_react_bootstrap
        elsif params[:generation_run_id].present?
          schedule_generation_react_bootstrap
        elsif params[:analysis].to_s == "1"
          schedule_analysis_react_bootstrap
        elsif params[:teacher_wishes].to_s == "1"
          teacher_wishes_react_bootstrap
        else
          react_admin_bootstrap
        end
      end

      private

      def react_admin_bootstrap
        {
          page: "schedule",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          context: {
            semesterId: @schedule.semester_id, facultyId: @schedule.faculty_id,
            groupIds: @schedule.group_ids, focusGroupId: @schedule.focus_group_id, period: @schedule.period
          },
          catalog: {
            semesters: @schedule.semesters, faculties: @schedule.faculties, groups: @schedule.groups,
            slots: @schedule.time_slots, weeks: @schedule.week_type_options, periods: @schedule.period_options
          },
          groups: @schedule.selected_groups.map do |group|
            group.merge(
              load_failed: @schedule.group_load_failure?(group[:id]),
              grid_failed: @schedule.group_grid_failure?(group[:id]),
              events: @schedule.events(group[:id]), loads: @schedule.load_entries(group[:id])
            )
          end,
          selectedEvent: @schedule.selected_event, selectedLoad: @schedule.selected_load_entry,
          permissions: {
            canEditGroups: current_account.has_role?("super_admin") || current_account.has_role?("faculty_admin"),
            canCreateLessons: current_account.has_role?("super_admin") || current_account.has_role?("faculty_admin") || current_account.has_role?("scheduler"),
            canReviewWishes: current_account.has_role?("super_admin") || current_account.has_role?("scheduler"),
            canPublishSchedule: current_account.has_role?("super_admin") || current_account.has_permission?("schedule.publish")
          },
          state: { catalogFailed: @schedule.catalog_failure?, groupsFailed: @schedule.group_failure? },
          urls: {
            schedule: admin_schedule_path, planner: admin_schedule_planner_path, conflicts: admin_schedule_conflicts_path,
            generation: admin_schedule_generations_path, catalog: admin_schedule_planner_catalog_path,
          periodSettings: admin_operations_path,
            logout: session_path
          },
          feedback: { notice: flash[:notice], alert: flash[:alert] }
        }
      end

      def teacher_wishes_react_bootstrap
        {
          page: "schedule_teacher_wishes",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          semesterLabel: @schedule.selected_semester&.dig(:label),
          canReview: @can_review_teacher_wishes,
          accessDenied: !!@teacher_wishes_access_denied,
          loadFailed: @teacher_wishes_result&.failure? || false,
          wishes: Array(@teacher_wishes).map do |wish|
            wish.to_h.stringify_keys.merge(
              "proposals" => Array(wish["proposals"]),
              "findings" => Array(wish["findings"])
            )
          end,
          urls: {
            close: admin_schedule_path(@schedule.context_params),
            updateWishTemplate: admin_schedule_teacher_wish_path(
              wish_id: "__WISH_ID__", semester_id: @schedule.semester_id,
              faculty_id: @schedule.faculty_id, groups: @schedule.group_ids,
              teacher_id: positive_integer(params[:teacher_id])
            ),
            logout: session_path
          },
          csrfToken: form_authenticity_token
        }
      end

      def schedule_analysis_react_bootstrap
        day_labels = {
          "1" => "Понедельник", "2" => "Вторник", "3" => "Среда",
          "4" => "Четверг", "5" => "Пятница", "6" => "Суббота",
          "monday" => "Понедельник", "tuesday" => "Вторник", "wednesday" => "Среда",
          "thursday" => "Четверг", "friday" => "Пятница", "saturday" => "Суббота"
        }
        findings = Array(@analysis_findings).map do |finding|
          normalized = finding.to_h.stringify_keys
          lessons = Array(finding["lessons"]).map do |lesson|
            group_semester_id = positive_integer(lesson["group_semester_id"])
            time_label = lesson["time"].to_s[/\b\d{2}:\d{2}\b/] || lesson["time"].to_s
            location = if lesson["state"] == "moved_in" && lesson["original_date"].present?
              [time_label, "перенесено с #{lesson['original_date']}"].compact_blank.join(" · ")
            elsif lesson["date"].present?
              time_label
            else
              [day_labels[lesson["day_of_week"].to_s], time_label].compact_blank.join(" · ")
            end
            label = [lesson["group"], lesson["subject"], location].compact_blank.join(" · ")
            transfer_link = current_account&.has_role?("super_admin") && lesson["state"] == "moved_in" && lesson["original_date"].present? && lesson["date"].present?
            selected_groups = @schedule.group_ids
            if group_semester_id && !selected_groups.include?(group_semester_id)
              selected_groups = (selected_groups.reject { |id| id == @schedule.focus_group_id }.last(3) + [group_semester_id])
            end
            url = if transfer_link
              admin_transfers_path(semester_id: @schedule.semester_id, faculty_id: @schedule.faculty_id,
                                  group_semester_id:, left_date: lesson["original_date"], right_date: lesson["date"])
            else
              admin_schedule_path(@schedule.context_params(
                groups: selected_groups, focus_group: group_semester_id || @schedule.focus_group_id,
                event: lesson["id"], slot_group: nil, slot_day: nil, slot_time: nil, analysis: 1
              ))
            end
            { "label" => label, "url" => url }
          end
          normalized.merge("lessons" => lessons)
        end

        report = @analysis_result&.success? ? @analysis_result.value!.data : {}
        coverage = report["coverage"] || {}
        {
          page: "schedule_analysis",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          semesterLabel: @schedule.selected_semester&.dig(:label),
          requested: @analysis_result.present?, loadFailed: @analysis_result&.failure? || false,
          findings:,
          coverage: {
            checked_recurring_events: coverage["checked_recurring_events"].to_i,
            checked_exception_dates: coverage["checked_exception_dates"].to_i,
            skipped_dated_events: coverage["skipped_dated_events"].to_i
          },
          urls: { close: admin_schedule_path(@schedule.context_params), logout: session_path }
        }
      end

      def schedule_generation_react_bootstrap
        run_id = @generation_run&.dig("id") || params[:generation_run_id]
        context = { semester_id: @schedule.semester_id, faculty_id: @schedule.faculty_id, groups: @schedule.group_ids }.compact
        run_context = @schedule.context_params(generation_run_id: run_id)
        {
          page: "schedule_generation",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          semesterLabel: @schedule.selected_semester&.dig(:label),
          loadFailed: @generation_result&.failure? || false,
          permissions: {
            canEditDraft: current_account.has_role?("super_admin") || current_account.has_role?("faculty_admin") || current_account.has_role?("scheduler"),
            canPublish: current_account.has_role?("super_admin") || current_account.has_permission?("schedule.publish")
          },
          run: @generation_run&.to_h&.stringify_keys,
          proposalDraft: @proposal_edit_draft,
          existingEventDraft: @existing_event_edit_draft,
          datedEventDraft: @dated_event_edit_draft,
          urls: {
            close: admin_schedule_path(@schedule.context_params),
            progress: admin_schedule_generation_progress_path(run_id:),
            cancel: admin_schedule_generation_cancel_path(run_id:, **context),
            publish: admin_schedule_generation_publish_path(run_id:, **context),
            proposalTemplate: admin_schedule_generation_proposal_path(run_id:, proposal_key: "__PROPOSAL_KEY__", **context),
            unplacedTemplate: admin_schedule_generation_unplaced_lesson_path(
              run_id:, requirement_key: "__REQUIREMENT_KEY__", ordinal: "__ORDINAL__", subgroup: "__SUBGROUP__", **context
            ),
            existingEventTemplate: admin_schedule_generation_existing_event_path(run_id:, event_id: "__EVENT_ID__", **context),
            datedEventTemplate: admin_schedule_generation_dated_event_path(run_id:, event_id: "__EVENT_ID__", **context),
            editProposalPageTemplate: admin_schedule_path(run_context.merge(edit_proposal_key: "__PROPOSAL_KEY__")),
            editExistingEventPageTemplate: admin_schedule_path(run_context.merge(edit_existing_event_id: "__EVENT_ID__")),
            editDatedEventPageTemplate: admin_schedule_path(run_context.merge(edit_dated_event_id: "__EVENT_ID__", edit_dated_event_date: "__SOURCE_DATE__")),
            logout: session_path
          },
          csrfToken: form_authenticity_token,
          feedback: { notice: flash[:notice], alert: flash[:alert] }
        }
      end

      def schedule_combined_review_react_bootstrap
        sections = {
          wishes: params[:teacher_wishes].to_s == "1" ? teacher_wishes_react_bootstrap.except(:page, :account, :navigation) : nil,
          generation: params[:generation_run_id].present? ? schedule_generation_react_bootstrap.except(:page, :account, :navigation) : nil,
          analysis: params[:analysis].to_s == "1" ? schedule_analysis_react_bootstrap.except(:page, :account, :navigation) : nil
        }
        {
          page: "schedule_combined_review",
          account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
          navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
          urls: { logout: session_path },
          review: sections
        }
      end

      def schedule_context
        groups = Array(params[:groups]).filter_map { |value| positive_integer(value) }.uniq
        focus = positive_integer(params[:focus_group]) || groups.first
        group = positive_integer(params[:slot_group])
        day = positive_integer(params[:slot_day])
        time_slot = positive_integer(params[:slot_time])
        slot = { group_id: group, day:, time_slot_id: time_slot } if group && (1..6).cover?(day) && time_slot
        faculty_query = params[:faculty_query].to_s.strip.first(120)
        period = %w[semester lecture_week credit_week exam_session].include?(params[:period].to_s) ? params[:period].to_s : "semester"
        { semester_id: requested_admin_semester_id, faculty_id: positive_integer(params[:faculty_id]), group_ids: groups,
          focus_group_id: focus, faculty_query:, slot:, period: }
      end

      def positive_integer(value)
        number = Integer(value, exception: false)
        number if number&.positive?
      end

      def proposal_edit_draft(run)
        key = params[:edit_proposal_key].to_s
        row = Array(run["proposal"]).find { |proposal| proposal["key"].to_s == key }
        return nil unless key.present? && row

        draft = { "key" => key, "weekday" => row["weekday"], "slot" => row["slot"],
                  "room" => row["room"] || "none", "week_type" => row["week_type"] || "both" }
        supplied = params[:proposal_draft]
        if supplied.respond_to?(:permit)
          supplied = supplied.permit(:weekday, :slot, :room, :week_type).to_h
          draft.merge!(supplied)
        end
        draft
      end

      def existing_event_edit_draft(run)
        event_id = params[:edit_existing_event_id].to_s
        row = Array(run.dig("proposal_edit_options", "existing_events")).find do |event|
          event["event_id"].to_s == event_id || Array(event["source_event_ids"]).map(&:to_s).include?(event_id)
        end
        return nil unless event_id.match?(/\A\d+\z/) && row

        staged = Array(run["proposal"]).find do |placement|
          placement["action"] == "update_existing" &&
            (Array(placement["source_event_ids"]).map(&:to_s) & Array(row["source_event_ids"]).map(&:to_s)).any?
        end
        current = staged || row
        draft = { "event_id" => row["event_id"], "weekday" => current["weekday"], "slot" => current["slot"],
                  "room" => current["room"].presence || "none", "subgroup" => current["subgroup"].to_i }
        supplied = params[:existing_edit_draft]
        if supplied.respond_to?(:permit)
          draft.merge!(supplied.permit(:weekday, :slot, :room, :subgroup).to_h)
        end
        draft
      end

      def dated_event_edit_draft(run)
        event_id = params[:edit_dated_event_id].to_s
        source_date = params[:edit_dated_event_date].to_s
        row = Array(run.dig("proposal_edit_options", "dated_events")).find do |event|
          event["event_id"].to_s == event_id && event["source_date"].to_s == source_date
        end
        return nil unless event_id.match?(/\A\d+\z/) && row

        staged = Array(run["proposal"]).find do |placement|
          placement["action"] == "move_dated_occurrence" &&
            Array(placement["source_schedule_event_ids"]).map(&:to_s).include?(event_id) &&
            placement["source_date"].to_s == source_date
        end
        current = staged || row
        draft = { "event_id" => event_id, "source_date" => source_date,
                  "new_date" => current["date"].presence || current["source_date"],
                  "slot" => current["slot"], "room" => current["room"].presence || "none",
                  "subgroup" => current["subgroup"].to_i }
        supplied = params[:dated_edit_draft]
        draft.merge!(supplied.permit(:new_date, :slot, :room, :subgroup).to_h) if supplied.respond_to?(:permit)
        draft
      end

      def expired_session
        token_store.clear
        session[:return_to] = request.fullpath
        redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
      end
    end
  end
end
