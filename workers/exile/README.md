# Alder Valley parties

`games-exile` owns `pocketpicnic.party/exile-api/*`. The static game is still part of
the complete games deploy. The [Worker configuration](wrangler.jsonc) declares one SQLite
Durable Object class, `Valley`, and the `JOIN_LIMIT` binding. There is no room browser or
account. Solo play makes no request to this service.

## What a party shares

A person chooses Party, then creates a world, follows an invitation or returns. The invitation
is a ten-character code. A link carries it after `#party=`. The game clears the fragment and
sends a code only inside a same-origin JSON request. It never stores the code in the solo save
or includes it in the optional Lab events. Invitation holders can claim an unused seat. Share
it only with intended companions. There are six seats including the host.

The service issues a random seat ticket to the browser as a path-scoped, HTTP-only, SameSite
Strict cookie, Secure on HTTPS. The cookie remembers up to six parties. A fresh label on
each socket selects one of the tickets in the cookie. The label alone grants no access.
A lost cookie cannot recover an earlier seat. Opening one seat in another tab closes its
previous connection. The room name uses a digest of the invitation. The internal hop uses
a masked Authorization header. See the [observability measurements](../OBSERVABILITY.md)
for the request metadata Cloudflare logs. Never log headers, tickets, room codes, body content
or player identifiers.

The object keeps the world, ticket table and expiry. Its world holds the seed, clock, generated
sites, built works, residents and their experiences, wildlife, equipment, inventory, quests,
households, exchanges and progress. The server accepts movement and choices. It calculates
hits, eligibility, trades and outcomes. No endpoint accepts a save or user-written speech.
Each connection receives the world after [projection](../../experiments/exile/frontier/protocol.js).
Choose a fictional name. A new seat can submit up to 14 characters. The server checks the
name against the same rules and shared board filter as the page before it assigns a seat.
The party keeps that name in its world, including events and equipment provenance. A returning
seat keeps its traveller. Solo exports and manual account copies include the name too.
Exile never imports a name from the site profile or records it in Lab events.
Companions see places, the traveller’s name and appearance, public actions, visible kit, party status and shared world
effects. Listing a piece shares its condition, maker, fittings and four latest sales. An unlisted
pack, journal, private contracts, choices and relationships remain on the owning projection.
A choice can still change what everyone sees in the valley.

A downed buyer cannot accept a delivery. The player can wait for recovery
or give notice from Day work. If the buyer still cannot take delivery at
the deadline, the stall recovers its escrow and the player keeps the goods
with no loss of trust. Ordinary sleep and an absent player do not waive
the deadline.

The simulation advances at 20 Hz, with up to five catch-up steps after a delay. Each socket
keeps its own reference snapshot. Movement uses sparse updates between projected snapshots.
A confirmed change in availability, route timing or death sends a fresh
state delta on that tick, even between two steps of the same catch-up.
The page receives public state only. Neither private forecasts nor the
local revision counter appear on the wire.
A missing reference closes the connection and causes a fresh snapshot. The client never
automatically repeats a purchase or another action whose result it did not receive. The
server saves durable actions before sending the acknowledgement. The object keeps the default
[write confirmation](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/). Movement, strikes, mounting,
rolls, most cancellations and reeling use a 20-second checkpoint. A [public work](test/construction-durability.test.mjs)
commits its fitted materials and pack charge before the update goes to the party. Cancelling a building
job also commits immediately.

The [journey checks](test/transit-durability.test.mjs) cover a different transition.
A fall can end a paid ride and start the rescue window on the same tick. The server
settles the part travelled before the party sees the fall. Calling a cart shortens
the rescue window to one second. If a friend reaches the traveller in time, there
is no return fare. Otherwise, the server commits that fare on arrival. A restart
can lose movement since the last checkpoint. The last departure or pause saves
and stops the clock.
A returning socket releases absent peers from duels and separates boats that lost their crew.
Clearing the interval allows [hibernation](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/).
A storage alarm removes the world after 30 days without a visit. A visit refreshes the room
period. Browsers refresh the cookie on successful entry.

Entry and upgrades share a limit of 30 per minute per network address at the edge.
The browser remembers that a seat exists as soon as admission succeeds. It never
stores the invitation or the seat cookie in local storage. If an upgrade fails,
the browser cannot see its HTTP status. After six quick retries it tries once
more, at least 61 seconds after the first loss. Cancel returns to the party menu.
Hiding the page suspends retries. A new world snapshot resets the retry count.
A duplicate tab, policy close, expired world or version mismatch stops the loop.
Each socket label carries the page’s wire revision. If an older tab wakes
after an update, the service asks it to reload before it can take the seat
from a current tab or advance an empty room.

The room limits each socket to 55 messages and 16 actions a second. It forgets held movement after
420 ms. A connection silent for 25 seconds leaves play. A paused tab stops sending movement.
When a tab returns it waits for a fresh world before accepting input. A wake message may
predate a request already in flight. Keep that request’s sequence until the server answers.
If a receipt arrives just before a disconnect, show the reply after restoring the world.
If only the sequence survives, ask the player to check their pack and journal. Never infer
success or repeat the action. A room expiry refresh must still allow the next broadcast.
World admission checks the complete snapshot on restart. Revisions must match. Keep the same
wire version on the page and the service.

## Full households and rooms

Wire revision 13 and saved world revision 10 are independent. The page
and Worker must agree on the wire. A mismatched create, enter or resume
returns 409. Reload after both halves of the rollout. A revision 9 world
still reports that it belongs to the previous edition. Its expiry stands.
Solo households and rooms have separate owners. Neither requires an account.

| Stored world | 2.1 authority | 2.2 authority | Current authority |
| --- | --- | --- | --- |
| `alder-host/1`, revision 10 | Resident runs | Original player rules with timed travel | Same HF 5.1.3 runs |
| `alder-host/1+transit`, revision 10 | Refuses the unknown header | Resumes earlier players on a cart, ferry or tow | Same HF 5.1.3 runs |
| `alder-host/1+travellers`, revision 10 and `lived: 1` | Refuses the unknown header | Resumes residents and each [traveller](../../experiments/exile/hf/KERNEL.md#traveller-practice) | Same HF 5.1.3 runs |
| `alder-host/1+learning`, revision 10 and `hf: "5.2.0"` | Refuses the unknown header | Refuses the unknown header | HF 5.2.0 for all actors, 6,000 ticks per day |
| `alder-host/1+long-day`, revision 10 and `hf: "5.2.0"` | Refuses the unknown header | Refuses the unknown header | HF 5.2.0, 12,000 ticks per day for 2.3 parties |
| `alder-host/1+24`, revision 10, `rules: 24`, `hf: "5.3.1"` | Refuses the unknown header | Refuses the unknown header | HF 5.3.1, 6,000 ticks per day for 2.4 solo households |
| `alder-host/1+24-long-day`, revision 10, `rules: 24`, `hf: "5.3.1"` | Refuses the unknown header | Refuses the unknown header | HF 5.3.1, 12,000 ticks per day for 2.4 parties |

The [new camp](../../experiments/exile/hf/NOTES.md) needs a matching page
and Worker. Earlier clients must reload even to continue an earlier room.
A 2.3 authority refuses either 2.4 header. Keep the compatible Worker
and its storage. To change new parties only, set `EXILE_NEW_ROOMS` at upload.
Check `/exile-api/status`, create a room and resume existing rooms.

| Worker upload option | `newRoomHF` | `newRoomRules` | `newRoomDayLength` |
| --- | --- | --- | --- |
| Default | `5.3.1` | `24` | 12,000 |
| `--var EXILE_NEW_ROOMS:2.3` | `5.2.0` | `null` | 12,000 |
| `--var EXILE_NEW_ROOMS:2.2` | `5.1.3` | `null` | 6,000 |

Use the [upgrade check](check-upgrade.mjs) with each prior Worker against
its own disposable local store.

A valley has one clock. A seat on the cart reserves the quoted fare. Only
the ordinary 20 Hz simulation can move it. The ferry and a tow each take
30 game minutes. Parties from 2.3 onward take 250 ticks. Earlier rooms
and solo households take 125 ticks. A disconnect pauses that traveller’s remaining
journey. The last departure pauses the room. A rest vote counts every
online player, including passengers who cannot vote until they land.
The Worker commits arrivals before broadcasting the landing or payment.
See [the rollback test](test/transit-durability.test.mjs).

The last input can precede a payout. Both hosts save the tick that
settles a challenge or resolves a lesson with Tam, even if a companion
keeps playing. Closing the game after the receipt preserves a new
personal best or an early end to a lesson. The [room checks](test/construction-durability.test.mjs)
reopen storage when the first client receives the outcome.

The headers protect traveller runs and journeys in progress. An earlier
valley returns to its original header when the last passenger lands.
A 2.1 Worker can only reopen those earlier valleys at rest.
After 2.2 starts writing, retain the namespace and patch
forward if the authority itself fails. Before rollout, test both directions
on a disposable local SQLite store using the [upgrade check](check-upgrade.mjs).
The December 29 check with 2.1 (`967bee32`) created an old room, switched
to the new host, created a new room and returned through both versions.
On the older host, resuming the new room returned HTTP 500. The old
page stayed at the title and reported that the party service was unavailable.
Treat that response during a rollback as an incompatible host. Do not
create a replacement world. On 2.2 the same traveller could resume with the earned walking practice intact.

The [socket attachment](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
records the wire revision with the seat, last sequence and active flag.
The Worker discards an unversioned or mismatched attachment before
reopening any seat. A [local test](test/client.test.mjs) holds back the
close notification and delivers a choice that was already on its way.
The choice has no effect. This models a retained connection during a
restart. It makes no assumption about whether a deployment preserves one.

[store.mjs](src/store.mjs) writes the shared world, the seat table, expiry,
and each actor group’s compressed state inside one synchronous transaction.
Actor blocks are at most 512 KiB. A new checkpoint reuses unchanged runs
and removes spare blocks. A wake reads the groups one at a time. A rejected
write discards the in-memory change, so recovery uses the previous transaction.

Each rest vote or withdrawal carries the day the traveller saw. The Worker
checks the day again after any pending night and rejects stale requests in sequence. Leaving
or pausing cancels the traveller’s vote. The host saves a cancellation even
when another player keeps the world awake.

A unanimous rest vote advances the shared world in batches. Only progress is
visible until dawn. The host drops movement during that interval and applies
waiting pause and wake messages in order. Reopening a paused tab gets a fresh
projection. The last active seat leaving or pausing saves the world and halts
the clock. Returning before expiry resumes the same clock.

## Solo households

The browser holds three solo slots. Each [local save](../../experiments/exile/hf/cabinet.js) pairs a
revision 10 world with its private HF runs, pending decisions and input history.
IndexedDB commits the slot and its backup together. A stale tab cannot replace
a changed slot. A transient read error retries once.
If the storage error persists we leave both copies alone. A failed checksum
or an invalid body can recover from the backup. The field album, price notes,
local HF checkpoints and the reminder of a party visit stay on this device.

Signed-in players can choose **Households → Account copy** for one solo
journey. Exile replays the exported valley, movement and choices before upload.
The [file codec](../../experiments/exile/frontier/account-file.js) tries lossless
second differences if the ordinary account envelope exceeds 400,000 characters.
If it still exceeds the limit, use **Export**. Neither the old account copy nor
the local household changes. Later play stays local until another explicit copy.

In a 2.3 test on seed 321, Hearth, the traveller changed direction on
every tick for an hour. Each of the 72,000 inputs had
`x = cos(i/95)`, `z = sin(i/95)` and `yaw = (i/107) % (2π)`, starting at
`i = 0`. The Node file took 1,874,798 bytes. The ordinary account encoding
needed 904,551 characters. First differences needed 423,503. Second
differences fit in 160,637. Replaying on this Mac took 54 seconds.
On two Chromium profiles, Exile checked a 160,628-character copy against a
local account Worker. The receiving profile exported the same bytes as
the sending profile. The Node and browser exports differed by seven bytes
in length. The game accepted both. Keep **Cancel** available during review.
Other histories can still exceed the limit.

On a second device, review the replay and choose an empty slot. A changed
account, newer copy or occupied destination stops the import. If all slots are
full, export the account file before deciding which local household to replace.
Removing the account copy leaves local households and party access intact.
Earlier revision 9 households retain their
original simulation and save path. The title reads optional `lived`, `rules` and
`hf` fields from the slot summary. They label earlier rules and help a
controlled online page refresh the right offline files. The compiled
solo worker URL includes the release version. The three engine URLs use
their content hashes. Only the checked world and its matching private
header determine the rules.

A New Game+ export includes the earlier actions and [handover records](../../experiments/exile/frontier/record.js).
A receiving host replays each parent and checks the earned custom before
starting the next household. The commit checks both the parent revision
and the chosen destination inside one IndexedDB transaction. A later
autosave depends on the new slot alone. Changing either slot in another
tab during selection cancels the first write.

Use **Household files → Export file** to move a solo game. Treat it as private.
It contains the world, initial appearance and the sequence of changes to movement
and actions. It contains no private HF run, room ticket or raw keystrokes.
The receiving [worker](../../experiments/exile/hf/solo.js) checks the file, replays the decisions,
compares the result and commits only after the import completes. It can
rebuild a broken checksum or damaged display records from the replay.
The review lists the proposed repairs and the last verified tick. A cancelled
review, a different balance or a different market leaves the destination alone.
Replaying long games can take time. Limits for file transfers are 16 MiB, 600,000 rows and 2,000 game days.
The browser's trusted save can continue beyond them.

Before 2.3, a turn could depend on a negative zero that JSON stored as
zero. If an intact file disagrees with the replay, Exile can retry once.
It checks the last ambiguous reversal. A horse still parked where the
rider dismounted can also identify a reversal just before that dismount.
The retry checks the full journey with display repairs disabled.
After more play, the optional `legacyRows`
count limits that check to the original history. Later turns cannot
displace the earlier one. The count includes sealed sections and earlier
generations. It never supplies a direction or a world state.

Revision 10 replay compares journal entries, signals and recovery events,
including their text. A decision filed after a witness dies can quote
the entire option label in the register. Keep these values stable across
patches. Apply revised wording when displaying a receipt. The waybill,
river plots and cart fares have regression tests in `scripts/exile-story.test.mjs`
and `scripts/exile-rider-feedback.test.mjs`.

[Completed sections](../../experiments/exile/hf/sections.js) hold 2,048 rows each. They keep compressed
bytes in ArrayBuffers. In the December 28 stress test Blob writes stalled on
WebKit. For an hour of changing direction at 20 Hz, rebuilding the entire input
history took 36–49 ms per save across the three desktop engines. Preparing
only the last 321 rows took under 0.1 ms. These numbers exclude the simulation,
HF checkpointing and the database transaction. The test interrupted a later
transaction and read back both earlier copies.

We also passed local fixtures through the account codec on December 28.
No account received a file. One new household on seed 321 and its first
backup exceeded the 400,000 character allowance in all three browsers.

| What the account codec packed with HF 5.1.3 | Chromium | Firefox | WebKit |
| --- | ---: | ---: | ---: |
| Residents only, December 28 | 500,263 | 511,517 | 532,099 |
| Residents and traveller, December 29 | 514,847 | 526,931 | 547,356 |

Both rows include the player's inventory and progress. The second also
includes a private HF run for the traveller. Exact sizes vary with the
tick when the tester opens the menu. For the one-hour stress input above,
just the command history took 895,977 to 913,503 characters before adding
the world or any HF state. Normal straight travel produces fewer commands.
Do not silently truncate the history or remove the backup to fit the cap.
Reproduce the two measurements with `check-household.mjs` and
`check-sections.mjs` below.

If compression fails, another save can retry at the same tick. [Section tests](../../scripts/exile-sections.test.mjs) cover the failure and recovery.

## Cached pages

The current client requires `householdReplay: 5` before sending a slot number.
The 2.3 client requires `4` and 2.2 requires `3`. Reload on a mismatch.
The worker can open both earlier editions. Open an earlier household online once after the upgrade
so its engine can enter the offline cache.
Older action histories retain their original route and start tracking costs
only on the first new purchase. A 2.1 worker cannot check inherited customs
or preserve personal practice.

The [builder](../../scripts/exile-bundle.mjs) includes each HF file’s
content hash in its import URL. Both the display and solo worker must
use the same resident helper. Earlier copies lack two named exports,
so a stale copy can stop the display before it opens. A cached title
page may also lack the cancel button and two stylesheets. The
[household check](check-household.mjs) removes all three before launch.

For the offline check, use the root site with its service worker enabled.
Open Exile online, start a solo household and keep Mara’s sealed case.
Save and quit. After the files finish caching, disconnect, reopen and
continue separately with `?renderer=unity`, `?renderer=three` and
`?atlas=1`. Each must retain Safiye’s errand and the bearing to Toll Fort.
Reconnect and open the same slot again. On December 28 this passed
against the compiled game and the [site worker](../../experiments/kit/sw.js)
in Chromium and WebKit on the Mac. The check cleared Chromium’s HTTP
cache before disconnecting. A first visit or an evicted cache still
needs a connection. Parties always need the server.

## Local checks

Use the root Node and pnpm versions. From the games root run `pnpm install --frozen-lockfile`.
The two browser contexts also require the `lab/` installation and its Playwright Chromium.
Keep simulations under the machine lock.

```sh
node lab/scripts/suite-lock.ts -- node --test workers/exile/test/
EXILE_ROAD=1 EXILE_SAIL=1 node lab/scripts/suite-lock.ts -- node --test workers/exile/test/workerd.test.mjs
EXILE_ROAD_NIGHTS=48 node lab/scripts/suite-lock.ts -- node --test workers/exile/test/workerd.test.mjs
node lab/scripts/suite-lock.ts -- node scripts/exile-unavailable.test.mjs --crossing
node lab/scripts/suite-lock.ts -- node workers/exile/check-occasions.mjs
node lab/scripts/suite-lock.ts -- node workers/exile/check-occasions.mjs --lived
node lab/scripts/suite-lock.ts -- node workers/exile/bench-room.mjs
```

For the two-way upgrade, set `EXILE_UPGRADE_FROM` to a local 2.1, 2.2 or 2.3 games
checkout with its dependencies installed. Run the inheritance check
against the local server in a fresh temporary directory. Replace the
origin if your port differs. Generate a 2.2 parent by default. Add `--learning`
for a 2.3 parent or `--current` for a 2.4 parent. Use fresh paths each time.

```sh
node --test --test-name-pattern='revision 10 room crosses' workers/exile/test/workerd.test.mjs
out=$(mktemp -d)
node scripts/exile-new-game-journey.mjs "$out/parent.json" "$out/child.json"
node workers/exile/check-inheritance.mjs chromium http://127.0.0.1:4698 "$out/parent.json" 320 568
```

For a second ending, run `node scripts/exile-second-key-journey.mjs` from the
root. The traveller follows the journal through six charters and two changes
of keeper, commissions a bake and takes the bread at the mill. The script
replays the gift and checks that a changed promise cannot replay. Give it
a new file path to export the household just before collection.

The client tests run the game client and Valley together with a local clock, in-memory
storage and simulated sockets. They hold back updates across pauses, reconnects and an
interrupted passage to sea. See `test/client.test.mjs`. The six-household story control
in `scripts/exile-crossroads.test.mjs` checks the room commands and projected updates.

The workerd test launches a local server in temporary storage, accepts a trade, kills the process,
then rejoins both seats. It fills all six seats and races five buyers for one bow. With `EXILE_ROAD=1` the six seats move at once and vote through three dawns.
The `EXILE_SAIL=1` check drives a pair to Long Quay, sails, transfers the helm
and interrupts both sockets at sea. With both flags the same buyer and
seller ride to the quay after three dawns in Road. This uses 28 entries
and socket upgrades, within the limit of 30 a minute.

For a longer local run, `EXILE_ROAD_NIGHTS` sets the exact number of
overnight votes. Forty-eight nights cover three game years. The separate
`--crossing` test follows a workshop load through a stop and recovery on
opposite sides of dawn. It also reopens a two-seat job after each of two
nights, with its buyer still unable to work at the second dawn.

Use a quiet working tree. Wrangler restarts the server after a source edit.
The tests discard only their own temporary room data. The occasions check takes
two visitors into day four and checks a friend's view of two personal plans.
Both variants of this check use HF 5.1.3. The `--lived` flag adds traveller practice.

To repeat the [barley lesson](../../experiments/exile/TRADE.md#one-sack-and-the-price-of-rope--2026-12-28)
with ordinary controls, run `node workers/exile/check-hill.mjs chromium http://127.0.0.1:4564`.
Use `webkit` to repeat it in the second engine. Each check walks to the hill
twice, changes a single sale and verifies the journal and the stall.

For a focused browser check of the shared kitchens, use a loopback server.
The check opens synthetic solo households in real browser storage. It
checks **News → View kitchens** on empty and restocked shelves. Opening
the shelf must preserve the player's pack. The check then tests the last
available portion, a stale quote, a repeat tap where the order button
moves and a deliberate keyboard gift.
It also checks two campaign records after the witnesses die and reloads
the household. It uses the two confirmed HF events and 1,024 earlier
portions as a fixture. It does not simulate 1,024 meals in real time.

```sh
node workers/exile/check-kitchens.mjs chromium http://127.0.0.1:4564
node workers/exile/check-kitchens.mjs webkit http://127.0.0.1:4564
```

The local [benchmark](bench-room.mjs) drives a revision 10 Road world with
1, 2 and 6 travellers for one 6,000-tick day in each of four runs. This
fixed clock allows comparisons across editions. Use [natural dawn](#six-seats-through-natural-dawn)
for the 12,000-tick clock of a new party. The benchmark alternates
incremental, plain, plain and incremental packets. It applies every
received update to a separate copy and checks it against the full state
or the ordinary movement rows. Every 20 seconds it encodes real actor
blocks, reopens them from an in-memory store and compares the world.
The final digest covers the private runs too. The comparison counts
JSON bytes after the first snapshot. Timings include packing the rows
and exclude verification, SQLite, network and billing.

Use `--smoke` for a short six-seat check. It defaults to HF 5.3.1.
Add `--earlier` to measure 2.2 or `--classic` for the pre-traveller rules.
On December 28 the first 110
ticks sent 330 packets per variant. The streams agreed on every view.
A control that added one crown to one recipient's first movement update
failed the comparison.

On December 30 the HF 5.2.0 benchmark ran four one-day repetitions
of each Road room on a Mac. Together the two incremental runs supply
12,000 ticks for the mean service time and deadline count. The byte columns give
traffic per second per seat. Each pair produced identical projections and checkpoints.

| Travellers | Incremental bytes | Plain bytes | Mean ms per tick | Ticks over 50 ms out of 12,000 |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 2,318 | 16,809 | 0.683 | 9 |
| 2 | 2,845 | 21,920 | 0.674 | 6 |
| 6 | 5,612 | 45,267 | 0.856 | 18 |

With six seats the largest checkpoint occupied 1,552,702 bytes. Packing
and writing to the in-memory store averaged 43.4–43.8 ms per checkpoint.
The two incremental runs had p95 tick costs of 4.6 and 4.8 ms. Use the
whole distribution when evaluating a change to checkpoint timing.

In a December 27 paired run of **revision 9** without full actors,
the six-traveller stream used 4,382 bytes a
second per seat after the first snapshot. Full projections used 22,024. The two
orders agreed on all 6,000 frames. Encoding each incremental update averaged
0.046 to 0.047 ms and the initial snapshot used 28,250 bytes. Profile again on
Cloudflare before drawing conclusions about the CPU cost of a live room.

### Six seats through natural dawn

The [real-day check](check-real-day.mjs) launches its own local Worker and
SQLite directory. It admits six independent seats before opening their
sockets, drives walking and stationary turns, decodes every delivered
packet, and waits for a natural dawn on the ordinary 20 Hz clock. All six
must see the same positions at common ticks and credit private walking
practice. It checks five votes without a clock jump and their withdrawal.
It pauses an empty room and restarts it under the opposite new-room rule.
The launcher discards its own local store.

```sh
node lab/scripts/suite-lock.ts -- node workers/exile/check-real-day.mjs --both --port=4829
node lab/scripts/suite-lock.ts -- node workers/exile/check-real-day.mjs --seconds=30 --late-join --input-ms=50 --rest-all --port=4829
```

The first command takes about 15 minutes. It creates a 12,000-tick HF
5.3.1 room and then a 6,000-tick room through `EXILE_NEW_ROOMS:2.2`. The
second lets the host walk for a minute before five companions join at
once, samples changing inputs at 20 Hz, then exercises a unanimous rest
vote and one accepted flatbread use before reopening the pack. A `--seconds`
sample covers part of a day. The Worker remains authoritative for clock and
state updates in both commands.

The NDJSON reports application payload bytes, gaps between world packets,
pulse round trips, observable turn and walking response, clock drift and
reconnect timing. A gap ending from one second before to two seconds after
each nominal 20-second autosave belongs to the predeclared save-window
sample. These samples indicate an association with periodic saves. The
local client timings exclude the browser's renderer, internet latency and
Cloudflare scheduling or billing.

The [repeat-save probe](bench-save-repeat.mjs) counts which rows the
production codec writes after the first of five votes, immediately
repeated votes and a cold read. It also compares gzip levels on the same
opaque copies. This short check measures the codec with in-memory storage.

```sh
node workers/exile/bench-save-repeat.mjs
node workers/exile/bench-save-repeat.mjs --earlier
```

For a manual browser run, install Lab's pinned Playwright once per checkout.
The [browser checks](browsers.mjs) use it from any working directory.
Set `PLAYWRIGHT` only to select a different installation.

```sh
pnpm --dir lab install --frozen-lockfile
pnpm --dir lab exec playwright install chromium webkit firefox
```

Keep one local server open while testing from another terminal.

```sh
pnpm exec wrangler dev --local --config workers/exile/wrangler.jsonc --assets experiments --ip 127.0.0.1 --port 4564
node workers/exile/check-room.mjs http://127.0.0.1:4564 --sail
node lab/scripts/suite-lock.ts -- node workers/exile/check-six.mjs http://127.0.0.1:4564
node workers/exile/check-browser.mjs http://127.0.0.1:4564
```

The six-seat check is local only. Two browsers use Unity, two use Three.js and
two start on the map. It tests the seats through two graphics failures, a rest
vote, a period with no active players and a returning guest.

For local browser checks, serve the same experiments directory on loopback. The
Wrangler command above works. A static server suffices for these solo controls.
Use the same address in each process.

```sh
for engine in chromium webkit firefox
do
  for check in desktop household sections rider atlas-art actions seen-prices repeat-order panel-focus
  do
    node workers/exile/check-"$check".mjs "$engine" http://127.0.0.1:4564
  done
done
for engine in chromium webkit
do
  node scripts/check-exile-live-nearby.mjs "$engine"
  node workers/exile/check-unity.mjs "$engine" http://127.0.0.1:4564
  node workers/exile/check-unity-contacts.mjs "$engine" http://127.0.0.1:4564
  node workers/exile/check-unity-actors.mjs "$engine" http://127.0.0.1:4564
  node workers/exile/check-reentry.mjs "$engine" http://127.0.0.1:4564
done
for renderer in unity three
do
  node workers/exile/check-pass-camera.mjs "$renderer" http://127.0.0.1:4564
done
node workers/exile/check-transfer.mjs http://127.0.0.1:4564
```

### Display timing

On a local build, ride the same six seconds after meeting Mara. The solo clock
must stop while she speaks. The rig must still form different mouth shapes.
The probe records one new Unity camera render or Three.js frame per browser
animation callback at most. A render can reach the monitor later or never.
The GPU label comes from the first context, before Unity takes over.
The mode list records engine, quality and resolution scale in each phase.

```sh
site=http://127.0.0.1:4564
node workers/exile/bench-display.mjs chromium "$site" auto auto
node workers/exile/bench-display.mjs webkit "$site" auto auto
for renderer in unity three
do
  node workers/exile/bench-display.mjs chromium "$site" "$renderer" high
done
```

Run these one at a time in a visible context with graphics acceleration.
The probe allows only local GET requests. It leaves time and
device hints alone. Use the [timing tests](../../scripts/exile-unity-runtime.test.mjs)
for reproducible rate checks, including 59.94 Hz and recovery from a stall.
The [rider tests](../../scripts/exile-saddle.test.mjs) cover four updates
arriving at once, a shorter stride at the end of a gallop, and a position
correction at rest. A slow display can give Auto time to drop to the map.
The `stride` case in [check-auto](check-auto.mjs) holds a direction through
that change, measures actual travel, then checks the stop on release.

For reproducible Auto decisions, run the client controls separately against
that local site. These checks simulate slow frames, a frozen loader, and
a hidden tab on Start. They also verify manual detail persistence and
recovery after a slow interval. Chromium includes the shipped Unity player.

```sh
node workers/exile/check-auto.mjs chromium "$site"
node workers/exile/check-auto.mjs webkit "$site"
node workers/exile/check-opening.mjs chromium "$site"
node workers/exile/check-opening.mjs webkit "$site"
```

Auto leaves 1.8 seconds after the first title draw for setup before
briefly drawing at full rate. Direct tutorial links use the same interval.
It samples actual presentations, excludes the map and finishes before a
household opens or a seat joins. An early Start waits up to 3.3 seconds of
visible time for that sample. Manual settings skip the wait. A cold draw can
outlast the ordinary measurement window. Auto samples the next visible frames
without extending the Start deadline. If the foreground browser misses that
deadline by more than 300 ms with the sample still pending, the game enters
at Light 65%. Stable frames can restore detail. A missing frame alone keeps
the device estimate. A dropped entry script offers a reload that preserves
the invitation. A slow script can still finish by itself.

Device hints select Light or Standard. If Standard stays smooth for half
a second, Auto can try High at full resolution. The short trial counts actual
frames after shader warmup. A stall, a change of renderer or a short sample
keeps Standard. High requires a fresh trial if Unity arrives after Three.
A slowdown during play can turn off High effects before reducing resolution.
Auto never starts a High trial in the field. Resolution changes in steps of
five percentage points. At 90% Auto drops moving shadows, at 85% it draws
nearer scenery, and at 75% it uses Light. Stable frames allow recovery.
Switching to Light keeps an unfinished automatic Unity download from
taking over the picture. A running Unity renderer can keep drawing at Light.
The graphics choices stay on the device.

### Tutorial, stalls and the road

The following browser checks use disposable contexts. Run them in sequence.
For the last two checks use the local Worker. Its assets and socket route must
share an origin. Never point the fixtures at a live household.

```sh
site=http://127.0.0.1:4564
for check in tutorial ride-signals price-edges item-art reference learner forge-receipt pace import-recovery work-return work-reload paused-work skill-limit
do
  node "workers/exile/check-$check.mjs" chromium "$site"
done
for check in ride ride-book crossing horse make-here sparring driver aftermath
do
  node "workers/exile/check-$check.mjs" chromium "$site" unity keyboard
  node "workers/exile/check-$check.mjs" webkit "$site" map touch
done
node workers/exile/check-fitting.mjs webkit "$site" 568 320
node workers/exile/check-driver-party.mjs "$site" unity
node workers/exile/check-party-prices.mjs chromium "$site"
node workers/exile/check-party-retry.mjs chromium "$site"
```

The [construction check](check-work-reload.mjs) stops the household
worker as soon as the player sees the result, then opens the slot from
IndexedDB in a fresh worker. A fitted part must remain paid. Walking away
and choosing **Stop** must both keep the materials in the pack.

The [small phone check](check-fitting.mjs) uses Large text in landscape.
It fits the longhouse footings, checks the remaining timber and time,
then pauses and resumes work on the field. The heading and both parts
must fit at once. The navigation and Close need 44 px touch targets.

The [learner check](check-learner.mjs) takes four of Mara’s seven sacks,
buys three more, then bakes five batches before closing the menu. On a
390 × 844 phone, **Skills → Practice** must leave several complete branches
in view. The book shows both disciplines in progress, then 43 minutes
of Craft and nine of Trade. This check uses only the menu controls.

The [tool check](check-tools.mjs) walks to barley for Mara, makes both starter tools,
mines iron and turns off the gathering guide. It imports a synthetic 2.2 household
to check hand mining. Run `node workers/exile/check-tools.mjs chromium http://127.0.0.1:4692`
against the local site. Replace `chromium` with `webkit` for the second pass.

The [mouse check](check-look.mjs) exercises both native capture and refusal.
Use the same two commands with `check-look.mjs`. Append `unity` for the
Chromium Unity pass. It waits for the renderer to present frames before
testing Alt, Y and Escape. A grant that arrives after opening Pack must
release the cursor without closing the page.

The [tutorial check](check-tutorial.mjs) fills all three slots before practice.
The [driver check](check-driver-party.mjs) puts two travellers beside the
same wagon. The second player has to accept a changed price. The
[notebook check](check-party-prices.mjs) alternates two seats on the same seed.
The [retry check](check-party-retry.mjs) uses a real admission and a simulated
socket failure, then cancels, reloads and rejoins with a real socket.
See [combat checks](../../experiments/exile/FEEL.md#local-checks) for input,
health, drops and interrupted guards.

### Household checks

The reentry check requires the local Worker above. It hides the tab while the
new or returning seat waits for admission. It also backgrounds a real socket
before the browser emits `open`. It checks that the unfinished connection
closes and that the seat and opening inventory survive both interruptions. The household checks interrupt a write, replace a primary with unreadable bytes,
hold a stale tab open and cancel a file replay. The sections check uses an hour
of synthetic changes in direction. The renderer checks run the actual Web
player. Startup checks include a lost WebAssembly download, changed player bytes
and a server which already decoded the player files. The contact check
inspects the rendered ground and the skinned boot vertices. The actor check
reads the mouth opening and spear from actual Unity frames. It tests shield
clearance against the skinned mesh while riding, guarding, striking and rolling.

Each fresh desktop context must open in third person, move the actor, cycle through
the other two cameras, return to third person, make an opening decision and
recover it after reload. The transfer control buys four barley at Greywood and
downloads the save. A second engine rejects a truncated file, offers recovery
for a stale checksum and admits the original after the player cancels recovery.
It repeats in both directions between Chromium and WebKit and checks the
inventory, market, story and course. A WebKit run does not certify iPhone Safari.

The actions check cycles nearby choices without spending anything. The price
checks cover copying a posted board, reading a visible local quote, replacing
old prices and keeping new households separate. Repeat-order checks a second
press without moving the pointer. Panel-focus walks to Bell Ferry, copies its
prices, walks back and checks both changed and accepted loads. The
[map and replay checks](../../scripts/exile-trade-map.test.mjs) also export
and replay a first purchase carrying a dated bid.

The ordinary party browser check intercepts the two test guests’ optional Lab requests.
On loopback it uses the kit’s local test switch. It decodes the gzip bodies and requires
an agent summary for each visitor before checking that the invitation stayed out. A
steered crossing uses developer mode and sends no end summary. Add `--mixed` to either
local browser check to put the second visitor on the live map with WebGL unavailable.

For the additional checks beneath, point `site` at the running local server.

```sh
site=http://127.0.0.1:4564
for engine in chromium webkit
do
  for check in atlas paths album cues portraits detail feel signs practice
  do
    node workers/exile/check-$check.mjs "$engine" "$site"
  done
  node workers/exile/check-start.mjs "$engine"
done
```

The map check forces a null context in Chromium and a thrown error in touch WebKit.
It uses the opening controls, changes scale, moves, inspects eleven scenes on a copy
and reopens the household in 3D. The paths check covers a phone held both ways, an
opening decision, two errands with one resident and an overnight stay on an island.
The field album check uses 12 overnight stays and two concurrent writes. The sound
check reads both output channels of Web Audio in a new context. It needs no microphone.
The portrait check renders the fitting room with six complexions under three skies.
It reads the same patch over the nose and cheeks every time. On 2026-12-27 the old
camera light and shader put 3,323 of 4,810 samples above 250 on the red channel
for the lightest face in River light. The revised render gave zero in Chromium
and WebKit, with distinct medians across all six faces. The check compares
relative exposure and tolerates small device differences.
The startup comparison runs its own loopback server. Every arm must present the same
world and offer the same three choices to the browser.

## Delivery and recovery

The root [deploy runbook](../../docs/development.md#production-deployment) governs the page.
The standalone Worker requires a separate upload from the exact clean, pushed, green revision
on main. Check the standalone tests and the local page against the same source first. Keep
`--assets` out of the real upload. Record the previous deployment version when one exists.

Exile 2.3 also adds an [account route](../account/README.md#exile-household-copy).
Deploy the account Worker first from the same clean revision when its push
CI passes. The static Deploy workflow also starts on successful push CI. It
does not wait for the account upload. Prepare the account upload before
merging and monitor both deployments. Check that a
signed-out GET to `/account-api/household` returns 401. A 404 means the route
is missing. File export and local saves still work. This check alone cannot
verify a signed-in transfer.

For a wire change, dry-run the Worker when the exact main push passes.
Keep the old service while the static build runs. When the new page
appears, match the injected HTML commit and `/kit/build.json` to the pushed
revision. Compare the live Exile assets, build number and wire with the
artifact from that workflow. Exile has no separate release manifest. Confirm the
live Worker still has the expected previous version, then deploy. The two
uploads are separate. During the gap a client on the other revision gets
a reload message. After the switch, reload and resume from **Party**.
If a receipt was in flight, read the pack and journal before repeating
the choice.

```sh
pnpm exec wrangler deploy --dry-run --config workers/exile/wrangler.jsonc
pnpm exec wrangler deploy --config workers/exile/wrangler.jsonc
curl --fail --silent --show-error https://pocketpicnic.party/exile-api/status
node workers/exile/check-room.mjs https://pocketpicnic.party --sail
node workers/exile/check-browser.mjs https://pocketpicnic.party
```

Compare status with the uploaded version and the page revision. Verify two-way settlement and
reload through the rendered UI. Keep the destructive restart and capacity fixtures local. On a
first-deploy failure remove the Exile API route to halt new connections while preserving room
storage and the local game. On a later code regression restore a compatible Worker and verify status,
room entry and the page again. Keep wire 13, the replay 5 solo worker and
all three HF engines when reverting a screen. A 2.3 page cannot reopen new
households. To stop new parties adopting HF 5.3.1, use the
[creation setting](#full-households-and-rooms). Patch the authority forward
if necessary. Keep the original namespace and migration. Never delete the
class or its saved worlds to revert code.
