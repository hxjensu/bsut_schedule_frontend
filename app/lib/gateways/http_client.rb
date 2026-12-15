# frozen_string_literal: true

require "async/http"
require "protocol/http/headers"
require "securerandom"

module Gateways
  # The only outbound HTTP in the service. Uses async-http so a request in
  # flight yields the reactor, letting sibling fibers serve assets and other
  # pages meanwhile.
  class HttpClient
    Response = Struct.new(:status, :body, keyword_init: true)

    def initialize(base_url: nil)
      @fixed_base_url = base_url
      base_url ||= discovery_url
      @endpoint = Async::HTTP::Endpoint.parse(base_url)
      @base_path = @endpoint.path.to_s.chomp("/")
    end

    def request(method:, path:, headers: {}, body: nil)
      encoded = body.nil? ? nil : [JSON.generate(body)]
      perform(method:, path:, headers: default_headers.merge(headers), body: encoded)
    end

    # Excel uploads are the only Rails-to-API request that carries a file. Keep
    # the multipart encoding here so the browser never receives the API token.
    # The upstream validator limits files to 20 MB by default, making a buffered
    # body appropriate while preserving async-http's normal request lifecycle.
    def request_multipart(method:, path:, headers: {}, fields: {}, file:)
      boundary = "----schedule-web-#{SecureRandom.hex(16)}"
      encoded = multipart_body(boundary:, fields:, file:)
      multipart_headers = default_headers.except("content-type").merge(
        "content-type" => "multipart/form-data; boundary=#{boundary}"
      ).merge(headers)

      perform(method:, path:, headers: multipart_headers, body: [encoded])
    end

    private

    def perform(method:, path:, headers:, body:)
      upstream = nil
      response = nil
      refresh_endpoint!
      full_path = "#{@base_path}#{path}"

      # A gateway can be short-lived (including every readiness probe). Closing
      # only its response leaves an idle connection in an otherwise orphaned
      # pool for the lifetime of Falcon's event loop. Own the pool per call.
      upstream = Async::HTTP::Client.new(@endpoint)
      response = upstream.public_send(
        method.to_s.downcase,
        full_path,
        ::Protocol::HTTP::Headers[headers.to_a],
        body
      )

      raw = response.read
      raise Resilience::RetryableError, "upstream #{response.status}" if response.status >= 500

      Response.new(status: response.status, body: raw)
    rescue Errno::ECONNREFUSED, Errno::ECONNRESET, Errno::EPIPE, IOError, SocketError => error
      raise Resilience::RetryableError, error.message
    ensure
      begin
        response&.close
      ensure
        upstream&.close
      end
    end

    def multipart_body(boundary:, fields:, file:)
      body = +"".b
      fields.compact.each do |name, value|
        body << "--#{boundary}\r\n"
        body << "Content-Disposition: form-data; name=\"#{multipart_token(name)}\"\r\n\r\n".b
        body << value.to_s.b
        body << "\r\n"
      end

      tempfile = file.fetch(:tempfile)
      tempfile.rewind
      body << "--#{boundary}\r\n"
      body << "Content-Disposition: form-data; name=\"file\"; filename=\"#{multipart_token(file.fetch(:filename))}\"\r\n".b
      body << "Content-Type: #{multipart_token(file[:content_type].presence || "application/octet-stream")}\r\n\r\n".b
      body << tempfile.read.b
      body << "\r\n--#{boundary}--\r\n"
      tempfile.rewind
      body
    end

    def multipart_token(value)
      value.to_s.gsub(/[\r\n\\\"]/, "_")
    end

    def discovery_url
      ENV["DISCOVERY_ENABLED"] == "1" ? MilkDiscovery.endpoint("api-geteway") : ScheduleWeb::Settings.config.api_geteway_url
    end

    def refresh_endpoint!
      url = @fixed_base_url || discovery_url
      return if @endpoint.to_s == Async::HTTP::Endpoint.parse(url).to_s
      @endpoint = Async::HTTP::Endpoint.parse(url)
      @base_path = @endpoint.path.to_s.chomp("/")
    end

    def default_headers
      {
        "accept" => "application/json",
        "content-type" => "application/json",
        "x-request-id" => (::Current.request_id if defined?(::Current) && ::Current.respond_to?(:request_id)).to_s
      }.compact_blank
    end
  end
end
