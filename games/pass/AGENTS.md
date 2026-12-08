> Current workflow: follow the repository-root AGENTS.md and README.md. Use the root workspace lockfile and `node scripts/prepare-game.mjs <slug>` / `node scripts/check-game.mjs <slug>` from the root. Imported standalone setup, sibling-checkout, Homebrew and Mac scratch instructions below are historical; they are not prerequisites for the current build or CI. Game rules and evidence requirements below still apply.

# Pass

Read [HANDOFF.md](HANDOFF.md) first. Follow [player text rules](docs/lab/plain-english.md).

The simplify increment ends with source changes, focused tests and replay tests, one independent Codex review, signed commits, exact green CI, deployment from a fresh managed worktree and Chromium/WebKit verification at the four owner sizes. The owner accepts game readiness. Friends’ playtests and Show HN remain paused until that acceptance. Do not run new playtests in this increment. Keep the Turkish setting and person/place names. Render common Turkish nouns in plain English. At most two flavour words may remain, each explained in its first sentence. The setting increment requires independent review, signed source, exact green CI, fresh managed deployment and live checks at 360x690 and 820x1180; the owner accepts readiness.

Use managed worktrees. Run `npm run check:lane` before every signed commit. Keep signing enabled and include `Co-Authored-By: Codex <noreply@openai.com>`. Rebase on origin before each push. Preserve deterministic current replay. Retired-edition tests remain in archive/historical-tests and original source history.

Current stack: npm HF 4.17.0 for pass@20; immutable lab-client 0.5.19 / lab-kit 0.5.36. The game does not execute the historical HF3 engine. Public new games use one HF4 behavior, with no legacy engine or edition selector. Incompatible old saves may refuse clearly while their originals remain stored. Shared Node 26.12.0 / pnpm 12.16.1; Worker compatibility_date 2026-11-05.

## Current policy clarification — 2026-10-25

The no-new-playtests instruction above records the simplify increment. Later owner policy allows lab-panel rounds on HF3 builds under the playtest director. This docs task runs no rounds. Friends’ playtests and Show HN remain paused. The owner accepts game readiness separately from technical gates. TypeScript support is 7+ (current pin 7.0.2). Lab client and kit remain immutable release artifacts.

Install with `pnpm install --frozen-lockfile`; keep the exact package-manager pin and `pnpm-lock.yaml`. Use the shared Node runtime from `.node-version` / `.nvmrc`. Keep npm overrides and native build permissions in `pnpm-workspace.yaml`, not package metadata. `npm run` remains valid for scripts.
