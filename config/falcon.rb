# frozen_string_literal: true

# falcon 0.57 (resolved by the Gemfile's "~> 0.52") no longer autoloads
# Falcon::Environment::Rack the way older 0.52.x releases did; it must be
# required explicitly before `service` can `include` it.
require "falcon/environment/rack"

# Windows-only host compatibility shim: async-container unconditionally traps
# SIGHUP to support hot restart, but MRI on Windows has no SIGHUP and raises
# ArgumentError. This is purely a local `bundle exec falcon host` convenience
# for a Windows workstation — the Linux Docker image (the real deployment
# target) has SIGHUP and never touches this branch.
if Gem.win_platform?
  module WindowsSignalCompat
    def trap(signal, *args, &block)
      super
    rescue ArgumentError
      nil
    end
  end
  Signal.singleton_class.prepend(WindowsSignalCompat)
end

# The `service do ... end` block below is instance_exec'd against a
# Async::Service::Environment::Builder, which is a BasicObject subclass with
# no Kernel mixed in. A bare `Integer(...)` call inside that block does not
# resolve to Kernel#Integer — it silently falls through to the builder's
# method_missing (which backs the `count`/`endpoint` DSL) and returns a Symbol
# instead of coercing the string, so `count` ends up bound to `:Integer`
# rather than an integer. Coercing here, in ordinary top-level scope, and
# passing in the already-Integer local avoids that trap.
concurrency = Integer(ENV.fetch("WEB_CONCURRENCY", "1"))
raise "WEB_CONCURRENCY must be positive" unless concurrency.positive?

# Falcon::Environment::Rackup resolves `config.ru` as `File.expand_path("config.ru", root)`,
# and `root` defaults to the directory containing this file — i.e. config/, not
# the app root where config.ru actually lives (standard Rails layout). Same
# BasicObject/no-Kernel caveat as above applies to `__dir__`, so this is
# computed here, in ordinary scope, rather than inside the block.
app_root = File.expand_path("..", __dir__)

# One worker by default; explicitly increase only after measuring load. Fibers give
# concurrency within a process; forking gives parallelism across cores.
service "schedule_web" do
  include Falcon::Environment::Rack

  root app_root
  count concurrency
  endpoint { Async::HTTP::Endpoint.parse("http://0.0.0.0:3000") }
end
