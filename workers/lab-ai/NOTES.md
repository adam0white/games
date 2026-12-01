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
| 5. Names posing as bots | `Drift.bot`, `Drift_bot`, `Drlft bot` passed | A name whose flattened form (lower case, no spaces, dots, dashes or underscores, digit swaps undone; `flatName` in `board.mjs`) ends in "bot" or equals a bot's is shown as Player |

### Bounds and why

- Lantern score (`sim.js`): 10 points per second of play plus 8 per second while a boost lasts (2.5 s). Play time never runs ahead of the clock (the page caps a frame at 0.1 s). Worst case, no hazards and a boost at every place a power can lie (one per 26 river units, the closest `sim.js` lays them): 10.8/s at 1 min, 12.0 at 10 min, 13.0 at 1 h, 13.2 at 2 h. Continuous boost (impossible) is the old 18. 14 covers the worst case with the ticket reaching the server 4 s late (`BOARD_WAIT`); a test runs the sim for 3 h against it, and fails at 13.
- Lantern max 100,000: the page's own `ENDLESS_TOP` (`experiments/lantern/dare-river.js`), about 2.8 h at 10/s. Ticket life 3 h, so a run that long still counts; it adds little security once rate and cap exist (any ticket older than 100,000 / 14 s, about 2 h, can claim the cap). Whether any live row is above 100,000 is not checked (no live access); such a row stays, but its owner cannot post above 100,000 again.
- River speed (`sim.js`, one unit is 10 m), same worst case: night 50 after five rebirths 780 m in 22.7 s (34.4 m/s), top tower level 33.8 m/s, endless river to 30,000 m about 30 m/s. A tower try that starts part-way up the top level (`startAt`, the page takes the ticket after it) is faster over its few seconds: 387 m in 8.4 s from floor 5 with a boost at once. With the ticket 4 s late (`BOARD_WAIT`) those short tries need up to 212 m of slack at 40 m/s, whatever the rate (floor 9 is 75 m in 2 s), so slack went from 50 to 250 m (a forger gains 200 m a ticket) and the rate to 40. A test runs the sim against all of them; with 250 m of slack it still passes at 34 m/s, so 40 has some margin, and it fails with slack at 200 m. Night and tower runs end at 780 m, so only endless runs approach `perRun`.
- River ticket life 2 h: the slowest honest 30 km is an endless run of about half an hour; 2 h leaves room for pauses.
- Room `hi` deadline 15 s: the page sends `hi` as its socket opens (`experiments/lantern/modes/race.js`). The sweep runs at each arrival and in `alarm()`; there is no timer of its own, because the object's one alarm is the Ready deadline's. A silent socket keeps its place until someone else arrives. Close code 1008.
- ~~Nothing derived from the address is stored or held: `river_runs` keeps its two columns (`r`, `t`).~~ Corrected at the merge with main (below): main's community-server review (5107ffae) added a hash of (day, address) to each open river ticket and a per-address cap. This round added no address data of its own; the room still gets no address header.

### Tests changed to the new numbers

`river.test.mjs`: the flood test posts 2,000 m a minute and still expects one 200 and nine 422s; the goal test posts 2,000 m a minute; the page test waits 310 s for 12,345 m. `board.test.mjs`: the endpoint posts 890 in 60 s; Sling's line includes `hours`; the fake Board passes `hours`. `pulse.test.mjs`: Lantern's line is the new one, and `Robot` is now Player. `room.test.mjs` checks that a race socket's attachment holds only `done, hiBy, id, inRound, n, readyBy, round, times`; `river.test.mjs` checks that `river_runs` has `ip`, `r` and `t` and holds no raw address (until the merge: only `r` and `t`).

### Verification

- Node 26.12.0, `node --test workers/lab-ai/test/*.test.mjs` after the address data came out: 106 of 107 in each of two full runs. The one failure is `pulse.test.mjs` "bot scores are real runs ... bounded in time" (1,511 ms against 400 ms) at load average 70 to 80. A copy of HEAD (`git archive`, untouched code) failed the same test at 2,125 ms under the same load, so the failure is load, not this change. `scripts/names.test.mjs` (imports `rudeName`) passed in phase 1.
- Fail before: the new tests failed on the old code (phase 1: river 4, board 2, room 3; the two sim-bound tests passed on the old, looser bounds, as they should). Mutation: Lantern at 13/s fails its sim test; the river test fails with slack 200 m (it passes at 34 to 40 m/s with 250 m).
- `npx --no-install wrangler deploy --dry-run -c workers/lab-ai/wrangler.jsonc` bundled (93.87 KiB) and listed the bindings, offline.
- Not verified: the live Workers runtime (hibernation with the new `hiBy` attachment field), and live board rows above 100,000.

### Still open

- Replay verification is the proper fix for boards and the river: the page sends the seed and input log, the server runs `sim.js` (as `bots.mjs` already does for the bot rows). Until then a ticket only bounds a forged score or distance.
- One address can still light the river: 4 tickets under 4 fresh board ids, each claiming 30,000 m after 744 s, reach 100 km in about 12.4 minutes (within `PER_IP` 6/min). Many addresses (or IPv6 /64s) do it faster. A goal check needs replay. Main's per-address cap (4 open tickets, below) keeps this figure: the attack uses exactly 4.
- One sender can still fill Quick Race with 8 sockets that say `hi`.
- Bot-name filter: a letter from another script (Cyrillic о in "bоt") or "Drift bot 2" still passes; Abbot, Talbot and Robot become Player.
- Option for the owner, river part built by main (5107ffae) at 4 tickets, room part not built: a per-address limit. River: store a 24-bit SHA-256 of `riverip:<week>:<limiter key>` with each open ticket (at most 2 h, a new `river_runs` column) and allow 2 open tickets per hash, dropping the oldest; the 12.4-minute residual becomes about 21 minutes per address. Room: the Worker passes the Durable Object a 16-bit FNV-1a tag of the limiter key, held in the socket attachment, and `open` takes 2 sockets per tag; one sender then needs 4 tags to fill Quick Race. Privacy cost: both are new data derived from the address, against the board's "no address is stored" promise and `AGENTS.md` ("a new kind of personal data still needs an owner decision"). Neither hash names one address, but households behind one address would share the limit (three players at once lose a river run; a third socket gets "full").

### Merged with main (2026-11-30)

Main's lab-ai community-server review (5107ffae: day stamp, per-address caps, river tickets, club join, Sling proof, alarms) reached the same two river and board files. One design now, main's structure with this round's tighter bounds on top:

- River tickets: main's `riverStart(sql, r, now, ip)` with the `ip` column (SHA-256 of `river:<day>:<address key>`, core.mjs `addressTag`), `RIVER.perAddress` 4 (a fifth drops that address's oldest), a full table drops its oldest (both sides had made this change; main's code kept), a held ticket started again changes nothing. This round's numbers on top: `perSecond` 40, `slack` 250, `hours` 2. Per address that is at most 4 x 40 m/s.
- Boards: main's per-address new-id cap (`BOARD.perAddressNew` 20, `newby` table), Sling proof (`prove`, `proofBody`), `sling` closed and `sling-daily` added, day re-stamp after the body. This round's on top: `LIMITS[game].hours` (Lantern 3 h; `sling` and `sling-daily` carry `hours: RUN.hours`), Lantern 14/s and 100,000. `Board.put` takes `(q, now, need, day, perSecond, game, who, hours)`: main's `who`, then this round's `hours`.
- Names: main's word-based `rudeName` (lab-b7o); this round's `botName` keeps its own `flatName` (the old flattening), since `rudeName` no longer flattens. Main's two new bots (Quick, Shaky) end in "bot", so they are covered.
- Tests: main's river tests posted 3,000 m a minute, past 40 m/s plus 250 m; they now post 2,000 m (the flood test expects main's answers: the first six tickets dropped by the per-address cap, one 200, three overlaps). `table.test.mjs` "codes and links" failed on main itself since 128c1db2 (links carry `src=friend`); its expected link now has `&src=friend`.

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

## 2026-11-30 · Rude-name filter matches words (lab-b7o)

- The old rule matched every listed word anywhere in the name with separators removed. A live check showed Nazim, Nazif, Nazik, Scunthorpe and Penistone refused: Haul refused them as aliases, dare links dropped them and boards stored "Player". Turkish players are an audience.
- The rule now cuts a name into words (non-letters, case changes, runs of single letters joined) and gives each listed word a kind: ANY (anywhere, the old rule; fuck, bitch, whore, nigg, asshole, hitler), START (word start) or WORD (whole word, optional final s; nazi, penis, vagina, porn). ALLOW holds real names a START or ANY word would catch (Shital, Shitara, Slutsky, Niggli). The code is in `board.mjs` and `experiments/kit/names.js`; `scripts/names.test.mjs` checks the lines are identical and the answers agree.
- Evidence: `/usr/share/dict/words` and `propernames` (about 236,000 entries) run through both rules locally. The new rule blocks one word the old passed (`fag`, added on purpose) and frees 100 (Ashkenazim, Nazirite, Penistone, vaginal, pornography and others). Every earlier offensive test case still fails.
- Known gaps: an all-lowercase name with nazi glued to another word (`nazisam`) now passes, because Nazik and Nazim must. Rows already stored as "Player" stay as they are. Nazi is itself a Persian and Turkish given name and stays blocked.

## 2026-12-01 — Paper Pitch tables have a referee (lab-ny6)

Before this, a table took any small integers as a move. A seat could fill the 800-move list with junk that the pages
throw away (about 400 s at the write budget). The friend's real move was then refused (`long`) and resent in a loop
until the socket closed for rate. Now `table.mjs` `REFEREES` runs `experiments/small/pitch/referee.js` on every new
move at a pitch table. A move from the seat whose turn it is not, a move that is not one legal direction, or any move
after the match is over returns `illegal`. Only the sender hears it, as `{ t: 'refused', i }`, and nothing is stored
or broadcast. `kit/room.js` then forgets that pending move (`onRefused`), so the page can move again. Sending the list
back (`you`) instead would loop: the page resends a pending move whose place is still free (review finding). The referee mirrors the page (first to 2 points, first mover `(seed + points) % 2`, junk already
in a list skipped). A test plays 40 random matches through it with junk mixed in.

Version skew: the referee runs only when the table's rules version (the page's `hi.v`) equals `REFEREE_VERSION`. A
page with new rules and an older server, or the other way round, is simply not refereed, so neither side refuses
the other's legal moves. A test checks that `main.js` opens its table with that version. Pisti has no sim, so it keeps
the frame checks only. The protocol tests in `table.test.mjs` now play at pisti tables for that reason.

The referee replays the whole list on each move: at most 800 applies of a few array writes, well under a millisecond.
A test pins a hash of the rules the referee runs (pitch/sim.js geometry, `legal`, `apply`, `bounces`, `RULES`), so a
rules change fails it until the version is raised. A pitch rules change needs a lab-ai deploy (by hand, README "Deploy"), and a version bump in both `main.js` and
`referee.js`.
