# frozen_string_literal: true

source "https://rubygems.org"
# "~> 3.4.2" (not a hard "3.4.2" pin) so the same Gemfile satisfies both the
# host toolchain (3.4.7, verified) and the Docker base image (ruby:3.4.2).
ruby "~> 3.4.2"

gem "rails", "~> 8.0"
gem "propshaft"
gem "importmap-rails"
gem "turbo-rails"
gem "stimulus-rails"

# Fiber reactor. Falcon replaces Puma; async-http and async-redis keep every
# outbound call non-blocking so one request never parks the reactor.
gem "falcon", "~> 0.52"
gem "async", "~> 2.42"
gem "async-http", "~> 0.105"
gem "async-redis"

# dry-rb. Mirrors apps/api_geteway so both Ruby services read the same way.
gem "dry-configurable"
gem "dry-container"
gem "dry-auto_inject"
gem "dry-types"
gem "dry-struct"
gem "dry-validation"
gem "dry-monads"
gem "dry-operation", ">= 1.0.1"

gem "rack-attack"

# config.time_zone = "Europe/Moscow" needs zoneinfo data; Windows (the host
# dev toolchain used to build this service) ships none, so ActiveSupport's
# TZInfo lookup raises TZInfo::DataSourceNotFound at boot without this gem.
# Debian's ruby:3.4.2 image (the Docker target) has system zoneinfo already,
# so this is inert there — Bundler simply skips it off-platform.
gem "tzinfo-data", platforms: %i[windows jruby]

group :development do
  gem "dotenv"
  gem "brakeman", require: false
  gem "rubocop-rails-omakase", require: false
end
