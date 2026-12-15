# Astra working setup — 2026-09-08

## Configuration saved

Workspace `.codex/config.toml` selects `gpt-6-astra`, `xhigh` reasoning and `features.multi_agent = false`. Installed CLI: 0.153.4. This is a project default for sessions that load trusted project configuration; it does not alter an already-running session or override application-managed settings. No credentials, provider endpoints, permissions or global settings were changed.

`xhigh` is a deliberate choice for this cross-service correctness task, not a claim that it is universally fastest or best. The Codex configuration reference lists xhigh; Astra's API also lists max, but API options must not be assumed to be CLI configuration values. Avoid invented temperature, context-window or hidden quality settings.

## Selected skills and knowledge sources

Use the installed skills selectively, not all together:

| Work | Choice | Reason |
| --- | --- | --- |
| Ruby code changes | karpathy-guidelines | Small explicit changes and concrete acceptance; user prohibition on new tests overrides its test examples. |
| Product UI | interface-design | Preserve hierarchy, tokens and Russian admin workflow. No redesign approval ceremony for already-authorized fixes. |
| Rendered verification | browser + frontend-testing-debugging | Exercise real interactions and inspect resulting state; no reviewer agents. |
| SQL/transactions | supabase-postgres-best-practices | Relevant PostgreSQL guidance; not a reason to introduce Supabase. |
| Browser APIs/CSS | modern-web-guidance | Look up the particular feature; do not make package maintenance the task. |
| Codex settings | openai-docs | Check supported configuration against official documentation. |

The skills.sh directory and PostgreSQL skill listing were inspected. Popularity is discovery evidence, not proof of quality. The Rails skill CLI search was attempted; no third-party Rails package is approved or installed solely from search output. Existing curated skills plus Rails/Hanami version-specific primary documentation are a better fit than an uninspected Rails bundle that may impose Active Record business models or mandatory tests.

## Working method

User-directed single-agent execution replaces historical delegated review requirements. Build a complete usable workflow and verify it directly. Keep concise instructions, current contract evidence and concrete finish conditions. Avoid repeated documentation-only milestones and speculative infrastructure while administrator workflows fail.

Immediate order:
1. Confirm the browser URL, running source and authentication; distinguish transport/proxy errors from application errors.
2. Reproduce workload creation and identify the exact failed request/state.
3. Fix create workload -> assign teacher -> place lesson with preserved context and actionable errors.
4. Verify the newly added safe editing path through deployment/build parity and then extend it to transfers, swaps and batch semantics; preserve old data on rejection.
5. Verify reload/read-back, keyboard/mobile operation, invalid input, conflict and authorization boundaries. Do not use user data as disposable fixtures.

Completion means an administrator can perform these actions in the running site, not merely that routes exist. React retirement and the remaining migration continue afterward.

## Sources and limits

- [Astra model and prompting guidance](https://developers.openai.com/api/docs/guides/latest-model): explicit task priorities, follow-through and conflict-free skill instructions.
- [Codex configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference): model, reasoning and multi-agent settings.
- [Persistent AGENTS.md instructions](https://learn.chatgpt.com/docs/agent-configuration/agents-md): project instruction mechanism.
- [Rails security guide](https://guides.rubyonrails.org/security.html): sessions, CSRF and injection considerations; apply to installed Rails version and existing authentication architecture.
- [Skills directory](https://skills.sh/) and [PostgreSQL skill](https://skills.sh/supabase/agent-skills/supabase-postgres-best-practices): discovery, not a universal best-skill ranking.

The Hanami 2.3 guide fetch failed during this setup pass. Consult installed contracts and retrieve the exact relevant official guide during implementation; do not claim that guide was verified here.

## Verification and discovery results

`codex features list` successfully parsed the project configuration and reported `multi_agent stable false`. This verifies that CLI setting, not the active session's model selection.

The Rails search returned `jeffallan/claude-skills@rails-expert` (4.1K installs reported by the directory). Its actual SKILL.md was inspected: it prescribes Active Record and comprehensive specs above 95% coverage, so it was not installed for this API-owned-data/no-new-tests project. No unreviewed third-party package was added.

Direct localhost health request with `curl --noproxy '*'` returned 200. The earlier proxied 502 must not be used as proof that Rails is broken. Use explicit localhost proxy bypass for runtime diagnostics; preserve proxy access for external requests where necessary. This health check does not prove workload or schedule mutations work.

The 2026-09-08 source verification reached the host Rails process and a host Hanami process built from the current API tree: an existing event editor rendered, a no-op edit returned `303`, and an occupied-slot edit returned the Russian conflict alert while the original event remained in the grid. Workload validation failures preserved the editor, subject search and selected group. Docker containers may still run older images until rebuilt.

## SoL-Pi project extension — 2026-09-28

Pi 0.85.1 and Node 22.22.1 are installed. The project-local package registration in `.pi/settings.json` points to `.pi/git/github.com/NVlabs/SoL-Pi` (main, `1559b5cb12c72da4a485bc50fe326586b216fb19`). The project config `.pi/sol-pi.json` enables all four mechanisms: Action Fusion, ObservationPack, Evidence-Preserving Reducer, and Online Context Compact. Its effective reducer route resolves to `openai-codex/gpt-5.6-luna`; `cacheWriteReadRatio` is 12.5. Pi owns provider authentication; no credential is stored in the project config.

The source checkout was clean before and after validation. `npm ci --ignore-scripts`, `npm run check` (TypeScript, 158 tests, package dry run), `node scripts/check-pi-compat.mjs`, the all-mechanisms Vitest case (4 tests), and `check-sol-pi-config.mjs --require-all-enabled` passed. `npm audit --audit-level=high` completed and reported two moderate Vitest/@vitest-mocker advisories, with no high-severity finding; the available fix is outside the declared Vitest range, so the upstream dependency was not changed. Pi startup with `--offline --approve --no-session` listed the SoL-Pi extension without a load error and made no model request; it reported that no models were available offline.

Security note: SoL-Pi documents that EPR may send eligible long diagnostic-log content to its configured reducer model, and that secret detection is not complete. Ongoing users should avoid enabling EPR for work whose logs must remain local. This workspace retains the requested all-enabled profile; no diagnostic-log reduction was triggered during validation.
