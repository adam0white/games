# Registry and release

`games.json` contains `hfVersion` and `games`, initially empty. Each entry has a lowercase path-safe `slug`, `source` with original GitHub `repository` URL and full `commit` SHA, and a nonempty `saveSchema`. Import source without squashing; its source commit must remain an ancestor. The sole Neighbours exception records `source.history` with `mode: original-repository`, a signed `importCommit` and the imported `tree` object. Its original full history stays in adam0white/concordia; the import commit must be an ancestor and contain that exact game tree. Compare the imported subtree against the source tree during import. Each package at `games/<slug>` pins the registry HF version exactly and supplies `check:lane`, `test`, and `build` scripts. Keep the workspace lockfile current. Installed HF aliases and differing versions are forbidden, including transitive versions. Each game must install the lab client.

See the [development guide](development.md#commits-and-pull-requests) for CI selection and the [Worker checks](development.md#workers).

The build assembles all games, scopes headers and redirects, and emits `dist/<slug>/release.json` with lineage, engine, lab and save schema. Follow the [production deployment runbook](development.md#production-deployment) for eligibility, upload and live receipt verification. Verify gameplay, telemetry, identity, recording consent, CSP and offline behavior independently.

All game simulation engines resolve to HF 4.17.0 through one root override and exact game pins. The lab client also resolves to the exact HF 4.17.0 package (`pnpm-lock.yaml`), for its retained coarse-life clock; it is not used as a game simulation engine. This is not a claim that only one HF package version is installed. Game-level legacy simulation aliases are not allowed. Old saves are not transferred to the play origin.

## Old game subdomains (deleted 2026-11-25)

The owner had the old per-game subdomains deleted on 2026-11-25. Seventeen hosts under `adamwhite.work` no longer resolve: rope, glance, murmur, stairwell, pass, warren, neighbours, lefthand, word (old addresses of games that are still live under `play.adamwhite.work/<slug>/`) and hearsay, goodhands, valley, commonstead, child, days, island, smoke (archived games). Old links to them fail; nothing redirects them. Traffic on them was not measured first.

Sixteen were custom domains on each game's original Worker and were detached from it; `island` was a bare DNS record. `games-static` no longer routes any of them: `legacyRoutes` holds only the Small Works route, `archivedHosts` is empty, and the nine live games have `redirectEnabled: false` in `games.json` with `legacyOrigin` kept as a record of where they came from.

Kept: `repair.adamwhite.work`, because its original Worker still serves the Small Works experiments archive under `/experiments`. The sixteen original Workers were not deleted and still answer on their `workers.dev` addresses (item `lab-5fb` in the list).

To restore a host for the original deployment, attach it as a custom domain on the game's original Worker. For a live game redirect, follow the [redirect gate](migration.md#redirect-gate). For a retired host that needs a host-wide redirect, see [Old hostnames](../archive/README.md#old-hostnames).
