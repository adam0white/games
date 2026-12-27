# The lab

The game lab's own code: the pages and recording endpoints under `human.adamwhite.work/lab/`, the story game pages
still served on that address, the lab client and kit that games use to record play, and the lab's tools and notes.

It moved here from [adam0white/human-framework](https://github.com/adam0white/human-framework) on 2026-12-15 with
its commit history, so that repository holds the framework only (owner, 2026-12-15). `git log -- lab/` shows the
history; a file's older history is under the same path without the `lab/` prefix.

- `lab/` is its own pnpm workspace with its own lockfile. Run commands inside it: `pnpm install --frozen-lockfile`,
  `npm run check`, `npm run build`. The games matrix in the repository root does not see it.
- CI: `.github/workflows/lab.yml` (check name `lab-ci`), on changes under `lab/`.
- Deploy: `npm run deploy` inside `lab/`, from a checkout at `origin/main` whose `lab-ci` run passed. For commits that
  leave the Lab tree and its workflow unchanged, the script checks the newest first-parent change to either.
  To rehearse locally without hosted CI use `npm run deploy -- --dry-run --full-check`.
  A live upload requires a successful Lab workflow and matching aggregate job.
- The Worker is still named `human-framework` because its ledger (a Durable Object) and bucket belong to that name.
  It answers `human.adamwhite.work/lab*` and the story game paths by route. The bare address and the home page
  belong to the framework's repository.
- The framework is the published package `@adam0white/human-framework`; none of its source is here.
- [Lab workflow](AGENTS.md) and [current state](HANDOFF.md) describe this workspace. The older
  HF handoff remains in the archive section of the latter.

## Releasing the lab client and kit

The site here, the home page in the framework's repository and the six story games install `@adam0white/lab-client`
and `@adam0white/lab-kit` as GitHub release archives, pinned by URL with the hash in the lockfile. The archives live on
adam0white/human-framework (`lab-client-vX.Y.Z`, `lab-kit-vX.Y.Z`) because the games' checks accept only that URL
form. `.github/workflows/publish-lab-client.yml` in this folder does not run here; nothing publishes to npm.

1. Bump the versions. A new client version must be added to the kit's peer range, so the kit is released with it.
2. Push that commit on a pull request and wait for `lab-ci`.
3. In each package folder run `npm pack`. Write `artifact-manifest.json` (source commit, the git tree of the package
   folder, the CI run, sizes and hashes), `package-members.json` and `SHA256SUMS`, as the 0.5.20 release has them.
4. `gh release create <tag> -R adam0white/human-framework --target main --latest=false` with the four files, client
   first. The tag marks a commit there that does not hold the source; say so in the notes.
5. Pin `apps/site/package.json`, refresh the lockfile, update `apps/site/src/shared/lab-artifacts.test.ts`, merge and
   deploy. Do not change the package folders after packing in the same pull request, so their trees on main match the
   manifest.

To repeat the packaging step from a clean games checkout, run
`python3 lab/scripts/pack-lab.py <lab-run-id> <output-dir-outside-repo>`.
It checks the exact source commit, all six shards and the build. It compares unpacked
files with the checked-out package, then writes the four release files for each package.
Publishing remains a separate step.

This site, the framework home page and the six story games pin client 0.5.22 and kit 0.5.39.
Client 0.5.22 fixes peer ordering and respects Retry-After across reloads.
The [Lab run](https://github.com/adam0white/games/actions/runs/52115950797)
covers source `80a7e2f6`. Client 0.5.20 added the second site
host, the one-minute autosave interval and the known-visitor mark. The games check the installed release in
`scripts/site-address.test.mjs`.
