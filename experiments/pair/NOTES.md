# Know Each Other: notes

Served at /pair/. A small game since games PR 725 (graduated from the experiments, 2026-12-02); first slice
2026-11-30, round 2 (two phones, both sides, colours, about you) 2026-12-02, round 4 (owner feedback: one-screen
answers, keep going, stop early, hidden guide, argue it out, other games, follow, club) 2026-12-03. Design, lab record
and pass lines: DESIGN.md.

## Files

- sim.js (was game.js): the rules, no page: draw by details, phases, both-sides picks, score, streak, the end facts,
  cheat-sheet picks, colours, notes format. Runs in Node.
- words.js: every string in English and Turkish, and the bank of 113 questions (62 tastes, 22 wishes, 29 light), each
  with four options (110 also "none" and "something else"), an icon, a trait and, for tastes and wishes, idea lines in
  both languages; DETAIL: one idea per tag; FUN (16 unscored), ANIMALS (24 default names). more.js: round 4's extra
  questions, merged into the bank.
- extra.js: other games for two (from the catalogs), the growing pointer, FOLLOW (fixed order: the index goes over the
  table; only add at the end), the club offer.
- net.js: the two-phone wire (key exchange moves, sealed profiles, locks and opens), pure JS SHA-256/HMAC. Runs in Node.
- link.js: the page's line to the table (kit/room.js) and the pairing (WebCrypto ECDH).
- saves.js: what the phone keeps; versioned keys and the migration from `pair:prefs`.
- bots.mjs: two bot phones through the real table rules (workers/lab-ai/src/table.mjs), for check.mjs.
- art.js, main.js, style.css, index.html: the page.
- check.mjs: Node pass lines, each with a known bad. `node experiments/pair/check.mjs`, then
  `--mutate=alwayshit|oneside|nomix|noadapt|leak|unversioned|unversionedpairs|nomigrate|nocolour|peek|nosalt|trideas|giftword|hideleak|onestop|batchpeek|labname|noextra|trkey|pusherwins|promoflat|followshift|clubopen`,
  each must exit 1.
- link-check.mjs: two browser contexts (Pixel 7 EN, 320x568 TR) against the real Table class in-process:
  `SHOTS=<dir> PLAYWRIGHT=<dir with playwright> node experiments/pair/link-check.mjs`.

## Storage (AGENTS.md: keys and formats never change)

- Unchanged: `pair:prefs` `{ v, sound, games, names }` (`games` still counts finished games, both modes) and
  `pair:notes:v1`.
- New: `pair:me:v1` (this phone's player and its lock salt), `pair:local:v1` (the two one-phone players: names,
  colours, details), `pair:pairs:v1` (remembered pairs, cap 12), `pair:keys:v1` (a pairing in progress, a day at most).
  Migration: `pair:prefs.names` seeds `pair:local:v1` and `pair:me:v1` once.
- Round 4, new: `pair:hide:v1` `{ v, seen, pairs: [pair ids whose guide is hidden] }`, `pair:filled:v1` (details this
  phone filled in for the other player), `pair:extra:v1` `{ v, argues, clubs: { pairId: CLUBCODE } }`. The flow setting
  goes through kit/settings.js. kit/club.js keeps its own `kit:clubs`.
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

## Decisions (round 4)

- No lab-ai change: new moves (stop/more/finish votes, nudge, emoji, fill, argue, go, club) are ordinary int moves
  within table.mjs limits (link.js wire version 2). No shared kit file changed.
- Argue tallies go over the table in the clear (counts, not answers); clubs and fills go sealed with the pair key.
- A room code goes only to Paper Pitch (`?room=`, kit/room.js table). Thumb Duel opens any `?room=` link as a guest
  (duel/main.js, last lines) and its friend.js leaves starting the match to the host, so two phones following with one
  code would likely both be guests: it just opens. Assumed from the code, not tried.
- The club is offered on two phones only (a one-phone pair has no second phone to join from).
- Pokes are recorded only while a run is open; taps on the end screen are their own between-runs record.

## Open taste calls (owner)

5. Argue variant words and the reveal's tone ("Plot twist: ... wins").
6. How fast the other-games pointer grows (line after the first set, a pick from the third set or game) and the made-up
   "picked for you two" mapping from the pair's trait.
7. The club offer at the end of the second game together (sooner? later?).
8. The hide tick shown only after a phone has seen a sheet; the emoji set and nudge limits (10 s, 1.5 s).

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

## Verified (2026-12-03, round 4, local only)

- `node experiments/pair/check.mjs`: 65 lines pass; each of the 23 `--mutate=` rules exits 1.
- `link-check.mjs` (Chromium, Pixel 7 EN and 320x568 TR, real Table class in-process): 29 lines pass. Added: the hide
  tick (only on the making phone; A gets a sheet, B never reaches teaser/look/sheet, in this and later games), both
  rows + Submit with none/other last, nudge and emoji reaching B, one stop vote stopping nothing, keep going on both
  (12 questions, 18/24 on both), the pointer growing (B: line then card; A: pick), argue on both phones (same variant,
  same reveal, the pusher loses), stop early with both (2 questions, both at the end), club made on A and joined on B
  (club server mocked: fixed code; name has no player name; code not in any table frame), Play again, A going to Paper
  Pitch and B following from the notice to the same fresh room, both seated at one pitch table, lab records with
  round/argue/promo/club/stop/poke and no name, colour, pair id, table or club code.
- The browser run found and fixed: the nudge/emoji bar wrapped to two rows at 320 px and covered Next; the argue reveal
  overflowed 320x568.
- `node experiments/kit/check/phone.mjs pair` (WebKit, Chromium) passes. `npm run check:lane`: 295 pass; two of four runs
  had one failure in scripts/lab-client.test.mjs ("a refused record shows its reason...": the shown reason list was
  empty), a kit/lab.js test this branch does not touch; the file alone passes 21 of 21. Unexplained; looks like timing
  under load. `node --test scripts/small-catalog.test.mjs`: 12 pass.

## Known limits

- An already-paired friend who joins by a new code makes a second pair entry for the same person (forget one).
- Reopening an old invite link (`?room=`) later puts that phone at the invite table, while the partner's one-tap button
  goes to the pair's own table: they will not meet. Use "Play with ... again" on both.
- check.mjs line 5 now passes when the catalog has no `/pair/` line (the game left the experiments catalog); it still
  fails a line that names a gift.
- games.json and the catalog still describe one phone; the coordinator updates the small-games card.

## Not verified

- Round 4, two-phone browser run did not drive: answer ahead, the just-for-fun card, About you while waiting, filling
  in the partner's details (all covered by check.mjs only). One phone "all in one go" and argue on one phone were
  driven once in a scratch run (320x568, Turkish): pass screen, ask, reveal, keep going, argue intro/live/reveal fit,
  the pusher lost, no page errors; that run is not kept as a check.
- Round 4: the deployed table with wire version 2; the real club server (mocked here); Thumb Duel or other games with
  both phones following (only Paper Pitch was tried); WebKit two-phone; real players' timing; the end card at 320x568 scrolls (Playwright reached its buttons; not tried by hand);
  new Turkish lines not read by a native speaker (unsure: "Minik ip ışıklar", "Şipşak makine", "Kar helvası", "Patiş",
  "zula", "Utanır").

- Live two-phone play against the deployed table (needs the lab-ai deploy with `pair` in TABLE.games); real phones on
  real networks; WebKit in the two-phone check (Chromium only).
- The lab wire re-read (round 1 read every record off the wire; round 2 relies on `trace: false` and check line 10).
- Every bank question at every size (round 1 swept 5 sizes; round 2 looked at 320x568 and the Pixel 7 only).
- Turkish written by the builder, not read by a native speaker. Time per game is an estimate, not measured.
