# Development, deployment and recovery

This page covers how to work on this repository, run its full checks, deploy it and recover a deployment. The [README](../README.md) introduces the games and the quick local setup.

The public game hub is at `https://pocketpicnic.party/`. Registered games use `/<slug>/`. The [Human Framework](https://github.com/adam0white/human-framework) repository holds the story game records, the player identity service and the play-recording client (`@adam0white/lab-client`, called the Lab client below).

## Work from a cloud session

Clone `adam0white/games` with full history into the session workspace. If the provider made a shallow checkout, run `git fetch --unshallow origin` before the checks. Use the Node version in `.node-version` and the pnpm version in `package.json`. You do not need a local checkout or a sibling Human Framework repository.

```sh
export HF_SUITE_LOCK_DIR="${TMPDIR:-/tmp}/adamwhite-full-suite"
pnpm install --frozen-lockfile
pnpm --filter ./games/rope dev
node scripts/prepare-game.mjs rope
node scripts/check-game.mjs rope
pnpm check:lane
pnpm check
```

`HF_SUITE_LOCK_DIR` makes full suites run one at a time. Every agent on a shared cloud machine must set it to the same directory. Do not disable the lock. When the variable is unset, the lock helper in `games/glance` uses a directory under the home folder instead.

Before the full `pnpm check`, run `node scripts/prepare-game.mjs <slug>` for every slug in `games.json`. The preparation command installs each game's declared browsers and operating-system packages. On Linux it may need the session's package-manager privileges. `pnpm check` then runs the root tests and each registered game's existing native or CI checks, one game at a time, and stops at the first failure. A release also needs the separate CI browser matrices and a full build of the deployment bundle.

## The game registry

`games.json` lists every live imported game. Retired games are in `archive/`. Each entry records the original source commit and the save schema. `legacyOrigin` records a dedicated old subdomain when there is one. Every game installs the registry's exact Human Framework (HF) version from npm. The Lab packages (`@adam0white/lab-client` and `@adam0white/lab-kit`) are either immutable published release files or checked-in vendor archives with their notices. The games and the Lab client resolve the same HF version, 4.17.0. Lab client 0.5.21 projects the retained coarse life clock through HF 4, and the installed dependency graph has no legacy engine alias.

Live games keep their original history as unsquashed subtree imports. [Source lineage](migration-lineage.md) gives the commands to retrieve and verify each import, including the historical signed import for Neighbours.

The registry also accepts `kind: "recorded-viewer"`, for a command-line experiment with a static recording viewer. No current game uses it. Such an entry still needs the exact npm HF engine for native replay, and it declares no direct Lab client dependency. The manifest check alone does not prove that no recording code is bundled; a source and build audit must show it. Its release reports `labVersion: null`. Interactive games still require their immutable Lab client release.

## Commits and pull requests

Commits made from a cloud session may be unsigned (owner, 2026-11-25), and `main` does not require signatures. To sign from the cloud anyway, you can use [GitHub Codespaces GPG verification](https://docs.github.com/en/codespaces/managing-your-codespaces/managing-gpg-verification-for-github-codespaces):

1. In GitHub, open **Settings**, then **Codespaces**.
2. Enable **GPG verification**, choose **Selected repositories**, and add `adam0white/games`.
3. Create a new codespace, or restart an existing one.
4. Push, and confirm that GitHub shows the commit as verified.

Codespaces supplies the signing key. Do not copy a local signing-key path into the cloud workspace.

Work on a branch. Run the checks for the games you changed and the root lane. Put related changes in one pull request. Before you merge, wait for green required CI on the exact head commit. A hosted review is optional. Ask for one when a change touches signing, deployment or shared build scripts. See [AGENTS.md](../AGENTS.md).

A pull request runs the checks for every registered game it changes, even if it also changes shared scripts or the lockfile. A shared-only pull request skips the game matrix. Phone checks run on Chromium and WebKit for selected experiments, with a smoke set for shared phone-related changes. CI validates selected names with `--list` before launching browsers. An unknown name fails, and a page explicitly listed as having no phone check is skipped.

[The workflow](../.github/workflows/ci.yml) selects the games and checks once. The build, Cinderhill simulation, games and phone jobs can start together. In [the December 27 run](https://github.com/adam0white/games/actions/runs/52183271928) Cinderhill took 8 minutes 57 seconds before the root tests even started. Keep the simulation and the 20-seed pace comparison together in their own job when selected. The [aggregate](../scripts/aggregate.mjs) rejects a missing selection, a missing result or a skipped required check. [Its controls](../scripts/infrastructure.test.mjs) also exercise cancellation and failure.

Nightly CI (09:17 UTC) and manual CI dispatch run all game and phone checks. The per-game `experiments/**/check.mjs` files run on Chromium in their own nightly workflow, Game checks (10:17 UTC, or `gh workflow run "Game checks"`), outside the required `ci` check: a failure there turns that run red and blocks no pull request. The list and the checks left out, each with its tracker item, are in `scripts/nightly-checks.mjs`; a new `check.mjs` goes on one of its two lists or `npm test` fails. Push CI on `main` skips those matrices and runs the root tests, the applicable Worker and Cinderhill checks, the full deployment build, and the aggregate CI gate. A running push CI continues when another merge lands. A newer push can replace a pending run. Pull request, nightly and manual CI also build the whole bundle.

## Local phone checks

Use the pinned Node version. Phone and account checks use the installed `lab` workspace by default. Run `pnpm --dir lab install --frozen-lockfile` once and `pnpm --dir lab exec playwright install chromium webkit` if the browsers are missing. Set `PLAYWRIGHT` to use a different installation. `--list` needs no browser.

```sh
phone=experiments/kit/check/phone.mjs
PHONE_QUICK=1 node "$phone" exile   # baseline before editing
node "$phone" --list               # preview the selection
node "$phone"                      # changed pages on both browsers
node "$phone" 'lantern ripples'    # one named scenario on both
node "$phone" lantern webkit       # include help and extra scenarios
node "$phone" all --list           # full inventory
```

The default uses the pull request selector from the merge base with `origin/main`. It includes commits, staged and unstaged edits, deletions and untracked files. It also recognises Exile room and script changes. Shared kit code adds the smoke set. A harness change alone gets the smoke set. If only documentation changed, the command says so and starts no browsers. Name pages explicitly in a shallow checkout or without `origin/main`.

Run the affected checks first. Fix a failure before starting a long batch. Run `node "$phone" all` only when you need the nightly sweep locally. On the shared Mac, use `node lab/scripts/suite-lock.ts --` once around a heavy batch.

## Workers

`workers/<name>` holds standalone Workers deployed separately from the root `pnpm deploy`. CI runs the daily playtester, Crumbwar, Feedback (`node --test workers/feedback/test/`) and the account, Cinderhill and Exile suites in the `Standalone Workers` step of the `build` job. That step runs nightly, on manual CI dispatch and when paths selected by `scripts/affected.mjs` change, including files under `workers/`. The lab-ai Worker has a separate step. A change confined to `workers/` skips the game matrix. The [daily playtester README](../workers/wai-daily/README.md) records that Worker's deployment and status. [Cloudflare settings](cloudflare-settings.md) lists settings kept outside repository configuration.

## Production deployment

After successful CI for a push to this repository's `main`, [Deploy](../.github/workflows/deploy.yml) checks out the triggering CI commit and runs `pnpm deploy`. A manual dispatch on `main` uses the dispatch commit. Deploy allows one running and one pending run. A new run can replace a pending run while the running deployment continues.

1. Requires a clean checkout. Before building and again before upload, it checks that the commit is the remote `main` tip or an ancestor of it, and that the latest push CI for that exact commit passed, including its aggregate `ci` job. See [deploy preflight](../scripts/deploy-preflight.mjs).
2. Builds the complete bundle in a clean temporary checkout.
3. Bundles the Worker with Vite.
4. Uploads that output as `games-static` with `cf deploy --prebuilt` by default. The Wrangler rollback uploads `dist/` using `wrangler.jsonc`.
5. Checks the Vite asset output and retained copy against the receipt before upload. After upload, it checks both the Vite output and `dist/` against the retained receipt. Actions enables bundle retention for these checks.
6. Fetches every live `/<slug>/release.json` and checks it against the complete expected manifest and `dirty:false`.
7. Deletes its temporary checkout on exit.

The script assumes nothing else writes during the upload. It does not defend against a second upload by the same user at the same moment.

After a successful deploy step, Actions keeps the assembled `dist` and the receipt of prepared bytes as the artifact `games-static-<commit>` for 14 days. To check deployed bytes, download that artifact from the exact successful Deploy run. Verify its artifact digest, the receipt commit and each file hash, then compare the live assets with those bytes. Godot PCK output can differ between builds, so a separate local build is not a reference for the deployed bytes. An artifact alone does not prove a deployment. Pull request and fork runs cannot deploy.

If Deploy reports a missing repository Actions secret, the owner supplies it:

1. Create a Cloudflare API token for the account in `cloudflare.config.ts`. Give it Workers Scripts Edit and Account Settings Read. For the custom domain and routes, give it Zone Read and Workers Routes Edit on `adamwhite.work`. The separate [Exile Worker](../workers/exile/README.md) uses a route on `pocketpicnic.party`. Verify that zone when setting up its deployment. [Cloudflare deployment](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) and [route permissions](https://developers.cloudflare.com/workers/authorization/workers/) describe the token scope.
2. Open [games Actions secrets](https://github.com/adam0white/games/settings/secrets/actions). Choose **New repository secret**. Name it `CLOUDFLARE_API_TOKEN` and paste the token there. Never paste the token in chat, in source or in `HANDOFF.md`.

### Manual redeploy and Wrangler rollback

Wait for push CI to pass on the `main` commit you are dispatching. To redeploy it with the default deployer, run `gh workflow run deploy.yml --ref main -R adam0white/games`. To use the Wrangler upload path, run `gh workflow run deploy.yml --ref main -f deployer=wrangler -R adam0white/games`. The same preflight runs in both cases. Read the new Deploy result and verify every live release manifest.

The account ID is non-secret configuration and is committed. GitHub supplies the read-only `GH_TOKEN` that the script uses to check CI. Actions supplies the owner's stored Cloudflare token. Actions needs no credential file and no local OAuth session. A cloud session needs GitHub access to start and inspect the workflow; recovery uses the same stored deployment secret.

## Data and recovery

Saves from an old origin do not move to the new origin automatically. The new origin starts empty, so keep the original data and exports. All games share the play origin, and a URL path does not isolate one game from another. Each game's storage keys and service-worker scope must therefore stay distinct. Before you enable a redirect from an old host, check native export and replay, recording and privacy behaviour. Keep old hosts and source until the owner decides to retire them. Archiving or deleting a source directory is the owner's decision.

Code is MIT licensed. Imported games keep their attribution and third-party notices. [AGENTS.md](../AGENTS.md) sets the working rules. Open work is in the beads list ([docs/todo.md](todo.md)); a Worker's status is in its own README; what is live is the exact successful Deploy run and its `games-static-<commit>` receipt. [HANDOFF.md](../HANDOFF.md) is the historical record of the migration.

## Registering a game without the actor engine

By default every registered game declares the exact `hfVersion` from `games.json`.
For a game that runs no HF actors, set `"hf": false` on that game's record and omit its
direct HF dependencies. The shared Lab client retains its separately verified dependencies.
Release records for these games omit `hfVersion`, `framework`, `frameworkLibrary` and `hf`.
Earlier records still use the registry and manifest at their own commit. See the fixtures in
`scripts/game.test.mjs` and `scripts/redirect-preflight.test.mjs` (lab-unx).
