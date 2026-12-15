# frozen_string_literal: true

module Operations
  module Admin
    class PlaceRecommendation
      include Dry::Monads[:result]
      def initialize(gateway: ScheduleWeb::Container["gateways.admin.schedule_workspace"])
        @gateway = gateway
      end

      def call(access_token:, signed_recommendation:)
        recommendation = Rails.application.message_verifier(:schedule_recommendation).verify(
          signed_recommendation, purpose: "schedule-placement"
        )
        return Failure(:invalid_request) unless recommendation.is_a?(Hash)

        @gateway.place(access_token:, recommendation: recommendation.deep_symbolize_keys)
      rescue ActiveSupport::MessageVerifier::InvalidSignature
        Failure(:invalid_request)
      end
    end
  end
end
