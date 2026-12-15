ENV["BUNDLE_GEMFILE"] ||= File.expand_path("../Gemfile", __dir__)

require_relative "secret_env"
ScheduleWeb::SecretEnv.load!

require "bundler/setup" # Set up gems listed in the Gemfile.
