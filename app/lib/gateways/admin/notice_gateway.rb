# frozen_string_literal: true

module Gateways
  module Admin
    class NoticeGateway < BaseGateway
      ShapeError = Class.new(StandardError)

      def initialize(http: HttpClient.new, calls: nil)
        super(http:)
        @calls = calls || {
          semesters: Resilience::Call.new(key: "admin.notice.semesters", cacheable: false),
          search: Resilience::Call.new(key: "admin.notice.teacher_search", cacheable: false),
          teacher: Resilience::Call.new(key: "admin.notice.teacher", cacheable: false),
          report: Resilience::Call.new(key: "admin.notice.report", cacheable: false),
          print: Resilience::Call.new(key: "admin.notice.print", cacheable: false),
          export_status: Resilience::Call.new(key: "admin.notice.export_status", cacheable: false)
        }
      end

      def semesters(access_token:)
        json_api_collection(:semesters, "/admin/semesters", access_token:,
                            params: { page: 1, per_page: 100 }, expected_type: "semester")
      end

      def search_teachers(access_token:, query:)
        json_api_collection(:search, "/admin/search/teachers", access_token:,
                            params: { q: query }, expected_type: "teacher")
      end

      def teacher(access_token:, id:)
        json_api_resource(:teacher, "/admin/teachers/#{id}", access_token:,
                          expected_type: "teacher", expected_id: id)
      end

      def report(access_token:, teacher_id:, semester_id:, period:)
        result = request_with(:report, "/admin/teachers/#{teacher_id}/notice", access_token:,
                              params: { semester_id:, period: })
        return result if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == 200

        document = JSON.parse(response.body)
        raise ShapeError unless document.is_a?(Hash)

        meta = document["meta"]
        rows = document["rows"]
        raise ShapeError unless valid_report_meta?(meta, teacher_id:, semester_id:, period:)
        raise ShapeError unless rows.is_a?(Array) && rows.all? { |row| valid_report_row?(row) }

        Success(Resilience::Outcome::Fresh.new(data: document.deep_symbolize_keys))
      rescue JSON::ParserError, TypeError, ShapeError
        Failure(:upstream_unavailable)
      end

      def print(access_token:, teacher_id:, semester_id:, period:)
        result = request_with(:print, "/admin/teachers/#{teacher_id}/notices/print", access_token:,
                              params: { semester_id:, period_kind: period })
        return result if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == 202

        document = JSON.parse(response.body)
        data = document["data"]
        raise ShapeError unless data.is_a?(Hash) && data["id"].present? && data["status_url"].is_a?(String)

        Success(Resilience::Outcome::Fresh.new(data: data.deep_symbolize_keys))
      rescue JSON::ParserError, TypeError, ShapeError
        Failure(:upstream_unavailable)
      end

      def export_status(access_token:, job_id:)
        return Failure(:invalid_request) unless /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i.match?(job_id.to_s)

        result = request_with(:export_status, "/admin/notices/print_batch/#{job_id}", access_token:)
        return result if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == 200

        document = JSON.parse(response.body)
        data = document["data"]
        raise ShapeError unless data.is_a?(Hash) && data["status"].is_a?(String)

        Success(Resilience::Outcome::Fresh.new(data: data.deep_symbolize_keys))
      rescue JSON::ParserError, TypeError, ShapeError
        Failure(:upstream_unavailable)
      end

      def print_batch(access_token:, kafedra_id:, semester_id:, period:)
        result = @calls.fetch(:print).call do
          http.request(method: :post, path: "/admin/kafedras/#{kafedra_id}/notices/print_batch",
                       headers: { "authorization" => "Bearer #{access_token}", "content-type" => "application/json" },
                       body: { notices_batch: { semester_id:, period_kind: period } })
        end
        return result if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == 202

        document = JSON.parse(response.body)
        data = document["data"]
        raise ShapeError unless data.is_a?(Hash) && data["id"].present? && data["status_url"].is_a?(String)

        Success(Resilience::Outcome::Fresh.new(data: data.deep_symbolize_keys))
      rescue JSON::ParserError, TypeError, ShapeError
        Failure(:upstream_unavailable)
      end

      private

      def json_api_collection(key, path, access_token:, params: {}, expected_type:)
        result = request_with(key, path, access_token:, params:)
        return result if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == 200

        document = JSON.parse(response.body)
        raise ShapeError unless document.is_a?(Hash) && document["data"].is_a?(Array)
        raise ShapeError unless valid_json_api_document?(document)

        resources = document["data"].map { |resource| normalize_resource(resource, expected_type:) }
        Success(Resilience::Outcome::Fresh.new(data: resources))
      rescue JSON::ParserError, TypeError, ShapeError
        Failure(:upstream_unavailable)
      end

      def json_api_resource(key, path, access_token:, expected_type:, expected_id:)
        result = request_with(key, path, access_token:)
        return result if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == 200

        document = JSON.parse(response.body)
        data = document["data"] if document.is_a?(Hash)
        raise ShapeError unless data.is_a?(Hash)
        raise ShapeError unless valid_json_api_document?(document)
        raise ShapeError unless data["type"] == expected_type && data["id"].to_s == expected_id.to_s

        resource = normalize_resource(data, expected_type:)

        Success(Resilience::Outcome::Fresh.new(data: resource))
      rescue JSON::ParserError, TypeError, ShapeError
        Failure(:upstream_unavailable)
      end

      def request_with(key, path, access_token:, params: {})
        @calls.fetch(key).call do
          http.request(method: :get, path: "#{path}#{query_string(params)}",
                       headers: { "authorization" => "Bearer #{access_token}" })
        end
      end

      def failure_for(status)
        case status
        when 401 then Failure(:session_expired)
        when 403 then Failure(:forbidden)
        when 404 then Failure(:not_found)
        when 422 then Failure(:invalid_request)
        else Failure(:upstream_unavailable)
        end
      end

      def valid_report_row?(row)
        row.is_a?(Hash) && row["date"].is_a?(String) && row["weekday"].is_a?(Integer) &&
          row["time_slot_start_time"].is_a?(String) && row["time_slot_end_time"].is_a?(String) &&
          row["weekday"].between?(1, 7) && valid_date?(row["date"]) &&
          valid_time?(row["time_slot_start_time"]) && valid_time?(row["time_slot_end_time"]) &&
          string_array?(row["groups"]) && string_array?(row["rooms"]) &&
          optional_string?(row["activity_type_name"]) && optional_string?(row["subject_name"]) &&
          (row["call_number"].nil? || row["call_number"].is_a?(Integer))
      end

      def valid_report_meta?(meta, teacher_id:, semester_id:, period:)
        return false unless meta.is_a?(Hash)

        teacher = meta["teacher"]
        semester = meta["semester"]
        return false unless teacher.is_a?(Hash) && teacher["id"] == teacher_id.to_i
        return false unless %w[last_name first_name].all? { |key| teacher[key].is_a?(String) }
        return false unless optional_string?(teacher["middle_name"])
        return false unless semester.is_a?(Hash) && semester["semester_id"] == semester_id.to_i
        return false unless semester["number"].is_a?(Integer) && semester["label"].is_a?(String)
        return false unless meta["period_kind"] == period.to_s && meta["period_label"].is_a?(String)

        dates = [meta["start_date"], meta["end_date"]]
        valid_dates = dates.all?(&:nil?) || dates.all? { |value| value.is_a?(String) && valid_date?(value) }
        valid_dates && semester.values_at("start_date", "end_date") == dates
      end

      def valid_date?(value)
        Date.iso8601(value)
        true
      rescue Date::Error
        false
      end

      def valid_time?(value) = /\A(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\z/.match?(value)
      def string_array?(value) = value.is_a?(Array) && value.all? { |item| item.is_a?(String) }
      def optional_string?(value) = value.nil? || value.is_a?(String)

      def normalize_resource(resource, expected_type:)
        raise ShapeError unless resource["type"] == expected_type
        raise ShapeError unless valid_attributes?(expected_type, resource["attributes"])

        attributes = resource["attributes"]
        normalized = case expected_type
        when "teacher"
          attributes.slice("first_name", "middle_name", "last_name").symbolize_keys
        when "semester"
          attributes.slice("number", "start_year", "end_year").symbolize_keys
        end
        normalized.merge(id: resource["id"])
      end

      def valid_json_api_document?(document)
        data = document["data"]
        resources = data.is_a?(Array) ? data : [data]
        included = document.key?("included") ? document["included"] : []
        return false unless included.is_a?(Array)

        (resources + included).all? { |resource| valid_json_api_resource?(resource) }
      end

      def valid_json_api_resource?(resource)
        return false unless resource.is_a?(Hash)
        return false unless resource["type"].is_a?(String) && nonnegative_id?(resource["id"])
        return false unless resource["attributes"].is_a?(Hash)

        relationships = resource.fetch("relationships", {})
        relationships.is_a?(Hash) && relationships.values.all? { |value| valid_relationship?(value) }
      end

      def valid_relationship?(relationship)
        return false unless relationship.is_a?(Hash)

        data = relationship["data"]
        data.nil? || valid_resource_identifier?(data) ||
          (data.is_a?(Array) && data.all? { |item| valid_resource_identifier?(item) })
      end

      def valid_resource_identifier?(identifier)
        identifier.is_a?(Hash) && identifier["type"].is_a?(String) && nonnegative_id?(identifier["id"])
      end

      def nonnegative_id?(value) = value.is_a?(String) && /\A\d+\z/.match?(value)

      def valid_attributes?(type, attributes)
        case type
        when "teacher"
          %w[first_name last_name].all? { |key| attributes[key].is_a?(String) } &&
            optional_string?(attributes["middle_name"])
        when "semester"
          %w[number start_year end_year].all? { |key| attributes[key].is_a?(Integer) }
        else
          false
        end
      end
    end
  end
end
