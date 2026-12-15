# frozen_string_literal: true

module Gateways
  module Admin
    class ExcelImportsGateway < BaseGateway
      INDEX_KEY = "admin.excel_imports.index"
      SEMESTERS_KEY = "admin.excel_imports.semesters"
      WRITE_KEY = "admin.excel_imports.write"
      EXCEL_CONTENT_TYPES = {
        ".xls" => "application/vnd.ms-excel",
        ".xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      }.freeze

      def initialize(http: HttpClient.new, index_call: Resilience::Call.new(key: INDEX_KEY, cacheable: false), semesters_call: Resilience::Call.new(key: SEMESTERS_KEY, cacheable: false), write_call: Resilience::Call.new(key: WRITE_KEY, cacheable: false, attempts: 1, timeout_total: 120.0))
        super(http:)
        @index_call = index_call
        @semesters_call = semesters_call
        @write_call = write_call
      end

      def index(access_token:, page: 1, per_page: 20)
        result = @index_call.call do
          http.request(method: :get, path: "/admin/files#{query_string(page:, per_page:)}", headers: authorization(access_token))
        end
        collection_result(result)
      end

      def semesters(access_token:)
        result = @semesters_call.call do
          http.request(method: :get, path: "/admin/semesters?page=1&per_page=100", headers: authorization(access_token))
        end
        collection_result(result).fmap { |outcome| outcome.data.fetch(:rows) }
      end

      def upload(access_token:, file:, semester_id: nil)
        result = @write_call.call do
          http.request_multipart(
            method: :post,
            path: "/admin/uploads/excel",
            headers: authorization(access_token),
            fields: { semester_id: },
            file: { tempfile: file.tempfile, filename: file.original_filename,
                    content_type: EXCEL_CONTENT_TYPES.fetch(File.extname(file.original_filename.to_s).downcase, file.content_type) }
          )
        end
        resource_result(result, expected_status: 201)
      end

      def destroy(access_token:, id:)
        result = @write_call.call do
          http.request(method: :delete, path: "/admin/files/#{Integer(id)}", headers: authorization(access_token))
        end
        return Failure(:invalid_request) unless result.success?

        response = result.value!.data
        response.status == 204 ? Success(Resilience::Outcome::Fresh.new(data: true)) : failure_for(response.status)
      rescue ArgumentError, TypeError
        Failure(:invalid_request)
      end

      private

      attr_reader :index_call, :semesters_call, :write_call

      def collection_result(result)
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == 200

        document = JSON.parse(response.body)
        rows = JsonApi.collection(document)
        Success(Resilience::Outcome::Fresh.new(data: { rows:, has_next: document.dig("links", "next").present? }))
      rescue JSON::ParserError, TypeError
        Failure(:upstream_unavailable)
      end

      def resource_result(result, expected_status:)
        return Failure(result.failure) if result.failure?

        response = result.value!.data
        return failure_for(response.status) unless response.status == expected_status

        Success(Resilience::Outcome::Fresh.new(data: JsonApi.resource(JSON.parse(response.body))))
      rescue JSON::ParserError, TypeError
        Failure(:upstream_unavailable)
      end

      def authorization(access_token) = { "authorization" => "Bearer #{access_token}" }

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
    end
  end
end
