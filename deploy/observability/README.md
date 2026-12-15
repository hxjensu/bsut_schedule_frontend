# Local observability provisioning

These files are the application-side contract for the planned local stack:
Prometheus scrapes Rails, and Grafana reads Prometheus. They are intentionally
kept outside the root Compose file so an operator can review image versions,
network exposure, storage and secrets before enabling the overlay.

The checked-in overlay is `docker-compose.observability.yml`. Run it from the
workspace root with the main Compose file and set `GRAFANA_ADMIN_PASSWORD` in
the shell first. The Prometheus target is `schedule_web:3000/metrics`; Grafana
is bound to loopback on port 3001. Do not commit an admin password.

The dashboard only uses bounded metric labels. Request IDs belong in JSON logs
and should be searched in Loki, never added as Prometheus labels.

The Fluentd image builds the Loki output plugin from the pinned base image and
uses a 128 MiB file buffer with `drop_oldest_chunk` overflow. Mount Docker's
container log directory read-only and provide a writable named volume for
`/fluentd/state`; never mount the Docker socket. Loki uses a separate named
volume with seven-day local retention in this development profile.
