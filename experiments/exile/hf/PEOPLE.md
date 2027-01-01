# Eight lives in Alder Valley

These two local developer trials use HF 5.1.3. They pin their opening
conditions to compare the same decisions. See [the live actor host](KERNEL.md)
for ordinary new games. Neither trial shares saves, accounts, room permissions
or recordings with public play.

## Local use

From the games root, install the historical engine and compiler in a
disposable directory. The [current game](NOTES.md) uses newer builds.

```sh
export EXILE_HF_BUILD="$(mktemp -d)"
npm install --prefix "$EXILE_HF_BUILD" --no-audit --no-fund --save-exact @adam0white/human-framework@5.1.3 esbuild@0.28.2
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-people.mjs
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-people.mjs --frames "$EXILE_HF_BUILD/valley.json"
node scripts/serve-exile-people.mjs
```

Open [the local trial](http://127.0.0.1:4624/exile/). Leave the spare timber
or buy it for six crowns. The choice takes effect at the camp stall on day
two at 08:38. Open **Eight lives** to pause, wait for Ivo's arrival or
return, see the latest work and inspect elapsed time and checkpoint sizes.
**Rest until dawn** uses Exile's normal shelter and safety checks.
**Save & quit** waits for a committed local save before returning to the title.
Close the local server with Ctrl+C and remove the disposable directory after use.

The server binds only to loopback. It serves the game and the trial Worker
from memory. All eight people run inside that Worker. It sends only Exile's
player projection, visible activity, recent stall news and timings to the
renderer. Movement, inventory, markets and command checks come from the
current Exile checkout. The trial uses Three.js or the map and procedural
sound. It never downloads Unity, voices or animal calls.

The private local checkpoint lives in IndexedDB on this origin. It keeps one
gzip image and the last readable one. A transaction refuses a stale tab's
attempt to overwrite a newer save. Reopening checks the bytes and rebuilds
both the game world and HF. The title can restore a readable backup if the
latest image fails. Starting another run replaces the current trial.

The public actor recording contains two scripted branches for seed 87201.
It samples all eight actors at 5 Hz on the 20 Hz clock and includes the exact
branch and arrival ticks. Both branches give Mara the same aid. Only the
second buys timber. Coordinates are Exile world units and yaw is in radians.
The file contains no HF checkpoint or player profile.

## What the trial must demonstrate

* The eight first-generation resident posts have complete HF actors in one shared run.
  Real stock, local offers and protected time matter. A choice can be interrupted.
* A depleted stall can change a person's plan. Player purchases can defeat a plan.
  A failed collection creates no goods. Arrival and work consume valley time.
* A local save made during a journey can resume without a second charge or harvest.
  The actor run stays private and separate from the world's public projection.
* A game day still takes 6,000 valley ticks. Ordinary fine-time HF accounts for
  needs, practice, memory, deliberation and review even while the player sleeps.
* A bounded browser Worker runs the trial off the UI thread. Measure the cost
  to play, wait and recover before choosing any public save format.

## Results from December 28, 2026

A headless test world starts after one normal cycle, at the first dawn with
a household breakfast receipt. The test bundle suppresses only the ordinary
post production, field and collection calls. The six travelling workshops use the
game's own planner. No actor runs on the six travellers in this measurement.
One Exile day advances one HF day. The sixteen-day Exile year does not age a body
by a biological year.

The seed 87201 test at Bell Ferry gives Ivo a choice to collect a surplus
at Greywood. He leaves before he knows whether anyone will buy the last
spare timber. In one branch he returns with the timber and lands two trout.
He spends 60, 30, 30 and 60 minutes fishing between breaks. In the other branch
a traveller buys the timber first. Ivo returns empty-handed. Reapplying
the accepted guest commands cannot buy it twice. The complete HF archive
replayed, the paired mid-journey checkpoint resumed and the two-command
input log reconstructed the same final state.

## Verification and observed costs

Install [Wrangler and Lab's browsers](../../../workers/exile/README.md#local-checks)
first. Run the checks in the same shell as the [local setup](#local-use).
The browser check starts its own server on a temporary port.

```sh
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-people.mjs --worker
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-people.mjs --days 16
node lab/scripts/suite-lock.ts -- node scripts/check-exile-people.mjs --frames "$EXILE_HF_BUILD/browser.json"
node lab/scripts/suite-lock.ts -- node scripts/check-exile-people.mjs --webkit --frames "$EXILE_HF_BUILD/webkit.json"
node lab/scripts/suite-lock.ts -- node scripts/check-exile-people.mjs --webgl
cmp "$EXILE_HF_BUILD/valley.json" "$EXILE_HF_BUILD/browser.json"
cmp "$EXILE_HF_BUILD/valley.json" "$EXILE_HF_BUILD/webkit.json"
```

The December 28 checkout ran the same new games in Chromium 159.0.8154.6,
WebKit 27.2 and Node 26.12.0 on a Mac. The three exports matched, including
all 862 actor frames. Both browser engines recovered the crossing with timber
still in transit, rejected stale writes, then recovered a deliberately damaged
latest save from its backup. Replaying to morning reproduced the original
checkpoint byte for byte in each engine. The 3D check uses the real renderer
in Chromium. The phone-sized browser check uses the map. No person has been
observed playing this trial yet.

| Worker request | Chromium wall time | WebKit wall time |
| --- | ---: | ---: |
| 90 idle requests, one tick each | 16.8 ms | 25 ms |
| 50 requests, five ticks each | 88.7 ms | 138 ms |
| Help Mara and commit | 11.8 ms | 13 ms |
| Wait 1,199 ticks and commit | 274 ms | 502 ms |
| Rest 4,300 ticks and commit | 545 ms | 860 ms |
| Read and verify the timber checkpoint | 43 ms | 42 ms |
| Last image at dawn, compressed | 235,919 B | 249,489 B |

These are elapsed request times from a queued sequence with one request in
flight. They exclude game rendering. A full game day takes 300 real seconds.
The trial coalesces up to five movement ticks and discards older input under
load. In the first sixteen days at seed 87201, 1,481 of 96,000 ticks needed
HF responses. Twelve of these took over the 50 ms game tick, with a maximum
of 96 ms. The UI stays on its own thread. Sleeping still waits for everyone.

The local workerd check used a Durable Object with SQLite, closed that runtime
and opened another. It loaded the 86,015-byte crossing image and replayed the
two commands. Within workerd the full result matched continuous play exactly.
Against Node all fields matched except animal positions and headings, where
the largest absolute difference was below 9 × 10⁻¹⁴. This verifies local restart
and comparison only. It measures neither a deployed edge nor concurrent clients.

The following estimates use the kit account codec with full private actors
added to the regular solo envelope for three independent seeds, 87201, 7 and
13. Day one has no earlier save. Subsequent measurements keep yesterday's
image. Synthetic groups are measured in memory and never uploaded.

| Days | Seed 87201 elapsed | Trusted bytes | Gzip bytes | One image, chars | One with backup | Three with backups |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1.03 s | 1,100,593 | 243,091 | 351,025 | 351,025 | 1,053,720 |
| 4 | 4.49 s | 1,442,319 | 307,323 | 423,815 | 830,073 | 2,491,488 |
| 16 | 23.44 s | 2,099,952 | 413,145 | 567,568 | 1,133,091 | 3,399,201 |

One solo image already exceeds the 400,000-character account cap on day four.
Without browser compression, the full day-sixteen group takes 20,662,905
characters. A preliminary single-household run before the return-trip and
market changes reached 465,356 gzip bytes by day 64. The recent copy held
542 kB of chronicles, 355 kB of narrative continuations, 325 kB of journals,
319 kB of memories and 268 kB of decision traces before compression.

Keep long trial saves local. Preserve full bodies, decisions and histories.
A hosted world would need independent, versioned per-world storage, a trusted
host, periodic snapshots and a bounded tail of accepted commands. The recent
copy preserves continued play. It omits much of the earlier accepted input
log, so only the original host should restore it. Keep the versioned input
source if a verified reconstruction from origin is needed.

The first trial is single-generation, with authored traits, work duties and
daily opportunity windows. Household faith, courtship, player identity,
succession, all dialogue and the trading network are separate from this
actor test. No public room accepts a submitted HF checkpoint.

## One crown at Reed Marsh

The second local trial adds all six travelling workshops to the same HF run.
Use the same disposable installation and a separate browser origin.

```sh
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-people.mjs --workshops
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-people.mjs --workshops --frames "$EXILE_HF_BUILD/marsh.json"
node lab/scripts/suite-lock.ts -- node scripts/check-exile-people.mjs --workshops --webkit
node lab/scripts/suite-lock.ts -- node scripts/check-exile-people.mjs --workshops --webgl
node scripts/serve-exile-people.mjs --workshops --port 4626
```

The optional recording follows both branches at 5 Hz from dawn to 13:00.
It uses the Eight lives format with all 14 actors, Reed Marsh yarrow stock
and Dov's purse. No HF profile or player data appears in the file.

Open [One crown](http://127.0.0.1:4626/exile/) and choose **Start rested**.
Open **One crown** in the valley, then wait to 11:50 and 13:00. Start a new
trial with **Start tired** and compare Dov's purse at the same hour.

Dov starts with one crown in each run. The test checks the full valley,
host, available orders and body states before the first decision. Dov's HF
sleep pressure alone changes, from 0.21 to 0.85. At lower pressure he books
a trip and walks from his workshop to patch 317. He picks two yarrow and
sells both for six crowns. At higher pressure he sleeps through departure.
His purse stays at one crown. If the player walks there first and gathers
both herbs, Dov returns empty and earns nothing. Seed 11 was selected after
trying several seeds. These three outcomes demonstrate mechanisms. They
do not estimate how often people choose work, sleep or gathering.

All 14 actors deliberate and receive consequences through ordinary HF.
Workshops see the same priced lots, gathering trips and kitchen jobs as
the road planner. They may eat, wait or accept a timetable. Exile checks
stock and the current offer before loading. Once a traveller books a job,
Exile owns that timetable and the final settlement. The traveller cannot
postpone it for a new need en route. Body time, effort and practice continue
on the journey. Dialogue, lessons and kinship remain Exile systems.

The first version of the sleep shortcut missed a contract booked after
bedtime. The test now requires the bowyer's late receipt, no stranded
journeys at dawn and identical market and workshop results after both
active play and early sleep. It also checks full HF replay, recovery with
two unsold herbs, and refusal to answer during a nap.

| Worker request on December 28 | Chromium | WebKit |
| --- | ---: | ---: |
| 90 idle requests, one tick each | 57.1 ms | 80 ms |
| 50 requests, five ticks each | 308.2 ms | 340 ms |
| Ask Dov about orders and commit | 19.5 ms | 22 ms |
| Wait 680 ticks and commit | 698.9 ms | 969 ms |
| Sleep 5,900 ticks and commit | 3.24 s | 4.59 s |
| Read and verify the herb checkpoint | 76 ms | 63 ms |
| Last image at dawn, compressed | 317,762 B | 336,763 B |

The elapsed Worker times exclude rendering. The browser tests also walked,
paused, saved and resumed with the same position in Chromium 3D and the
phone-sized WebKit map. The headless fourteen-person checkpoint at the
first following dawn took 1,710,810 raw bytes or 328,938 gzip bytes. One
image took 481,892 account characters before adding a backup. Keep the
trial local and give hosted actors their own trusted storage. Increasing
only the account cap would leave the long-term storage and recovery costs
unresolved.
