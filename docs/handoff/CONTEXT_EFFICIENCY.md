# Context efficiency and memory candidates

Researched 2026-09-09. Serena's project MCP and memories are active. Context7 is registered as an optional project MCP for new Codex sessions. No project files were uploaded.

## Recommended shortlist

1. **Serena** — strongest fit to trial for Ruby symbol/reference retrieval and project memories. Supports Codex through MCP and Ruby through its language-server backend. Use upstream setup instructions, not marketplace copies; upstream explicitly warns those can be stale. Trial separately against the Rails and Hanami repositories before indexing the entire workspace. Framework metaprogramming can still require ordinary source inspection. Source: https://github.com/oraios/serena and https://oraios.github.io/serena/02-usage/030_clients.html
2. **RTK** — compact output for supported Git, Docker, dependency and lint commands. Upstream advertises 60–90% reduction in command-output tokens, estimates tokens with bytes/4, offers a Windows binary and documents Codex integration through AGENTS.md/RTK.md instructions. This is not proof of total token or latency savings. Preserve raw diagnostics when investigating failure; do not blindly filter away evidence. Source: https://github.com/rtk-ai/rtk
3. **Context7** — on-demand library documentation, not project memory. Use generic library/version questions; do not include secrets/private source in remote queries. Source: https://github.com/upstash/context7 and https://context7.com/docs/security/data-privacy
4. **MCP reference memory server** — alternative lightweight knowledge-graph memory, not a code index. Useful for explicit decisions/entities but requires deliberate maintenance. Prefer one memory owner instead of overlapping memory systems. Source: https://github.com/modelcontextprotocol/servers/tree/main/src/memory

No verified Astra-specific skill or independent benchmark establishes a guaranteed 2–10x end-to-end improvement here. More tools can increase context overhead and latency. A provider's output compression percentage cannot be applied to reasoning, repeated conversation history, or total billed tokens.

## Immediate practice

- Read MEMORY_INDEX.md, then only the relevant source or topic. Do not load the whole handoff by default.
- Search filenames and symbols before reading bounded source ranges. Avoid dumping root status, full route tables or environment output.
- Reuse already-read skills and resolved API contracts until a change invalidates them.
- Keep raw command results available; summarize routine success, expand failures selectively.
- No subagent review loops. Verify the actual user workflow directly.
- Cache pricing discounts are distinct from fewer tokens; fewer tokens are distinct from lower wall-clock time.

## Current local state

- Serena 1.5.3 is installed at the user level. The project manifest explicitly lists Ruby so its current schema can load `.serena/memories`.
- `serena memories check` passes and lists the schedule-workspace memory. Use `PYTHONIOENCODING=utf-8` on Windows so the check's status glyph is printable.
- Serena's health check cannot start Ruby LSP because the `ruby-lsp` executable is absent. Per Serena's diagnostic output, stop at this boundary; do not install an unreviewed language server as part of application work. Serena memory commands remain usable.
- Context7 is configured in root `.codex/config.toml` as optional STDIO MCP (`npx -y @upstash/context7-mcp`), with bounded 15-second startup and 45-second tool timeouts. `codex mcp list` reports it enabled. New Codex sessions load its tools; use it only for version-specific public documentation and never send private source or secrets.

## Adoption gate

For any tool trial, record pinned version, process/data destinations, repository exclusions and exact rollback. Exclude credentials, browser/session artifacts, storage, generated assets and vendor dependencies. Verify Ruby symbol lookup on both repos, one memory write/read and memory invalidation after a changed source file. Measure comparable tasks using actual usage when available, elapsed time, correctness and missed diagnostics. Report tool-output reduction separately from total usage. Do not invent baseline token figures.
