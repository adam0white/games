# Registry and release

`games.json` contains `hfVersion` and `games`, initially empty. Each entry has a lowercase path-safe `slug`, `source` with original GitHub `repository` URL and full `commit` SHA, and a nonempty `saveSchema`. Import source without squashing and keep its source commit as an ancestor. The signed Neighbours import is documented in [migration lineage](migration-lineage.md) and left the live registry when the game closed. Each package at `games/<slug>` pins the registry HF version exactly and supplies `check:lane`, `test`, and `build` scripts. Keep the workspace lockfile current. Installed HF aliases and differing versions are forbidden, including transitive versions. Each game must install the lab client.

See the [development guide](development.md#commits-and-pull-requests) for CI selection and the [Worker checks](development.md#workers).

The build assembles all games, scopes headers and redirects, and emits `dist/<slug>/release.json` with lineage, engine, lab and save schema. Follow the [production deployment runbook](development.md#production-deployment) for eligibility, upload and live receipt verification. Verify gameplay, telemetry, identity, recording consent, CSP and offline behavior independently.

All game simulation engines resolve to HF 4.17.0 through one root override and exact game pins. The lab client also resolves to the exact HF 4.17.0 package (`pnpm-lock.yaml`), for its retained coarse-life clock; it is not used as a game simulation engine. This is not a claim that only one HF package version is installed. Game-level legacy simulation aliases are not allowed. Old saves are not transferred to the play origin.

## Old game subdomains (deleted 2026-11-25)

The owner had seventeen old per-game subdomains under `adamwhite.work` removed on 2026-11-25. The games still live at the time were rope, glance, murmur, stairwell, pass, warren, neighbours, lefthand and word. Hearsay, goodhands, valley, commonstead, child, days, island and smoke were already archived. Traffic on those hosts was not measured before removal.

Sixteen were custom domains on each game's original Worker and were detached from it. `island` was a bare DNS record. `games-static` no longer routes any of them.

The sixteen original Workers were kept and still answer on their `workers.dev` addresses (item `lab-5fb` in the list).

Small Works closed on 2026-12-15. The `games-static` archive route for `repair.adamwhite.work/*` sends the root and historical edition pages under `/experiments/` to `https://pocketpicnic.party/saves/smallworks/` and preserves the query. The two editions' [source commits and storage namespaces](../archive/games/smallworks/docs/research/archives-2026-10-16.md) stay with the archived project. Its `/sw.js` retires the previous service worker and sends open tabs to the export page. The existing zone redirect can still send the root through the former hub host. After deploying, update that rule to send every path except `/sw.js` to the export directly, preserving its query. Check the root, `/experiments/small-works/`, `/experiments/repair-campaign/` and `/sw.js` on the repair host.

To restore a host for the original deployment, attach it as a custom domain on the game's original Worker. For a live game redirect, follow the [redirect gate](migration.md#redirect-gate). For a retired host that needs a host-wide redirect, see [Old hostnames](../archive/README.md#old-hostnames).

## Second host (since 2026-12-08)

`games-static` serves the same site on two custom domains: `play.adamwhite.work` (the first host) and
`pocketpicnic.party` (brand "Pocket Picnic Party"; zone `pocketpicnic.party` on the same account, bought 2026-12-08,
[spend log](spend-log.md)). The list is `siteHosts` in `worker-settings.mjs`; `wrangler.jsonc` repeats it and
`scripts/redirect-preflight.mjs` requires exactly these custom domains. Bead lab-j1iv.

Browser storage is per origin. The site uses the handoff below to carry saves, settings, daily state, the lab browser id
and channel tags from the first host.

What the Worker does on the second host (`src/worker.mjs`, tests in `scripts/second-host.test.mjs`):

- **Stays on the host.** Every site redirect (`/all/`, `/proto/...`, `/lab/...`, folded pages) is built from the request's
  own origin after it matched `siteHosts` exactly, and keeps the query (`src` tags). The Atom feed read there links there.
  Share links built from `location` (dares, clubs, friend rooms) and the daily card (`kit/daycard.js` `siteOf`) name the
  host the player is on.
- **Worker routes.** `notesPaths` and `playOnlyPaths` can guard paths while a Worker awaits a route or host-keyed
  protection on the second host. Both lists are empty. The tests read every `workers/*/wrangler.jsonc` and verify that
  any first-host route family has a guard or routes to the same Worker on the second host.
- **`/notes` and `/notes/*`.** `games-feedback` runs on both hosts. Access app "Game notes" covers both hosts with the
  same policies and audience. "Game notes button (public)" bypasses `/notes/button.js` on both.
- **`/haul` and `/crumbwar` with their subpaths.** `games-crumbwar` serves the games on the second host. On the first host
  page navigations go through the games-static handoff. The first-host Worker routes cover the two Arena API families,
  the guest carry page and its modules, and Crumbwar health.
  Haul's Turnstile check accepts the two configured hostnames.
- **`/lab-api/*`.** `games-lab-ai` has routes on both hosts and accepts both origins exactly.
- **`/account-api/*`** is a Worker route on the second host only (`workers/account`, optional passkey accounts, bead
  lab-72tc): a passkey belongs to one site, its RP ID `pocketpicnic.party`. It is a reserved path. On the first host the
  path is nobody's route and reaches this Worker, which passes it to the static files (a 404). `/you/` on the first
  host says accounts live on the second. Deploy steps: `workers/account/README.md`.
- **The noindex switch.** On 2026-12-22 the owner said "Let's assume we got the clear and proceed with all the rest of tasks."
  On that assumption, lab-f83 stays open and `secondHostNoindex` in `worker-settings.mjs` is off. Only pocketpicnic.party
  serves and advertises the sitemap. During handoff the first host allows crawling, marks HTML noindex and returns 404
  for the sitemap. Set the switch to true to hide the sitemap and restore noindex on games-static responses and assets.
  Haul deploys separately. To revert it too, restore the host rule in `workers/crumbwar/public/_headers`.
  On 2026-12-22 the owner said "Unhide all games": Cinderhill, Exile and Crumbwar lost their own noindex tags. Haul's carry page keeps its rule.

Haul and Crumbwar use Pocket Picnic Party preview tags and canonicals. Some other pages still name the first host, as do
the feed's entry IDs.

Host dependencies to revisit at retirement (bead lab-j1iv):

- Feedback's email links and staff CLI default still point to the first host. The checked-in routes cover both hosts.
- WAF custom rule `lab_scanner_probe_paths`: since 2026-12-08 zone `pocketpicnic.party` has its own copy with the same
  expression and its own host clause (`workers/OBSERVABILITY.md` "Scanner probes"), so probes there get 403 before this Worker.
- `games-cinderhill` runs on `workers.dev` and accepts both site origins and local development. The war client uses its
  `workers.dev` WebSocket on either site.
- The HF lab client (`human-framework` `packages/lab-client`) keyed the recording notice, cross-game continuity and the
  release lookup on `*.adamwhite.work` hosts. HF PR 209 adds the second host (exact) to the client and the site's identity
  bridge; games pick it up with the next lab-client release and pin bump. Until then HF games under `/<slug>/` on the
  second host keep working, with the notice local to that host, continuity local to the game and an empty build label.
  HF's lab accepts records from the second host (`allowedOrigin`, HF PR 208).

## Moving to the second host (bead lab-ad73)

Owner, 2026-12-09: carry saves over without user action, every old address through the handoff from 2026-12-12, a plain
redirect from 2027-01-02, the first host removed on 2027-01-16. The code: `experiments/kit/move.js` (rules),
`kit/move-page.js` (the page), `kit/moved.js` (the notice), `src/worker.mjs` (`movePhase`, `movePage`, the notice), the
switches `handoffFrom` and `redirectFrom` in `worker-settings.mjs`.

Phases on the first host (the second host is the same in all of them):

| Phase | When | First host |
| --- | --- | --- |
| notice | until `handoffFrom` | pages as before, plus a short notice (not on Lantern, frozen) whose button carries the saves and lands on the same page on the second host |
| handoff | from `handoffFrom` | every page address answers with the move page: it reads this origin's storage and, with no tap, carries it and lands on the same path, query and fragment on the second host; a browser with nothing new goes straight on |
| redirect | from `redirectFrom` | the games-static handler serves `/move/` and redirects other requests it receives to the same path and query on the second host (302) |

`/move/` is served on both hosts in every phase, until the first host is removed. Players can also open
`pocketpicnic.party/move/` and choose "Bring my saves from the old address". Other Workers retain first-host routes
for `/notes`, `/lab-api` and the Haul and Crumbwar endpoints below.

**Haul and Crumbwar.** Deploy `games-crumbwar` first. The new routes take precedence over the games-static custom
domain. The games-static deployment handles slashless game links with queries that reach the custom domain, and the
watch job switches to `pocketpicnic.party/crumbwar/api/health`. The old health route covers the interval between
deployments. Open old tabs can lose a socket or fail to load match assets. Reloading takes them through the site
handoff. Both games use `/haul/carry/` once on the new host to transfer the guest and explicit recording opt-outs,
then land directly on the game. The site handoff handles saves and ordinary settings when arriving from an old page.
See the [Worker runbook](../workers/crumbwar/README.md#host-move) for carry and retirement steps.

**Turning it on.** The handoff is one line in `worker-settings.mjs`, then the normal deploy:
`export const handoffFrom = '2026-12-12T00:00:00Z';` (a date in the future turns it on by itself at that time). The
redirect is the same with `redirectFrom = '2027-01-02T00:00:00Z'`. Update the assertion that `redirectFrom` is null
in `scripts/move.test.mjs` in the same commit. `scripts/redirect-day.test.mjs` exercises the redirect in advance.
Matching files excluded by `workerFirst` still come from the asset router, including the scripts needed by `/move/`.
After redirect, first-host requests for robots.txt and the sitemap also get a 302 to the second host.

**Transport.** Top-level navigations only. A hidden iframe on the other host would read an empty store in Safari
(third-party storage is partitioned), so it is not used. The data travels in the URL fragment, which browsers never send
to a server (no Worker, log or Cloudflare trace sees it), between the two exact origins only, and it is always pulled by
the second host with a one-time nonce from its own sessionStorage; an answer without that nonce is refused, so a crafted
link can neither plant data nor send it elsewhere. Sizes (measured 2026-12-09): Chromium and WebKit carry a 1.9 MB
fragment and drop a 4 MB one, so the payload is deflated, base64url-encoded and sent in parts of 400 000 characters, one
round trip each, up to 3.5 MB encoded. If a database stays behind because of size, the game's other databases and
keys stay behind too. The move report offers a JSON backup of complete saves with supported database schemas and
names the games it cannot back up. At `/you/` on the second host, “Restore from a file” preserves existing progress.
Oversized lab queues stay at the first host until removal and are excluded from the backup.
Before removing the first host, players can reopen `/move/` on the second host to request the backup again.
Light play of every experiment writes under 300 characters of localStorage per game, and the seeded save formats of the
phone check total about 1.7 KB, so a typical move is one part; a 1.07 MB test save moved in parts in 1.4 s in WebKit.
The HF games' IndexedDB saves allow up to tens of MB by their own caps; none was measured from a real player.

**Rules on arrival** (`importSite`): per game, a save already on the second host is kept and named in the report
("newer" is judged by place: storage has no timestamps); keys a fresh visit writes (`FRESH`) do not count as a save; site
keys are written only where absent; the lab browser id and first channel tag come from the first host so a moved
player stays one browser, unless either side opted out of recording, which wins; unsent lab records join the second
host's queue once each, and the first host drops its copy only after the second host confirms. Never carried: `notes.k`,
any `*feedback-name*` key, the move's own markers. Idempotent: the first host records the digest it sent
(`kit:move:sent`) and the second host what it did (`kit:move:done`). The receipt's digest ignores visit-only keys,
`FRESH` keys and the lab queue. The full transfer digest still verifies the parts and gates deleting the old queue.
An existing receipt with the original full digest still matches an identical payload. If a visit already changed that
payload, the old digest cannot distinguish the visit from progress and one more move establishes the new receipt.

| Prompt | When it shows | What ends it |
| --- | --- | --- |
| Banner on the old address | Notice phase, unless hidden or the current transfer content matches the last receipt | Hide, leave the page, or finish the move and acknowledge the snapshot |
| Automatic transfer | Handoff phase, with data different from the last receipt | The new address replies with the accepted digest. A newer save on the old address still qualifies for another transfer. |
| Bring saves on `/move/` | The transfer tool was opened directly | The button starts an explicit transfer and leaves the tool after it finishes. The tool remains available by address. |
| Two copies on `/move/` | A transferred game also has different progress here, or the transfer tool is opened directly with an unresolved choice | Continue keeps the local copy. A later explicit visit can still choose the old copy. Repeated old-address visits consult the receipt. |
| Account has newer saves | The account has a group missing here, or its version advanced while this device's copy stayed the same | Bring in the copy. Account sync records the received version and content. A database that needs to be opened first still waits. |
| Account has a choice | Local and account copies diverged, a tab wrote pre-restore state, or joining club memberships would undo a choice | Pick a copy against the version the card showed. Visits to Party used to write a timestamp that looked like a divergent save. The timestamp now stays with its own browser. |

A server group that holds only first-visit defaults (an old Lantern group with nothing but `lantern-start`, say) is read
once, noted at that version and never offered. A waiting copy that holds a real save is read once per version too.

The dashboard's local reset clears only the selected games in this browser. An account copy can wait to be brought in
and requires a separate choice. The account endpoint's unconditional group delete would race other devices, so local
reset does not call it. Unity's shared `/idbfs` has no game owner in `groupOf` and stays outside these controls.

What to remove with the old host (read from the code on 2026-12-16, not yet tried): `kit/moved.js`, `kit/move-page.js`, the Worker's two-host move, handoff and
notice branches and helpers, and their tests in `scripts/move.test.mjs` and `kit/check/move.mjs`. Remove the transport
and import helpers and the move markers in `kit/move.js` (keep their existing key exclusions until legacy markers are
gone), and then the move-only switches and exclusions in `worker-settings.mjs`. Keep the collector, key ownership
and freshness rules, which accounts and local save management still use, and keep `kit/save-export.js` and the archive
save pages. The separately retired game hosts still use their own save redirects.

The feed's entry ids keep the old name on purpose: a feed reader uses them to tell new entries from old ones.

**Routing cost.** Asset matching ignores the hostname, so the notice and the handoff need every page address to run
the Worker on both hosts (`workerFirst` is `/*` minus file types). Files are still served by the assets alone. That is
one invocation per page view (about as many as the visit count already makes), not one per file.

**A save on both hosts.** localStorage has no times, so "newer" is decided by place: the second host's save is kept.
The move page then lists each such game with a progress note from both saves (night, day, level, turn, round or floor
when the save holds one, else its item count) and one button, "use the old address's save". The button pulls again
and swaps only that game. During a move from a game link, choosing the old copy keeps the original path, query and
fragment, including any invite. Opening `/move/` directly still offers unresolved choices from `kit:move:done` and
returns to `/move/` after taking one.

**Service workers.** Glance, Murmur, Pass, Rope, Stairwell and Warren register one on the first host. All six fetch
pages from the network first, so a controlled page still reaches the Worker and the move page. The move page on the first
host unregisters every service worker there before anything else. Their `sw.js` files are not answered by the Worker
(files skip it, see `workerFirst`), so an unregistering `sw.js` was not used. Nothing is removed on the second host.
Since 2026-12-09 (bead lab-wece) the second host has the site's own worker for offline play: `experiments/kit/sw.js`,
answered by the Worker at `/sw.js` (no-cache) on the second host only and a 404 on the first, registered by
`kit/offline.js` from the root page, `/today/` and `/small/`. Registration is on by default since 2026-12-10
(`DEFAULT_ON = true`; localStorage `kit:offline` = `0` opts a browser out and unregisters it). Only Chrome-family browsers get it by default. Firefox stays opt-in (`check/offline.mjs firefox` fails two steps, unexplained). Safari and every iOS browser stay opt-in (`kit:offline` = `1`): real Safari sends no `If-None-Match` from a controlled page, so repeat loads would download every file in full (bead lab-wxtv). It never answers `/move/`, the move's scripts, the
account API, any reserved path or registered game, or Lantern while it is frozen; its rules and its off switch are in
the file's header, and `scripts/offline.test.mjs` and `experiments/kit/check/offline.mjs` check them.

**First visits.** `FRESH` in `move.js` lists keys a page writes before any play (they do not count as a save);
`FIRST_VISIT_SAVES` lists first-visit keys that do. `node experiments/kit/check/move.mjs --first-visit` loads every
experiment once on the second host in WebKit and Chromium and fails on any other game key (34 pages, none, 2026-12-09).

Checks: `scripts/move.test.mjs` (rules, switch states, routing, the choice), `experiments/kit/check/move.mjs` (WebKit and
Chromium at 390x844, both real origins routed to this checkout: one-tap and automatic moves, a kept newer save offered
as a choice and swapped on request, the same browser id, query kept, a second move changing nothing, a crafted answer
and a lookalike host refused, and in Chromium a page controlled by Glance's real service worker reaching the handoff).
