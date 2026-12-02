# Know Each Other: notes

Served at /pair/. A small game since games PR 725 (graduated from the experiments, 2026-12-02); first slice
2026-11-30, round 2 (two phones, both sides, colours, about you) 2026-12-02. Design and pass lines: DESIGN.md.

## Files

- sim.js (was game.js): the rules, no page: draw by details, phases, both-sides picks, score, streak, the end facts,
  cheat-sheet picks, colours, notes format. Runs in Node.
- words.js: every string in English and Turkish, and the bank of 59 questions (32 tastes, 10 wishes, 17 light), each
  with four options, an icon, a trait and, for tastes and wishes, idea lines in both languages; DETAIL: one idea per tag.
- net.js: the two-phone wire (key exchange moves, sealed profiles, locks and opens), pure JS SHA-256/HMAC. Runs in Node.
- link.js: the page's line to the table (kit/room.js) and the pairing (WebCrypto ECDH).
- saves.js: what the phone keeps; versioned keys and the migration from `pair:prefs`.
- bots.mjs: two bot phones through the real table rules (workers/lab-ai/src/table.mjs), for check.mjs.
- art.js, main.js, style.css, index.html: the page.
- check.mjs: Node pass lines, each with a known bad. `node experiments/pair/check.mjs`, then
  `--mutate=alwayshit|oneside|nomix|noadapt|leak|unversioned|unversionedpairs|nomigrate|nocolour|peek|nosalt|trideas|giftword`,
  each must exit 1.
- link-check.mjs: two browser contexts (Pixel 7 EN, 320x568 TR) against the real Table class in-process:
  `SHOTS=<dir> PLAYWRIGHT=<dir with playwright> node experiments/pair/link-check.mjs`.

## Storage (AGENTS.md: keys and formats never change)

- Unchanged: `pair:prefs` `{ v, sound, games, names }` (`games` still counts finished games, both modes) and
  `pair:notes:v1`.
- New: `pair:me:v1` (this phone's player and its lock salt), `pair:local:v1` (the two one-phone players: names,
  colours, details), `pair:pairs:v1` (remembered pairs, cap 12), `pair:keys:v1` (a pairing in progress, a day at most).
  Migration: `pair:prefs.names` seeds `pair:local:v1` and `pair:me:v1` once.
- kit/room.js keeps its seat key per table code as before.

## Decisions

- Shared file: workers/lab-ai/src/table.mjs gets `pair: { seats: 2 }` (one line). No referee: the moves are locked or
  encrypted, so the server cannot judge them. Live two-phone play needs a lab-ai deploy.
- No new server, no accounts, no push: a remembered pair meets at a table code from the pair key; if it is taken
  ('full'), both phones move to the next code together.
- First pairing needs a Start tap after the check pictures; a remembered pair needs one tap.
- Details are asked at the end, once per player, optional (Skip is remembered); also from "About you" on the menu.
  Gender is stored, shared with the partner on two phones, and steers nothing.
- Eight questions (was ten) because each now takes both sides.
- The lab gets `mode` ('one'/'two') in rec.start. Never names, colours, details, pairs or answers.

## Open taste calls (owner)

1. Gender: keep asking it (it steers nothing today), use it for anything, or drop the question?
2. Pair profile names ("The Daredevils", "blanket fort builder"): tone right, or plainer?
3. On two phones, should the details a player ticks be shared with the partner (now: yes, and the screen says so)?
4. Colours: six fixed colours, or more / a softer palette?

## Verified (2026-12-02, local only)

- `node experiments/pair/check.mjs`: 43 lines pass; each of the 13 `--mutate=` rules exits 1.
- `link-check.mjs` (Chromium, two contexts, real Table class in-process, not the deployed server): 17 lines pass:
  old-save migration, code and shared link, the same check pictures, colour clash synced (teal / violet), a whole game
  with A answering first while B's socket is recorded (no OPEN for a question before B's own LOCK; A's LOCK did arrive
  first), a reload of A mid-question, no name/colour/detail in any frame, the same end (12/16), A's details reaching B,
  "Play with ... again" after both reload (same pair, the pair's own table, no pictures), Play again on the pair's
  table (A waits with "waiting for Bo" shown, then a new game for both), coming back after both reloaded to a table
  holding a finished game with one phone 2 s after the other (a new game for both), Skip keeping earlier details, no
  page errors.
- `node experiments/kit/check/phone.mjs pair` (WebKit and Chromium): `pair` and `hint pair` pass.
- `npm run check:lane`: 288 pass. `node --test workers/lab-ai/test/` (the CI step): 163 pass.
- A scratch one-phone run at 320x568, English and Turkish: menu with names and colours, hand-over tint and band, ask,
  guess, reveal, end, found out, about, teaser, look, sheet; no page errors; screenshots looked at.

## Known limits

- An already-paired friend who joins by a new code makes a second pair entry for the same person (forget one).
- Reopening an old invite link (`?room=`) later puts that phone at the invite table, while the partner's one-tap button
  goes to the pair's own table: they will not meet. Use "Play with ... again" on both.
- check.mjs line 5 now passes when the catalog has no `/pair/` line (the game left the experiments catalog); it still
  fails a line that names a gift.
- games.json and the catalog still describe one phone; the coordinator updates the small-games card.

## Not verified

- Live two-phone play against the deployed table (needs the lab-ai deploy with `pair` in TABLE.games); real phones on
  real networks; WebKit in the two-phone check (Chromium only).
- The lab wire re-read (round 1 read every record off the wire; round 2 relies on `trace: false` and check line 10).
- Every bank question at every size (round 1 swept 5 sizes; round 2 looked at 320x568 and the Pixel 7 only).
- Turkish written by the builder, not read by a native speaker. Time per game is an estimate, not measured.
