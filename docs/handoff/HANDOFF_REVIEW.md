# Handoff review and initial-capture verification

Finalized 2026-09-08. Scope: the handoff documentation, copy-ready prompts, repository hygiene, visual-reference provenance, and initial `schedule_web` source capture. This review does not certify the unfinished application or planned infrastructure as complete.

## Independent review

Verdict: **ACCEPTED** for documentation and current-baseline capture.

The reviewer read the complete handoff packet, README, ignore rules, and spot-checked the source claims about API routes and authorization, period deletion, swaps, CookieStore, HTTP/JSON boundaries, resilience keys/settings, Docker asset handling, and visual tokens. The packet was accepted as accurately separating present, historically verified, partial, and planned work while preserving Russian UI, current design, repository boundaries, secrets, the no-new-tests instruction, and the three-cycle review protocol.

One low-severity correction was required and applied: B04c now uses the API's exact `/admin/student_groups/:id/semesters` and `/admin/student_groups/:id/generate_semesters` route placeholders.

Acceptance limits from the reviewer: this verdict is not an application-security certification or acceptance of the remaining live flows, screenshots, staged secret scan, or reproducible image build. Those are distinct evidence scopes. Known application security findings remain prerequisites in the task cards.

## Verification completed for this capture

- Host Ruby syntax checked for 136 files under `app`, `config`, and `lib`: zero failures.
- Existing running container passed Rails Zeitwerk eager loading and route generation.
- Live Rails runner confirmed `ActionDispatch::Session::CookieStore`; documentation was corrected to remove the former server-side-token assumption.
- Documentation link/fence check covered the main handoff Markdown and README: no missing relative links or unbalanced fenced blocks before this final file was added; final targeted link inspection is part of the staged review.
- Playwright CLI rendered public desktop/mobile and authenticated workload shell/main references. Public capture reported no browser console warnings/errors. Exact limits, source hashes, runtime image, and the known Notice mismatch are in `evidence/PROVENANCE.md`.
- Staged content scan covered 303 files before this report was added and found no private-key block, credential-bearing URL, JWT-like literal, locally configured secret value, sensitive filename, or runtime log/tmp artifact. The final scan must be repeated after staging this report and recorded in the commit command evidence.
- Docker and Git ignore rules exclude local environment files, decryption keys, browser state, compiled assets and runtime artifacts. `bin/*` is forced to LF in `.gitattributes`, and existing shebang scripts retain executable Git modes for Linux images.
- No new test files, business mutations, migrations, service rebuilds, remote pushes, or production changes were made for the handoff.

## Expected limitations at the initial commit

- The running image contains earlier selectively copied files and is not a reproducible match for the full host tree. Notice operation source has a confirmed host/container hash mismatch. B00 must reconcile it.
- `git diff --cached --check` initially found a blank line at the end of the stock CI workflow and Markdown hard-break whitespace in copied historical reviews. The whitespace was normalized before commit; substantive report text is unchanged.
- The initial CI workflow invoked tooling absent from its Gemfile. The subsequent reviewed B00 batch reconciled those dependencies and passed the host commands; the initial commit itself remains only a baseline capture.
- AdminNotice is partial and unreviewed as a feature. The missing teacher read route, retained invalid ID, response-shape checks, period discovery, active navigation, embedding, assets, and print behavior remain B01.
- The API/frontend/root repositories and persistent runtime data remain outside this nested commit. Their dirty state was captured before staging and must remain unchanged by this commit.
- The requested broader migration, infrastructure stack, experiments, CQRS, and HA remain active roadmap work. This commit is the safe continuation baseline, not goal completion.

## Next agent gate

Begin with B00. Do not rewrite accepted flows or start all platform experiments. Reconcile host/image/tooling evidence, then implement B01a through one bounded writer/reviewer cycle. Update `PROGRESS.md` with the exact revision and evidence after each batch.
