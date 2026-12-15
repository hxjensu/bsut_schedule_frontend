# frozen_string_literal: true

require "base64"

module Entities
  class Account < Dry::Struct
    STAFF_ROLES = %w[super_admin faculty_admin kafedra_admin scheduler].freeze

    transform_keys(&:to_sym)

    attribute :id,    Types::String
    attribute :email, Types::String
    attribute :role,  Types::String
    attribute :roles, Types::Array.of(Types::String).default { [] }
    attribute :permission_grants, Types::Array.of(Types::Hash).default { [] }
    attribute :must_change_password, Types::Bool.default(false)
    attribute :expires_at, Types::Integer.default(0)

    # Decodes the JWT payload WITHOUT verifying the signature. This is display
    # only — every authorization decision is made upstream by api_geteway,
    # which does verify. Never gate a security-relevant action on this.
    #
    # Verified claim set (decoded from a live token 2026-08-13):
    #   sub, role, teacher_id, must_change_password, scopes, jti, iat, exp
    def self.from_access_token(token, email)
      payload = JSON.parse(Base64.urlsafe_decode64(pad(token.split(".")[1].to_s)))
      new(
        id: payload["sub"].to_s,
        email: email,
        role: payload["role"].to_s.presence || "unknown",
        roles: Array(payload["roles"]).presence || [payload["role"].to_s],
        permission_grants: Array(payload["permission_grants"]),
        must_change_password: payload["must_change_password"] == true,
        expires_at: payload["exp"].to_i
      )
    rescue StandardError
      new(id: "", email: email, role: "unknown")
    end

    def self.pad(segment) = segment + "=" * ((4 - segment.length % 4) % 4)

    def has_role?(value) = effective_roles.include?(value.to_s)
    def effective_roles = roles.presence || [role]
    def staff? = (effective_roles & STAFF_ROLES).any? || has_permission?("references.manage") || has_permission?("schedule.publish")
    def teacher? = has_role?("teacher")
    def has_permission?(value) = permission_grants.any? { |grant| grant[:permission].to_s == value.to_s || grant["permission"].to_s == value.to_s }
    def manage_references? = has_role?("super_admin") || has_permission?("references.manage")

    # Access tokens live 900s. Treat a token within 60s of expiry as already
    # expired so a page's fan-out refreshes once up front rather than having
    # several concurrent calls each discover a 401 mid-render.
    def expiring_soon? = expires_at.positive? && Time.now.to_i >= (expires_at - 60)
  end
end
