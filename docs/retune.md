# Retuning from lab data

The owner, 2026-12-07: "Retuning using lab data continuously is important." This is the repeatable part: a report, a
rule for when its numbers are enough, a list of what a pass may change, and a log. An agent runs one pass every two days.

## One pass

1. **Report.** From a games checkout on the Mac mini (or read the cloud run's report, below under "Cloud run"):

   ```sh
   node scripts/retune-report.mjs --all --days=14 --out="$HOME/lab-mine/retune/report-$(date -u +%F).md"
   ```

   It reads every lab record since 2026-11-15 (a browser counts as new only against all earlier play), and reports the
   last 14 UTC days beside the 14 before. Per game: sessions, ids and browsers with the churn caveat, where fresh first
   sessions end (stage, outcome, length, last button), time to first action, pacing, signs of confusion, settings changed
   from their default, and an "All games" table. Numbers about fresh first sessions cover the whole sample (step 3);
   play, pacing over all runs, confusion and settings cover the window. `--game=<slug>` reports one game. Records and the report stay outside
   the repository (`~/lab-mine/retune/`); they hold private play data.
   - Exit 0: a report. Exit 2: Wrangler is signed out or a download failed. Exit 2 is never "not enough data": fix the
     login (`wrangler login` in the human-framework checkout) or run again, and log the failure.
   - Time: with a warm cache it downloads only the records of the last three days that it does not have yet (about
     1 minute with nothing new, and a few minutes after two days of play). A cold cache took about 40 minutes for about
     4,300 records on 2026-12-07.
2. **Skip frozen games.** `docs/retune-frozen.json` lists games under a freeze (a stranger playtest, a release check).
   The report still prints their numbers under a FROZEN banner; change nothing in them and log "frozen". Remove the entry
   only when whoever set the freeze lifts it, and say so in the log.
3. **Check the sample** (the report applies it and says "Sample: enough to tune" or "Not enough data"). The sample is not
   limited to the 14 days: it adds up over all recorded play (the owner, 2026-12-19: "Maybe we shouldn't limit the samples
   to a specific window, so that we can eventually hit a tuning threshold"). It starts on 2026-11-15, or on the game's
   `sampleFrom` day in `docs/retune-frozen.json` (step 5). It cannot reach back past 178 days, when raw records expire.
   - at least **10 fresh first sessions** in the sample (a browser's first session in that game, first run starting at the
     beginning, not from a carried save; ids made by switching recording back on are left out);
   - from at least **5 distinct devices** (device class, screen size and pixel ratio: ids churn, so a device signature is
     the safer unit; two phones of one model count once, which errs on the safe side);
   - and **no device holds more than 30%** of those first sessions. Never tune from one heavy device, the owner's phone
     included: on 2026-12-01 one phone made 43% of all runs under five ids.

   Two groups each count as a single device, which errs on the safe side. Runs from before 2026-11-26 carry no device
   information and form the group "unknown". Touch phones that report pixel ratio 1 form the group "emulated": test
   browsers report 1, real phones report 2 or more. First sessions on a device listed in the private file
   `~/lab-mine/retune/known-devices.json` (`{"devices": ["<signature>", ...]}`, the owner's and testers' devices; never
   commit it) are left out and counted apart. So are the first sessions of a **known visitor**: a browser that has signed
   in to the private notes page (it then holds `notes.k`, the same flag that shows the notes button). Since 2026-12-15 the
   kit recorder writes a bare `env.known: true` in each of its runs, never the tester's id, and one marked run marks all of
   that browser's play, earlier runs included. An unmarked browser is not proven to be an outsider: the mark is per
   browser and per host, so a tester must have opened the notes page on the host they play on.
   The story games' recorder (`lab/packages/lab-client`) puts the same yes on each record's envelope (`known: true`). With
   `--all` the report ends with a "Story games" table from the envelopes: sessions, browsers, and how many are known.

   The 10 matches the first stage of the stranger gate in `docs/publishing.md`. Below the rule, log the numbers, write
   "no change, sample too small" and what sample would be enough, and stop for that game.
   An old sample can describe a game that has since changed. The report lists the sample by week and by build. Before
   tuning, open the current game and read its git log since the sample start: if the screen most sessions ended on has
   been changed or removed since, those sessions are not evidence about today's game. Log that and do not tune on them.
4. **Pick at most one or two small changes per game**, each aimed at one number in the report (a drop-off point, a sign
   of confusion, a pacing gap). Write down before shipping which number should move and by how much in the next sample.
5. **Ship** each game's change in its own PR, with the report's numbers (counts only) in the PR body and the game's
   NOTES.md. Follow AGENTS.md: game checks, phone check, exact-head green CI, deploy, live check. A game with its own
   balance check runs it first (Ant Promotion: `node bots.mjs 10 12`, about 35 minutes, CI does not run it).
   Then set the game's `sampleFrom` in `docs/retune-frozen.json` to the day after the change goes live, with the PR number
   in `why`, so the next sample measures the changed game. Do the same when a rebuild replaces a game's opening.
6. **Log** the pass in `docs/retune-log.md` (below), merged with the last PR of the pass or on its own.
7. **Next pass**, read the number each change aimed at. If it did not move once the new sample is enough,
   revert the change or leave it with a note; do not stack a second change on the same number (`docs/playable-first.md`:
   one bounded retune, then ask why).

## What a pass may change

- Where first sessions end: the screen, wording or first-minute flow at the point most first sessions stop.
- Confusion: a button that is pressed and does nothing, piled-up taps on one spot, help opened and closed at once, quick
  quits after one screen.
- Pacing: dead time before the first action, long gaps between decisions caused by the interface (a slow card, a long
  animation), not by the game's challenge.
- Teaching: when and how a hint, lesson or rule line appears, its wording, its timing.
- Wording in every language the game ships (Turkish wording needs a native read noted as owed).

## What a pass may not change

- **Difficulty from lab data alone.** The owner said difficulty is fine. Speeds, densities, damage, curves (`kit/curve.js`)
  and anything a game's balance bots measure need the owner's word. Ant Promotion's balance is "not settled" in its
  NOTES; a pass only reports what the data says and asks.
- Daily picks, list orders, storage keys, save formats (AGENTS.md, "Consistency for players").
  `scripts/stable-picks.test.mjs` must pass unchanged.
- A taste choice without a setting. If the data points at a taste choice, ship it as a player setting with the current
  value as default, or put it to the owner as two to four variants.
- Anything in a frozen game.
- More than two changes in one game in one pass.

## How to log

One entry per pass in `docs/retune-log.md`, newest first:

```
## YYYY-MM-DD (window A to B, previous C to D)
Command, exit code, run time.
### <game>
Numbers: runs, sessions, browsers (top browser share), fresh first sessions from N devices (top device share),
top drop-off point with n, one confusion number, one pacing number.
Change: PR <n> (what, which number it should move) | no change: <reason; for a small sample, what would be enough>.
```

Counts only. No player id, session id, screen size, tester name or anything a player typed: the repository is public.

## Scheduling

The pass is meant for an unattended agent every two days. It needs on the Mac mini: Wrangler signed in under the
human-framework checkout (`~/code/lab/hf-new`, or `--hf=` / `$HF_DIR`) with read access to the `hf-lab` R2 bucket,
`fnm` with Node 26.12.0, and the `gh` account that may push and merge here. If Wrangler is signed out the report exits 2;
the agent logs that and stops rather than guessing.

## Cloud run

The report (step 1) is also made in the cloud with no Mac involved, by the Worker `games-retune` (`workers/retune/`).
It only writes the report. It changes no game, opens no PR and decides nothing; steps 2 to 7 stay with whoever reads it.

- **When:** 09:23 UTC on odd days of the month (`23 9 */2 * *`): 03:23 US Central in winter (CST), 04:23 in summer
  (CDT). A 31-day month runs on the 31st and again on the 1st.
- **What it does:** the same as `node scripts/retune-report.mjs --all --days=14` with `--to` set to the run's UTC day.
  Both import `scripts/retune-core.mjs`; `scripts/retune-cloud.test.mjs` checks that they print the same report from the
  same records. It reads from the private bucket `hf-lab` through its R2 binding, from 2026-11-15 (or the last 178
  days, once that is later), and lists nothing. It downloads only runs without a `runSource`. The report uses no body
  from any other record (saves, events, logs, agent runs), so those come from their index row.
- **Day digests:** a receipt day more than three days old is finished. The first run that reads it stores what the
  report needs from that day (records in index order, saves without their bodies) as `private/retune/days/<day>.json.gz`.
  Later runs read that one object instead of the day's index and records, so a run downloads about three days of
  records. Without digests every run would read every record, and on Cloudflare a run served about 17 records a second
  (4.8 minutes for 5,035 records on 2026-12-08), so about 180 days of play would pass the 15-minute cron limit.
  A digest holds player and session ids: it is deleted by key at 178 days, before the records it copies leave at 180,
  and the run never reads further back.
- **Where the report lives:** `private/retune/reports/<day>.md` in `hf-lab`, counts only, never public. The last run's
  result is `private/retune/status.json` (`ok`, `state`: running, done or failed, counts, the error if it failed,
  where the frozen list came from; no ids). Each run writes `"state": "running"` before its first read, so a run the
  platform kills (time, CPU or memory) leaves `"ok": false` behind rather than the last success. Read them with the owner's Wrangler login, from any checkout:

  ```sh
  npx wrangler r2 object get hf-lab/private/retune/status.json --remote --pipe
  npx wrangler r2 object get hf-lab/private/retune/reports/2026-12-09.md --remote --pipe > ~/lab-mine/retune/cloud-2026-12-09.md
  ```

  Keep the copy outside this repository, as with the local report.
- **Known devices:** the Worker reads `private/retune/known-devices.json` from the bucket, a copy of
  `~/lab-mine/retune/known-devices.json`. It is never committed. After changing the local file, upload it again:
  `npx wrangler r2 object put hf-lab/private/retune/known-devices.json --file ~/lab-mine/retune/known-devices.json --content-type application/json --remote`.
  Without it the run fails rather than count the owner's devices as new players. Like everything under `private/` it is
  deleted 180 days after its last upload (the first copy, uploaded 2026-12-08, goes about 2027-06-06). It is not moved to
  a prefix without expiry, and not hashed: device signatures are few enough that a hash is reversible by trying them all,
  so a hash would keep the same information past 180 days. Instead each run writes `knownDevicesExpire` into its status;
  from 150 days on it adds a `warning` and logs it with `console.error` (a Cloudflare Issue); once the file is gone the run
  fails with the upload command in the error. Bead lab-xmuf (due 2027-05-15) tracks the re-upload.
- **Frozen list:** read at run time from `docs/retune-frozen.json` on `main` (raw GitHub), so a freeze needs no
  redeploy. If GitHub cannot be read, the copy bundled at the last deploy is used and `status.json` says
  `"frozenFrom": "bundled at deploy"`.
- **Failure:** no report is written when the known devices are missing, no index row is read, any listed record cannot
  be read, downloading takes more than 13 minutes, or more than 8,000 records would be downloaded one by one (about 12
  minutes at 11 a second, the slowest rate seen, from Seoul on 2026-12-15; a first run, or one after digests were lost,
  can hit it; that run still downloads the oldest finished days up to the cap and stores their
  digests, so the next run gets further). The run then writes `status.json` with `"ok": false` and the cause,
  logs it with `console.error` (Cloudflare Issues picks it up), and the invocation ends as an exception. The previous
  report stays. As with exit 2 locally, a failed run is never "not enough data".
- **Retention:** each run deletes, by key, digests 178 to 187 days old and reports 180 to 189 days old.
- **Cost per run:** the first run with digests (2026-12-08) reads 23 indexes and 5,035 records and writes about 20
  digests. After that a run reads one digest per day kept (at most 178), the last three days' indexes and their records
  (about 700 at today's traffic), and writes one or two digests, the report and the status twice: under 1,000 R2 reads
  (Class B) and about 6 writes (Class A), one delete call, one invocation, about a minute. Every two days that is about
  15,000 reads and 90 writes a month, inside R2's monthly free 10 million and 1 million. `limits.subrequests` is
  70,000 and `limits.cpu_ms` 300,000.
- **Logs:** one JSON line per run with counts (`{"retune":"ok",...}`); never ids or report text. R2 trace spans hold
  object keys, which contain player ids, as the human-framework Worker's traces already do (kept seven days).
- **Deploy:** `cd workers/retune && npx wrangler deploy` from a clean checkout of `main`. Roll back with
  `npx wrangler rollback <version-id>`. A one-off real run: deploy with
  `--triggers "<minute> <hour> * * *" "23 9 */2 * *" "47 10 * * TUE"`, the time at least 20 minutes ahead (on 2026-12-15 a
  time 4 minutes ahead did not fire), wait for it, then deploy again without the flag. Locally against the real bucket: copy `wrangler.jsonc`,
  add `"remote": true` to the R2 binding, run `npx wrangler dev -c <copy> --test-scheduled` and open
  `/__scheduled?cron=23+9+*/2+*+*`; delete the copy after.

The Mac scheduled task starts each pass from the cloud report (the owner, 2026-12-15, bead lab-ulsb). It builds the report
locally only when the cloud run failed or is missing. The scheduled 2026-12-09 cloud report matched a local rebuild from
the same index rows, line for line.

## Aggregates

The owner, 2026-12-08: make sure the 180 days are enough "to squeeze out what we want out of that data, including
extracting aggregate/summarized (fully de identified) data that'll stay beneficial long term". Raw records cannot be
re-aggregated once they expire, so the Worker also keeps de-identified statistics, designed from the questions later
passes will ask: how many new players finish a first session and where the others stop, how long runs and sessions last,
how many retries, how fast the first input comes, which outcomes and stages are reached and how often each stage is won,
frame rate, who comes back after 1, 7 and 28 days, which settings move off their default, how often the end question is
answered or skipped, and how each of these differs between builds and channels.

- **What:** `scripts/agg-core.mjs`, schema `lab-stats/1`. One JSON object per game and ISO week
  (`<game>/week/2026-W49.json`) with a `total` and `cells` by build label (`build.a`) and channel (`env.src`). A cell holds
  counts (browsers, devices, sessions, runs, finished runs, first, fresh first and one-run first sessions), outcome counts,
  outcome counts per stage, the six signs of confusion, and per-run fixed-bin histograms (run length, session length, runs
  per session, median input gap and play-event gap per run, frame rate). The total also holds, when the subgroup reaches
  k: about fresh first sessions (`freshDetail`: outcomes reached, where they end and their length band, time to first
  input, furthest stage reached, time to each outcome, came back after 1, 7 and 28 days), settings changed from their
  default, and end-question answered/skipped counts by question and moment. One object per game and calendar month
  (`<game>/month/2026-12.json`) holds only distinct browsers and devices, the counts weeks cannot add; anything additive
  there would let a suppressed week be read off as the month minus its published weeks. Histograms, never medians alone.
- **De-identified:** no player, device, session or run id; no run-level row or trace; no free text (the end question's
  typed answer is counted as "answered", never kept); nothing derived from an IP address; no time finer than the week.
  Strings from records pass only as labels: one token (no spaces, at most 24 characters), a stage as the report writes it
  ("endless wave 5"), or a stage and outcome ("night 3, dawn"); anything else, or id-shaped, becomes `(other)`. A setting
  value picked by fewer than k browsers becomes `(other)` too (one game has a boat-name setting). `validate()` is an
  allowlist of every field and the job writes nothing if one falls outside it; `scripts/agg.test.mjs` injects ids and
  typed sentences into every record string. Owner and tester devices (`known-devices.json`), browsers marked `env.known` (`ALGO` 3), emulated phones and agent
  runs are left out before anything is counted.
- **Minimum group, k = 3:** a total or cell is written only when at least 3 distinct browsers and 3 distinct device
  signatures played in it. Browsers overcount people (ids churn), signatures undercount them, so both must reach it. The
  owner chose 3 on 2026-12-08 ("3 is fine"), after the survival numbers below; the privacy page says three browsers on
  three devices. 5 (the retune rule's device minimum) was the drafted default. Cells under k merge into one `(other)` cell; if `(other)` would still be under k, the smallest published cell
  joins it, so no cell under k can be read off by subtracting published cells from the total. Subgroup details (above)
  are in the total only, so they cannot be differenced between cells. A period whose total is under k is not written.
  At 2026-12-08's volume (most play is the owner's and testers' devices, left out) k = 5 keeps 2 of 29 game-weeks (13% of
  the remaining runs; first-session detail in 1) and k = 3 keeps 8 (61%; detail in 5); `node scripts/agg-report.mjs
  --survival` prints the current table from the local cache. k can be changed later only for periods whose raw records
  still exist (bump `ALGO`; the change to 3 is `ALGO` 2).
- **When:** 10:47 UTC on Tuesdays (`47 10 * * TUE`; 04:47 US Central in winter), in the same Worker (`AGG_CRON` in
  `workers/retune/src/run.mjs`). It reads the same digests and recent records as the report (no extra downloads after the
  first run) and writes only periods that ended at least three days ago.
- **Idempotent, never emptier:** `index.json` beside the objects records each period's source index rows, history start
  and the week it was observed to. A period is rewritten only from at least as many rows with the same history start: when
  rows grew, when `ALGO` went up, when a browser in it has since been marked as a known visitor, or during its 35-day settle window (late records, "came back after 28 days"). After the
  raw history has moved (records expiring), the history start differs and old periods are never rewritten.
  One exception to "never emptier": a stored period that known visitors, marked later, bring under k or to nothing is
  deleted, under the same two conditions (same history start, no fewer rows). `agg-status.json` counts them as `removed`.
- **Where, and the switch:** the Worker variable `AGG_LONG_TERM` (`wrangler.jsonc` `vars`). It shipped `"off"`: the job
  writes a dry run to `private/retune/agg-dry/v1/` (expires at 180 days like the rest of `private/`) and its status to
  `private/retune/agg-status.json`. `"on"` writes `stats/v1/` in `hf-lab`, a prefix with no lifecycle rule (not `agg/`,
  which human-framework uses for its own day counts).
  **Keeping is on since 2026-12-08:** the owner approved the privacy wording (aggregates kept without a time limit,
  groups of at least three browsers on three devices; human-framework PR 204, live on /lab/privacy/ the same day; bead
  lab-qrhk) and `"on"` was deployed from `main` that day. The first "on" run is the scheduled one on 2026-12-15 10:47
  UTC; it backfills every period whose records are still in the bucket. Check `agg-status.json` (mode `on`, ok `true`)
  and `node scripts/agg-report.mjs --remote` after it. Setting `"off"` again stops new writes; it does not delete
  `stats/v1/`.
- **Read them:** `node scripts/agg-report.mjs --remote` (or `--remote --dry`) prints a retune-style table from aggregates
  alone; `--dir=<folder>` reads a local copy. The bucket's `README.md` beside the objects says what they are.
- **Cost per run:** the report's reads (under 1,000), one index read, and at most one write per game and changed period
  plus two (index, README): under 100 writes at today's play.
- **Not covered (a decision):** records before 2026-11-15 (the pre-kit format, 2026-10-22 on, partly untagged agent traffic) are not
  aggregated: the report does not read them, and their counts were already summarised in the 2026-12-01 analysis. They are
  the first records to expire (from about 2027-04-20; the oldest objects in the bucket, under `runs/`, from 2027-04-17).

## Local copies

Raw records downloaded to the Mac (`~/lab-mine/*/cache`, `old-index/`) are pruned at 180 days by record date with
`node scripts/lab-cache-prune.mjs` (dry run; `--apply` deletes). The scheduled retune task runs it every pass. It does not
delete derived files (run timelines, `data.json`, reports), which also hold ids: it counts those older than 180 days so a
person can delete them.
