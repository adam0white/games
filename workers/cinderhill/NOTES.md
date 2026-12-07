# Cinderhill hill room: notes

The friends' hill room for Cinderhill, built for spike S1 (deployed) in `docs/design/colony/04-roadmap.md`. It implements the room protocol in `docs/design/colony/05-tech.md`. Results are in `experiments/cinderhill/sim/SPIKES.md` (S1 deployed, S2 soak). There is no game page that uses it yet.

## What exists (2026-11-25)

| Path | What it is |
| --- | --- |
| `src/hill.mjs` | The room: clock, sealing, repeats, SQLite, seats, hashes, authority sim. No Cloudflare imports, so Node tests drive it |
| `src/room.mjs` | `HillRoom`, the Durable Object around it: SQLite storage, hibernatable WebSockets |
| `src/index.mjs` | The Worker: `/room/<code>/ws`, `/stats`, and with `DEBUG_ROLES` on, `/log` and `/bench`; join rate limit |
| `src/protocol.mjs` | Wire format, `PROTO`; shared with the clients and tests |
| `test/hill.test.mjs` | Protocol tests in Node (node:sqlite for SQLite, a fake clock): version refusal, the clock, repeats, late commands, durable before acknowledged, restart, desync detection in both roles, seats, the clock stopping |
| `test/workerd.test.mjs` | The restart test in workerd: `wrangler dev` with a persisted directory, killed with SIGKILL mid-match and started again |
| `loadtest/client.mjs` | One scripted player: runs the sim in lockstep, sends orders and a hash a second, reconnects and resumes |
| `loadtest/run.mjs` | N clients in one room, then the room's counters and an offline replay of its command log against every client hash |
| `loadtest/cpu.mjs` | The room's CPU, duration and rows written from Cloudflare's Durable Object analytics (GraphQL) |
| `loadtest/results/` | The measured runs (summaries, no hash lists) |

Deployed as the Worker `games-cinderhill` at `https://games-cinderhill.adamwhite.workers.dev`, unlisted. Not on play.adamwhite.work: `/cinderhill/` there is the experiment page, and a Worker route needs a new entry in `reservedPaths` (`worker-settings.mjs`), a shared file. The cost: the zone's WAF probe rule (`workers/OBSERVABILITY.md`, "Scanner probes") does not cover workers.dev, so a scanner hitting this host makes low-risk Issues (the Worker answers 404 itself).

## The protocol as built

- **Clock.** `setInterval` at 50 ms while a socket is open. Each fire, and each incoming message, seals every tick that is due by wall clock (at most 2 s at once; beyond that the clock slips and counts it). The room never waits for a client. The clock stops 5 s after the last socket closes; the object can then hibernate or be evicted. Time does not pass while the room is empty: the next join continues from the last sealed tick.
- **Sealed frames.** One binary frame per tick: type, the tick, and the commands of that tick in the sim's own encoding (`[tick, seat, id, type, ...]`). An empty tick is 7 bytes. After a (re)connect one frame covers every tick from the client's `have` to the last sealed tick.
- **Commands.** `{ t: 'cmd', id, tick, cmd }`. The room stamps the seat. A command for a sealed tick goes into the next open tick; more than 10 s ahead is refused. A repeat of a pending or stored (seat, id) is dropped and acknowledged again with the original tick. Clients resend every unacknowledged command after a reconnect.
- **Durable before acknowledged.** A tick's commands commit in one `transactionSync`, then the room sends the acks and the frame. The Durable Object's output gate holds those sends until the write is confirmed.
- **The sealed mark is a lease.** The spec says commands and the sealed-tick mark commit together. Writing the mark every tick is 72,000 rows an hour (about $0.07 a room-hour at $1.00 per million rows written, more than ten times the duration cost). Instead the mark says "sealed through T + 20". The room writes it once a second when the next tick passes it, and in the same transaction as any commands of that tick. A restarted room resumes at mark + 1, so no tick at or below the mark can get a new command after a restart, and every broadcast tick is covered by a durable mark (a test checks this at every frame). A command in a tick the mark already covers commits with no mark write. The cost: after a restart the clients skip up to one second of empty ticks.
- **Rows written.** One per command (the table's key is (tick, seat, id), `WITHOUT ROWID`, no second index; repeats are looked up in memory), one per mark move (about 3,600 an hour), one per authority checkpoint (120 an hour), one per new seat.
- **Handshake.** The join URL carries `proto` and `sim` (`SIM_VERSION`). A mismatch gets a `reload` message and close code 4005. The welcome carries the protocol, sim version, role, seed, ant count, seat, seat token, last sealed tick, boot count, Worker version id and object id.
- **Seats.** Up to 4. The first join of a seat gets a random token; a join with that token gets the same seat back. A fifth seat is refused with 4001. The two-minute seat hold and pause are not built.
- **Hashes.** Each client sends its sim's total hash every 20 ticks. Relay: the first hash for a tick is kept and later ones are compared with it. Authority: each is compared with the room's own. A difference is counted, logged once with `console.error` (Issues picks it up) and sent back as `desync`. The incoming hashes also keep the room's CPU allowance fresh (08-cloudflare-and-prior-art.md).
- **Role.** Fixed when the room is made. `relay` unless `DEBUG_ROLES` is `"1"` and the first join asks for `authority`. Authority runs `experiments/cinderhill/sim` at the room's ant count, writes a checkpoint (`sim/snapshot.js`) every 30 s and when the clock stops, and after a restart restores it and replays the stored commands up to the mark.
- **Lockstep rule found here:** every host must queue a tick's commands just before that tick and drain the sim's events after every step. The sim's hash covers its pending queue and its undrained events, so a host that queues early or drains late has a different hash with the same play. The first deployed smoke test failed this way; `loadtest/client.mjs`, the room and the offline check now do the same.

## How to run

```
node --test workers/cinderhill/test/        # Node tests, then the workerd restart test (WRANGLER=<command> picks the wrangler)
cd workers/cinderhill
npx wrangler deploy                          # DEBUG_ROLES "0": every room a relay; no /log, no /bench
# Measurement: authority rooms, /log and /bench. Never on games-cinderhill itself: /log and /bench have no credential, and
# there they would read players' rooms (review 2026-12-07). A Worker of its own name has its own rooms; delete it after.
npx wrangler deploy --name games-cinderhill-measure --var DEBUG_ROLES:1
node loadtest/run.mjs --url=wss://games-cinderhill-measure.adamwhite.workers.dev --room=<code> --role=authority --ants=5000 --seconds=600 --name=<label>
npx wrangler delete --name games-cinderhill-measure
node loadtest/cpu.mjs loadtest/results/<label>.json   # some minutes later: Cloudflare's analytics lag
```

Deploys are by hand with wrangler, as Crumbwar's; nothing deploys this Worker automatically. `npx wrangler rollback` returns to the previous version; `npx wrangler delete` removes it and its rooms.

## Measured

Full tables, method and caveats: `experiments/cinderhill/sim/SPIKES.md`, "S1 deployed" and "S2 soak". In short (2026-11-26, 4 scripted players on one Mac, 10 minutes each):

| Room | Ticks/s (pass 20.0) | DO CPU | Bytes/s per player in / out | Cost per room-hour, current schema |
| --- | --- | --- | --- | --- |
| Relay | 20.00 pass | 3.7 ms/s | 265 / 93 | $0.020 |
| Authority, 2,000 ants | 20.01 pass | 91 ms/s | 266 / 94 | $0.020 |
| Authority, 5,000 ants | 19.98 fail (a 3.2 s reset) | 91 ms/s | 265 / 93 | $0.020 (measured at 2,000 ants; duration and rows do not depend on ants) |

- Cost is from https://developers.cloudflare.com/durable-objects/platform/pricing/ (read 2026-11-25): duration (wall time, 128 MB) $0.0058 a room-hour, rows written $0.014, requests $0.0002. CPU is not billed, so the roles cost the same. The first schema wrote 37,000 rows an hour ($0.043 a room-hour); the current one 14,300 (about 3,400 of those are not explained by the room's own counts).
- Hashes: 0 differences in every deployed run, in the room and in an offline Node replay of each room's log.
- A deploy reaches an occupied room up to 300 s later (Cloudflare holds the old version while sockets are open); the players were back on the new version 2.6 s after the cut, at the same tick. No order was stored twice, but the receipt does not show every order stored: 992 sent, 989 acknowledged, 991 in the log (corrected 2026-12-07; the runner stops at its deadline without draining acknowledgements, so the fate of the last order is unknown).
- Unexplained: 8 of 11 authority rooms lost their sockets once, 25 to 71 s after first starting, same version, no exception; recovery 2.0 to 3.3 s with no hash difference. No relay room did.
- **Recommendation: relay.** Same cost, 25 times less CPU, no replay on restart, no reset seen. Authority stays behind `DEBUG_ROLES` until join snapshots for an empty room or refusing a forged state need a server copy.
- **Idle:** deployed with `DEBUG_ROLES` "0" (version 68d70086, 2026-11-26, sim version 2; a 30 s two-player relay check on it held 20.0 ticks a second with 0 hash differences). An empty room stops its clock after 5 s and is evicted, so no duration is billed while idle. What remains is SQLite storage of the test rooms (command logs and checkpoints, well under 1 MB in all), inside the 5 GB included; $0.20 per GB-month beyond it.
- 60-minute determinism soak (offline replay of a fixed log), on sim versions 1 and 2: Node, Chromium 156, WebKit 27.2 and local workerd agree at all 3,600 records (Chromium 159 too, on sim 1). Firefox not run (not installed). The deployed S1 runs used sim version 1.

## War rooms (experimental)

A join with `game=war` makes the room a relay for the war build (`experiments/cinderhill/war`). The room holds no war sim: it files each command as int32s (`cleanWar`, at most 1400 a command), seals ticks as before, and compares the hashes pages send. The first page's `sim` number is the room's; it carries the code version and the link's rules (`roomSim` in `war/wire.js`), and a page with another number, or of the other game, gets `reload` and close 4005. Tests: `node --test test/war.test.mjs`. Wire bots: `node loadtest/warbot.mjs --url wss://games-cinderhill.adamwhite.workers.dev --rooms 4 --ticks 2400` (see the file's header for joining a room people opened).

## Open

- The unexplained reset (SPIKES.md, S1 deployed).
- Join snapshots for relay rooms (from a client checkpoint the others confirmed), the two-minute seat hold, pause.
- A game page that uses the room. `PROTO` and the client code move to the kit (`experiments/kit/`) when the page imports them (kit rule 1).

## Security posture (review 2026-11-30)

The page is public and can be edited, so the room trusts nothing it sends beyond its own seat number. Enforced:

- **Who joins.** A WebSocket upgrade carrying an `Origin` other than `https://play.adamwhite.work` or localhost is refused with 403 (Node clients send none and pass). Joins and `/stats` reads are counted by `JOIN_LIMIT`, each with its own 60 a minute per address (stats keys carry a `stats:` prefix; an IPv6 address counts as its /64). A limiter error refuses (it failed open before), and since 2026-12-07 so does a missing binding.
- **What a seat can make the room store.** At most `CMD_PER_SECOND` (40) new orders per seat in a rolling second, and at most `ROOM_BYTES` (16 MiB) of stored orders per room. An order past either is dropped unacknowledged and counted in `stats.limited`. Repeats of a stored or pending order do not count, so a reconnect that resends its unacknowledged orders passes. Before this, one edited page could write unbounded rows (each a billed row write, kept forever) and grow the room's in-memory repeat map. Tests: `test/limits.test.mjs` (failed before the fix: 1000 orders in a second were all stored).
- **What is checked.** Orders are bounded integer arrays; the room does not know the war rules, so it cannot refuse an illegal move. Hash comparison detects a desync and reports it; it does not decide who cheated.

Round 2 (2026-12-01), tests in `test/round2.test.mjs`, each failing before its fix:

- **Hashes.** A hash is taken only for a tick the room has sealed (up to `sealed + 1`) and within the 30 s kept. Before, one seat could post a wrong hash for a future tick, so every honest page was told it had drifted, and a far-future tick first stopped the trim, so the relay's hash map grew without bound (20,001 entries in the test; now under 64).
- **Catch-up frames.** A catch-up is split into frames of at most 60,000 orders and about 1 MiB (`catchUp` in `src/hill.mjs`). The frame's order count is 16 bits: past 65,535 stored orders a late page got 4,464 of 70,000 and drifted. Four seats at the rate limit pass 65,535 in under seven minutes. No wire change: a page already files several frames in order.
- **War orders name their colony; the pages now check it.** `NetHost.sealed` (`experiments/cinderhill/war/wire.js`) pins a seat to the colony its first HELLO names, refuses a HELLO for a colony out of range or played by every phone's machine, and drops an order whose `team` is not its seat's. Before, any seat could steer the other colony's ants. Every page applies the same rule to the same sealed log, so honest pages stay in step; `WIRE` is unchanged, because raising it would turn away every existing room code.

Accepted after round 2: lockstep sends every order and the seed to every page, so each page holds the whole state (no fog of war can be private); the sim checks each order against its own state (`Sim.apply`), and a page can only lie about its own view. Room codes are 4 letters (331,776) from `Math.random` in `experiments/kit/room.js`, and anyone with a code may take a free seat, also after the match began; a stranger who joins can play beside the colony they name. Longer or random codes, and closing seats at START, are an owner decision (kit and player-visible). `/stats` and a refused join still create an empty room's tables.

Accepted residual risk: rooms are never deleted (a code's four seats stay taken); `/stats` is public and shows the seed and counters (no seat tokens); a seat can send unlimited hashes and malformed frames (CPU only, nothing stored); limits count per Cloudflare location. No address or other PII is stored. No secrets in `wrangler.jsonc`. Deploy: `cd workers/cinderhill && npx wrangler deploy` (see "How to run" above).

## Review 2026-12-07 (reconnects, seats, sealing)

Tests in `test/review5.test.mjs` and two in `test/war.test.mjs`, each failing on the code before its fix. No wire revision: an honest page's sealed log plays the same on revision 3 pages before and after, and every change works with an older page or an older Worker on the other end.

- **Catch-up frames end at a tick boundary** (`catchUp`). A page that dropped between two frames of one tick filed the first part twice and drifted. A single tick is never cut, as in a live frame.
- **A page brings its own seat token to its first join** (`roomLink`), and the room gives a new seat that token. A page whose welcome was lost took a new seat on each retry; four filled the room.
- **Seat generation.** The welcome names the seat's `gen`; a page's automatic reconnect sends it back, and the room closes it with 4006 when another tab took the seat since (a join without `gen` takes the seat and starts a new generation, kept in `meta` as `gen:<seat>`). Before, an old tab's retry took the seat back and renumbered an order the room had already stored, so it was applied twice. Older pages send no `gen` and behave as before.
- **Sealing.** Due orders leave `pending` only after their transaction commits; a failed commit had lost them while the room kept answering their resends as pending. A pending order resent on a new socket is acknowledged there.
- **Resend.** A page sends its backlog 20 at a time and again each room second until acknowledged (`NetHost.resend`); the room drops new orders past 40 a second unacknowledged, and nothing sent them again while the socket stayed open.
- **Pages.** A seat with no colony, or an order with no team, is dropped (the sim reads a missing team as colony 0). A nest stroke is cut to the 256 cells the sim reads; a longer one was refused whole by the room.
- **Clock.** The room's clock never runs backward; a wall clock stepped back held every tick until it caught up.
