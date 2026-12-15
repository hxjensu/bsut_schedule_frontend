# frozen_string_literal: true

module Gateways
  module Admin
    class ScheduleWorkspaceGateway < BaseGateway
      READ_KEYS = {
        semesters: "admin.schedule.semesters", faculties: "admin.schedule.faculties",
        departments: "admin.schedule.departments",
        groups: "admin.schedule.groups", time_slots: "admin.schedule.time_slots",
        week_types: "admin.schedule.week_types", week_parity: "admin.schedule.week_parity", group_load: "admin.schedule.group_load",
        group_grid: "admin.schedule.group_grid", periods: "admin.schedule.periods",
        group_occurrences: "admin.schedule.group_occurrences",
        transfer_assignment_candidates: "admin.schedule.transfer_assignment_candidates",
        recommendations: "admin.schedule.recommendations", analysis: "admin.schedule.analysis",
        teacher_wishes: "admin.schedule.teacher_wishes",
        aggregate_faculty_grid: "admin.aggregate_schedule.faculty_grid",
        aggregate_kafedra_grid: "admin.aggregate_schedule.kafedra_grid",
        aggregate_university_grid: "admin.aggregate_schedule.university_grid",
        aggregate_group_roster: "admin.aggregate_schedule.group_roster"
      }.freeze

      def initialize(http: HttpClient.new, calls: nil)
        super(http: http)
        @calls = calls || READ_KEYS.transform_values { |key| Resilience::Call.new(key:, cacheable: false) }
        @placement_call = Resilience::Call.new(key: "admin.schedule.placements", cacheable: false, attempts: 1)
        @create_call = Resilience::Call.new(key: "admin.schedule.event_creates", cacheable: false, attempts: 1)
        @update_call = Resilience::Call.new(key: "admin.schedule.event_updates", cacheable: false, attempts: 1)
        @transfer_revert_call = Resilience::Call.new(key: "admin.schedule.transfer_reverts", cacheable: false, attempts: 1)
        @period_update_call = Resilience::Call.new(key: "admin.schedule.period_updates", cacheable: false, attempts: 1)
        @period_delete_call = Resilience::Call.new(key: "admin.schedule.period_deletes", cacheable: false, attempts: 1)
        @semester_write_call = Resilience::Call.new(key: "admin.schedule.semester_writes", cacheable: false, attempts: 1)
        @generation_create_call = Resilience::Call.new(key: "admin.schedule.generation_create", cacheable: false, attempts: 1)
        @generation_show_call = Resilience::Call.new(key: "admin.schedule.generation_show", cacheable: false, attempts: 1)
        @generation_progress_call = Resilience::Call.new(key: "admin.schedule.generation_progress", cacheable: false, attempts: 1)
        @generation_cancel_call = Resilience::Call.new(key: "admin.schedule.generation_cancel", cacheable: false, attempts: 1)
        @generation_publish_call = Resilience::Call.new(key: "admin.schedule.generation_publish", cacheable: false, attempts: 1)
        @generation_edit_call = Resilience::Call.new(key: "admin.schedule.generation_edit", cacheable: false, attempts: 1)
        @teacher_wish_review_call = Resilience::Call.new(key: "admin.schedule.teacher_wish_review", cacheable: false, attempts: 1)
        @teacher_wish_create_call = Resilience::Call.new(key: "admin.schedule.teacher_wish_create", cacheable: false, attempts: 1)
      end

      def semesters(access_token:, page: 1, per_page: 100) = json_api_get(:semesters, "/admin/semesters", access_token:, params: { page:, per_page: })

      def create_semester(access_token:, attributes:)
        response_result(@semester_write_call.call do
          request(method: :post, path: "/admin/semesters", access_token:, body: { semester: attributes })
        end, success_statuses: [201], json_api: true)
      end
      def faculties(access_token:) = json_api_get(:faculties, "/admin/faculties", access_token:, params: { page: 1, per_page: 100 })
      def departments(access_token:, faculty_id:) = json_api_get(:departments, "/admin/faculties/#{faculty_id}/kafedras", access_token:)
      def time_slots(access_token:) = json_api_get(:time_slots, "/admin/time_slots", access_token:, params: { page: 1, per_page: 100 })
      def week_types(access_token:) = json_api_get(:week_types, "/admin/week_types", access_token:, params: { page: 1, per_page: 100 })
      def week_parity(access_token:, date:)
        plain_request(:week_parity, method: :get, path: "/admin/calendar/week_parity#{query_string(date: date)}", access_token:)
      end

      def update_week_parity(access_token:, date:, parity:, mode: "week")
        response_result(@update_call.call do
          request(method: :put, path: "/admin/calendar/week_parity", access_token:, body: { date:, parity:, mode: })
        end, success_statuses: [200], json_api: false)
      end

      def groups(access_token:, faculty_id:, semester_id:)
        path = faculty_id ? "/admin/faculties/#{faculty_id}/groups" : "/admin/studying_groups"
        json_api_get(:groups, path, access_token:, params: { semester_id: })
      end

      def group_grid(access_token:, group_semester_id:, period: nil, date: nil)
        params = { period: period.to_s.presence || "semester", date: date.to_s.presence }
        json_api_get(:group_grid, "/admin/student_group_semesters/#{group_semester_id}/schedule", access_token:, params:)
      end

      def aggregate_faculty_grid(access_token:, faculty_id:, semester_id:)
        json_api_get(:aggregate_faculty_grid, "/admin/faculties/#{Integer(faculty_id)}/schedule",
                     access_token:, params: { semester_id: })
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def aggregate_kafedra_grid(access_token:, kafedra_id:, semester_id:)
        json_api_get(:aggregate_kafedra_grid, "/admin/kafedras/#{Integer(kafedra_id)}/schedule",
                     access_token:, params: { semester_id: })
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def aggregate_university_grid(access_token:, semester_id:)
        json_api_get(:aggregate_university_grid, "/admin/schedule/grid", access_token:, params: { semester_id: })
      end

      def aggregate_group_roster(access_token:, semester_id:, faculty_id: nil, kafedra_id: nil)
        json_api_get(:aggregate_group_roster, "/admin/schedule/group_roster", access_token:,
                     params: { semester_id:, faculty_id:, kafedra_id: }.compact)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def group_occurrences(access_token:, group_semester_id:, date:)
        plain_request(:group_occurrences, method: :get,
                      path: "/admin/student_group_semesters/#{group_semester_id}/schedule/occurrences#{query_string(date: date.iso8601)}",
                      access_token:)
      end

      def transfer_assignment_candidates(access_token:, event_id:, kind:, query: nil, ids: nil)
        plain_request(:transfer_assignment_candidates, method: :get,
                      path: "/admin/schedule_events/#{Integer(event_id)}/assignment_candidates#{query_string({ kind: kind, q: query, "ids[]" => ids }.compact)}",
                      access_token:)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def group_periods(access_token:, group_semester_id:)
        json_api_get(:periods, "/admin/student_group_semesters/#{group_semester_id}/periods", access_token:)
      end

      def update_group_period(access_token:, group_semester_id:, period_kind:, start_date:, end_date:)
        response_result(@period_update_call.call do
          request(method: :post, path: "/admin/student_group_semesters/#{group_semester_id}/periods", access_token:,
                  body: { period: { period_kind:, start_date:, end_date: } })
        end, success_statuses: [200], json_api: true)
      end

      def delete_group_period(access_token:, id:)
        response_result(@period_delete_call.call do
          request(method: :delete, path: "/admin/student_group_semester_periods/#{Integer(id)}", access_token:)
        end, success_statuses: [204], json_api: false)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def group_load(access_token:, group_semester_id:)
        plain_request(:group_load, method: :get, path: "/admin/student_group_semesters/#{group_semester_id}/load", access_token:)
      end

      def recommendations(access_token:, group_semester_id:, day_of_week:, time_slot_id:, period: "semester")
        plain_request(
          :recommendations, method: :post, path: "/admin/schedule_recommendations", access_token:,
          body: { schedule_recommendation: { student_group_semester_id: group_semester_id, day_of_week:, time_slot_id:, period: } },
          empty_codes: %w[not_found no_remaining_hours slot_unavailable]
        )
      end

      def analysis(access_token:, semester_id:, faculty_id:)
        plain_request(:analysis, method: :get,
                      path: "/admin/schedule/analysis#{query_string(semester_id:, faculty_id:)}",
                      access_token:)
      end

      def create_generation(access_token:, scope_type:, semester_id:, faculty_id: nil)
        response_result(@generation_create_call.call do
          request(method: :post, path: "/admin/schedule/generation_runs", access_token:,
                  body: { schedule_generation_run: { scope_type:, semester_id:, faculty_id: } })
        end, success_statuses: [202], json_api: false)
      end

      def generation(access_token:, id:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(id.to_s)

        result = @generation_show_call.call do
          request(method: :get, path: "/admin/schedule/generation_runs/#{id}", access_token:)
        end
        response_result(result, success_statuses: [200], json_api: false)
      end

      def generation_progress(access_token:, id:, after:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(id.to_s)

        cursor = Integer(after, exception: false)
        return Failure(:invalid_request) unless cursor && cursor >= 0

        result = @generation_progress_call.call do
          request(method: :get, path: "/admin/schedule/generation_runs/#{id}/progress#{query_string(after: cursor)}",
                  access_token:)
        end
        response_result(result, success_statuses: [200], json_api: false)
      end

      def cancel_generation(access_token:, id:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(id.to_s)

        result = @generation_cancel_call.call do
          request(method: :post, path: "/admin/schedule/generation_runs/#{id}/cancel", access_token:)
        end
        response_result(result, success_statuses: [200], json_api: false,
                               conflict_errors: { "not_cancellable" => :not_cancellable })
      end

      def publish_generation(access_token:, id:, revision:, accepted_keys:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(id.to_s)

        result = @generation_publish_call.call do
          request(method: :post, path: "/admin/schedule/generation_runs/#{id}/publish", access_token:,
                  body: { generation_run: { revision:, accepted_keys: } })
        end
        response_result(result, success_statuses: [200], json_api: false, conflict_errors: {
                          "conflicts" => :selected_conflict,
                          "placement_conflict" => :selected_conflict,
                          "stale_source" => :schedule_changed,
                          "revision_conflict" => :draft_changed,
                          "not_publishable" => :not_publishable,
                          "empty_proposal" => :not_publishable
                        })
      end

      def edit_generation_proposal(access_token:, id:, proposal_key:, attributes:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(id.to_s)
        return Failure(:invalid_request) unless /\A[a-zA-Z0-9_-]{1,128}\z/.match?(proposal_key.to_s)

        result = @generation_edit_call.call do
          request(method: :patch,
                  path: "/admin/schedule/generation_runs/#{id}/proposal/#{proposal_key}",
                  access_token:, body: { proposal_edit: attributes })
        end
        response_result(result, success_statuses: [200], json_api: false)
      end

      def place_unplaced_generation_lesson(access_token:, id:, requirement_key:, ordinal:, subgroup:, attributes:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(id.to_s)
        return Failure(:invalid_request) unless /\A[a-zA-Z0-9_-]{1,128}\z/.match?(requirement_key.to_s)

        ordinal = Integer(ordinal, exception: false)
        subgroup = Integer(subgroup, exception: false)
        return Failure(:invalid_request) unless ordinal&.positive? && subgroup && subgroup >= 0

        result = @generation_edit_call.call do
          request(method: :patch,
                  path: "/admin/schedule/generation_runs/#{id}/unplaced/#{requirement_key}/#{ordinal}/#{subgroup}",
                  access_token:, body: { unplaced_edit: attributes })
        end
        response_result(result, success_statuses: [200], json_api: false)
      end

      def stage_existing_generation_event(access_token:, id:, event_id:, attributes:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(id.to_s)
        return Failure(:invalid_request) unless Integer(event_id, exception: false)&.positive?

        result = @generation_edit_call.call do
          request(method: :patch,
                  path: "/admin/schedule/generation_runs/#{id}/existing_events/#{Integer(event_id)}",
                  access_token:, body: { existing_edit: attributes })
        end
        response_result(result, success_statuses: [200], json_api: false)
      end

      def stage_dated_generation_event(access_token:, id:, event_id:, attributes:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(id.to_s)
        return Failure(:invalid_request) unless Integer(event_id, exception: false)&.positive?

        result = @generation_edit_call.call do
          request(method: :patch,
                  path: "/admin/schedule/generation_runs/#{id}/dated_events/#{Integer(event_id)}",
                  access_token:, body: { dated_edit: attributes })
        end
        response_result(result, success_statuses: [200], json_api: false)
      end

      def teacher_wishes(access_token:, semester_id:)
        plain_request(:teacher_wishes, method: :get,
                      path: "/admin/schedule/teacher_wishes#{query_string(semester_id:)}", access_token:)
      end

      def create_teacher_wish(access_token:, teacher_id:, semester_id:, load_requirement_id:, text:)
        response_result(@teacher_wish_create_call.call do
          request(method: :post, path: "/admin/schedule/teacher_wishes", access_token:,
                  body: { teacher_schedule_wish: { teacher_id:, semester_id:, load_requirement_id:, text: } })
        end, success_statuses: [201], json_api: false,
                       conflict_errors: { "WISH_CONTEXT_CHANGED" => :context_changed,
                                          "teacher_schedule_wish_assignment_invalid" => :assignment_invalid })
      end

      def review_teacher_wish(access_token:, id:, decision:, revision:)
        response_result(@teacher_wish_review_call.call do
          request(method: :patch, path: "/admin/schedule/teacher_wishes/#{id}", access_token:,
                  body: { teacher_schedule_wish: { decision:, revision: } })
        end, success_statuses: [200], json_api: false,
                       conflict_errors: { "teacher_schedule_wish_contradiction" => :contradiction,
                                          "teacher_schedule_wish_recompiled" => :recompiled,
                                          "teacher_schedule_wish_context_changed" => :context_changed })
      end

      def place(access_token:, recommendation:)
        response_result(@placement_call.call do
          request(method: :post, path: "/admin/schedule_events/from_recommendation", access_token:,
                  body: { recommendation: })
        end, success_statuses: [201], json_api: true)
      end

      def planner(access_token:, commands:)
        response_result(@update_call.call do
          request(method: :post, path: "/admin/schedule_events/planner", access_token:, body: { commands: })
        end, success_statuses: [200], json_api: false)
      end

      def create_event(access_token:, attributes:)
        response_result(@create_call.call do
          request(method: :post, path: "/admin/schedule_events", access_token:,
                  body: { schedule_event: attributes })
        end, success_statuses: [201], json_api: true)
      end

      def update_event(access_token:, id:, attributes:)
        response_result(@update_call.call do
          request(method: :patch, path: "/admin/schedule_events/#{Integer(id)}", access_token:,
                  body: { schedule_event: attributes })
        end, success_statuses: [200], json_api: true)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_transfer(access_token:, event_id:, attributes:)
        response_result(@update_call.call do
          request(method: :post, path: "/admin/schedule_events/#{Integer(event_id)}/transfers", access_token:,
                  body: { event_transfer: attributes })
        end, success_statuses: [201], json_api: true,
             conflict_errors: { "stale_occurrence" => :stale_occurrence, "slot_taken" => :slot_taken })
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def batch_transfer(access_token:, moves:, reason: nil)
        response_result(@update_call.call do
          request(method: :post, path: "/admin/event_transfers/batch", access_token:,
                  body: { batch: { moves:, reason: } })
        end, success_statuses: [201], json_api: true)
      end

      def revert_transfer(access_token:, id:)
        response_result(@transfer_revert_call.call do
          request(method: :delete, path: "/admin/event_transfers/#{Integer(id)}", access_token:)
        end, success_statuses: [204], json_api: false)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def swap_event(access_token:, event_id:, attributes:)
        response_result(@update_call.call do
          request(method: :post, path: "/admin/schedule_events/#{Integer(event_id)}/swap", access_token:,
                  body: { swap: attributes })
        end, success_statuses: [201], json_api: true)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_event(access_token:, id:)
        response_result(@update_call.call do
          request(method: :delete, path: "/admin/schedule_events/#{Integer(id)}", access_token:)
        end, success_statuses: [204], json_api: false)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      private

      def json_api_get(key, path, access_token:, params: {})
        result = @calls.fetch(key).call do
          request(method: :get, path: "#{path}#{query_string(params)}", access_token:)
        end
        response_result(result, success_statuses: [200], json_api: true)
      end

      def plain_request(key, method:, path:, access_token:, body: nil, empty_codes: [])
        result = @calls.fetch(key).call { request(method:, path:, access_token:, body:) }
        response_result(result, success_statuses: [200], json_api: false, empty_codes:)
      end

      def request(method:, path:, access_token:, body: nil)
        http.request(method:, path:, headers: { "authorization" => "Bearer #{access_token}" }, body:)
      end

      def response_result(result, success_statuses:, json_api:, empty_codes: [], conflict_errors: {})
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        case response.status
        when *success_statuses
          return Success(Resilience::Outcome::Fresh.new(data: {})) if response.body.to_s.empty?
          document = JSON.parse(response.body)
          data = json_api ? (document["data"].is_a?(Array) ? JsonApi.collection(document) : JsonApi.resource(document)) : document
          Success(Resilience::Outcome::Fresh.new(data:))
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        when 404
          empty_response?(response.body, empty_codes) ? Success(Resilience::Outcome::Fresh.new(data: [])) : Failure(:upstream_unavailable)
        when 409 then Failure(conflict_errors.fetch(response_error_code(response.body), :conflict))
        when 422
          if period_configuration_error?(response.body)
            Failure(:period_not_configured)
          elsif hours_capacity_error?(response.body)
            Failure(:hours_exceeded)
          elsif subgroup_strategy_error?(response.body)
            Failure(:subgroup_strategy)
          elsif room_capacity_error?(response.body)
            Failure(:room_capacity)
          elsif conflict_errors.key?(response_error_code(response.body))
            Failure(conflict_errors.fetch(response_error_code(response.body)))
          elsif empty_response?(response.body, empty_codes)
            Success(Resilience::Outcome::Fresh.new(data: []))
          else
            Failure(:invalid_request)
          end
        else Failure(:upstream_unavailable)
        end
      rescue JSON::ParserError, TypeError
        Failure(:upstream_unavailable)
      end

      def response_error_code(body)
        document = JSON.parse(body)
        document.fetch("error") { document["errors"].is_a?(Hash) ? document["errors"].keys.first : "" }.to_s
      rescue JSON::ParserError, TypeError
        ""
      end

      def empty_response?(body, empty_codes)
        return false if empty_codes.empty?

        document = JSON.parse(body)
        codes = Array(document["errors"]).flat_map { |errors| errors.respond_to?(:keys) ? errors.keys : errors }.map(&:to_s)
        empty_codes.intersect?(codes)
      end

      def period_configuration_error?(body)
        document = JSON.parse(body)
        Array(document.dig("errors", "period")).any? { |message| message.to_s.include?("period dates are not configured") }
      end

      def hours_capacity_error?(body)
        document = JSON.parse(body)
        document.dig("errors", "hours").present?
      end

      def subgroup_strategy_error?(body)
        document = JSON.parse(body)
        document.dig("errors", "subgroup_number").present?
      end

      def room_capacity_error?(body)
        document = JSON.parse(body)
        document.dig("errors", "room_capacity").present?
      end
    end
  end
end
