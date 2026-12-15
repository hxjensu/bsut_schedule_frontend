# frozen_string_literal: true

module Gateways
  module Teacher
    class WorkspaceGateway < BaseGateway
      ShapeError = Class.new(StandardError)

      READ_KEYS = {
        profile: "teacher.workspace.profile",
        semesters: "teacher.workspace.semesters",
        departments: "teacher.workspace.departments",
        schedule: "teacher.workspace.schedule",
        load: "teacher.workspace.load",
        room_reservations: "teacher.workspace.room_reservations",
        wishes: "teacher.workspace.schedule_wishes"
      }.freeze

      def initialize(http: HttpClient.new, calls: nil)
        super(http:)
        @calls = calls || READ_KEYS.transform_values { |key| Resilience::Call.new(key:, cacheable: false) }
      end

      def profile(access_token:) = request_data(:profile, "/admin/me", access_token:) { |document| profile_data(document) }
      def semesters(access_token:) = request_data(:semesters, "/admin/me/semesters", access_token:) { |document| json_api_collection(document) }
      def departments(access_token:) = request_data(:departments, "/admin/me/kafedras", access_token:) { |document| json_api_collection(document) }
      def schedule(access_token:, semester_id:) = request_data(:schedule, "/admin/me/schedule#{query_string(semester_id:)}", access_token:) { |document| json_api_collection(document) }
      def load(access_token:, semester_id:) = request_data(:load, "/admin/me/load#{query_string(semester_id:)}", access_token:) { |document| load_data(document) }
      def room_reservations(access_token:) = request_data(:room_reservations, "/admin/me/room_reservations", access_token:) { |document| json_api_collection(document) }
      def schedule_wishes(access_token:, semester_id:) = request_data(:wishes, "/admin/me/schedule_wishes#{query_string(semester_id:)}", access_token:) { |document| wish_collection(document) }

      def create_schedule_wish(access_token:, semester_id:, text:, load_requirement_ids: nil)
        wish = { semester_id:, text: }
        wish[:load_requirement_ids] = load_requirement_ids unless load_requirement_ids.nil?
        write(method: :post, path: "/admin/me/schedule_wishes", access_token:,
              body: { schedule_wish: wish }, success_status: 201)
      end

      def create_room_reservation(access_token:, attributes:)
        write(method: :post, path: "/admin/me/room_reservations", access_token:, body: { room_reservation: attributes }, success_status: 201)
      end

      def delete_room_reservation(access_token:, id:)
        write(method: :delete, path: "/admin/me/room_reservations/#{Integer(id)}", access_token:, success_status: 204)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      private

      def request_data(key, path, access_token:)
        result = @calls.fetch(key).call do
          http.request(method: :get, path:, headers: { "authorization" => "Bearer #{access_token}" })
        end
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        case response.status
        when 200
          document = JSON.parse(response.body)
          raise ShapeError unless document.is_a?(Hash)

          Success(Resilience::Outcome::Fresh.new(data: yield(document)))
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        when 404 then Failure(:not_found)
        else Failure(:upstream_unavailable)
        end
      rescue JSON::ParserError, TypeError, ShapeError
        Failure(:upstream_unavailable)
      end

      def write(method:, path:, access_token:, body: nil, success_status:)
        result = Resilience::Call.new(key: "teacher.workspace.reservation_write", cacheable: false, attempts: 1).call do
          http.request(method:, path:, headers: { "authorization" => "Bearer #{access_token}" }, body:)
        end
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return Success(Resilience::Outcome::Fresh.new(data: true)) if response.status == success_status

        case response.status
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        when 404 then Failure(:not_found)
        when 409 then Failure(:conflict)
        when 422 then Failure(:invalid_request)
        else Failure(:upstream_unavailable)
        end
      end

      def profile_data(document)
        resource = document["data"]
        attributes = resource["attributes"] if resource.is_a?(Hash)
        raise ShapeError unless resource.is_a?(Hash) && attributes.is_a?(Hash)

        { id: resource["id"].to_s }.merge(attributes.symbolize_keys)
      end

      def json_api_collection(document)
        data = document["data"]
        included = document["included"]
        raise ShapeError unless data.is_a?(Array) && data.all? { |resource| json_api_resource?(resource) }
        raise ShapeError unless included.nil? || (included.is_a?(Array) && included.all? { |resource| json_api_resource?(resource) })

        JsonApi.collection(document)
      end

      def load_data(document)
        data = document["data"]
        raise ShapeError unless data.is_a?(Array) && data.all? { |row| row.is_a?(Hash) }

        data.map(&:deep_symbolize_keys)
      end

      def wish_collection(document)
        data = document["data"]
        raise ShapeError unless data.is_a?(Array) && data.all? { |row| row.is_a?(Hash) }

        data.map(&:deep_symbolize_keys)
      end

      def json_api_resource?(resource)
        return false unless resource.is_a?(Hash)
        return false unless resource["attributes"].nil? || resource["attributes"].is_a?(Hash)

        relationships = resource["relationships"]
        relationships.nil? || (relationships.is_a?(Hash) && relationships.values.all? do |relationship|
          relationship.is_a?(Hash) && (relationship["data"].nil? || relationship["data"].is_a?(Hash) || relationship["data"].is_a?(Array))
        end)
      end
    end
  end
end
