# Compile gems and Rails assets in a separate stage so build tools and caches
# never enter the runtime image.
FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS frontend-build
WORKDIR /source/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM ruby:3.4.13-slim-trixie@sha256:d1495ff8630c2f86d61f9bda1b8951851f90274aa840c7e62e97876f7c4b3130 AS build

ENV BUNDLE_WITHOUT=development
WORKDIR /app

RUN rm -rf /var/lib/apt/lists/* \
    && find /etc/apt -type f \( -name '*.list' -o -name '*.sources' \) -exec sed -i -e 's|http://deb.debian.org/|https://deb.debian.org/|g' -e 's|http://security.debian.org/|https://security.debian.org/|g' {} + \
    && apt-get -o APT::Update::Error-Mode=any -o Acquire::Retries=3 update -qq \
    && apt-get install -y --no-install-recommends \
      build-essential git pkg-config libyaml-dev libssl-dev \
    && rm -rf /var/lib/apt/lists/*

COPY Gemfile Gemfile.lock ./
RUN bundle config set without development && bundle install --jobs 4 --retry 3 && rm -rf /usr/local/bundle/cache

COPY . .
COPY --from=frontend-build /source/app/assets/builds/admin_ui ./app/assets/builds/admin_ui

# Propshaft only serves assets live in development and test. Build with
# placeholders because compose injects the real secrets at runtime.
RUN RAILS_ENV=production \
    SECRET_KEY_BASE_DUMMY=1 \
    API_GETEWAY_URL=http://build.invalid \
    REDIS_URL=redis://build.invalid:6379/0 \
    bundle exec rails assets:precompile

FROM ruby:3.4.13-slim-trixie@sha256:d1495ff8630c2f86d61f9bda1b8951851f90274aa840c7e62e97876f7c4b3130 AS runtime
ENV BUNDLE_WITHOUT=development \
    RAILS_ENV=production \
    RACK_ENV=production \
    HOME=/tmp \
    BUNDLE_USER_HOME=/tmp/bundle
WORKDIR /app
RUN rm -rf /var/lib/apt/lists/* \
    && find /etc/apt -type f \( -name '*.list' -o -name '*.sources' \) -exec sed -i -e 's|http://deb.debian.org/|https://deb.debian.org/|g' -e 's|http://security.debian.org/|https://security.debian.org/|g' {} + \
    && apt-get -o APT::Update::Error-Mode=any -o Acquire::Retries=3 update -qq \
    && apt-get install -y --no-install-recommends \
      ca-certificates curl libyaml-0-2 tzdata \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --only-upgrade login.defs passwd \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /usr/local/bundle /usr/local/bundle
RUN ruby -rfileutils -e 'Gem::Specification.default_stubs.select { |s| s.name == "json" && s.version < Gem::Version.new("2.19.9") }.each { |s| FileUtils.rm_rf(s.full_gem_path); FileUtils.rm_f(s.loaded_from) }'
COPY --from=build /app /app
USER 65532:65532
EXPOSE 3000
CMD ["bundle", "exec", "falcon", "host", "config/falcon.rb"]
