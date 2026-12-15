# frozen_string_literal: true

module Gateways
  module Admin
    class TeachersWorkspaceGateway < BaseGateway
      ShapeError = Class.new(StandardError)

      READ_KEYS = {
        search: "admin.teachers.search", semesters: "admin.teachers.semesters",
        time_slots: "admin.teachers.time_slots", week_types: "admin.teachers.week_types",
        constraints: "admin.teachers.constraints", schedule: "admin.teachers.schedule",
        posts: "admin.teachers.posts", academic_degrees: "admin.teachers.academic_degrees",
        academic_titles: "admin.teachers.academic_titles", activity_types: "admin.resources.activity_types", building_types: "admin.resources.building_types", subjects: "admin.resources.subjects", buildings: "admin.resources.buildings", room_types: "admin.resources.room_types", rooms: "admin.resources.rooms", room_reservations: "admin.resources.room_reservations", holidays: "admin.resources.holidays", weekday_transfers: "admin.resources.weekday_transfers", faculties: "admin.resources.faculties", kafedras: "admin.resources.kafedras", specialities: "admin.resources.specialities", student_groups: "admin.resources.student_groups", student_group_semesters: "admin.resources.student_group_semesters", admission_years: "admin.resources.admission_years", faculty_specialities: "admin.resources.faculty_specialities", departments: "admin.teachers.departments",
        department_search: "admin.teachers.department_search", rooms_search: "admin.resources.rooms_search",
        subjects_search: "admin.resources.subjects_search"
      }.freeze

      def initialize(http: HttpClient.new, calls: nil, write_call: nil)
        super(http:)
        @calls = calls || READ_KEYS.transform_values { |key| Resilience::Call.new(key:, cacheable: false) }
        @write_call = write_call || Resilience::Call.new(key: "admin.teachers.write", cacheable: false, attempts: 1)
      end

      def search(access_token:, query:)
        get(:search, "/admin/search/teachers", access_token:, params: { q: query })
      end

      def semesters(access_token:) = get(:semesters, "/admin/semesters", access_token:, params: { page: 1, per_page: 100 })
      def time_slots(access_token:) = get(:time_slots, "/admin/time_slots", access_token:, params: { page: 1, per_page: 100 })
      def week_types(access_token:) = get(:week_types, "/admin/week_types", access_token:, params: { page: 1, per_page: 100 })
      def posts(access_token:, page: 1, per_page: 100) = get(:posts, "/admin/posts", access_token:, params: { page:, per_page: })
      def academic_degrees(access_token:, page: 1, per_page: 100) = get(:academic_degrees, "/admin/academic_degrees", access_token:, params: { page:, per_page: })
      def academic_titles(access_token:, page: 1, per_page: 100) = get(:academic_titles, "/admin/academic_titles", access_token:, params: { page:, per_page: })
      def activity_types(access_token:, page: 1, per_page: 100) = get(:activity_types, "/admin/activity_types", access_token:, params: { page:, per_page: })
      def building_types(access_token:, page: 1, per_page: 100) = get(:building_types, "/admin/building_types", access_token:, params: { page:, per_page: })
      def subjects(access_token:, page: 1, per_page: 100) = get(:subjects, "/admin/subjects", access_token:, params: { page:, per_page: })
      def search_subjects(access_token:, query:) = get(:subjects_search, "/admin/search/disciplines", access_token:, params: { q: query })
      def time_slots_catalog(access_token:, page: 1, per_page: 100) = get(:time_slots, "/admin/time_slots", access_token:, params: { page:, per_page: })
      def week_types_catalog(access_token:, page: 1, per_page: 100) = get(:week_types, "/admin/week_types", access_token:, params: { page:, per_page: })
      def faculties(access_token:, page: 1, per_page: 100) = get(:faculties, "/admin/faculties", access_token:, params: { page:, per_page: })
      def kafedras(access_token:, page: 1, per_page: 100) = get(:kafedras, "/admin/kafedras", access_token:, params: { page:, per_page: })
      def buildings(access_token:, page: 1, per_page: 100) = get(:buildings, "/admin/buildings", access_token:, params: { page:, per_page: })
      def room_types(access_token:, page: 1, per_page: 100) = get(:room_types, "/admin/room_types", access_token:, params: { page:, per_page: })
      def holidays(access_token:, page: 1, per_page: 50, from: nil, to: nil) = get(:holidays, "/admin/holidays", access_token:, params: { page:, per_page:, from:, to: }.compact)
      def weekday_transfers(access_token:, page: 1, per_page: 50) = get(:weekday_transfers, "/admin/weekday_transfers", access_token:, params: { page:, per_page: })
      def specialities(access_token:, page: 1, per_page: 100) = get(:specialities, "/admin/specialities", access_token:, params: { page:, per_page: })
      def admission_years(access_token:) = get(:admission_years, "/admin/student_groups/admission_years", access_token:)
      # Group editors search the complete catalog, not just the first page.
      def all_specialities(access_token:)
        rows = []
        page = 1
        loop do
          result = specialities(access_token:, page:, per_page: 100)
          return result if result.failure?

          entries = Array(result.value!.data)
          rows.concat(entries)
          break if entries.size < 100
          page += 1
        end
        Success(Resilience::Outcome::Fresh.new(data: rows))
      end

      def student_groups(access_token:, page: 1, per_page: 50, faculty_id: nil, admission_date: nil, query: nil) = get(:student_groups, "/admin/student_groups", access_token:, params: { page:, per_page:, faculty_id:, admission_date:, q: query }.compact_blank)
      def student_group(access_token:, id:) = get(:student_groups, "/admin/student_groups/#{Integer(id)}", access_token:)
      def faculty_specialities(access_token:, faculty_id:) = get(:faculty_specialities, "/admin/faculties/#{Integer(faculty_id)}/specialities", access_token:)
      def student_group_semesters(access_token:, group_id:) = get(:student_group_semesters, "/admin/student_groups/#{Integer(group_id)}/semesters", access_token:)

      def create_teacher(access_token:, attributes:, kafedra_ids: [])
        write(method: :post, path: "/admin/teachers", access_token:,
              body: { teacher: attributes, kafedra_assignments: Array(kafedra_ids).map { |id| { kafedra_id: id } } }, success_status: 201)
      end

      def create_post(access_token:, attributes:)
        write(method: :post, path: "/admin/posts", access_token:, body: { post: attributes }, success_status: 201)
      end

      def update_post(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/posts/#{Integer(id)}", access_token:, body: { post: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_post(access_token:, id:)
        write(method: :delete, path: "/admin/posts/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_academic_title(access_token:, attributes:)
        write(method: :post, path: "/admin/academic_titles", access_token:, body: { academic_title: attributes }, success_status: 201)
      end

      def update_academic_title(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/academic_titles/#{Integer(id)}", access_token:, body: { academic_title: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_academic_title(access_token:, id:)
        write(method: :delete, path: "/admin/academic_titles/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_academic_degree(access_token:, attributes:)
        write(method: :post, path: "/admin/academic_degrees", access_token:, body: { academic_degree: attributes }, success_status: 201)
      end

      def update_academic_degree(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/academic_degrees/#{Integer(id)}", access_token:, body: { academic_degree: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_academic_degree(access_token:, id:)
        write(method: :delete, path: "/admin/academic_degrees/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_activity_type(access_token:, attributes:)
        write(method: :post, path: "/admin/activity_types", access_token:, body: { activity_type: attributes }, success_status: 201)
      end

      def update_activity_type(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/activity_types/#{Integer(id)}", access_token:, body: { activity_type: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_activity_type(access_token:, id:)
        write(method: :delete, path: "/admin/activity_types/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_building_type(access_token:, attributes:)
        write(method: :post, path: "/admin/building_types", access_token:, body: { building_type: attributes }, success_status: 201)
      end

      def update_building_type(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/building_types/#{Integer(id)}", access_token:, body: { building_type: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_building_type(access_token:, id:)
        write(method: :delete, path: "/admin/building_types/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_subject(access_token:, attributes:)
        write(method: :post, path: "/admin/subjects", access_token:, body: { subject: attributes }, success_status: 201)
      end

      def update_subject(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/subjects/#{Integer(id)}", access_token:, body: { subject: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_subject(access_token:, id:)
        write(method: :delete, path: "/admin/subjects/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_time_slot(access_token:, attributes:)
        write(method: :post, path: "/admin/time_slots", access_token:, body: { time_slot: attributes }, success_status: 201)
      end

      def update_time_slot(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/time_slots/#{Integer(id)}", access_token:, body: { time_slot: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_time_slot(access_token:, id:)
        write(method: :delete, path: "/admin/time_slots/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_week_type(access_token:, attributes:)
        write(method: :post, path: "/admin/week_types", access_token:, body: { week_type: attributes }, success_status: 201)
      end

      def update_week_type(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/week_types/#{Integer(id)}", access_token:, body: { week_type: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_week_type(access_token:, id:)
        write(method: :delete, path: "/admin/week_types/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_faculty(access_token:, attributes:)
        write(method: :post, path: "/admin/faculties", access_token:, body: { faculty: attributes }, success_status: 201)
      end

      def update_faculty(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/faculties/#{Integer(id)}", access_token:, body: { faculty: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_faculty(access_token:, id:)
        write(method: :delete, path: "/admin/faculties/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_kafedra(access_token:, attributes:)
        write(method: :post, path: "/admin/kafedras", access_token:, body: { kafedra: attributes }, success_status: 201)
      end

      def update_kafedra(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/kafedras/#{Integer(id)}", access_token:, body: { kafedra: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_kafedra(access_token:, id:)
        write(method: :delete, path: "/admin/kafedras/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_speciality(access_token:, attributes:)
        write(method: :post, path: "/admin/specialities", access_token:, body: { speciality: attributes }, success_status: 201)
      end

      def update_speciality(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/specialities/#{Integer(id)}", access_token:, body: { speciality: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_speciality(access_token:, id:)
        write(method: :delete, path: "/admin/specialities/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_building(access_token:, attributes:)
        write(method: :post, path: "/admin/buildings", access_token:, body: { building: attributes }, success_status: 201)
      end

      def update_building(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/buildings/#{Integer(id)}", access_token:, body: { building: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_building(access_token:, id:)
        write(method: :delete, path: "/admin/buildings/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def rooms(access_token:, page: 1, per_page: 100)
        get(:rooms, "/admin/rooms", access_token:, params: { page:, per_page: })
      end

      def search_rooms(access_token:, query:)
        get(:rooms_search, "/admin/search/rooms", access_token:, params: { q: query })
      end

      def create_room(access_token:, attributes:)
        write(method: :post, path: "/admin/rooms", access_token:, body: { room: attributes }, success_status: 201)
      end

      def update_room(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/rooms/#{Integer(id)}", access_token:, body: { room: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_room(access_token:, id:)
        write(method: :delete, path: "/admin/rooms/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_room_type(access_token:, attributes:)
        write(method: :post, path: "/admin/room_types", access_token:, body: { room_type: attributes }, success_status: 201)
      end

      def update_room_type(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/room_types/#{Integer(id)}", access_token:, body: { room_type: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_room_type(access_token:, id:)
        write(method: :delete, path: "/admin/room_types/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def room_reservations(access_token:, room_id: nil, date_from: nil, date_to: nil, page: 1, per_page: 50)
        get(:room_reservations, "/admin/room_reservations", access_token:, params: { room_id:, date_from:, date_to:, page:, per_page: })
      end

      def create_room_reservation(access_token:, attributes:)
        write(method: :post, path: "/admin/room_reservations", access_token:, body: { room_reservation: attributes }, success_status: 201)
      end

      def update_room_reservation(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/room_reservations/#{Integer(id)}", access_token:, body: { room_reservation: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_room_reservation(access_token:, id:)
        write(method: :delete, path: "/admin/room_reservations/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_holiday(access_token:, attributes:)
        write(method: :post, path: "/admin/holidays", access_token:, body: { holiday: attributes }, success_status: 201)
      end

      def update_holiday(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/holidays/#{Integer(id)}", access_token:, body: { holiday: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_holiday(access_token:, id:)
        write(method: :delete, path: "/admin/holidays/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_weekday_transfer(access_token:, attributes:)
        write(method: :post, path: "/admin/weekday_transfers", access_token:, body: { weekday_transfer: attributes }, success_status: 201)
      end

      def delete_weekday_transfer(access_token:, id:)
        write(method: :delete, path: "/admin/weekday_transfers/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def create_student_group(access_token:, attributes:, auto_provision: true, students_now: 1, semester_duration: 18)
        write(method: :post, path: "/admin/student_groups", access_token:, body: { student_group: attributes, auto_provision:, students_now:, semester_duration: }, success_status: 201)
      end

      def update_student_group(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/student_groups/#{Integer(id)}", access_token:, body: { student_group: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def delete_student_group(access_token:, id:)
        write(method: :delete, path: "/admin/student_groups/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def update_student_group_semester(access_token:, id:, attributes:)
        write(method: :patch, path: "/admin/student_group_semesters/#{Integer(id)}", access_token:, body: { student_group_semester: attributes }, success_status: 200)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      def search_departments(access_token:, query:)
        get(:department_search, "/admin/search/kafedras", access_token:, params: { q: query })
      end

      def departments(access_token:, teacher_id:)
        get(:departments, "/admin/teachers/#{teacher_id}/kafedras", access_token:)
      end

      def constraints(access_token:, teacher_id:, semester_id:)
        get(:constraints, "/admin/teacher_time_constraints", access_token:, params: { teacher_id:, semester_id: })
      end

      def schedule(access_token:, teacher_id:, semester_id:)
        get(:schedule, "/admin/teachers/#{teacher_id}/schedule", access_token:, params: { semester_id: })
      end

      def create_constraint(access_token:, attributes:)
        write(method: :post, path: "/admin/teacher_time_constraints", access_token:,
              body: { teacher_time_constraint: attributes }, success_status: 201)
      end

      def delete_constraint(access_token:, id:)
        write(method: :delete, path: "/admin/teacher_time_constraints/#{id}", access_token:, success_status: 204)
      end

      def update_teacher(access_token:, teacher_id:, attributes:)
        write(method: :patch, path: "/admin/teachers/#{teacher_id}", access_token:,
              body: { teacher: attributes }, success_status: 200)
      end

      def add_department(access_token:, teacher_id:, kafedra_id:)
        write(method: :post, path: "/admin/teacher_on_kafedras", access_token:,
              body: { teacher_on_kafedra: { teacher_id:, kafedra_id: } }, success_status: 201)
      end

      def remove_department(access_token:, membership_id:)
        write(method: :delete, path: "/admin/teacher_on_kafedras/#{membership_id}", access_token:, success_status: 204)
      end

      private

      def get(key, path, access_token:, params: {})
        result = @calls.fetch(key).call do
          request(method: :get, path: "#{path}#{query_string(params)}", access_token:)
        end
        response_result(result, success_status: 200)
      end

      def write(method:, path:, access_token:, body: nil, success_status:)
        result = @write_call.call { request(method:, path:, access_token:, body:) }
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return Success(Resilience::Outcome::Fresh.new(data: true)) if response.status == success_status

        failure_for(response.status)
      end

      def response_result(result, success_status:)
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == success_status

        document = JSON.parse(response.body)
        data = document["data"]
        raise ShapeError unless data.is_a?(Array) && data.all? { |resource| valid_resource?(resource) }

        Success(Resilience::Outcome::Fresh.new(data: JsonApi.collection(document)))
      rescue JSON::ParserError, TypeError, ShapeError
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

      def valid_resource?(resource)
        resource.is_a?(Hash) && resource["id"].present? && resource["type"].present? &&
          (resource["attributes"].nil? || resource["attributes"].is_a?(Hash))
      end
    end
  end
end
