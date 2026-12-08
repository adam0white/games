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

## Second host (since 2026-12-08)

`games-static` serves the same site on two custom domains: `play.adamwhite.work` (the first host) and
`pocketpicnic.party` (brand "Pocket Picnic Party"; zone `pocketpicnic.party` on the same account, bought 2026-12-08,
[spend log](spend-log.md)). The list is `siteHosts` in `worker-settings.mjs`; `wrangler.jsonc` repeats it and
`scripts/redirect-preflight.mjs` requires exactly these custom domains. Bead lab-j1iv.

It is not a move. Browser storage is per origin, so a player's saves, settings, daily state, lab browser id and channel
tags on one host are not seen on the other, and a person who opens both is two browsers in the lab records (records carry
no host field). Nothing redirects from the first host to the second.

What the Worker does on the second host (`src/worker.mjs`, tests in `scripts/second-host.test.mjs`):

- **Stays on the host.** Every site redirect (`/all/`, `/proto/...`, `/lab/...`, folded pages) is built from the request's
  own origin after it matched `siteHosts` exactly, and keeps the query (`src` tags). The Atom feed read there links there.
  Share links built from `location` (dares, clubs, friend rooms) and the daily card (`kit/daycard.js` `siteOf`) name the
  host the player is on.
- **Guard.** Paths that other Workers serve on the first host, behind settings keyed to that host or its zone, are refused
  on the second host whatever files exist (`notesPaths`, `playOnlyPaths`; they are also in `run_worker_first`):
  - `/notes`, `/notes/*`: 404; a page navigation gets a 302 to the same address on the first host, where Access asks for
    sign-in. `/notes/button.js` is a 404 there, so the in-game notes button never shows on the second host.
  - `/haul`, `/haul/*`, `/crumbwar`, `/crumbwar/*`: a 302 to the first host that keeps the query. Haul's guest play needs
    the Turnstile widget, whose hostname list names the first host, and both games are the `games-crumbwar` Worker,
    routed on the first host only. The fragment (`#invite=`) is carried by the browser.
  - The test reads every `workers/*/wrangler.jsonc` and fails when another Worker gains a route on the first host that is
    neither guarded nor routed on the second host too.
- **`/lab-api/*`** is the one other Worker route on both hosts (`workers/lab-ai/wrangler.jsonc`), and `games-lab-ai`
  accepts both origins exactly. That route exists only after a hand deploy of lab-ai (window 00:00-06:00 UTC); until
  then `/lab-api/` on the second host is a 404 from this Worker, so the river, clubs, boards, pulse, rooms and tables
  fail there.
- **The noindex switch.** `secondHostNoindex` in `worker-settings.mjs` (on). While on: every Worker answer on the second
  host carries `X-Robots-Tag: noindex`; `scripts/build.mjs` adds the host rule `https://pocketpicnic.party/*` with the same
  header to `dist/_headers` for the static files, which never reach the Worker; the second host's `robots.txt` allows
  crawling (so a crawler can read the header) and names no sitemap, and its `/sitemap.xml` is a 404. The first host's
  sitemap, canonical links and `og:` tags name only the first host. To turn it off after the owner's clearance answer
  (bead lab-f83, the posting gate): set the switch to `false`, update `scripts/second-host.test.mjs`, and decide then
  whether canonicals move.

Kept on the first host on purpose: canonical links, `og:url`, `og:image` and `og:site_name` on every page, the about
and privacy text, and the feed's entry ids. The second host is unannounced and noindex, so its pages point search
engines at the first host.

Also keyed to the first host (not changed; listed for the owner, bead lab-j1iv):

- Cloudflare Access application "Game notes" (`/notes`, `/notes/*`, policy "Play testers", plus "Notes staff CLI") and the
  bypass application for `/notes/button.js`: on `play.adamwhite.work` only.
- The Turnstile widget for Haul guests (`workers/crumbwar/src/turnstile.mjs` checks `play.adamwhite.work`).
- WAF custom rule `lab_scanner_probe_paths`: since 2026-12-08 zone `pocketpicnic.party` has its own copy with the same
  expression and its own host clause (`workers/OBSERVABILITY.md` "Scanner probes"), so probes there get 403 before this Worker.
- `games-cinderhill` accepts WebSocket upgrades only from `https://play.adamwhite.work`, so Cinderhill multiplayer is
  refused on the second host.
- The HF lab client (`human-framework` `packages/lab-client`) keys the recording notice, cross-game continuity and the
  release lookup on `*.adamwhite.work` hosts. HF games served under `/<slug>/` on the second host keep working, with the
  notice local to that host, continuity local to the game and an empty build label. HF's lab accepts records from the
  second host (`allowedOrigin`, HF PR 208).

The later redirect from the first host to the second (a 302 that keeps the path and query) waits for save carry-over
(`experiments/kit/save-export.js`) and for the end of the Lantern playtest: bead lab-ad73.
