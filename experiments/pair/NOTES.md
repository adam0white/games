# Know Each Other: notes

Served at /pair/. A small game since games PR 725 (graduated from the experiments, 2026-12-02); first slice
2026-11-30, round 2 (two phones, both sides, colours, about you) 2026-12-02, round 4 (owner feedback: one-screen
answers, keep going, stop early, hidden guide, argue it out, other games, follow, club) 2026-12-03, round 5 (owner:
the invite entry, fewer choices per screen) 2026-12-04. Design, the screen rule, lab record and pass lines: DESIGN.md.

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
  Round 5 adds `twomains|passself|stalerematch|lowcontrast` (27 in all).
- screen-rule.js: the screen rule, one source for check.mjs (index.html) and the browser checks (the live page).
- check-harness.mjs: the local server, the real Table class in-process, a phone with the lab and club stood in.
- link-check.mjs: two browser contexts (Pixel 7 EN, 320x568 TR) against the real Table class in-process:
  `SHOTS=<dir> PLAYWRIGHT=<dir with playwright> node experiments/pair/link-check.mjs`.
- entry-check.mjs: every way of arriving with `?room=CODE`; `MUTATE=inviteasmake` must fail. `OBSERVE=1` prints what
  each state shows and asserts nothing.
- page-check.mjs: one phone, every screen, 320x568 TR and Pixel 7 EN; `MUTATE=trace|blindkeep|answern|oneidea|
  twomains|selfpass|stale|nobadge` must each fail.
- The machine is shared: one browser check at a time, each under `timeout 600`.

## Storage (AGENTS.md: keys and formats never change)

- Unchanged: `pair:prefs` `{ v, sound, games, names }` (`games` still counts finished games, both modes) and
  `pair:notes:v1`.
- New: `pair:me:v1` (this phone's player and its lock salt), `pair:local:v1` (the two one-phone players: names,
  colours, details), `pair:pairs:v1` (remembered pairs, cap 12), `pair:keys:v1` (a pairing in progress, a day at most).
  Migration: `pair:prefs.names` seeds `pair:local:v1` and `pair:me:v1` once.
- Round 4, new: `pair:hide:v1` `{ v, seen, pairs: [pair ids whose guide is hidden] }`, `pair:filled:v1` (details this
  phone filled in for the other player), `pair:extra:v1` `{ v, argues, clubs: { pairId: CLUBCODE } }`. The flow setting
  goes through kit/settings.js. kit/club.js keeps its own `kit:clubs`.
- Round 5, new: `pair:ui:v1` `{ v, mode: 'one'|'two'|'' }` (the way played last), and in sessionStorage
  `pair:table:v1` `{ v, code, made, hide }` (this tab's table: who made the code and the tick, so a reload keeps them).
  `pair:hide:v1`: the `seen` field is still written and read, and no longer gates the tick.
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

## Round 5 (2026-12-04): what changed

The screen rule (exact, in screen-rule.js): per view, at most 1 main action, at most 3 actions in all (main, plain
buttons, `a.button`, Nudge where the bar shows), at most 3 quiet controls (`.quiet`, `.link`). Not counted: inside a
`.more` area, picks (cards, chips, swatches, argue buttons), toggles that stay (language, sound, settings row, emoji
bar), one-row controls (`.rowCtl`), pause, the notice line, plain text links. Written first (commit e5c06aa5), where it
failed on the old menu, link, wait, more and end.

Per screen:
- Menu: one main button (a saved pair, else the way played last, else Play on this phone), the other way second, one
  "Names, colours, settings" button that unfolds names, colours, the flow setting, sound, About you and the notes.
- Two phones: numbered steps, one showing (name and colour, make or join, share, check, start). Back at the bottom left.
- Invite: its own screen, Join the one main button, "Start my own instead" a quiet link, nothing joined before the tap.
- Wait: Answer the next one is main, with one line of help; the fun question plain; About you a link.
- More: Keep going main, See how you did plain, Argue it out quiet; the other-games pick is a bold text link.
- End: score, then What you found out as the one main button; after it Play again main, sheet and share quiet, club
  and other games under small headings, Menu as Back.
- Notes: Back bottom left, Delete all quiet beside it, a status line, "Another idea" per pick that has one.
- Pass: "<name>, keep the phone" when the holder does not change.

Entry with `?room=CODE`, before (old code, seen with `OBSERVE=1` on the old page) and after:
1. Fresh phone. Before: the setup screen with Make as the main button, Join a small row, no name. After: "You are
   invited to play", an animal name filled in, Join the only main button, no Make; one tap joins.
2. A name, no pair. Before: joined with no tap. After: the same invited screen with the phone's own name; one tap.
3. Paired with the sender. The old link: straight back to the table (unchanged). A new code from the same friend: the
   invited screen; joining makes a second saved pair (known limit, kept: the wire has no stable partner identity, and
   merging by name and colour could hand one pair's hide tick, fills or club to another person).
4. A code nobody is at. Before: Make main on arrival; after Join, "Your code" with Send the link. After: the invited
   screen; after Join "Nobody else is at this code yet." with "Make my own code"; it keeps waiting.
   A full table. Before: "That table already has two phones." with Try again, Play here, Back. After: "That code
   already has two phones." with "Make my own code" (one tap gives a new code at the share step).
   The sender has left. Before: "Waiting for the other phone…". After: "Your friend's phone has left this code." with
   "Make my own code"; it pairs when the sender comes back.
5. Reloads. The maker while waiting, no name. Before: dumped on setup with Make main. After: back at its table, the code
   shown. Joiner or maker mid-game: back on the question, before and after.

Own small improvements: "Link copied." for 4 s at the share step and a notice on Share the score; "Waiting for the
other phone to open the link…" with the code still shown; the way played last is the menu's main button; the maker's
role and tick survive a reload; the hide tick can be unticked; "Waiting for <name> to tap Start."; a version mismatch
offers Reload; Enter in the name field goes on; "<name> · change" instead of a name field on a phone that has a name.

Tracker items (each fix has a check that fails on the old behaviour):
- lab-b0zi (a) Keep and Delete reported success when storage refused: fixed (`blindkeep`). (b) No guard on the input
  trace: fixed, page-check reads every lab record of a finished game, a sheet and a second run (`trace`). (c) Passing
  the phone to its holder: fixed (`passself`, `selfpass`); not moot, every question after the first starts with the
  holder of the one before.
- lab-ecc1 contrast: fixed, dark ink on coral 4.85:1 and a dark coral ring 4.57:1 (`lowcontrast`). "Answer 1..4":
  fixed, `aria-labelledby` (`answern`). Lab recording: `trace: false` adds no click listener, so nothing reads them.
- lab-0x9y the unused second idea: fixed, "Another idea" on kept sheets (`oneidea`). 62 options have one.
- lab-2d20 item 1 fresh rematch: fixed on one phone (`stalerematch`, `stale`); skipped on two phones, where a changed
  draw would give a cached old client other questions for the same seed. Item 2 role badges: a colour dot on each row
  label (`nobadge`); the "face-down card" picture was not built. Items 3 and 4: skipped as asked.

Decisions taken (taste, owner may overrule): a phone with a name also gets the invited screen (one tap) and no longer
joins on arrival; only the most recent pair is on the menu; the privacy line stays on the menu; the other-games pick
and the club button are no longer main buttons; "Make my own code" on a failed join is a plain button, not main; the
step line is hidden outside the five steps.

## Open taste calls (owner)

5. Argue variant words and the reveal's tone ("Plot twist: ... wins").
6. How fast the other-games pointer grows (line after the first set, a pick from the third set or game) and the made-up
   "picked for you two" mapping from the pair's trait.
7. The club offer at the end of the second game together (sooner? later?).
8. The emoji set and nudge limits (10 s, 1.5 s). (The hide tick is always on the making phone since round 5.)
9. Round 5: whether a named phone should join an invite with no tap again; dark ink on the coral buttons (white fails
   contrast); menu wording "Names, colours, settings".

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

## Verified (2026-12-04, round 5, local only)

- `node experiments/pair/check.mjs`: 74 lines pass; each of the 27 `--mutate=` rules exits 1.
- `link-check.mjs` (Chromium, Pixel 7 EN and 320x568 TR, real Table class in-process, club server mocked): 37 lines
  pass, the screen rule read on 32 views. New lines: step 2 with Make the one main button, the hide tick beside the code
  on a phone that never saw a sheet, the maker's waiting line, a fresh invite (Join the only main button, no Make, not
  joined before the tap), the tick staying with the maker, a code nobody is at, Play again and Menu reachable under
  the nudge bar at 320x568.
- `entry-check.mjs`: 9 lines pass (states 1 to 5 and no page errors; after a real join both phones hold mode `two` in
  `pair:ui:v1`); `MUTATE=inviteasmake` fails (3 pass).
- `page-check.mjs`: 22 lines pass (11 per phone, 21 views each under the rule); each of the 8 `MUTATE=` cases exits 1
  (`trace` puts 374 input items in the records).
- `node experiments/kit/check/phone.mjs pair` (WebKit, Chromium): 4 ok. `npm run check:lane`: 365 pass, 0 fail.
- Screenshots looked at: every one-phone screen at 320x568 TR and Pixel 7 EN; menu, menu with settings open, steps 1
  and 2, ask and end also at 320x568 EN and Pixel 7 TR; on two phones at 320x568 TR the share step with the tick, the
  check step, "waiting for Start", wait, the fun question, the menu with a saved pair, the end and its bottom; the
  invited screen at 320x568 TR and EN; the landscape menu (740x360), folded and open. Found and fixed: the name field
  squeezed to four letters beside the colours on a Pixel 7; the landscape menu with settings open ran off to the right.
- Not looked at: the two-phone screens (share, check, wait, more, argue) at Pixel 7 in Turkish and at 320x568 in English
  beyond the invited and check screens; notes and paused at Pixel 7.

## Known limits

- An already-paired friend who joins by a new code makes a second pair entry for the same person (forget one).
- Reopening an old invite link (`?room=`) later puts that phone at the invite table, while the partner's one-tap button
  goes to the pair's own table: they will not meet. Use "Play with ... again" on both.
- check.mjs line 5 now passes when the catalog has no `/pair/` line (the game left the experiments catalog); it still
  fails a line that names a gift.
- The small-games card (experiments/small/catalog.js) says "Two phones or one"; kit/games.json has no description.
  Nothing to change there (read 2026-12-04).
- Kept sheets are headed "About Player 2" when the players kept their animal names (the sheet stores only a typed
  name; older than round 5).
- Round 5: a phone that cleared its storage and opens its own old link is treated as invited (it has no key for the
  code). Old words `names`, `linkTitle`, `paired`, `option`, `choices` are still in words.js.

## Not verified

- Round 4, two-phone browser run did not drive: answer ahead, the just-for-fun card, About you while waiting, filling
  in the partner's details (all covered by check.mjs only). One phone "all in one go" and argue on one phone were
  driven once in a scratch run (320x568, Turkish): pass screen, ask, reveal, keep going, argue intro/live/reveal fit,
  the pusher lost, no page errors; that run is not kept as a check.
- Round 4: the deployed table with wire version 2 WAS checked live on 2026-12-03 (two rounds and a joint stop, 0 page
  errors; reported by the coordinator, not rerun here). Still not verified: the real club server (mocked here); Thumb Duel or other games with
  both phones following (only Paper Pitch was tried); WebKit two-phone; real players' timing; the end card at 320x568 scrolls (Playwright reached its buttons; not tried by hand);
  new Turkish lines not read by a native speaker (unsure: "Minik ip ışıklar", "Şipşak makine", "Kar helvası", "Patiş",
  "zula", "Utanır").

- Round 5 against the deployed table (the round 4 page was, see above); real phones on real networks; WebKit in the
  two-phone, entry and page checks (Chromium only); a screen reader reading the answer cards (the attribute is
  checked, not the speech).
- Round 5 Turkish, written by the builder; least sure of: `stepOf` "Adım {n} / {of}", `pairsMore` "Kayıtlı eşler",
  `ownGo` "Kendi oyunumu başlatayım", `startWait`, `passKeep` "{name}, telefon sende kalsın", `st_bad` "Olmadı", `away`.
- The lab wire re-read (round 1 read every record off the wire; round 2 relies on `trace: false` and check line 10).
- Every bank question at every size (round 1 swept 5 sizes; round 2 looked at 320x568 and the Pixel 7 only).
- Turkish written by the builder, not read by a native speaker. Time per game is an estimate, not measured.

- Round 5 addendum: the menu's long 'what stays private' paragraph sits behind a 'What stays private?' line (one tap); the lab's own recording notice stays visible. Turkish 'Neler gizli kalır?' unread by a native speaker.
