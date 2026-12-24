# games-lab-ai

A small Cloudflare Worker that writes a rival's name, title and five short lines for the experiment
`experiments/lab/ant-nemesis/` ("Ant Promotion: Nemesis").

**Status: deployed** (Worker `games-lab-ai`, route `play.adamwhite.work/lab-api/*`; first deployment 2026-11-23 per `wrangler deployments list`). The game works fully without it: it uses its own offline table of names
and lines, and only swaps in the model's text when this Worker answers within 4 seconds.

## What it does

Model endpoint: `POST /lab-api/persona` on `play.adamwhite.work`. (`POST /lab-api/quest`, for the meadow quests page, was
removed on 2026-12-02 because that page is archived; it now gets the 404 any unknown path gets.)
The persona request and response are described first; spend, boards, rooms and friends' tables follow below.

Request body (JSON, at most 2 KB, every field checked; any other field gives 400):

| Field | Allowed values |
|---|---|
| `event` | `rise` or `kill` |
| `form` | one of the game's 55 animal names, exact spelling |
| `playerForm` | one of the game's 55 animal names, exact spelling |
| `kills` | whole number 1 to 9 |
| `escapes` | whole number 0 to 20 |
| `kin` | whole number 0 to 20 |
| `variant` | whole number 0 to 3 |
| `previousName` | optional, letters and spaces, 1 to 24 characters; checked, then dropped (it never reaches the prompt or the cache key) |

No text written by the client reaches the prompt. The prompt is built only from the allow-listed
names and the numbers, so the endpoint cannot be used as a general model proxy.

Answer (200): `{ name, title, temperament, persistence, territory, lines: { rise, notice, escape, kill, beaten } }`

- `temperament` is one of `ambusher`, `stalker`, `brute`, `coward`; `persistence` and `territory` are 1 to 3.
- `name` at most 24 characters, `title` at most 32, each line at most 60. Plain letters, digits and simple punctuation only.
- A word list rejects swearing, gore, weapons, religion, politics and real-person titles. If any field fails, the answer is 502.

Other answers: 400 bad body, 403 wrong origin, 404 other path, 405 other method, 413 body too big,
429 rate limit, 503 daily cap reached (or the counter could not be reached), 502 model failed or gave unusable output. The page treats every non-200 the same way:
it keeps the offline text.

Model: `@cf/meta/llama-3.1-8b-instruct-fast` (set in `wrangler.jsonc` as `MODEL`), JSON mode with a
JSON schema, `max_tokens` 220, a 6 second limit inside the Worker. In tests through `wrangler dev`
with the real binding it answered in 0.7 to 1.3 seconds and used 6 to 8 neurons per call.
Note: this model is not listed by `wrangler ai models list` and its docs page returns 404; the
Workers AI changelog of 2026-05-08 says the `-fast` variants stay active, and the 2026-11-20
deprecation list does not name it. If it goes away, change `MODEL`; the code reads both the
`choices[0].message.content` and `response` answer shapes.

## The shared leaderboard (2026-11-23)

The endpoint `/lab-api/board/<game>` serves a leaderboard shared between players. The allow-list is
`lantern`, `sling`, `breath`, `matchmaker`, `lantern-fp` and `ant-swarm`. Each game has its own object and cache entry;
only the allow-list changed. Storage, score limits, guards and cost are the same for all six games. The code is in `src/board.mjs`; the tests are `test/board.test.mjs`.
The owner approved shared features in any game on 2026-11-23.

- `GET /lab-api/board/lantern` answers `{ rows: [{ n, s }] }`: the 20 best, best first.
- `POST /lab-api/board/lantern` with `{ id, n, s }` keeps that player's best score and newest name
  and answers `{ place, rows }`. With `{ id, remove: true }` it deletes the player's row.

What is stored, per player: a random id made on the player's phone (never sent back to anyone), the
name the player typed, the best score and the time of that score. Nothing else: no account, no
password, no email, no address. One SQLite-backed Durable Object per game (`Board`, binding `BOARD`,
named by the game) holds the rows. The 500 best rows are kept and the rest are deleted.

Guards:

- Names are cut down on the server to letters, digits, space and `_ . -`, at most 16 characters.
  A basic word filter (a short English list, with digit-for-letter swaps undone, matched as whole
  words or word starts, so Nazim and Scunthorpe pass; `experiments/kit/names.js` says how) stores a rude name
  as "Player". It will miss things; it is not a moderation system.
- Scores are whole numbers from 1 to 1,000,000. They are reported by the page, so a player who
  edits the page can post a false score up to that cap. There is no check that a run was played.
- A post must carry the site's `Origin` (or localhost). A read from another site is refused.
- Posts are limited per address with the `PER_IP` limiter (6 per 60 s, keyed apart from the persona
  endpoint). The address is the limiter's key only and is not stored. A limiter error refuses.
- At most 2000 new players a UTC day are added; known players can still post. Over it: 503.
- At most 20 of those new players a UTC day from one address on one board (`BOARD.perAddressNew`, 2026-12-01), so one
  address cannot spend the day's 2000. Over it: 429 `{ error: 'busy' }`. For this count the board keeps, with a number,
  for that UTC day only, an HMAC-SHA-256 (128 bits, `core.mjs keyedTag`) of the SHA-256 of `board:<game>:<day>:<address
  key>` under a random key the board makes for that day (`day_key`) and deletes at midnight UTC with the day's rows.
  Once the key is deleted the stored value cannot be matched to an address by trying addresses (owner decision 2026-12-02,
  lab-0wh0; until then it was the plain SHA-256, which could). On the same day the key is in the same storage, so a copy
  of that storage can still test an address: a short-lived pseudonym, not protection against a database leak (review 2026-12-07). Every stored address value below is keyed the same way.
- Retention (2026-12-02). Rows kept "for that UTC day only" (`seen`, `newby`, a daily board's people and feed, a club's
  scores, `club:count`'s and `lang-requests`' address hashes, and since 2026-12-02 each object's `day_key`) are deleted by the object's alarm at midnight UTC, and used
  tickets and removed ids (`done`, `gone`) after `RUN.hours`, with no further traffic (`board.mjs daySweep`, `armDays`).
  Until then they went only at the next post. Board reads, posts, removals and pulse, club reads and writes, the club
  counter and language requests run the same sweep (a failure there is logged; the answer stands); a ticket start does not.
  A failed sweep fails the alarm, and the platform runs it again. Checked under `wrangler dev --local`: the calls answer and
  the alarms are set; the alarm itself has run only in the unit tests.
- A POST is stamped with its time and UTC day after its body is read, and a daily board that is already on a later day
  refuses a post for the day before (422 `run`), so a slow body sent before midnight cannot land on the new day's board.
- Reads are answered from the Cache API for 20 seconds; a post clears that entry at the location
  that handled it, so another location can show a list up to 20 seconds old.
- Cost: no model call. A post is one Durable Object request with a few SQLite rows written.

The game sends nothing until the player taps "Share my best run" on its leaderboard screen, which
says what is sent. "Stop sharing" deletes the row. If the endpoint does not answer well within 4
seconds, the game shows only the phone's own board.

Checked on 2026-11-23: the unit tests (storage on real SQLite through `node:sqlite`), and a run under
`wrangler dev --local` (with `--compatibility-date 2026-10-26`, because the local runtime was older
than the date in the config): post, read, a lower score keeping the best, rename, remove, a post
without `Origin` refused, and the seventh post in a minute refused with 429. Not checked: the
deployed Worker, the migration `v2` on Cloudflare, and the cache across locations.

## Spend totals

The `DailyCounter` (the `global` object and `DAILY_CAP`) holds only the UTC day, the combined call count and counts for
`persona` and `quest`. `quest` stays in the totals and the table, at 0 since the route was removed on 2026-12-02 (its
page, `archive/lab/ant-quests/`, now gets a 404 and keeps its offline text). No request bodies, addresses or personal
data are stored in it. Calls count when admitted immediately before inference, including failed or timed-out inference;
cache hits and requests refused by a guard do not count. Old days are pruned on the next admitted call.

`GET /lab-api/spend` returns `{ day, calls: { persona, quest }, cap }` for the current UTC day. It uses
the same allowed Origins; a GET without Origin is allowed for same-site reads, as on boards. It returns
`Cache-Control: no-store`, calls no model, consumes no model rate limits or allowance, and gives 503
if the counter is unavailable. A new day reads as zero even before its first model call.

Cost: each spend read adds
one Durable Object request; it is not covered by the model-call cap. No model spend is introduced by
boards or rooms.

## Race rooms

`GET /lab-api/room/lantern-race/<code>` upgrades to a WebSocket. A code is exactly `open` or four
uppercase ASCII letters. No other game or path is accepted. One SQLite-backed `Room` Durable Object,
named `lantern-race/<code>` through binding `ROOM`, serves each room. Migration `v3` adds this class;
its SQLite storage is deliberately unused.

What is stored: only the current round (seed, start), connected peers (slot id and cleaned name),
participant/done flags and each socket's last-second message timestamps. This state lives in memory
and socket attachments, never in SQLite. Attachments preserve it through hibernation, then disappear
with the sockets. Names are not saved beyond the connection. There is no address in an attachment, no history and no account, and the code logs nothing from a room. An empty room loses its round. A restart can disconnect clients;
the page must reconnect and accept the current round or ask for a new one.

| Client text frame | Server action |
|---|---|
| `{t:'hi', n}` | Clean the name with board `shownName`; empty becomes `Boat`. Announce `{t:'join', id, n}` to others. |
| `{t:'ready'}` | If no round, the round started more than 150 seconds ago, or its remaining participants are all done, announce `{t:'round', seed, start}` to everyone. `seed` is uint32; `start` is now + 4000 ms. |
| `{t:'p', x, d, a}` | Relay `{t:'p', id, x, d, a}` to others. `x` is -1..1, `d` is 0..100000, `a` is 0 or 1. |
| `{t:'done', s}` | Announce `{t:'done', id, s}` to everyone and mark that participant done. Score is an integer 0..1000000. |

Frames are JSON (the table uses single quotes only for readability). On connection the socket gets
`{t:'you', id, peers:[{id,n}], round:{seed,start}|null}`; `peers` excludes itself. Others get a `join`
with its initial name `Boat`. Another `join` announces its cleaned name after `hi`. Disconnecting
announces `{t:'leave', id}` once and frees its slot, including a close that wakes a hibernated object.
Sockets present when a round is created are its participants; arrivals during a round see it, relay
positions, and join the next round. Departures leave the participant set.

Guards: Origin must be the game site or allowed localhost Origin, including on upgrades. Non-GET
gets 405; a GET without WebSocket Upgrade gets 426. `TABLE_JOIN` limits upgrades to 60 per minute per
address per Cloudflare location, using `room:<address>` apart from table keys (until 2026-12-07 it was `PER_IP`'s 6, so the
seventh phone on one Wi-Fi was refused from an eight-seat race; each room still caps its own sockets). A limiter
failure refuses with 429; an unavailable room gives 503. A ninth socket upgrades then closes with
code 4001. Since 2026-12-01 (security review: eight silent sockets filled Quick Race), a race
socket that has not sent `hi` within 15 s is closed with 1008 at the next arrival or Ready alarm (not by a timer of its
own: the room has one alarm, the Ready deadline's). Relay rooms send no `hi` and have neither rule. Each client frame must be JSON text at most 200 UTF-8 bytes, with exactly the expected
fields and finite numeric ranges; invalid frames are ignored. A rolling second counts every frame,
including invalid frames. More than 12 closes that socket with 1008. Position and score reports are
client claims, with no authoritative race simulation or score verification.

Cost: no model calls and no SQLite writes. Upgrades and messages consume Durable Object resources;
fan-out is bounded to eight connected sockets and at most 12 accepted incoming frames per second
per socket. The class uses `ctx.acceptWebSocket`, `webSocketMessage`, `webSocketClose` and
`serializeAttachment`, with no timer keeping an idle room awake. See the
[Cloudflare hibernation API](https://developers.cloudflare.com/durable-objects/best-practices/websockets/).
Hibernation avoids idle duration charges; active rooms and upgrade attempts still incur charges and
are not subject to the model daily cap.

### Relay rooms (Thumb Duel, 2026-11-24)

`GET /lab-api/room/duel/<CODE>?k=<key>` uses the same `Room` class and binding, with no migration and no new route.
A game listed in `RELAY` (`src/room.mjs`; only `duel`) gets a relay room instead of a race: four uppercase letters only
(no `open` room), two sockets (the third upgrades then closes with 4001), and one frame type, `{t:'r', d:[...]}` with
1 to 64 integers in -2147483648..4294967295 and at most 200 bytes, passed on as `{t:'r', id, d}` to the other socket and
never echoed. Race frames are ignored in a relay room; relay frames are ignored in a race room. The rolling second allows
30 frames (the race keeps 12); the 31st closes the socket with 1008. `k` is a 16-40 character seat key from the page's
sessionStorage: a new socket with the key of a connected one closes the old one with 4003 and takes its slot, so a phone
whose old socket has not timed out is not refused as full. The key lives only in the socket attachment and disappears
with the socket. The same `TABLE_JOIN` limit (60 upgrades a minute, `room:<address>`), Origin check, `you`/`join`/`leave`
frames and observability apply. Nothing is written to SQLite or logged; the frames are game inputs (integers), not text.
Tests: `test/relay.test.mjs`, including a full Thumb Duel match through the class with a cut and a stale-seat return.

## Friends' tables (2026-11-24)

`GET /lab-api/table/<game>/<CODE>` upgrades to a WebSocket. `<game>` must be listed in `TABLE.games`
in `src/table.mjs` (now `pitch` and `pisti`, two seats each); `<CODE>` is four uppercase ASCII letters.
One SQLite-backed `Table` Durable Object, named `<game>/<CODE>` through binding `TABLE`, serves each
table. Migration `v4` adds the class. It is for turn-based games between friends who share a code or
a link (`?room=CODE`), with no account. The page side is `experiments/kit/room.js`.

The server keeps the one ordered list of moves and does not know any game's rules. A move is 1 to 8
integers that mean something to the game's own `sim.js`; each page checks and applies moves itself,
and applies its own move only when the server sends it back. So a wrong or dishonest page can send
a move that is illegal in the game: tables are for friends, and nothing from a table may feed a
shared board.

What is stored (one record per table, in the object's storage): the rules version, a game number, a
uint32 seed, each seat's cleaned name (board `shownName`, empty becomes `Friend`) and seat key, the
move list (at most 800 moves) and the rematch votes. A seat key is 16 to 40 random letters and digits
made by the page, kept in that browser's `localStorage`, sent only in the `hi` frame and never sent
to anyone else; it is what lets a dropped player take the same seat back. No address is stored and
nothing from a table is logged. An alarm deletes the whole record 24 hours after the last seat,
move or vote, and closes any socket still open with code 4004.

| Client text frame | Server action |
|---|---|
| `{t:'hi', n, k, v}` | Seat the player: the same key gets its own seat back, else the first empty seat. Answer `{t:'you', seat, v, game, seed, seats, log, again}` (the whole game so far) and send `{t:'seats', seats}` to the others. A full table closes the socket with 4001. A rules version other than the table's closes with 4002 while anyone else is connected; alone, it restarts the table on the new version. A second socket with the same key takes the seat and the first closes with 4003. A second `hi` on a socket that already has a seat is ignored. |
| `{t:'m', i, m}` | Accept only when every seat is taken and `i` is the next place in the list. Then store it and send `{t:'m', i, s, m}` to everyone, the sender included. The same move resent for a place it already holds is ignored; any other index gets the sender a fresh `you` with the whole list. |
| `{t:'again'}` | Record a vote and send `{t:'again', s}`. When every seat has voted: clear the list, add one to the game number, draw a new seed and send `{t:'game', game, seed}`. |

`seats` is `[{n, on} | null]`: the name and whether that seat has a live socket. A disconnect sends
`seats` again with `on: false`; the seat stays that player's until the table expires.

Guards: Origin must be the game site or an allowed localhost Origin. Non-GET gets 405; a GET without
WebSocket Upgrade gets 426; an unknown game or code gets 404. `TABLE_JOIN` limits upgrades to 60 per
minute per address per Cloudflare location (a phone that reconnects on every wake needs more than the
race rooms' 6). A limiter failure refuses with 429. At most 16 sockets per table. Each frame must be
JSON text of at most 300 UTF-8 bytes with exactly the expected fields; anything else is ignored. More
than 12 frames in a rolling second closes the socket with 1008.

Cost: no model calls. One storage write per seat taken, move and vote that changes something; a second `hi` on a seated
socket and a vote that changes nothing write nothing. The alarm is set once per object lifetime (`alarm()` moves it on).
Each socket may send at most `TABLE.writes` (20) frames that can write in a rolling `TABLE.writeMs` (10 s); over it the
socket closes with 1008. Before 2026-12-01 every `hi` and vote wrote two rows (a put and a `setAlarm`, each billed as a
row written), so one socket at the frame limit wrote 24 rows a second, about 2 million a day. Sockets hibernate, so an idle table costs nothing while
phones sleep.

## Friends' clubs (2026-11-30)

A club is a small private board for a group of friends on a daily game, shared by link (Puzzmo's clubs; owner rule
"social play yes, compulsion loops no"). The code is `src/club.mjs`; the page side is `experiments/kit/club.js` and the
"Your clubs" section of `/party/`. Clubs show Lantern's river (`lantern-daily`) followed by Seed Sling's garden
(`sling-daily`). Sling's public board replays the throws. The club receives the score without the throws and the
card shows seeds and seconds. Tests: `test/club.test.mjs` and `scripts/club.test.mjs`.

| Request | Answer |
| --- | --- |
| `POST /lab-api/club/make` `{ name, k }` | `{ code, name }` as `new`. Since 2026-12-22: the same `k` asked again within the UTC day gets the same club back while that key is still a member, so a make whose reply was lost does not leave a second club. `club:count` keeps a SHA-256 of the key with the code for that UTC day (`club_made_key`), written in the same step as the count. Of two overlapping makes with one key the second is told the first one's club and its own is deleted, also when it first met a cap the other one filled. A key makes one club a UTC day: when it is no longer in that club the answer is 409 `{ error: 'made' }` and the page then takes a new key (`kit/club.js`, in the page change that follows this one). The counter refuses a make whose day has ended by its own clock (503), so one that straddles midnight cannot count after the sweep. When the count's answer is lost the Worker reads the record through a new stub (a stub whose call failed keeps failing): its own club is answered, another club means its own is deleted, and no record or no answer leaves the club in place and fails the request. Accepted limit, as on `new`: if the club object's own answer is lost before the count, that club stays uncounted and unreachable until its 30-day idle expiry |
| `POST /lab-api/club/read` `{ c }` | as `GET /lab-api/club/<CODE>` |
| `POST /lab-api/club/join` `{ c, k }`, `POST /lab-api/club/leave` `{ c, k }` | as the path route's `{ join }` and `{ leave }` |
| `POST /lab-api/club/new` `{ name, k }` | `{ code, name }`: an 8-character code from 32 unambiguous letters, drawn on the server with `crypto.getRandomValues` (about 10^12 codes) |
| `GET /lab-api/club/<CODE>` | `{ name, members, day, rows: [{ g, n, s }] }`: today's best per member per game. No keys, no ids |
| `POST /lab-api/club/<CODE>` `{ join: k }` or `{ leave: k }` | join (409 when full, 404 when no such club) or leave |
| `POST /lab-api/club/score` `{ g, id, n, s, r, c: [[CODE, k], ...] }` | `{ kept, gone }`: copies one public daily score to the player's clubs |
| `POST /lab-api/club/remove` `{ id, c: [CODE, ...] }` | takes that public board id's rows off those clubs; 503 if any club did not answer (since 2026-12-07; the page keeps the id and asks again) |

The four routes above carry the club's code in the body (lab-30s, 2026-12-22): a request path is kept in invocation logs and traces, a body is not. The three older routes below stay for pages cached before the change; remove them only after the page has used the body routes for a release and the logs show no calls. The read cache is keyed by a SHA-256 of the code. A club that does not exist answers 404 with `{ "error": "none" }`; a 404 without that body is a missing route, and the page must not read it as a deleted club.

**Storage.** Each club is one `Board` Durable Object named `club:<CODE>`, with its own tables (`club_meta`, `club_members`,
`club_scores`); no new class, so no migration. A board name cannot contain `:`, so `/lab-api/board/` never reaches a club,
and the board functions never run on one. Stored: the club name as typed (tidied as board names, 24 characters, a rude
name becomes "Friends"), each member's random key (made on the device; it is the only thing that lets that device post,
and it is never returned), and for today only each member's best score per game with the name they shared and their public
board id (kept so that "stop sharing" can take the row away), and the public board ids that stopped sharing today
(`club_gone`, since 2026-12-07, deleted at midnight UTC), so a copy vouched for before the removal cannot put the row back. No address. One more object, `club:count`, counts clubs
made per UTC day, and per address: a keyed hash of `club:<day>:<address key>` (as on boards) with a number, for that UTC day only.

**The club's room (2026-12-22, lab-03k0).** Owner, 2026-12-03: groups should play together without sharing a link or a room code for each game. A club is the room its members keep. `POST /lab-api/club/room` `{ c, k }` answers a member (403 for anyone else) with what `read` gives plus `me` (the asker's label), `here` (the members whose page asked within `CLUB_ROOM.hereMs`, 90 s, each as a label) and `tables` (`{ g, code, w, t }`: a friends' game, that game's own four-letter code, the setter's label, when). `POST /lab-api/club/table` `{ c, k, g, code }` sets a table (one per member per game, at most 6 a club, 409 `many` over it); `untable` takes the member's own away. A table for a live game (`duel`, `lantern-race`: a relay or race room that keeps nothing) is listed for 20 minutes, a turn-based one (`pitch`, `pair`) for a day, as long as its table object keeps the moves. Nothing changes in the games: a table is the game's own `/lab-api/table/` or `/lab-api/room/` under that code, and the page opens the game's usual `?room=` link.

A label is two numbers under 32 made from the member's key by a hash (`roomLabel`); the page shows them as two words ("Amber Otter"). Nobody types a name, so there is nothing to moderate; the key never leaves. Stored for the room, in the club's own object: `club_seen` (member key, time of the last room call; a call with `q: true` looks without being listed and is kept as a time below zero, so an older ordinary call that arrives late cannot list the member again) and `club_tables` (game, code, member key, time). Both are trimmed on every room call and by the club's alarm (`roomSweep`; a room call makes sure an alarm comes by the next midnight UTC), and go with the member and with the club. `here` is in label order, which says nothing about the keys. A member has one table a game and one game a code. No address, no name, no id from outside the club. Limits: `TABLE_JOIN` under `clubroom:` for the room (a page asks every half minute while the club's card is open), `PER_IP` under `clubtable:` for `table` and `untable`. A room call writes the member's `club_seen` row, moves the idle expiry on at most once an hour, and sets the alarm only when none is due by the next midnight; it runs no sweep. A club write sets the alarm from the stored expiry, so a call that changes nothing moves nothing.

All clubs share a limit of 300,000 `room`, `table` and `untable` requests per UTC month. Requests from non-members that reach an existing club count because refusals cost the same. At the per-address limit of 60 room requests a minute, one address would need about 83 hours to use all 300,000. A late request counts in the club's current month.

Each club keeps its unsent count in `club_meta` and reports every 200 to `club:count` in the background. Players never wait for a report. Batching alone undercounts by at most 199 per club per month. A slow or failed report can leave more uncounted. After a failure the club retries at the next multiple of 200. If the counter recorded a batch but its reply was lost, the retry counts that batch twice. We accept the risk of closing rooms slightly early to protect the budget.

At the first crossing the counter logs one warning, `{"event":"club_room_closed","month":"YYYY-MM","total":300000,"limit":300000}`, with the reported total. Each club learns of closure on its next report. Further room and table calls return 503 `{"error":"rest"}` with `Retry-After` in seconds until the next UTC month. Scores, reads and membership still work.

**Where a score comes from.** A score reaches a club only after the same run was accepted on the game's public daily
board. The Worker asks that board's object (`clubVouch`, read only) whether its `done` table holds this ticket `r` with
this id and this score, stamped on this UTC day, and that the id is not in `gone`. So a club inherits the public board's
run tickets, score limits and the player's existing yes to share, and it never has bot rows. The page sends the club post
right after the public post; a post that arrives after midnight UTC is refused (the public `done` row is from yesterday).

**Limits.** 30 members a club; 5 clubs a device (page and `score`/`remove` bodies); 500 clubs made a day for the whole
world (`CLUB.dailyNew`, in `club:count`), 503 over it; 3 a day from one address (`CLUB.perAddressNew`, 2026-12-01), 429
over it. Both caps are checked before the club is made and counted only after it was made, so a make that fails counts
nothing; if another make took the last place in between, the new club is deleted and the answer is the cap's; `PER_IP` 6/min per address under `clubnew:` for making and `club:` for join,
leave, score and remove; reads are cached 20 s per club and day, and a cache miss counts against `TABLE_JOIN` 60/min under
`clubread:`, so guessing codes costs one limited try each. A read of a code nobody made creates no storage (it only
reads `club_meta`, and a missing table counts as no club). 512-byte bodies read with a cap, exact field lists, same Origin rule as boards. A club nobody writes to
for 30 days is deleted by its alarm (only an object with club tables acts on an alarm, so a public board never deletes
itself); the last member to leave deletes it at once, its alarm first (`deleteAll` leaves an alarm set). An alarm on an
object that never held a board creates no tables (2026-12-01).

**Joining.** `/today/?club=CODE` reads the club and shows its name with Join and Not now (2026-12-01); only a tap on Join
sends the join. Opening a link joins nothing.

**What it does not do.** No names of members who have not played (the card shows "2 of 5 played today"). A removal that
fails is not retried; the rows go at the end of the UTC day and the public `gone` list stops new ones. The code is in the
request path, as room and table codes are; observability keeps paths but redacts query strings.

## Spend guards

- Origin check: only `https://play.adamwhite.work`, `http://localhost[:port]` and `http://127.0.0.1[:port]`.
  Non-browser clients can fake this header, so the rate limits below are the real guard.
- Rate limits (Workers Rate Limiting binding): `PER_IP` 6 requests per 60 s per address,
  `GLOBAL` 10 requests per 60 s in total. Both counts are per Cloudflare location and approximate.
  If a limiter errors, the request is refused (429), not let through.
- Cache API: identical requests (same event, animals, numbers and variant) are served from the
  cache for an hour without calling the model or counting against the limits.
- Daily cap: one SQLite-backed Durable Object (`DailyCounter`, binding `DAILY`, one instance named
  `global`) counts model calls per UTC day for the whole world. The Worker asks it after the rate limits
  and before every model call; cache hits are not counted. Over `DAILY_CAP` (a var, default 2000) the
  answer is 503 and no model call is made. If the counter cannot be reached, the answer is also 503.
  A call that reaches the model counts even if the model then fails.
- Cloudflare logs, traces and Issues are on (owner decision, 2026-11-24; `workers/OBSERVABILITY.md`). A request log holds the address, user agent, location and URL path for seven days. The code logs no names or prompt text. No D1, R2, KV or secrets.
- The page calls at most once per rival event that needs text (the rise, and each repeat kill),
  never in the first 8 seconds of a run, with a 4 second timeout, and never waits for the answer.

## Worst case cost

Pricing used (Workers AI pricing page, row for llama-3.1-8b-instruct-fp8-fast): 4,119 neurons per
million input tokens, 34,868 neurons per million output tokens, $0.011 per 1,000 neurons,
10,000 neurons free per day.

- One call at most: about 500 input tokens and 220 output tokens, which is about 9.7 neurons, about $0.00011.
- **Hard cap: `DAILY_CAP` = 2000 model calls per UTC day, for all locations together.**
  Worst case 2000 x 9.7 = about 19,400 neurons, about **$0.21 per day** before the free 10,000 neurons
  (about $0.10 after them). At the measured 6 to 8 neurons per call it is about $0.13 to $0.18 before
  the free allowance. This no longer depends on the per-location rate limits.
- The Durable Object adds one small request per model call (at most 2000 a day) and two one-row tables for the current day.
  The per-endpoint totals add a second tiny table. Spend reads add Durable Object requests but no model calls.
  Durable Object pricing is not included above.
- The rate limits still matter for fairness: `GLOBAL` allows 10 per minute per location, so without
  them the day's cap could be used up in minutes by one sender. Once the cap is used, everyone gets the
  offline text until 00:00 UTC.
- To change the cap, edit `DAILY_CAP` in `wrangler.jsonc` and deploy again. A value that is not a whole
  number from 1 up falls back to 2000.
- Optional extra: put the calls through an AI Gateway by setting `AI_GATEWAY` in `vars` to a gateway id.
  The code passes `{ gateway: { id } }` when that variable is set.

## Test

```
node --test workers/lab-ai/test/
```

CI runs them (step "lab-ai Worker" in the `changes` job, since 2026-12-01) on a pull request or merge that touches
lab-ai or a page module its tests load (`labAiTestsNeeded` in `scripts/lib.mjs`), and every night. Before that they ran
only by hand: `codes and links` failed on main from 128c1db2 (src=friend links, PR 618) until a later merge fixed the test.

The tests use stand-ins for the AI binding, rate limiters, cache and sockets, with real SQLite for
counter and board storage. They check the persona allow-list against the game's `sim.js`, rejection of free text, Origins, limits, cache, output filtering,
shared spend and legacy-count upgrades. Room tests cover the pure protocol, rolling rate window,
round membership, relays, slot reuse and reconstruction from attachments. A regression test covers
a close that wakes the object after the runtime has omitted the disconnected socket.
Table tests join the real `experiments/kit/room.js` to the real `Table` class through in-memory
sockets: same seed for both, moves in one order, a dropped player gets the whole game back, an unsent
move goes out again after a reconnect, full and wrong-version refusals, no seat key in any frame, the
rematch vote, and expiry by alarm.

Verified for these additions (2026-11-23): **41/41 tests pass**. The production entry bundles with
`npx wrangler deploy --dry-run -c workers/lab-ai/wrangler.jsonc` at its configured compatibility date;
no date override was needed. Under `wrangler dev --local` (4.164.0), a Node script exercised two real
WebSocket clients: welcome/peers, cleaned name, common seed/start, positions without echo, done to
both, a next round, and leave. It also checked a 13-invalid-frame flood closing with 1008, the ninth
socket closing with 4001, and a non-upgrade GET returning 426. A temporary local-only entry stubbed
`AI.run`; quest returned 200 through the real route and the real SQLite counter reported its quest
call through spend. The temporary entry did not change the production entry or call Workers AI.

Local route inference rewrites localhost Origins; that smoke script used the allowed
`https://play.adamwhite.work` Origin header. Unit tests also exercise localhost Origins directly.
Not verified: live Workers AI quest quality/schema support, actual runtime eviction and wake from
hibernation (attachment reconstruction is unit-tested), production migration `v3`, production
WebSockets or cross-location cache behavior. No deployment was made.

Local run (needs a Cloudflare login; the AI binding calls the real model even in local dev, so calls are billed):

```
npx wrangler dev -c workers/lab-ai/wrangler.jsonc
```

## Light the long river (2026-11-30)

Lantern's weekly co-op event: every finished run of a player who shares on Lantern's board adds its distance to one total
for the week, toward a goal; when the goal is reached, the river shows lit on Lantern's menu and on /today/. Owner rules it
follows: co-op over competition, social play without compulsion, no fake people (the count is players only; there are no
bots on the river), no new paid service (one more instance of an existing Durable Object; reads are cached 20 s).

- Code: `src/river.mjs`; tests `test/river.test.mjs`; the pages' side `experiments/kit/river.js` (Lantern's menu,
  `experiments/today/river.js`).
- `GET /lab-api/river` answers `{ week, total, goal, people, done }`, plus `theme: 'solstice'` in week `2026-W52` (from
  Monday 2026-12-21, the longest night; copy only). `week` is the ISO week in UTC; the total starts again on Monday 00:00 UTC.
  Read rule as for a board: no Origin is needed for a GET. Cached 20 s per week.
- `POST /lab-api/river` with `{ start: true, r }` when a run starts, then `{ id, r, m }` when it ends: `id` is the
  player's board id, `r` a new random id for the run, `m` whole metres (one river unit is 10 m). The page sends both only
  when the player already shares on the board (`lantern-share` is `'1'`); nothing is sent otherwise. Runs that count:
  story nights, the endless river, Today's river, the tower, dares and replays. Not the tutorial, and not the modes
  (Race, Spark, Tide, Duet, Pass the Flame), which run on their own sims.
- Refusals: 422 `{ error: 'run' }` (no ticket, a stale or used ticket, more metres than the time allows, or a run that
  overlaps the same player's last one), 429 (limiter), 503 `{ error: 'paused' }` while `READ_ONLY` is true.
- Stored, in the `DailyCounter` class's instance named `river` (no migration): the week and its total; per player a
  SHA-256 of `river:<week>:<board id>` (cut to 128 bits) with their metres and last time, deleted when the week turns;
  tickets (a run id, a time and a keyed hash of `river:<day>:<address key>`, as on boards) for 2 hours (6 until
  2026-12-01). No name, no address, no board id. The hash has no secret: whoever holds both the river's and the board's
  storage can match a river row to a board row (review 2026-12-07; an independent id needs a Lantern change). The object's alarm (`riverSweep`) deletes tickets when their two hours
  are up, the week's rows when it turns and the past day's key at midnight UTC (`daySweep`), also when nobody plays (until 2026-12-01 they went only at the next start, read or post).
- Per address (2026-12-01): one address holds at most 4 open tickets (`RIVER.perAddress`); a fifth start drops that
  address's oldest. A board id is made on the phone, so the no-overlap rule per player does not bound a sender with many
  ids; the address does: at most 4 x 40 m/s from one address, as four boats (60 m/s until the same day's review). That
  still fills the 100 km goal in about 12 minutes, so this bounds a forged total per address, it does not prevent one. A
  full table (20,000) drops its oldest ticket, as the board's does, instead of refusing. Why not require an id the Lantern
  board saw today: the page takes a river ticket on every main-river run (story nights too) but a board ticket only on
  endless runs, and sends the river post before the board post, so that check would refuse honest runs.
- Not done: stopping sharing does not take metres back out of the week's total (they carry no name; the row goes on Monday).
- Kill switch: set `READ_ONLY = true` in `src/river.mjs` and deploy. The pages keep showing the week; runs send nothing that lands.
- The goal (`RIVER.goal`, 100 km) is a first guess, about 60 endless runs or 130 story nights. Tune it from the week's totals.

## Requests for another language (2026-12-01)

The language button's "+" (`experiments/kit/lang.js`) opens a small form: a language name and Send. The page posts
`POST /lab-api/lang-request` with JSON `{ "lang": "<typed name, 1-40 characters>", "page": "<first path segment, '' for the root>", "cur": "en" | "tr" }`
and nothing else. `src/langreq.mjs` maps the name to a language code (English, Turkish and native names, case and accents ignored;
anything else is `other`) and adds one to a count per (code, page, cur). The answer is
`{ ok: true, known }`; `known: false` (the name is `other`) makes the form ask for another spelling. **The typed text is not stored, logged or returned.**
`GET /lab-api/lang-request` answers `{ total, langs: { "<code>": n }, rows: [{ code, page, cur, n }] }`, most asked first,
cached 60 seconds. Storage: the `DailyCounter` class, instance `lang-requests`, tables `lang_counts` and `lang_day` (for the
current UTC day only, a hash of day and address with its count). Limits: `PER_IP` under `lang:`; 5 counted requests per
address and 500 worldwide per UTC day (past them the answer is still 200 and nothing is counted); 256-byte body; Origin
required on POST. Where the counts are shown is for the community pages to decide.

## Security posture (review 2026-11-30)

Assume the page is edited and every endpoint is called directly. What the server trusts, endpoint by endpoint:

| Endpoint | Who computes the value | Enforced on the server | Accepted residual risk |
|---|---|---|---|
| `POST /lab-api/persona` | The server writes the whole prompt from enumerated fields | Field allow-lists; 2 KB body, read with a cap (a chunked body stops at the limit); `PER_IP` 6/min keyed by address (IPv6: its /64); `GLOBAL` 10/min; exact global daily cap `DAILY_CAP` (2000 calls) in the `DailyCounter` object; output word filter; 1 h cache per input | Rate limits count per Cloudflare location. Anyone can spend the day's 2000 calls; the pages then fall back to offline text. `Origin` is a browser control only |
| `GET /lab-api/spend` | Server | Read only; no PII | Not cached: each read is one Durable Object call |
| `/lab-api/board/<game>` | **The page reports the score.** | Score 1 to 1,000,000; name cut to 16 safe characters plus a word filter; 256-byte body read with a cap; `PER_IP` 6/min per address (/64); 2000 new players a day, 20 per address; ids never returned; run tickets for `lantern` and `lantern-daily` bound a score by elapsed time (since 2026-12-01: 14/s + 50, a ticket at most 3 h old, at most 100,000); `sling` and `sling-daily` replay the run's throws (2 KB body) | **Scores are unverified** except Sling's (see "Sling's proof" below). Boards outside `RUN.need` accept any score up to the cap from a direct POST (shown against `wrangler dev`, 2026-11-30). A ticket only delays a forged score: start one, wait 2 h, post up to 100,000 (until 2026-12-01 about 389,000 after 6 h). A sender with many addresses can fill the top 20. Fix belongs in the pages: send tickets, then add the game to `RUN.need`; mark board rows as unverified in each page's UI. A server-side replay check would need each game's seed and input log |
| `/lab-api/room/...` | Pages (race results are relayed, not stored) | Origin; `PER_IP` per address (/64); 8 sockets (2 in a relay); a race socket without `hi` for 15 s is closed; 200-byte frames; rolling-second message limit; names cleaned | A racer can claim any finish; nothing is stored or ranked. A sender can still fill Quick Race with 8 sockets that say hi |
| `/lab-api/table/...` | Pages check moves with their own sim | Origin; `TABLE_JOIN` 60/min per address (/64); 16 sockets; 300-byte frames; 800 moves; seat keys never echoed; deleted after 24 h idle | Anyone with a four-letter code can take an empty seat or start the table again on another rules version when nobody is connected. Writes: at most 20 per socket per 10 s (2/s), but sockets per address are limited only by `TABLE_JOIN` (60 a minute), so a sender holding many tables can still write about 2 rows a second per socket; a Durable Objects spending limit is the backstop |
| `/lab-api/river` | **The page reports the metres.** | A ticket per run, used within 2 h; metres at most the run's time at 40 m/s plus 250 m, at most 30,000 a run; one player's runs may not overlap in time; 4 open tickets per address; 256-byte body; `PER_IP` 6/min per address under `river:` and `riverrun:`; `READ_ONLY` switch | Like the board: a ticket bounds a forged distance, it does not prove it. One address with fresh board ids can still reach the 100 km goal in about 12 minutes (four tickets, 30,000 m each after 744 s); many addresses do it faster. Nothing is ranked and no name is shown, so the harm is a lit river that was not earned |
| `/lab-api/lang-request` | **The page names a language.** | Only a known language's code is kept, else `other`; 5 a day per address, 500 a day worldwide; 256-byte body; `PER_IP` under `lang:` | Many addresses can inflate one language's count. Counts only steer which language to add next |
| `/lab-api/club/...` | **The public daily board** (a club copies a score only after that board took the same ticket, id and score today) | Origin; codes drawn on the server (32^8); `PER_IP` per address for writes, `TABLE_JOIN` for cache-missing reads; 30 members; 500 new clubs a day worldwide, 3 per address; 512-byte bodies; member keys and ids never returned; deleted after 30 days idle | A member can post any score the public board would accept from them, no more. Anyone with the link can join until the club is full |

No address, user agent or other PII is stored: the address is only a limiter key. No secrets are in `wrangler.jsonc`.
Tests: `test/abuse.test.mjs` (failed before the 2026-11-30 fixes: seven IPv6 addresses in one /64 got seven 200s, and a
64 MB chunked body was read in full; now the seventh gets 429 and reading stops after the limit).

## Deploy

```
npx wrangler deploy -c workers/lab-ai/wrangler.jsonc
```

Check first with `npx wrangler deploy -c workers/lab-ai/wrangler.jsonc --dry-run --outdir /tmp/lab-ai-dry`.

## Turn it off

Fastest, keeps the code: in the Cloudflare dashboard, Workers & Pages, `games-lab-ai`, Settings,
Domains & Routes, remove the route `play.adamwhite.work/lab-api/*`. The page then gets errors and
uses its offline text.

Remove it completely (this also deletes the Durable Object and its daily count):

```
npx wrangler delete -c workers/lab-ai/wrangler.jsonc
```

Either way the game keeps working.

### Run tickets (2026-11-24)

The page reports its own score, so an edited page could post any number. A run ticket limits that. When a player who
shares starts an endless run, the page posts `{ start: true, r }`, where `r` is a random id for that run (not the
player's id). The server stores `r` and the time in a `runs` table. The score post carries `r`, and the server takes the
score only if it is at most `seconds since the start * perSecond + 50` (Lantern since 2026-12-01: 14; it was 18, the
rate during a boost, see NOTES.md). A ticket works once, may be used for `LIMITS[game].hours` (Lantern 3, others 6), is dropped after 6 hours, and the table holds at most 20,000; when it is full a new start drops the oldest ticket (until 2026-12-01 it was refused; by arithmetic, not shown live, ten limiter keys minting six a minute for six hours filled it and refused every honest score). Eviction has its own cost: a flood now drops honest tickets older than 20,000 / (mint rate), so dropping a 30-minute run's ticket takes about 110 keys minting at once, a 5-minute run's about 670. A refused score gets 422
`{ error: 'run' }` and changes nothing. Starts are limited per address under their own key (`boardrun:<address>`).

What this does and does not do: it caps how fast a false score can grow. A person who waits an hour can still post an
hour's worth of points without playing. It does not prove a run.

Stored for a ticket: the run id and a time. Nothing about the player. No ticket is asked for before the player has
chosen to share.

`LIMITS[game].need` (until 2026-11-30 the list `RUN.need`) marks the games whose scores are refused without a ticket: `lantern` and `lantern-daily` since 2026-11-24,
once the page with tickets was live. A Lantern page left open from before that has its scores refused until it reloads. Other games on the board are not
affected: the 14 points a second is Lantern's rule and applies only to a post that carries a ticket.

### Daily boards (2026-11-24)

`DAILY` lists board names that keep one UTC day's rows (`lantern-daily`, Lantern's "Today's river"). They are read and
posted like any other board. The first read or post of a new UTC day deletes the day before's rows, and the read cache
is keyed by the day. What is stored is the same as for the main board.


### Review fixes (2026-11-24)

An independent review (Codex, gpt-6.2-sol, read-only) found eleven faults in the board. Fixed here:

- A used ticket is kept for `RUN.hours` in `done (r, id, s, t)`. The same post sent twice gets the same answer and changes
  nothing; a different score or player on a used ticket is refused, and a start does not open a used ticket again.
- A removal records the id in `gone (id, t)` for `RUN.hours`. A score under that id answers 410 `gone`, so a score still
  on its way cannot put a removed row back. The page makes a new id when the player shares again.
- A ticket older than `RUN.hours` is refused at the post, whether or not a start has swept it.
- A daily board's day only moves forward. A request stamped before midnight that arrives late no longer empties the new
  day. A removal also moves the day. A ticket from another UTC day is refused on a daily board.

What is stored is still a random id, a name, a score and times. The two new tables hold run ids and player ids only.

Reading a board is a plain GET with no id, name or score in it. The page sends that GET when the player opens the
leaderboard, also before a yes. "Sends nothing before the player chooses to share" means nothing about the player.

Known and left: the per-address limit counts starts apart from score posts, so one address gets six of each a minute;
a score refused by the limit is retried once after 6 s and may be refused again. A low score on a full board is trimmed
at once and still counts against the day's new-player cap. A cached read can be up to `BOARD.cacheSeconds` old.

### Limits per game, bot rows, the feed and /lab-api/pulse (2026-11-30)

- **Limits per game.** `LIMITS` in `src/board.mjs` holds `{ perSecond, max, need, hours }` per board; a game without a line gets
  `DEFAULT_LIMITS`, the numbers every game had before. `lantern` and `lantern-daily` kept 18 a second, 1,000,000 and 6 h
  until 2026-12-01; now 14 a second, 100,000 and 3 h (NOTES.md has why).
- **Bot rows.** A `scores` row has a `b` column (added once with `ALTER TABLE` on boards made before; no migration). A
  person's row reads `{ n, s }`, a bot's `{ n, s, b: 1 }`. Only the Board object writes bots; a post carrying `b` is
  refused, a bot's id (`bot:<policy>`) is not a valid post id, and a person cannot take a bot's name (since 2026-12-01 a
  name whose flattened form, as the rude-word filter flattens it, ends in "bot" or equals a bot's is shown as Player). Bots do not count
  against the new-player cap or `BOARD.keep`. A person's `place` counts people only; Lantern's page numbers
  people only and draws a bot with a "bot" tag and no number, and says "No one yet today. Beat the bots." when only bots are on.
- **Real bot scores.** On `lantern-daily`, the first request that touches a UTC day runs Lantern's own `sim.js` on that
  day's river (the page's `daySeed`, `dailyRiver(seed, [], {})` with its calm opening since 2026-11-30: no shop abilities) with the three policies in
  `experiments/lantern/policies.mjs` (Drift, Careful, Greedy bot), inside the object, once per day (`meta.bots`). The
  three runs took at most 48 ms in Node over two years of days; a run past 30,000 steps is left out. The sim is bundled
  at deploy time: a change to Lantern's sim reaches the bots only with a lab-ai deploy. Code: `src/bots.mjs`.
  Deploy order for a change to the daily river (such as the calm opening): deploy lab-ai and the site together, best just
  after 00:00 UTC. The object writes a day's bots once (`meta.bots`), so a day whose bots were written before the deploy
  keeps bot scores from the old river until the next UTC day, and people's scores from before the deploy that day were
  also made on the old river.
- **Feed.** Each board keeps its newest 30 personal bests in `feed (k, id, n, s, t, b)`. A rename, a worse score or a
  repeated post adds nothing. A removal deletes the player's events too. The id never leaves the object.
- **`GET /lab-api/pulse`** answers `{ day, boards: [{ game, daily, rows, today }], feed: [{ game, n, s, t, b? }] }`:
  boards are `PULSE_GAMES` (lantern, lantern-daily, sling-daily: games with a page; the other boards keep their data but are not
  asked), rows are each board's top 5, `today` counts people whose best was set this UTC day, and the feed is the newest 20
  across boards (`t` in ms). It asks every board at once; a board that fails is left out (503 only when all fail). The
  answer, partial or not, is cached 30 s per UTC day. Origin rule as for board reads. Tests: `test/pulse.test.mjs`.

### Sling's daily board and its proof (2026-11-30)

- **A daily board.** Sling's only board is for "Today's garden", a new garden each UTC day, so its scores now go to
  `sling-daily` (in `DAILY`: empty each day, bot rows, read cache keyed by day). The old board `sling` mixed scores from
  different gardens; it keeps its rows and still answers reads, and is no longer asked by `/lab-api/pulse`.
- **The proof.** The page posts `{ id, n, s, r, p }`, where `p = { d, t: [[tick, flower, kind, dx, dy], ...] }` is the run's
  throws as main.js made them (`experiments/sling/proof.mjs`). After the ticket's own checks, the object builds the day's
  garden with Sling's `sim.js` and replays the throws. The score is taken only if the replay wins, with the same number
  of seeds, and claims no fewer seconds than the replay's ticks allow (a tick in flight is 1/60 s; a tick spent aiming
  1/81 s, the quick pace; less one tick per throw). The ticket must also be as old as the replay's ticks at the quick
  pace, less one second. A post without `p` (a page from before this change, on either board) gets 422. `p` is not stored.
- **Review fixes (2026-12-01).** `sling` is in `CLOSED`: the page posts only to `sling-daily`, so the old board answers
  every POST with 410 (since 2026-12-02 a removal is the exception: it is taken, so a stored row can always go). Before the garden is built, the ticket must be as old as the last throw's tick at the quick pace
  (the replay runs at least that long), so a too-young ticket costs no build and no replay. A proof that fails spends its
  ticket (it goes to `done` with no id, so no later post matches it and a start does not open it again): one ticket buys
  at most one replay.
- **Bounds.** Body 2,048 bytes on `sling` and `sling-daily` (256 elsewhere); at most 40 throws, a last tick of at most
  300,000, pulls within ±1000, flower index under 64. A replay of 300,000 ticks took 166 to 548 ms in Node on a loaded
  machine (`test/sling.test.mjs` prints it). The day's garden is built once per day per board and kept in `meta.garden`
  with the route its solver found; a build took 3 to 973 ms in Node over 150 days. The first proof of the day pays for
  that build, as part of its own check. The Worker sets no CPU limit (`wrangler.jsonc` has no `limits`), so the plan's
  default applies; a limit under about 1 s would refuse real runs on the days with the slowest builds.
- **Bots.** `sling-daily` gets three bot rows once per UTC day (`src/bots.mjs`, `experiments/sling/policies.mjs`). All
  three follow the route the garden's build found and run no search: Quick bot throws it at once; Careful bot pauses a
  whole wind and bird cycle (at least 2 s) and pulls ±1; Shaky bot pauses one cycle longer and pulls ±4. A throw that does
  not do what the route's throw does is thrown again at the same phase. The three runs share a budget of 30,000 ticks a
  day, and a bot that does not finish within it has no row. Over the 150 days from 2026-12-01, in Node: 150, 150 and 112
  finished, Quick always at par; 0.5 ms on average and at most 8 ms for all three (the test asserts under 50 ms and the
  budget). Lower bots scored above higher ones on 4 days and tied on 8.
- **Who pays for the garden.** A request never builds the garden for the bots. When the bots are due and the garden is not
  kept, the request notes the day (`meta.later`), sets the object's alarm and answers at once without bot rows; the alarm
  builds the garden and writes the rows. A proof that arrives first builds it inline (its own check needs it), and the
  bots then come with that request. A seeder that throws is logged and the day is marked done; it never fails a read or a
  post (tested).
- **What it does not stop.** A script that runs Sling's own solver can post a real par route. The replay proves that the
  throws win the garden with that score; it does not prove a person threw them. Pull values from two engines could in
  principle differ in the last bit of `Math.sin` or `Math.hypot`; the Sling browser check replays WebKit and Chromium
  runs of two windy gardens in Node and gets the same ticks and score, but no phone has been tested.
