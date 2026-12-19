# frozen_string_literal: true

if ENV["DISCOVERY_ENABLED"] == "1"
  require "milk_discovery"
  MilkDiscovery.wait_for("api-geteway", "redis")
  MilkDiscovery.start_registration!
end
