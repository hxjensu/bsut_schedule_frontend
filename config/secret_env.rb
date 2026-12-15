# frozen_string_literal: true

module ScheduleWeb
  # Resolve mounted secret files before Rails reads SECRET_KEY_BASE or service URLs.
  module SecretEnv
    KEYS = %w[SECRET_KEY_BASE REDIS_URL].freeze

    def self.load!
      KEYS.each do |key|
        file_key = "#{key}_FILE"
        path = ENV[file_key]
        next if path.nil?
        raise ArgumentError, "#{file_key} must be an absolute path" unless path.start_with?("/")

        stat = File.lstat(path)
        raise ArgumentError, "#{file_key} must refer to a regular non-symlink file" unless stat.file?
        raise ArgumentError, "#{file_key} permissions allow writes by group or others" unless (stat.mode & 0o022).zero?
        raise ArgumentError, "#{file_key} is too large" if stat.size > 65_536

        value = File.binread(path).sub(/\r?\n\z/, "").force_encoding(Encoding::UTF_8)
        raise ArgumentError, "#{file_key} is empty" if value.empty?
        raise ArgumentError, "#{file_key} must contain UTF-8 text" unless value.valid_encoding?
        raise ArgumentError, "#{file_key} contains a NUL byte" if value.include?("\0")

        ENV[key] = value
        ENV.delete(file_key)
      rescue Errno::ENOENT, Errno::EACCES => error
        raise ArgumentError, "Unable to read #{file_key}: #{error.class}"
      end
    end
  end
end
