# The lab

The game lab's own code: the pages and recording endpoints under `human.adamwhite.work/lab/`, the story game pages
still served on that address, the lab client and kit that games use to record play, and the lab's tools and notes.

It moved here from [adam0white/human-framework](https://github.com/adam0white/human-framework) on 2026-12-15 with
its commit history, so that repository holds the framework only (owner, 2026-12-15). `git log -- lab/` shows the
history; a file's older history is under the same path without the `lab/` prefix.

- `lab/` is its own pnpm workspace with its own lockfile. Run commands inside it: `pnpm install --frozen-lockfile`,
  `npm run check`, `npm run build`. The games matrix in the repository root does not see it.
- CI: `.github/workflows/lab.yml` (check name `lab-ci`), on changes under `lab/`.
- Deploy: `npm run deploy` inside `lab/`, from a checkout at `origin/main` whose `lab-ci` run passed. A commit that
  did not touch `lab/` has no run; start one with `gh workflow run lab.yml --ref main`.
- The Worker is still named `human-framework` because its ledger (a Durable Object) and bucket belong to that name.
  It answers `human.adamwhite.work/lab*` and the story game paths by route. The bare address and the home page
  belong to the framework's repository.
- The framework is the published package `@adam0white/human-framework`; none of its source is here.
- `AGENTS.md` and `HANDOFF.md` in this folder were written for the old repository. Where they name
  `packages/human`, releases of the framework or the benchmarks, read the human-framework repository instead.
