# Know Each Other: notes

On the main page since 2026-12-23 (`MAIN` in `experiments/experiments/catalog.js`; it left Pocket, `LEFT` in `experiments/small/catalog.js`). Address and saves unchanged.

Served at /pair/. A small game since games PR 725 (graduated from the experiments, 2026-12-02); first slice
2026-11-30, round 2 (two phones, both sides, colours, about you) 2026-12-02, round 4 (owner feedback: one-screen
answers, keep going, stop early, hidden guide, argue it out, other games, follow, club) 2026-12-03, round 5 (owner:
the invite entry, fewer choices per screen) 2026-12-04, round 6 (owner, after real play on two phones: results, status
strip, pause, end hub, argue in step, one name, question bank) 2026-12-04. Design, the screen rule, lab record and pass lines: DESIGN.md.

## 2026-12-21 — lab-5wrd and lab-ymar

Less passing can start at either hand-over with at least two questions left. The next player starts the batch.
The other skips any question they already answered (`sim.js` batch action, `check.mjs` 1b).
The optional score and personality labels default to on (`main.js`, kit settings). The pair title uses both players' guesses.
The individual “Sharp eye” style can apply at both 5/8 and 8/8 (`sim.js` titleFor and cues). No score or style thresholds changed.

## Full notes (2026-12-08, lab-1ewu)

At 30 saved sheets, Keep offers a list with the oldest sheet selected. Each entry shows the person and the time saved.
Cancel returns to the new sheet. Replace saves it in place of the selected sheet. If another tab has replaced that sheet
and the notes are still full, the list opens again. A refused write keeps the selection for a retry.

Of 30 requested replacements, the previous save rule removed the requested sheet in 1 case (the oldest).
The new rule removed it in all 30 and preserved the other 29 in order. In both languages, cancelling kept all 30.
The two-phone simulation and game checks passed before and after (90 of 90).

## Files

- sim.js (was game.js): the rules, no page: draw by details, phases, both-sides picks, score, streak, the end facts,
  cheat-sheet picks, colours, notes format. Runs in Node.
- words.js: every string in English and Turkish; DETAIL: one idea per tag; ANIMALS (24 default names). bank.js (round
  6; was inside words.js) and more.js: the bank of 118 live questions (65 tastes, 22 wishes, 31 light), each with five
  real options and one merged "None of these" (three fixed questions have five and no "none"), an icon, a trait and,
  for tastes and wishes, idea lines in both languages; FUN (16 unscored, five options each); RETIRED ids still resolve.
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
  Round 5 adds `twomains|passself|stalerematch|lowcontrast` (27 in all). Round 6 adds
  `hubrows|nomerge|manyagain|solostart|statefirst|socialover|pausehold` (34 in all).
- screen-rule.js: the screen rule, one source for check.mjs (index.html) and the browser checks (the live page).
- check-harness.mjs: the local server, the real Table class in-process, a phone with the lab and club stood in.
- link-check.mjs: two browser contexts (Pixel 7 EN, 320x568 TR) against the real Table class in-process:
  `SHOTS=<dir> PLAYWRIGHT=<dir with playwright> node experiments/pair/link-check.mjs`. Round 6:
  `MUTATE=pausehold|solostart|latestart|nohold|funsilent` must each fail; `OLD=<folder holding pair/ and kit/ of an
  older commit>` serves that export to the "older page" phone instead of this page on wire 2.
- entry-check.mjs: every way of arriving with `?room=CODE`; `MUTATE=inviteasmake` must fail. `OBSERVE=1` prints what
  each state shows and asserts nothing.
- page-check.mjs: one phone, every screen, 320x568 TR and Pixel 7 EN; `MUTATE=trace|blindkeep|answern|oneidea|
  twomains|selfpass|stale|nobadge` must each fail. Round 6 adds `funsilent|nohold|othername|hubforget|sixrows`.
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
- Round 6, new: `pair:past:v1` `{ v, local: { questionId: [self1, self2, hit1, hit2] }, pairs: { pairId: { questionId:
  [mine, theirs, myHit, theirHit] } } }` (the questions already played, newest last, 400 per list: what "Again" draws
  from and compares with), and `pair:who:v1` `{ v, merged, was: { me, local } }` (the one-time merge of this phone's two
  names; `was` keeps both as they were). `pair:me:v1` and `pair:local:v1` keep their formats; player 1 of
  `pair:local:v1` is now always written with the name and colour of `pair:me:v1`, so an older page finds them.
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

## Round 6 (2026-12-04, owner after real play on two phones)

What was hard to read in the results (item 1), from the round 5 page:
- The reveal showed four small picture cards in two rows. Who picked and who guessed was told only by position and a
  small name; right or wrong was a tick or cross on the card. Nothing said "X picked", "Y guessed" in words.
- The score sat in three places (the dots, the streak line, the score line) and the two lines swapped order.
- The end opened on a bare "18/24" under the title "You read each other 18/24". Nothing said the 24 is guesses (two
  per question), so 18/24 after 12 questions read as a mistake. "Longest run with both right" and "Most in sync on"
  are the game's words, not the players'.
- After the number came a chain (what you found out, about you, a teaser, the sheet, then buttons) with no way back to
  the score.

What changed, per item:
1. Reveal: per player two plain lines ("Ada picked ...", "Bo guessed ..." with "right" or "wrong" in words), one
   verdict line, and the running score in one fixed place ("Right so far: 5 of 8"). End: the number, then "Out of 24
   guesses, 18 were right.", then each player's line, then the list.
2. Just for fun is a panel, not a screen: under the lock status on the wait screen, under the buttons on the
   keep-going card, under the rows on the end hub. It closes itself when the game moves on.
3. Every just-for-fun pick goes to the lab as its own event `fun` `{ q, o, p, ms, ch }` (question id, option id, seat,
   time taken, whether it replaced an earlier pick). One phone shows a row per player. Limit (the kit's lab, not
   changed): a pick made inside a game is in that game's record, so a reload before the game ends loses it, as it loses
   the round records; a pick on the end hub is sent at once.
4. The status strip: on two phones the top of every play screen says what the OTHER player is doing: answering,
   locked in and waiting, on a fun question, reading the result, paused, at the argue card, filling in details,
   choosing what is next (or "wants to keep going"), looking at the score, away, flying through (three locks inside 7
   s), taking their time (40 s on one question), with how many they have locked ("3 of 8") or the run of both right.
   It replaces the wait card's progress line, the keep-going card's line and the "whose turn" band (two phones only).
   Wire: a STATE move (net.js), sent after everything the other phone waits for, at most 150 per game. Away, fast,
   slow and "wants more" are worked out on the receiving phone. No worker change.
5. The pause. Reproduced: Submit, then Pause inside the 260 ms before the answer is committed, held the answer back
   until Resume, and the other phone waited (link-check, `MUTATE=pausehold` restores the old line and the other phone
   never gets the result). Fixed: on two phones a pause never holds an answer back. link.js does not read the pause at
   all, so locks and opens always flowed once sent. Every `paused` guard in main.js was read: the others only stop
   this phone's own drawing and sounds. The other real cause of "her game is locked" is a phone that is asleep or on
   another app: its socket is closed and its answers cannot open (opening them from the table would break the "no
   peeking" rule). For that: the strip says "away", the wait card says the answers open when the other phone is back,
   and the page asks the phone to stay awake while a two-phone game runs (Wake Lock, where the browser allows).
6. Either player can fill in the other's details: a button on the wait screen (once their own are given), "Fill in for
   ..." on the About card, and a row on the end hub. Marked "filled in by ..." on the other phone; what a person enters
   themself always replaces it, and the offer goes away once they have.
7. Again: at most one question the two have played before comes back per game (two once sixteen were played
   together), in place of a question of the same kind, marked "Again: have you learned?" on the question and the
   result, and the result says how each guess went against last time. One phone draws from this phone's history; two
   phones only from questions BOTH phones remember (each sends a sealed bitmap of the bank, PAST). The lab's round
   record carries `again` and `was`. This changes what a seed draws, so the wire version went from 2 to 3: a page on
   the old wire is refused by the table and shown "The other phone runs another version" with Reload (the existing
   path; link-check drives it, once with a real export of fcaa615b through `OLD=`).
8. The end hub: one end screen. The rows (what you found out, gift ideas, argue it out, a just-for-fun question, fill
   in for the other) each come back to it and get a tick; the next unvisited row is the main button, and after all of
   them Play again is. The teaser screen is gone; the About-you ask now comes only before the gift ideas (and from the
   wait screen and the menu). screen-rule.js rule 4: hub rows are counted as rows (at most 5), not as actions.
9. Next games: the pick for the pair and at most two others, each a card with a small picture (the small games' own
   stills, or a main game's smallest preview), the name and a short hook. Paper Pitch is always among them (it is the
   one both phones land in at one table). Follow and "picked for you two" are as before.
10. One "None of these" (ids `<q>.none`; an old `<q>.other` reads as `.none`), five real options on every question.
    Old pages are handled by the wire bump (item 7).
11. Small cues: a play style from how the two played together (gave way in an argue: "peacemaker"; three
    cheers or more: "cheerer"; locks first three times in four: "quick off the mark"), used only where the picks alone
    say "steady". On the sheet a pick chosen at once, or chosen again when the question came back, is ranked first and
    carries one "Small clue: ..." line. Never a number. Lab: event `cues` `{ p, style, clues }` (ids only). Not done:
    the just-for-fun picks and the details a partner filled in do not feed the ideas yet (lab only).
12. Own ideas: "You two both said: ..." on the hub; the run of both right on the strip; a small tick (15 ms vibration)
    on a waiting phone when the other locks; the screen wake lock; a send budget in link.js so status moves can never
    push a socket over the table's 20 writes in 10 s (answers always go; status and push counts only while fewer than
    12 frames went in the last 10 s).
13. The bank, reviewed line by line. Rubric (written before the review): a concrete preference a partner could
    notice; neutral wording; five real, mutually exclusive options; no joke, near-duplicate or opt-out option; fits 320
    px (options up to 22 characters in English, 26 in Turkish; questions aim for 39); tastes lead to one or two
    affordable ideas, the same count in both languages; nothing embarrassing or fight-starting; natural Turkish with
    the same meaning; improve in place, retire only weak or duplicate questions. Counts: 118 live questions (was 113):
    55 kept with only a fifth option added, 56 reworded, 2 replaced (`dishes` by `downpour`, `spoilday` by
    `subscribe`), 5 added; 146 options added, 67 existing options reworded; FUN 15 kept and 1 replaced, each with a
    fifth option. check.mjs `bankProblems` holds the mechanical part of the rubric. Weakest fifth options: `season.between`,
    `spicy.depends`.
14. Argue it out, in step (two phones): one tap invites; the other phone's card opens by itself on the end hub, the
    wait screen and the keep-going card (elsewhere a line with "Open"), and its strip says so. The round starts only
    when the other taps "I'm in": both phones start the same 3-2-1 from the one move that completed the pair, both go
    live within the network's jitter, each sees the other side's count and the bar move while it runs (push counts
    ride the table about every 0.8 s), and the result opens on both. After 6 s without an answer the asker reads "...
    does not seem to be there" and "Never mind" calls it off on both phones. Holding and tapping both push (a held
    button pushes about six times a second); the button says "Hold or tap" and pulses during the countdown. "Give way"
    is on the card; that the other gave way is not sent until the final tally. The card is a panel inside the end hub
    and the keep-going card. Decision: an explicit "I'm in" rather than starting for both at once, because a start
    nobody is looking at was the owner's report. A try that started or was called off is used up (twenty per game, net.js ARGUE_TRIES).
15. One name: this phone's player is one name and colour in both ways to play (`pair:me:v1` leads). The first load
    merges the two old places once (`pair:who:v1`): the two-phone name wins when both were typed, else whichever was;
    the one that lost is kept in `was`. Player 2 on one phone is the name typed there, else the saved partner's, else
    the animal. The site-wide identity (kit, /today/) is not touched. Where it would plug in: `setMyName` and
    `setMyColour` in main.js are the only writers of this game's name and colour.

Turkish, written by the builder, least sure of. Bank: "Söz değil, icraat", "Aheste yürümek", "Sulara basa basa",
"İki çift laf etmek", "Yedide buluşma. Varış?", "Yol gezisindeki rol?", "İçinde kaybolunan dükkân?", "Bir şey yaparken
ilk uzanılan…", "Bir tane daha olsa fena olmaz…", "Keyif için planlanmış bir gün?", "Bayıla bayıla", "Bir denenir",
"Tek hedef kazanmak", "Asıl amaç atıştırmak", "Powerbank hep yanında", "Kendini şımartmak için?". Round 6 lines:
"Tartışarak çözün", "Davet et: {other}", "Boş ver", "Varım", "Eli çabuk", "Tezahüratçı", "ilk o alttan alır, kazanan
da o olur", "acele etmiyor", "devamına karar veriyor", "Yine: öğrendiniz mi?", "İkiniz de aynısını dediniz: {pick}",
"Küçük ipucu: bunu hiç düşünmeden seçti", "{other} orada değil gibi.".

## Open taste calls (owner)

5. Argue variant words and the reveal's tone ("Plot twist: ... wins").
6. How fast the other-games pointer grows (line after the first set, a pick from the third set or game) and the made-up
   "picked for you two" mapping from the pair's trait.
7. The club offer at the end of the second game together (sooner? later?).
8. The emoji set and nudge limits (10 s, 1.5 s). (The hide tick is always on the making phone since round 5.)
9. Round 5: whether a named phone should join an invite with no tap again; dark ink on the coral buttons (white fails
   contrast); menu wording "Names, colours, settings".
10. Round 6: argue starts only after the invited phone taps "I'm in" (the other choice: start by itself after the
    invitation); hold and tap both push, the one who pushes most gives in.
11. Round 6: the status strip's words ("answering", "locked in, waiting", "taking their time", "away", "paused",
    "deciding on more") and that it is always the top line on two phones.
12. Round 6: Paper Pitch is always one of the next-game cards; one pick plus at most two others.
13. Round 6: the end hub's row order (score, each other's answers, argue, just for fun, partner's details) and that a
    done row keeps a tick instead of leaving.
14. Round 6: one repeated question per game from the second game on, labelled "Again: did you learn?".
15. Round 6: the play-style words from cues ("Quick hands", "Cheerleader") and the "Small clue" line on the sheet.
16. Round 6: the old teaser screen before the sheet is gone on two phones (About goes to the sheet).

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

## Verified (2026-12-04, round 6, local only)

- `node experiments/pair/check.mjs`: 90 lines pass; each of the 34 `--mutate=` rules exits 1.
- `link-check.mjs` (Chromium, Pixel 7 EN and 320x568 TR, real Table class in-process, club server mocked): 62 lines
  pass. `MUTATE=pausehold` (the old pause line), `solostart`, `latestart`, `nohold`, `funsilent` each exit 1 on the
  line written for it. `OLD=<export of fcaa615b>` (the real round 5 page on one phone): 62 pass; the old page is told
  "another version" and offered Reload.
- `page-check.mjs`: 30 lines pass; each of the 13 `MUTATE=` cases exits 1. `entry-check.mjs`: 9 pass;
  `MUTATE=inviteasmake` fails.
- `node experiments/kit/check/phone.mjs pair` (WebKit, Chromium): 4 ok. `npm run check:lane`: 417 pass, 0 fail.
- workers/lab-ai was not touched; its tests were not run.
- Screenshots looked at, 320x568 TR and Pixel 7 EN: ask with the strip, strip paused and away, wait with the fun panel,
  reveal, the repeated question and its result, the more card, the hub (plain, ticked, argue inside, fun inside, fill
  card), argue invited / waiting / gone / countdown / live / done, the sheet with the small clue, the menu names.
  Found and fixed: the strip cut off at 320 px (now two lines); the argue invitation ran past the card at 320x568.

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
- Round 6: a phone that is asleep or showing another app cannot send its answer, so the partner still waits for it.
  Nothing on the page can change that without showing an answer early. The strip says "away", the wait card says what
  to do, and the page asks the phone to stay awake during a game.
- Round 6: "does not seem to be there" shows 6 s after an argue invitation with no answer, also when the partner is
  there and slow. Done is hidden while an invitation is open; "Never mind" is the way out.
- Round 6: the repeat memory (`pair:past:v1` and the PAST move) covers the first 160 bank rows. The bank has 118.
- Round 6: a just-for-fun pick made in a game is in that game's final lab record. A reload before the game ends loses
  it (kit/lab.js keeps a run's events in memory). A pick on the end hub is sent at once.
- Round 6: just-for-fun picks and details filled in for the partner do not change the ideas from picks (since
  2026-12-24 the filled-in details stay on the phone and go to no record). Cues (speed, changes of mind, nudges) change the play style and one sheet line, not the gifts.
- Round 6: the pick card's reason line can run to about nine words.
- Round 6: a phone's own answer lives in memory until its LOCK is on the table (link.js keeps `picks` in memory and
  reads them back from the table after a reload; read in the code, 2026-12-04). Submit waits 260 ms, and the LOCK can
  then wait one round trip behind a status move in flight. A reload inside that moment loses the answer and the phone
  asks the question again. The 260 ms part is older than round 6; the status move is new. link-check waits 600 ms
  before its mid-question reload; one run without the wait failed there, on a tree that was being edited.
- Round 6: status moves are held back when a phone has sent 12 frames in 10 s (the table closes a socket above 20),
  so the strip can lag by up to a few seconds during fast tapping. The budget never holds an answer back.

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

- Round 5 WAS run against the deployed table on 2026-12-04 (invite, one-tap join, 8 rounds, nudge, argue, keep going,
  joint stop, hidden guide, dead code, 0 page errors; reported by the coordinator, not rerun here). Still not verified
  for round 5: real phones on real networks; WebKit in the two-phone, entry and page checks (Chromium only); a screen reader reading the answer cards (the attribute is
  checked, not the speech).
- Round 5 Turkish, written by the builder; least sure of: `stepOf` "Adım {n} / {of}", `pairsMore` "Kayıtlı eşler",
  `ownGo` "Kendi oyunumu başlatayım", `startWait`, `passKeep` "{name}, telefon sende kalsın", `st_bad` "Olmadı", `away`.
- The lab wire re-read (round 1 read every record off the wire; round 2 relies on `trace: false` and check line 10).
- Every bank question at every size (round 1 swept 5 sizes; round 2 looked at 320x568 and the Pixel 7 only).
- Turkish written by the builder, not read by a native speaker. Time per game is an estimate, not measured.

- Round 5 addendum: the menu's long 'what stays private' paragraph sits behind a 'What stays private?' line (one tap); the lab's own recording notice stays visible. Turkish 'Neler gizli kalır?' unread by a native speaker.
- Round 6, not verified: the deployed table with wire 3 (no worker change, but not run live); real phones and real
  networks, above all how close the two argue starts are and whether the strip keeps up; the screen wake lock on a
  real device; WebKit in the two-phone, entry and page checks; the 19 options longer than 20 characters at 320 px one
  by one; the new Turkish (lists above) read by a native speaker; whether real players read the new result screen
  faster (no player has seen it).

## 2026-12-14 — the roles heading names who is described (lab-bqfs)

Filling in the other player's details, the roles heading said "Which fit you?". It now says "Which fit Robin?" (`tagsLabelFor`). `check.mjs` 90 passed; `page-check.mjs` 32 passed; the new heading has no assertion of its own. Not changed and waiting for the owner (lab-bqfs): the lab record carries details one player filled in for the other (`about[].by = 'other'`), including the age band.

## 2026-12-24: the About you form stays off the server, and gender picks the gift

Owner: "maybe we can switch to doing the gift thing locally so that tiny PII isn't sent to the server?" and "Gender would
be useful for gift picking, use it." What left the phone before, read in the code: (1) every run's lab record held the
age band, gender and ticks of each player, and of a player described by the other one; (2) on two phones a player's own
details went to the partner sealed, and so did what they filled in for the partner; (3) a player who made an account has
all this game's saves copied to it, as for every game.

- (1) is gone: `labStart` sends the mode, the flow and the number of questions. Records already stored keep the old
  values until they expire (180 days).
- (2) What one player fills in for the other is no longer sent (move 8 is retired). A player's own details still go to
  the partner, sealed with the pair key: both phones draw the same questions from both players' details, and the
  partner's phone needs them for its ideas. The table server relays bytes it cannot read (check 9).
- (3) is unchanged: it is the player's own backup, and dropping these keys would drop names and pairs too.
- A question about something both share ("the kids") is only drawn when both ticked it, so its id in a round record still
  hints at that tick.
- Gender: `GENDERED` in `words.js` (18 ideas, EN and TR), chosen by `detailIds` in `sim.js`. The Turkish has not been read
  by a native speaker.
- A small phone shows one line from details or play style, so what somebody ticked now comes before the play style line.
- Checks: `page-check.mjs` picks each gender on the real page and reads every lab record for the form (known bads
  `gendermute`, `aboutlab`). `link-check.mjs` had stopped passing on `main`: the club calls had changed (`make`, and the
  code in the body of `join`), and Paper Pitch waits for a tap on Join. The game was right in both. `ENGINE=webkit` runs
  either check in Safari's engine.
