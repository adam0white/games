# Lab AI worker notes

## 2026-12-01 · Security review: river, Lantern boards, race room, bot names

A review reproduced five findings against in-memory SQLite. Each now has a test in `test/` that failed on the code before
this change and passes after (names start with "review 2026-12-01"). Not deployed; not committed.

| Finding | Before | Change |
|---|---|---|
| 1. River goal faked from one address | 4 tickets, 4 fresh board ids, 500 s wait, 30,000 m each: 120,000 m, goal lit in about 8 min (test showed total 120000) | 40 m/s plus 250 m (was 60 plus 50); ticket life 2 h (was 6) |
| 2. River ticket table filled | 20,000 open tickets made every start 503 | A full table drops its oldest ticket, as `boardStart` since PR 559 |
| 3. Lantern board waited out | 18 points/s for 6 h: 388,000 accepted | `lantern` and `lantern-daily`: 14/s, ticket at most 3 h old, at most 100,000 (`LIMITS[game].hours` is new; Sling and the default stay at 6 h) |
| 4. Quick Race squatted | 8 sockets that never sent `hi` filled `open` | A race socket with no `hi` for 15 s is closed at the next arrival or alarm |
| 5. Names posing as bots | `Drift.bot`, `Drift_bot`, `Drlft bot` passed | A name whose flattened form (the rude-word flattening) ends in "bot" or equals a bot's is shown as Player |

### Bounds and why

- Lantern score (`sim.js`): 10 points per second of play plus 8 per second while a boost lasts (2.5 s). Play time never runs ahead of the clock (the page caps a frame at 0.1 s). Worst case, no hazards and a boost at every place a power can lie (one per 26 river units, the closest `sim.js` lays them): 10.8/s at 1 min, 12.0 at 10 min, 13.0 at 1 h, 13.2 at 2 h. Continuous boost (impossible) is the old 18. 14 covers the worst case with the ticket reaching the server 4 s late (`BOARD_WAIT`); a test runs the sim for 3 h against it, and fails at 13.
- Lantern max 100,000: the page's own `ENDLESS_TOP` (`experiments/lantern/dare-river.js`), about 2.8 h at 10/s. Ticket life 3 h, so a run that long still counts; it adds little security once rate and cap exist (any ticket older than 100,000 / 14 s, about 2 h, can claim the cap). Whether any live row is above 100,000 is not checked (no live access); such a row stays, but its owner cannot post above 100,000 again.
- River speed (`sim.js`, one unit is 10 m), same worst case: night 50 after five rebirths 780 m in 22.7 s (34.4 m/s), top tower level 33.8 m/s, endless river to 30,000 m about 30 m/s. A tower try that starts part-way up the top level (`startAt`, the page takes the ticket after it) is faster over its few seconds: 387 m in 8.4 s from floor 5 with a boost at once. With the ticket 4 s late (`BOARD_WAIT`) those short tries need up to 212 m of slack at 40 m/s, whatever the rate (floor 9 is 75 m in 2 s), so slack went from 50 to 250 m (a forger gains 200 m a ticket) and the rate to 40. A test runs the sim against all of them; with 250 m of slack it still passes at 34 m/s, so 40 has some margin, and it fails with slack at 200 m. Night and tower runs end at 780 m, so only endless runs approach `perRun`.
- River ticket life 2 h: the slowest honest 30 km is an endless run of about half an hour; 2 h leaves room for pauses.
- Room `hi` deadline 15 s: the page sends `hi` as its socket opens (`experiments/lantern/modes/race.js`). The sweep runs at each arrival and in `alarm()`; there is no timer of its own, because the object's one alarm is the Ready deadline's. A silent socket keeps its place until someone else arrives. Close code 1008.
- Nothing derived from the address is stored or held: `river_runs` keeps its two columns (`r`, `t`), and the room gets no address header.

### Tests changed to the new numbers

`river.test.mjs`: the flood test posts 2,000 m a minute and still expects one 200 and nine 422s; the goal test posts 2,000 m a minute; the page test waits 310 s for 12,345 m. `board.test.mjs`: the endpoint posts 890 in 60 s; Sling's line includes `hours`; the fake Board passes `hours`. `pulse.test.mjs`: Lantern's line is the new one, and `Robot` is now Player. `room.test.mjs` checks that a race socket's attachment holds only `done, hiBy, id, inRound, n, readyBy, round, times`; `river.test.mjs` checks that `river_runs` has only `r` and `t`.

### Verification

- Node 26.12.0, `node --test workers/lab-ai/test/*.test.mjs` after the address data came out: 106 of 107 in each of two full runs. The one failure is `pulse.test.mjs` "bot scores are real runs ... bounded in time" (1,511 ms against 400 ms) at load average 70 to 80. A copy of HEAD (`git archive`, untouched code) failed the same test at 2,125 ms under the same load, so the failure is load, not this change. `scripts/names.test.mjs` (imports `rudeName`) passed in phase 1.
- Fail before: the new tests failed on the old code (phase 1: river 4, board 2, room 3; the two sim-bound tests passed on the old, looser bounds, as they should). Mutation: Lantern at 13/s fails its sim test; the river test fails with slack 200 m (it passes at 34 to 40 m/s with 250 m).
- `npx --no-install wrangler deploy --dry-run -c workers/lab-ai/wrangler.jsonc` bundled (93.87 KiB) and listed the bindings, offline.
- Not verified: the live Workers runtime (hibernation with the new `hiBy` attachment field), and live board rows above 100,000.

### Still open

- Replay verification is the proper fix for boards and the river: the page sends the seed and input log, the server runs `sim.js` (as `bots.mjs` already does for the bot rows). Until then a ticket only bounds a forged score or distance.
- One address can still light the river: 4 tickets under 4 fresh board ids, each claiming 30,000 m after 744 s, reach 100 km in about 12.4 minutes (within `PER_IP` 6/min). Many addresses (or IPv6 /64s) do it faster. A goal check needs replay or a per-address limit (below).
- One sender can still fill Quick Race with 8 sockets that say `hi`.
- Bot-name filter: a letter from another script (Cyrillic о in "bоt") or "Drift bot 2" still passes; Abbot, Talbot and Robot become Player.
- Option for the owner, not built: a per-address limit. River: store a 24-bit SHA-256 of `riverip:<week>:<limiter key>` with each open ticket (at most 2 h, a new `river_runs` column) and allow 2 open tickets per hash, dropping the oldest; the 12.4-minute residual becomes about 21 minutes per address. Room: the Worker passes the Durable Object a 16-bit FNV-1a tag of the limiter key, held in the socket attachment, and `open` takes 2 sockets per tag; one sender then needs 4 tags to fill Quick Race. Privacy cost: both are new data derived from the address, against the board's "no address is stored" promise and `AGENTS.md` ("a new kind of personal data still needs an owner decision"). Neither hash names one address, but households behind one address would share the limit (three players at once lose a river run; a third socket gets "full").

## 2026-11-24 · Race readiness and quest retry

- A room starts its 4,000 ms countdown when every connected lobby socket is ready, or when the 8,000 ms alarm fires. If the alarm fires first, only ready sockets race. Sockets that join an active race or miss the deadline spectate until the next lobby. The deadline survives hibernation in socket attachments. The last racer to finish or disconnect clears the round from every remaining attachment. The 150,000 ms race expiry still applies.
- Ready racers receive `{t:"roster",ids:[...]}` before the original `{t:"round",seed,start}` frame. The welcome frame retains its existing shape. The current Lantern Race decoder ignores the roster frame and the racer UI lists the whole room. The client needs to use the roster for results, opponent counts and bot replacement. The current client retries Ready every 2,000 ms while waiting in the lobby.
- The reported quest baseline was 2 model errors in 10 live calls. Quest now retries once after a failed call or unusable output. The first inference wait is capped at 6,000 ms and the retry at 3,000 ms, totaling 9,000 ms of inference wait. Counter requests are outside the inference timers. Each model invocation needs its own daily admission. If a failed first call uses the final allowance, the request returns its model error and makes no second call.
- Quest names must contain the giver species as a whole word, ignoring case. `ant` is the species word for `ant-queen`. An otherwise valid quest with an unrelated nickname keeps its dialogue and receives the built-in species name. The quest cache moved to version 2 so previously cached nicknames expire without serving as current answers.

### Verification

- Node 26.12.0 passed 53 of 53 worker tests, up from 44. Tests cover readiness and disconnects, alarm replay and reconstruction, the 7,999/8,000 ms boundary, legacy frames, the 9,000 ms inference budget, quota on each attempt and all 8 giver names.
- The local Workers runtime announced a round 8,010 ms after Ready with 1 racer and 1 spectator. The next arrival got a null round after the racer finished. All 3 connected sockets then readied and raced. A quest with a stubbed inference binding returned 200 and the name `Beetle` after unparseable output on attempt 1. The local SQLite counter recorded 2 quest calls.
- Lantern Race passed 9 of 9 bot checks. Its mutation failed 1 of 9 and exited 1. Both WebKit iPhone 13 and Chromium Pixel 7 passed the full browser check with 2 dawn finishes per engine. The room mock recorded 6 rounds, 2,025 position frames, 8 finishes, a maximum incoming frame of 36 bytes and a maximum of 7 messages per second.
- Ant Quests bots won 40 of 40 careful runs and 0 of 40 clumsy runs. Its mutation failed on seed 1 and exited 1.
- Ant Quests passed both full scenarios and 7 fallback cases per phone profile. Each full scenario completed 12 of 12 quests with 8 requests and zero page or console errors. WebKit finished in 122.53 s and 122.62 s. Chromium finished in 122.62 s and 122.68 s. The timeout scenario recorded 8 fetch aborts on each engine. Menu, play and results screenshots were inspected on both profiles for both experiments.
- The repository observability check passed 3 of 3 tests. The worker configuration matches its starting version.
- The phone checks use test doubles for the remote endpoints. Production alarms, hibernation on the edge and the live quest error rate after retry remain unverified. The quest client still aborts its fetch at 4,000 ms, so later retry responses may arrive after it has stopped waiting.
