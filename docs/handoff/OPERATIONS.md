# Windows execution, verification and repository runbook

Commands use PowerShell on the shared workstation. Run root Compose commands from `C:\Users\Asus\Desktop\milk_schedule`; run nested Git commands with explicit `-C apps/schedule_web` or from that repository. Resolve paths first. Do not translate a PowerShell path list into `cmd /c` deletion commands.

## 1. Startup inspection

```powershell
Get-Location
git -C apps/schedule_web rev-parse --show-toplevel
git -C apps/schedule_web status --short --branch
git -C apps/api_geteway status --short --branch
git -C apps/frontend status --short --branch
git status --short
rg --files -g AGENTS.md -g SKILL.md
docker compose ps --format 'table {{.Service}}\t{{.State}}\t{{.Status}}'
ruby --version
Get-Command npx -ErrorAction SilentlyContinue
```

The root and siblings may be dirty. Record, do not clean them. Use `rg`/`rg --files` first for source searches. PowerShell wildcards in native-command filenames are not always expanded; search a real directory with `rg -g`. Use `Get-Content -Encoding utf8` for Russian source. Do not change global Git identity, profiles or system environment as a convenience.

Read Gemfile.lock for resolved versions, not only constraints or comments. Containerized Linux is the deployment reference; the Windows Falcon signal shim is local compatibility. Resolve applicable ancestor/repository `AGENTS.md` instructions as well as files inside the tree.

## 2. Secrets and configuration

Real values are in local ignored configuration, not this handoff. Never paste proxy credentials, passwords, tokens, cookie jars or connection URLs into tracked files/output/review prompts. If networking requires the previously supplied proxy, set process-local configuration from the local secret source, then remove it. PowerShell uses `$env:HTTPS_PROXY`, unlike cmd.exe `set`. Do not put a credential-bearing literal in an example.

Compose `env_file: .env.local` injects container variables; it does not automatically supply `${VAR}` interpolation in YAML. Use the repository's intended root `--env-file` invocation when required, after inspecting configuration safely. Avoid printing full Compose config, docker inspect, environment dumps or unrestricted logs. Use formatted service/state/image fields.

Rails variables include `SECRET_KEY_BASE`, `API_GETEWAY_URL`, `REDIS_URL`, `WEB_CONCURRENCY`, `UPSTREAM_TIMEOUT_CONNECT/READ/TOTAL`, `BREAKER_THRESHOLD/WINDOW/COOLDOWN`, `CACHE_FRESH_TTL/STALE_TTL`, `RATE_LIMIT_GENERAL/LOGIN`, `REDIS_POOL_SIZE`, `TRUSTED_PROXIES`, `ASSUME_SSL`, `FORCE_SSL`, and legacy `ADMIN_PANEL_URL`. Current numeric coercion is not range validation. Secure cookies/HTTPS redirects require the actual TLS/proxy environment; plain local HTTP otherwise drops cookies or redirects incorrectly.

Encrypted Rails credentials may be tracked; decryption keys remain ignored and outside the Docker context. Git exclusion does not stop Docker `COPY . .`. This handoff adds explicit secret/artifact exclusions to `.dockerignore` and browser/decryption-key exclusions to `.gitignore`, without changing application behavior.

## 3. Updating the runtime

Inspect the build context exclusions first. For Rails-only changes:

```powershell
docker compose build schedule_web
docker compose up -d --no-deps schedule_web
docker compose exec -T schedule_web bin/rails zeitwerk:check
docker compose exec -T schedule_web bin/rails routes
curl.exe --silent --show-error --output NUL --write-out '%{http_code}' http://localhost:3000/up
curl.exe --silent --show-error --output NUL --write-out '%{http_code}' http://localhost:3000/readyz
```

Run sequentially and inspect `$LASTEXITCODE` after each native command. Do not continue after a failed build and claim new code is running. `--no-deps` avoids restarting unrelated services. Start missing dependencies deliberately without resetting storage. PostgreSQL's Compose service name is `db`; its container name is `postgres`.

Never run `docker compose down -v`, volume prune, destructive DB setup/reset tasks or unscoped cleanup. Existing PostgreSQL, MinIO and Redis storage contains user work. Migrations belong to the API; inspect its actual tasks/help/migration docs before execution. Do not invent Rails `db:migrate` in this frontend.

### Temporary fallback for blocked builds

Prior Docker Hub metadata timeouts led to selective source copies. These alter the container and disappear on recreation. Keep an exact copied-file list, compare hashes and state that the image remains old. Example after verifying the source/destination exist:

```powershell
docker compose cp apps/schedule_web/app/lib/operations/admin/load_notice_workspace.rb schedule_web:/app/app/lib/operations/admin/load_notice_workspace.rb
docker compose restart schedule_web
```

For CSS/JS, copy each required source/import/layout, then compile inside the production container:

```powershell
docker compose exec -T schedule_web bin/rails assets:precompile
docker compose restart schedule_web
```

Do not copy the whole workspace/secrets. Restart does not copy files or build assets. API changes need separate source/runtime evidence. Reverify a reproducible normal build when available. Do not overwrite host source with an older container to eliminate a mismatch.

## 4. Checks without new tests

Do not create tests, fixtures or placeholder specs. Use syntax/framework checks and controlled manual runtime verification. Host Ruby syntax without booting:

```powershell
$rubyFiles = @(rg --files apps/schedule_web/app apps/schedule_web/config apps/schedule_web/lib -g '*.rb')
foreach ($rubyFile in $rubyFiles) {
  $syntaxOutput = & ruby -c $rubyFile 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Ruby syntax failed: $rubyFile`n$syntaxOutput" }
}
"Ruby syntax checked: $($rubyFiles.Count) files"
```

Run Zeitwerk/routes against the just-built container or properly configured local bundle. Parse locale YAML using Ruby's appropriate loader. ERB rendering must account for Rails capture helpers; plain ERB compilation can misdiagnose valid Rails templates. Browser/importmap execution verifies Stimulus more meaningfully than assuming Node CommonJS syntax mode matches ES modules.

For live mutations: read current state; allocate agent-owned disposable data; record exact IDs; perform a real UI/API action; re-read authoritative state; verify relevant invalid/forbidden/conflict/expired/partial scenarios; clean up only agent-owned rows in dependency order; prove the original state remains. Audit rows are expected and must not be erased to hide the walkthrough. If a timeout may have committed, read back before replaying. Extract safe log fields rather than copying full logs. Keep temporary credential helpers ignored and remove them when finished.

## 5. Browser workflow

Prefer an available in-app browser. It was unavailable during the earlier migration, so Playwright CLI was used on this workstation. Re-check availability. No Playwright test files are needed.

```powershell
npx --yes --package @playwright/cli playwright-cli --help
npx --yes --package @playwright/cli playwright-cli list
npx --yes --package @playwright/cli playwright-cli snapshot
```

Check current URL/role before using an existing session. Refresh snapshots after navigation before using element refs. Consult CLI help for named sessions, screenshots and print commands instead of inventing flags. Keep auth-state exports/traces outside tracked docs. Verify all relevant viewports, keyboard/print and console/network assets. Do not rewrite DOM to fake a successful screenshot. Label concepts separately from rendered evidence.

## 6. Git ownership and initial commit

Initial capture is **inside `apps/schedule_web` only**. Before this handoff it had unborn `master`, no commits and no remote. Confirm those conditions before renaming to `main`; do not overwrite an existing branch/history. Later agents must inspect current state and not repeat initial-repository operations.

```powershell
git -C apps/schedule_web branch --show-current
git -C apps/schedule_web log -1 --oneline
git -C apps/schedule_web remote -v
git -C apps/schedule_web ls-files --others --exclude-standard
git -C apps/schedule_web diff --cached --stat
git -C apps/schedule_web diff --cached --check
git -C apps/schedule_web diff --cached --name-only
```

An unborn repository makes `log` fail normally; not every error means unborn. Use configured Git identity, asking only if missing. Stage explicit owned paths, never root `git add .`/`-A`. Allow intended source/config/docs/static public assets/Gemfile/lock and keepers. Inspect vendor individually; it contained only two empty keepers at preparation. Exclude env files, decryption keys, logs/tmp/cache, compiled assets, raw browser state, dumps/uploads and credential helpers. Curated screenshots require visual/provenance inspection.

Scan staged text for private keys, credential-bearing URLs and real token/password literals. Report only filename/category, never matched secrets. Inspect binary evidence separately. Avoid broad reformatting of existing source to eliminate harmless whitespace. After commit verify `main`, actual contents, clean nested status and unchanged parent/siblings. The initial commit is local; no push/deployment is requested.

## 7. Batch evidence template

```text
Task/subtask and user-visible result:
Repositories/source revision/diff:
Verified API verb/path/envelope/role/shape:
Runtime image or copied-file list/hashes:
Checks actually run/results:
Routes/roles/viewports:
Disposable IDs and cleanup:
Unverified checks/reason:
Reviewer verdict and correction cycle (0..3):
Remaining dependencies/next step:
Rollback:
```

The record must let another agent resume without guessing permissions, repeating completed work or trusting a stale Complete label.
