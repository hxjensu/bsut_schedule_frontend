# frozen_string_literal: true

module Gateways
  module Admin
    class WorkloadGateway < BaseGateway
      READ_KEYS = {
        semesters: "admin.workload.semesters", faculties: "admin.workload.faculties",
        departments: "admin.workload.departments", groups: "admin.workload.groups",
        faculty_load: "admin.workload.faculty_load", department_load: "admin.workload.department_load",
        teacher_load: "admin.workload.teacher_load", teachers: "admin.workload.teachers",
        activity_types: "admin.workload.activity_types", subjects: "admin.workload.subjects",
        memberships: "admin.workload.memberships", rooms: "admin.workload.rooms"
      }.freeze

      def initialize(http: HttpClient.new, calls: nil, write_call: nil)
        super(http:)
        @calls = calls || READ_KEYS.transform_values { |key| Resilience::Call.new(key:, cacheable: false) }
        @write_call = write_call || Resilience::Call.new(key: "admin.workload.write", cacheable: false, attempts: 1)
      end

      def semesters(access_token:) = json_get(:semesters, "/admin/semesters", access_token:, params: { page: 1, per_page: 100 })
      def faculties(access_token:) = json_get(:faculties, "/admin/faculties", access_token:, params: { page: 1, per_page: 100 })
      def activity_types(access_token:) = json_get(:activity_types, "/admin/activity_types", access_token:, params: { page: 1, per_page: 100 })
      def departments(access_token:, faculty_id:) = json_get(:departments, "/admin/faculties/#{faculty_id}/kafedras", access_token:)
      def groups(access_token:, faculty_id:, semester_id:)
        path = faculty_id ? "/admin/faculties/#{faculty_id}/groups" : "/admin/studying_groups"
        json_get(:groups, path, access_token:, params: { semester_id: })
      end
      def memberships(access_token:, kafedra_id:) = json_get(:memberships, "/admin/teacher_on_kafedras", access_token:, params: { kafedra_id: })
      def search_teachers(access_token:, query:) = json_get(:teachers, "/admin/search/teachers", access_token:, params: { q: query })
      def search_subjects(access_token:, query:) = json_get(:subjects, "/admin/search/disciplines", access_token:, params: { q: query })
      def search_rooms(access_token:, query:) = json_get(:rooms, "/admin/search/rooms", access_token:, params: { q: query })

      def load(access_token:, mode:, faculty_id:, semester_id:, kafedra_id: nil, teacher_id: nil)
        if mode == :department
          plain_get(:department_load, "/admin/kafedras/#{kafedra_id}/load", access_token:, params: { semester_id: })
        elsif mode == :teacher
          plain_get(:teacher_load, "/admin/teachers/#{teacher_id}/load", access_token:, params: { semester_id: })
        else
          plain_get(:faculty_load, "/admin/faculties/#{faculty_id}/load", access_token:, params: { semester_id: })
        end
      end

      def create_group_load(access_token:, group_id:, stream:)
        write(method: :post, path: "/admin/student_group_semesters/#{group_id}/load", access_token:,
              body: { streams: [stream] }, success_statuses: [201])
      end

      def update_requirement(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/study_load_requirements/#{Integer(id)}", access_token:,
              body: { study_load_requirement: attributes }, success_statuses: [200], resource: true)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_requirement(access_token:, id:)
        write(method: :delete, path: "/admin/study_load_requirements/#{Integer(id)}", access_token:,
              body: nil, success_statuses: [200], resource: false)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_assignment(access_token:, attributes:)
        write(method: :post, path: "/admin/teaching_assignments", access_token:,
              body: { teaching_assignment: attributes }, success_statuses: [201], resource: true)
      end

      def update_assignment(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/teaching_assignments/#{id}", access_token:,
              body: { teaching_assignment: attributes }, success_statuses: [200], resource: true)
      end

      def replace_assignments(access_token:, requirement_id:, teacher_ids:, room_ids:)
        write(method: :put, path: "/admin/study_load_requirements/#{Integer(requirement_id)}/assignments", access_token:,
              body: { assignment: { teacher_on_kafedra_ids: teacher_ids, room_ids: room_ids } },
              success_statuses: [200], resource: true)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_room_reference(access_token:, attributes:)
        write(method: :post, path: "/admin/assignment_room_references", access_token:,
              body: { assignment_room_reference: attributes }, success_statuses: [201], resource: true)
      end

      def update_room_reference(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/assignment_room_references/#{id}", access_token:,
              body: { assignment_room_reference: attributes }, success_statuses: [200], resource: true)
      end

      private

      def json_get(key, path, access_token:, params: {})
        result = @calls.fetch(key).call { request(method: :get, path: "#{path}#{query_string(params)}", access_token:) }
        read_result(result, json_api: true)
      end

      def plain_get(key, path, access_token:, params: {})
        result = @calls.fetch(key).call { request(method: :get, path: "#{path}#{query_string(params)}", access_token:) }
        read_result(result, json_api: false)
      end

      def read_result(result, json_api:)
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == 200

        document = JSON.parse(response.body)
        raise TypeError unless document["data"].is_a?(Array)

        data = json_api ? JsonApi.collection(document) : document.deep_symbolize_keys
        Success(Resilience::Outcome::Fresh.new(data:))
      rescue JSON::ParserError, TypeError
        Failure(:upstream_unavailable)
      end

      def write(method:, path:, access_token:, body:, success_statuses:, resource: false)
        result = @write_call.call { request(method:, path:, access_token:, body:) }
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless success_statuses.include?(response.status)
        return Success(Resilience::Outcome::Fresh.new(data: true)) unless resource

        document = JSON.parse(response.body)
        data = JsonApi.resource(document)
        raise TypeError unless data.is_a?(Hash) && data[:id].present?

        Success(Resilience::Outcome::Fresh.new(data:))
      rescue JSON::ParserError, TypeError
        Failure(:upstream_unavailable)
      end

      def failure_for(status)
        case status
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        when 404 then Failure(:not_found)
        when 409 then Failure(:conflict)
        when 422 then Failure(:invalid_request)
        else Failure(:upstream_unavailable)
        end
      end

      def request(method:, path:, access_token:, body: nil)
        http.request(method:, path:, headers: { "authorization" => "Bearer #{access_token}" }, body:)
      end
    end
  end
end
