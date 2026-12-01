# Launch readiness: load and limits (2026-11-30)

Written before a traffic spike from Show HN, LinkedIn and chat groups. Each line says whether it is **confirmed**
(measured or read in code, with the source) or **assumed**.

## The one risk that mattered: Worker invocations

- **Plan unknown.** The Workers plan (Free or Paid) could not be read: the Wrangler sign-in gets "Authentication error"
  on the account's subscriptions API. On Free, Worker invocations above 100,000 a day for the whole account get an
  error page (Cloudflare docs, from memory; the static-assets billing page says requests that only serve assets are free
  and unlimited: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
- **Normal load, confirmed** (GraphQL `workersInvocationsAdaptive`, 2026-11-29 UTC): 43,168 invocations on the account;
  `games-static` 19,242, every other Worker together 23,926 (`human-framework` 829, `games-crumbwar` 850,
  `games-feedback` 231). Headroom under a 100k cap is about 76k a day if the other Workers stay flat.
- **Requests per new visitor, confirmed** (Playwright, Chromium desktop and Pixel 7, live site, fresh profile, each page
  left 6 s after network idle): the hub (`/`) makes 27 requests to `games-static`; the hub and then Lantern make 51. Also
  1 request for `/notes/button.js` (`games-feedback`, assets only, no invocation), 2 for Cloudflare's analytics beacon
  (not this account's Workers). A repeat visit revalidates every file (`Cache-Control: max-age=0, must-revalidate`),
  so it costs about the same.
- **Before this change:** `run_worker_first: true` made every one of those 51 requests a `games-static` invocation:
  **510,000 invocations per 10,000 visitors** (hub and Lantern). On Free, the cap would be reached at about
  1,500 such visitors in a day.
- **After:** only the paths in `workerFirst` (`worker-settings.mjs`) and paths that name no file run the Worker. For the
  same visit that is `/` plus one `/r` visit beacon per page: **3 invocations per visitor, 30,000 per 10,000 visitors**
  (1 per page without the beacon). On Free the cap would be reached at about 25,000 such visitors a day.
  Confirmed locally (`vite preview`, the Deploy artifact of 958b5c47): Workers traces show no Worker span for
  `/kit/lab.js`, `/lantern/`, `/all/hub.js` and `/lefthand/`, and one span for `/`, `/r`, `/proto/`, `/lab/ring`,
  `/flame-a/`, `/nightshift/x`, `/lefthand/engine/*`, and for unknown paths (`/nope`, `/.env`, a navigation to `/nope2`).
  A pattern ending in `*` also matched the bare folder (`/proto/`, `/flame-a/`).
- **Lab records** go to `human-framework` (same account, so they count toward the same cap): one POST per record, a
  CORS preflight at most once per browser per `Access-Control-Max-Age` (86400 s in the code; browsers cap it lower,
  Chromium at 2 hours, from memory). Records per Lantern run were not measured; assumed 2 to 5.

## Lab endpoint (`human.adamwhite.work/lab/api/linked`)

Read in human-framework `apps/site/worker/lab.ts` and `wrangler.jsonc` at origin/main 2ba26312. Not load tested.

- **Global serialization, confirmed in code.** Every new record does an R2 read and conditional write on the day's
  capacity counter (`private/linked-capacity/<day>.json`), then on the day's index object, the directory and the event
  projection. These are single objects for the whole site, so the site stores at most about one record per R2
  read-and-write round trip on each, whoever sends it. The code says so (comment above `CAS_ATTEMPTS`). Past a 15 s
  budget per request the answer is 503 `capacity_busy`. Assumed: with R2 round trips of 50 to 200 ms that is roughly
  5 to 20 records a second for the whole site.
- **The index grows during the day, confirmed in code.** Each record rewrites the whole day index (up to 20,000 entries),
  so each write gets larger and slower as the day fills. Assumed: a few MB per write near the cap.
- **Daily caps, confirmed in code.** 20,000 records and 256 MB a day (`LINKED_LIMITS`), then 429 until UTC midnight.
- **Rate limits, confirmed in config.** Linked records: 30 a minute per address (`EVENTS_LIMIT`) and 600 a minute in all
  (`EVENTS_ALL`, counted per Cloudflare location). Over either: 429.
- **What the page does, confirmed in code and tests.** `experiments/kit/lab.js` sends at most two records at a time per
  page, keeps refused ones in a bounded localStorage queue and sends them again later; play is never blocked.
- **What a new player saw:** a small line at the bottom left, "Lab not recording: <reason>", on every lab page while the
  lab refused records. During a spike that is 503 and 429 for everyone. **Changed here:** a send failure now goes to the
  console only, and the line shows only with `?labdebug=1`, `localStorage['hf-lab-debug'] = '1'`, an agent run
  (`labRunSource=agent`) or on localhost (`scripts/lab-client.test.mjs`). The record is still queued.
- **Still visible, owner call:** with Do Not Track or Global Privacy Control on (Brave, DuckDuckGo, some Firefox setups),
  the line "Lab not recording: privacy-signal (tick the switch once ...)" shows on every lab page. It is a notice by
  design (owner, 2026-11-29, consistent privacy tick). Many HN readers send GPC; whether a first-time visitor should see
  it is the owner's decision.

## Haul and Crumbwar (`games-crumbwar`, Durable Objects)

Read in `workers/crumbwar/src` and `DECISIONS.md`. Not load tested here; the earlier load numbers are in
`workers/crumbwar/DECISIONS.md` ("Measurements").

- Static pages and modules are assets only (its own `run_worker_first` list); sockets and `/haul/api/*` run the Worker.
- **Crumbwar rooms**: 60 people a room (`HUMAN_CAP`), one Directory object per region takes one call per join; the
  project's own estimate is about a thousand calls a second per object, with a one-line sharding change if needed.
  Joins are limited to 60 a minute per address.
- **Haul ladder: one global object, confirmed in code.** Every Arena call (board, status poll, guest, queue, roster
  check before a ranked socket) goes to `env.ARENA.getByName(POOL)`, one Durable Object for the whole site, one thread.
  This is the first thing to saturate if Haul gets many ranked players at once. Assumed: fine for hundreds of players,
  not measured.

## Visit count (new)

`/r` writes one Analytics Engine point per page load (`src/visit.mjs`, dataset `play_visits`). Read it with
`node scripts/referrals.mjs` (`--days`, `--from/--to`, `--src`, `--json`). The Wrangler sign-in token could read the
Analytics Engine SQL API on 2026-11-30. Analytics Engine limits on Free (from memory): 100,000 data points a day.

## If the cap is hit anyway

- Each extra page view costs one `/r` invocation. To halve the cost, remove the `<script ... kit/visit.js>` line from
  the busiest page.
- Rollback for this change: set `runWorkerFirst: true` in `worker-settings.mjs` and `run_worker_first: true` in
  `wrangler.jsonc`, and delete the two list tests in `scripts/worker-first.test.mjs`. Or run `npx wrangler rollback`.
