# Launch readiness: load and limits (2026-11-30)

Written before a traffic spike from Show HN, LinkedIn and chat groups. Each line says whether it is **confirmed**
(measured or read in code, with the source) or **assumed**.

## The one risk that mattered: Worker invocations

- **Plan: Workers Paid** (confirmed 2026-12-09 with `cf accounts subscriptions get`: rate plan `workers_paid`, state
  Paid, 5 a month). Earlier text, kept for the record: the plan could not be read then, because the Wrangler sign-in got
  "Authentication error" on the account's subscriptions API.
- **Since 2026-12-09 every page address runs games-static first** (the move to the second host, bead lab-ad73;
  `worker-settings.mjs` `workerFirst`): one invocation per page view on both hosts, files still free. Measured on the
  Deploy artifact of ea694895: of 1008 files, the 60 HTML pages and Lefthand's wasm reach the Worker, each handed to the
  assets unchanged. On Paid this is billed per request inside the included 10 million a month, not refused. On Free, Worker invocations above 100,000 a day for the whole account get an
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
  Chromium at 2 hours, from memory). Records per Lantern run: **measured 2** (a `run` and an `events` record), see "Spike measurements" below; the
  earlier "assumed 2 to 5" is replaced.

## Lab endpoint (`human.adamwhite.work/lab/api/linked`)

Read in human-framework `apps/site/worker/lab.ts` and `wrangler.jsonc` at origin/main 2ba26312. Load tested locally on 2026-11-30 at 15b68a6e: see "Spike measurements" below. The 1,000-a-day
  event-batch cap that every lab game shares no longer refuses records since human-framework #175 (db78b9e9, live at
  e4224204 on 2026-11-30): past the cap an `events` record is stored and answered 200, and only its batch is left out of the
  public tally. **Changed 2026-12-01 (human-framework #177): from receipt day 2026-12-02 (UTC) on, one SQLite Durable
  Object per day keeps the counter and index, and the cap is 100,000 records a day.** The two bullets below describe days
  up to 2026-12-01; see "Day ledger" below for the measurements. **Changed 2026-12-08 (human-framework #203): on
  ledger days the 600-a-minute limit, the 100,000-a-day count and a failed index step no longer refuse; the record is
  stored and answered 200 `queued: true`. See "Queued records" below.**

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

Read in `workers/crumbwar/src` and `DECISIONS.md`. Load tested locally on 2026-11-30 ("Spike measurements" below); the earlier load numbers are in
`workers/crumbwar/DECISIONS.md` ("Measurements").

- Static pages and modules are assets only (its own `run_worker_first` list); sockets and `/haul/api/*` run the Worker.
- **Crumbwar rooms**: 60 people a room (`HUMAN_CAP`), one Directory object per region takes one call per join; the
  project's own estimate is about a thousand calls a second per object, with a one-line sharding change if needed.
  Joins are limited to 60 a minute per address.
- **Haul ladder: one global object, confirmed in code.** Every Arena call (board, status poll, guest, queue, roster
  check before a ranked socket) goes to `env.ARENA.getByName(POOL)`, one Durable Object for the whole site, one thread.
  This is the first thing to saturate if Haul gets many ranked players at once. Measured locally on 2026-11-30: about 0.75 ms of
  object time per lobby call with 20,000 players stored ("Spike measurements" below).

## Spike measurements (2026-11-30)

Scenario: a Show HN spike, 20,000 new visitors over 6 hours, 300 at once at the peak. Nothing here was load tested
against production; only local `wrangler dev` (workerd, local SQLite and local R2) on a busy Mac (load average 9 to 90
from other agents). Scripts: `workers/crumbwar/loadtest/arena-load.mjs` (Haul Arena) and `loadtest/cw-join.mjs`
(Crumbwar joins), both refuse any origin but 127.0.0.1. The lab scripts stayed outside the repo.

### What breaks first

| Path | Local measured limit | Production estimate | First failure | What the player sees |
|---|---|---|---|---|
| Lab records, write throughput (site-wide counter and day index; days up to 2026-12-01, see "Day ledger" for after) | 1 writer: 24 to 43 records/s on an empty day, 2 to 5 at 15,000; 20 writers: 11 % to 38 % 503, 50 writers: 37 % to 83 % 503, fewer records stored than with 1 writer | Assumed 5 to 10 records/s early in the day, 2 to 3 late (7 to 11 R2 operations a record, two of them a read-and-write of multi-MB objects). The assumed peak demand is about 7.5 records/s | 503 `capacity_busy` after 15 s | Nothing; queued |
| Lab records, daily cap (20,000 records up to 2026-12-01; 100,000 from 2026-12-02) | Confirmed: at 19,999 the next record got 200, the two after got 429 | About 10,000 runs: 5,000 to 10,000 visitors, 1.5 to 3 hours in (assumed) | 429 "Daily linked storage budget exhausted" until 00:00 UTC | Nothing; records queue in the browser |
| Lab records, event batches (human-framework `lab.ts`, `EVENT_BATCHES_PER_DAY = 1000`) | Before #175 (at 15b68a6e): with the day's event counter at 1,000, a `run` record got 200 and its `events` record got 503 three times. **After #175 (at e4224204, `wrangler dev`): with the counter at 1,000, the `events` record got 200, the counter stayed at 1,000, and no batch was written** | About 1,000 Lantern runs a day, all lab games together, 10 to 40 minutes in (assumed); from then on the public tally misses those runs' event batches | No refusal: the record is stored and answered 200 | Nothing; the browser drops the record from its queue |
| Haul Arena (one global Durable Object) | Object time 0.75 ms a lobby call (0.31 ms a board read), the same with 5,000 and 20,000 players stored, so about 1,300 calls/s on this Mac. End to end, 400 calls/s held p95 52 ms; at 600 calls/s p95 was 7 s with 4 % 500s from the local proxy ("Network connection lost"), while the object was busy under half the time. A route with no object call (two HTTP requests each) already had p95 973 ms at 400/s, so the local limit is the dev server, not the object | Cloudflare's soft limit is 1,000 requests/s per object (docs, below). Worst-case demand: all 300 visitors queued and polling once a second = 300 calls/s | "Durable Object is overloaded" (docs), an error from the Worker | "Could not load ranked play. Check your connection and retry." |
| Crumbwar rooms (Directory per region, 60 a room) | 600 joins at 100/s: all 600 joined and got a snapshot, p95 35 ms (783 ms in a second run on the loaded Mac). Assignment is an in-memory scan of the region's rooms | 300 at once is 6 rooms. Rooms carried 240 people at 20 ticks a second in production (`workers/crumbwar/DECISIONS.md`) | Not reached | — |
| Lantern shared board (`workers/lab-ai`, read only) | Not load tested. Read in `board.mjs`: reads cached 20 s per location; writes only after the player opts in (a ticket and a post a run) | Assumed under 5 writes/s to the `lantern` object | `dailyNew` 2,000 new names a day per board, then 503 "daily cap"; 20,000 open run tickets per 6 h; 6 posts a minute per address | A new name gets no place; the phone's own board still shows |
| Dare | Client only (`kit/dare.js` builds a link); no server call | — | — | — |

### Lab records: how many and why it breaks

- **Records per new visitor, measured** (Playwright, local static copy, lab answered inside the browser): hub 0,
  Lantern menu only 0, GPC or DNT on 0, one Lantern run **2** (`run` 1.5 to 1.8 KB gzip, `events` about 270 B gzip),
  three runs 6. From code: the tutorial run +2, hiding the page mid-run +1, a setting change or shop buy +1.
  Recording is on by default once the notice is on the page (`kit/lab.js`), so the multiplier is runs, not opt-ins.
- **256 MB is not the limit:** about 1 KB stored a record, so 20,000 records is about 20 MB.
- **Rate limits, confirmed locally with the production values:** 30 a minute per address, 600 a minute in all. The 600
  is counted per Cloudflare location (docs, from memory); 300 visitors at half playing make about 450 a minute, near it if
  they share a location.
- **Why throughput falls with concurrency, confirmed in code:** each record reads and conditionally writes the day's
  counter and the whole day index (6.7 MB and 1.75 MB at 20,000 entries); a conditional-write loser re-reads both.
  Parsing and rewriting both took 35 to 51 ms of CPU a record in Node at 20,000 entries.
- **Retry storm, from code, fixed for the event cap by human-framework #175:** a refused record is retried on every
  page open and after every accepted record (up to 20 tries), and `drain` stops at the first refusal, so a refused record
  at the head of the queue holds back the ones behind it. Each retry is a Worker invocation and about 5 R2 reads. Before
  #175 every `events` record past the event cap was refused this way; now it gets 200. A 503 `capacity_busy` or a 429
  still queues the record and pauses the drain, which is the intended back-off.

### Day ledger (human-framework #177, from receipt day 2026-12-02)

Recommendation 3, done. Admission, the day index and the day's event-batch counter moved from three site-wide R2 objects
rewritten whole under compare-and-swap to one SQLite Durable Object per UTC receipt day (`LinkedLedger`). The object
writes the whole day index to the same R2 key in the same shape from an alarm (up to 2 minutes behind), so
`scripts/lab-mine.mjs`, `experiments/exile/telemetry.mjs` and human-framework `lab:inbox` read old and new days
unchanged. Days up to 2026-12-01 stay on R2 with the 20,000 cap. Cap from 2026-12-02: **100,000 records and 256 MB a
day**. Design, retention and sources: human-framework `docs/lab/linked-telemetry-2026-10-22.md`, "Day ledger and write
throughput".

Measured locally (`wrangler dev`, Mac at load average 40 to 97, human-framework `scripts/lab-linked-bench.mjs`, half
`events` records). Refused is 503 `capacity_busy`; none after.

| Day already holds | Writers | Before: refused | Before: stored/s, p95 | After: refused | After: stored/s, p95 |
|---|---:|---:|---:|---:|---:|
| 0 | 20 | 18 of 400 (4.5 %) | 8.5, 7.1 s | 0 of 400 | 35.0, 1.5 s |
| 0 | 50 | 185 of 500 (37 %) | 3.2, 17.4 s | 0 of 500 | 20.5, 7.4 s |
| 15,000 | 1 | 0 of 50 | 3.8, 0.5 s | 0 of 100 | 25.0, 0.1 s |
| 15,000 | 20 | 97 of 200 (49 %) | 0.6, 25.7 s | 0 of 400 | 34.4, 1.4 s |
| 15,000 | 50 | 262 of 300 (87 %) | 0.2, 44.4 s | 0 of 500 | 11.0, 11.7 s |

After, the 20-to-50-writer time was in local R2 disk I/O (trace: `r2_put` 551 ms average, ledger SQL under 1 ms), not
the ledger. Production latency is not measured. Cost at a sustained 100,000 records a day: about $11 to $15 a month
above the Workers Paid fee (Durable Object requests about $1, SQLite storage about $0.40, R2 writes about $9.50; R2
prices from memory). The next limits are the 600-a-minute per-location rate limit (`EVENTS_ALL`) and the 1,000-a-day
event-batch tally bound, both unchanged.

### Queued records (human-framework #203, live 2026-12-08)

On ledger days, a valid record that hits the 600-a-minute `EVENTS_ALL` limit, the 100,000-a-day count, a failed ledger
call or a failed index step after its payload is written is no longer refused. The Worker writes the payload to R2 and
answers 200 `{ok:true,id,queued:true}` (the kit accepts any 200). The day's Durable Object alarm indexes it within
seconds. Still refused: 30 a minute per address (429), 256 MB a day of payloads plus index (429 until UTC midnight), a
new hard cap of 200,000 records a day (429), malformed or oversized records, and any record whose R2 write fails. A
queued `events` record may be missing from the public tally. The ledger logs one numbers-only `Lab linked capacity`
error at 50 % and 80 % of the count and byte budgets and for a queue older than an hour. Retention is unchanged at
180 days. Details and local load runs: human-framework `docs/lab/recording-capacity.md`.

### Worker invocations, revised (assumed plan)

Per visitor who plays: 3 `games-static` invocations (above), about 2 lab POSTs a run plus at most one CORS preflight,
plus retries. At 2 runs: about 8 invocations, so **20,000 visitors at half playing ≈ 110,000 invocations**, over a
100,000-a-day Free cap before other Workers and retries. Whether the account is on Free is still unknown.

### Recommendations (owner calls marked)

1. **Done in human-framework #175** (live at e4224204): an `events` record past the event-batch cap is stored and
   answered 200, so the client drops it from its queue. The first limits are now write contention on the day counter and
   index (503 `capacity_busy` for 11 % to 38 % of records at 20 concurrent writers, locally) and then the 20,000-a-day
   record cap (about 10,000 runs, 1.5 to 3 hours into a 20,000-visitor spike, assumed). Recommendation 3 addresses the
   contention.
2. **Record cap raised to 100,000 from 2026-12-02 (human-framework #177). Still an owner call:** `EVENT_BATCHES_PER_DAY` (1,000; past it the
   public tally misses event batches) for launch day, or sample new visitors (for example only the first two runs of a
   session). Sampling changes what is recorded.
3. **Done in human-framework #177:** one Durable Object per receipt day holds the counter and index ("Day ledger" above).
4. **Owner call:** confirm the Workers plan before posting; on Free, post just after 00:00 UTC so the day's caps reset
   at the start of the spike, not in the middle.
5. **Haul Arena:** no change needed for this spike. If Haul alone draws more than about 500 players polling at once,
   cache `board` for a few seconds in the Worker (it is the same for everyone) and move the 1-second queue poll to the
   match socket or a slower poll; sharding the ladder is not needed before that.

### Sources and what is assumed

- Durable Object soft limit of 1,000 requests a second per object and the "overloaded" errors: Cloudflare docs,
  https://developers.cloudflare.com/durable-objects/platform/limits/ and
  https://developers.cloudflare.com/durable-objects/observability/troubleshooting/ (searched 2026-11-30).
- Object times are from local traces (`durable_object_storage_exec` and `jsrpc` spans, whole milliseconds), with
  20,000 seeded guests, 30 % published, and few finished matches; production CPUs and a full match history may differ.
- Lab numbers: human-framework at 15b68a6e; the deployed commit, today's existing counts, production R2 latency, the
  plan's CPU limit for the multi-MB JSON and the per-location limiter were not verified.
- Visitor behaviour (share who play, runs each, how many open Haul) is assumed throughout.

## Visit count (new)

For Notes, `node scripts/referrals.mjs --days 7` shows three click counts below visits. `party-notes` and
`settings-notes` open the public Experiments cards. `tester-notes` follows the link from there to Access.
These are clicks, not people, access decisions, sign-ins or consent to contact. The `interest` index holds only
one fixed label per click. Exclude it from visit totals (`index1 = 'visit'`). The card page itself skips the
ordinary Party visit. Recording off, GPC, DNT, agent runs, local hosts and portals skip click counts.

`/r` writes one Analytics Engine point per counted page load (`src/visit.mjs`, dataset `play_visits`). Read it with
`node scripts/referrals.mjs` (`--days`, `--from/--to`, `--src`, `--json`). The Wrangler sign-in token could read the
Analytics Engine SQL API on 2026-11-30. Analytics Engine limits on Free (from memory): 100,000 data points a day.

## If the cap is hit anyway

- Each extra page view costs one `/r` invocation. To halve the cost, remove the `<script ... kit/visit.js>` line from
  the busiest page.
- Rollback for this change: set `runWorkerFirst: true` in `worker-settings.mjs` and `run_worker_first: true` in
  `wrangler.jsonc`, and delete the two list tests in `scripts/worker-first.test.mjs`. Or run `npx wrangler rollback`.
