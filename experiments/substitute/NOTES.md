# The Substitute

Coach three-a-side footballers who sometimes ignore your drawn play. The five
players are Human Framework (HF) people who decide for themselves. Big-leap lane.

## Run

- Page: `experiments/substitute/` (three.js from `../kitchen/vendor/r187`).
- Gate: `node experiments/substitute/check.mjs` (about 5 s idle). `CHECK_ALL=1`
  asks HF again for every stored answer instead of a sample of about 220.
- After any change to rules, briefings or bots: `node experiments/substitute/build.mjs`.
  It rewrites `pieces.js` (set pieces found by search) and `answers.js` (HF's
  answers for every moment the check meets, asked live). A stale file fails the check.
- `?auto=1` plays the first match through real clicks with the careful coach and
  sets `body[data-auto=won]`. It skips sound, saves and recording.
- `page-check.mjs` runs the real `main.js` in Node on a stand-in browser
  (`page-stub.mjs`). `check.mjs` runs it last. It sees no layout and no picture.
- `club.js` (pure): the save, merging two tabs, crediting a match, the orders
  chosen for you, heart changes, the last play's picture, small timing rules.

## Rules (all in `sim.js`, pure, runs in Node)

- Three lanes, four rows. Row 0 is our goal line. A player keeps a lane.
  A match is 14 plays, half-time after 7. Most goals wins. A draw is not a win.
- One idea: two players on the same row of a lane mark each other. A marked
  carrier loses the ball. A pass to a marked player is cut out. A shot from
  their two rows scores if the shooter is not marked. Same for them at our end.
- Each play: their move is shown first (red arrows). Their carrier has one to
  three ready moves and takes the first you leave open. You give each of your
  three one order; each shows the player's real answer before the whistle.
  It resolves with no dice: foul, shots, moves, pass, tackles.
- Legs (⚡): a move costs 1 (sprint 2). Legs return only on the bench (+1 a
  play) and at half-time (+1). Three legs each, Ela five.
- Trust (♥ 0..3, sent to HF as trust .1/.3/.6/1): a call the player turned
  down costs 1 ("not heard"). A goal from your call gives 1 to the scorer and
  to the passer. Calling what a wanting player wants gives 1, once a match.
  A followed call that loses the ball costs 1. Taking off a fresh player costs 1.
  A Breather at ♥0 gives 1 and uses a sub.
- Three subs a match. The bench restores legs and ends a grudge.
- Gifts and reasons to say no (`people.js`): Efe long shot / wants his goal,
  Nil passes never cut / wants to dribble, holds grudges, Umut shields / wary
  until ♥♥, Kaan sprints two rows / stops at one ⚡, Ela five legs / never fouls.
  HF gets principles `spent`, `snub`, `foul` and needs esteem, autonomy, safety, leisure.
- HF only: `people.js` builds the briefing, `kit/people/hf.js` `ask()` answers,
  the sim does what the answer says. `answers.js` is a store of those answers.

## Modes and things to earn

- Season: six opponents in measured order (below). Trust, grudges, line-up and
  traits carry between matches (trust is pulled to 1..2 overnight).
- Puzzles (`pieces` in code): 12 real match positions, "score within 2 plays", one sub. Each
  fails for the usual play and for the obeys-assumed coach. Ordered by the
  share of first plays that still score: 18% down to 2%.
- Daily: one fixture per UTC date (seed and opponent from two hashes of the
  day), fixed squad, no traits. Seven days of 2027 are pinned in the check. To
  add an opponent, append and add a `TEAM_STEPS` step; never reorder `teams`.
  Careful coach over 360 days: 319 wins (sunday 61/0/0, bus 51/0/0, hounds
  50/1/0, foxes 60/0/8, mirrors 44/21/3, crown 53/0/8).
- Earned: 5 traits (one per player), 8 trophies, 5 kit colours by trophy count.
  Traits count season matches only.
  Squad room: line-up swap, trust, grudges, traits, kits, cups.

## Gate numbers (check.mjs, 100 seeds each, same start per coach, W/D/L)

| opponent | careless | usual | obeys-assumed | careful | gap |
|---|---|---|---|---|---|
| sunday | 0/0/100 | 0/7/93 | 68/18/14 | 100/0/0 | 32 |
| bus | 0/0/100 | 0/0/100 | 50/44/6 | 99/1/0 | 49 |
| hounds | 0/0/100 | 0/2/98 | 34/24/42 | 96/2/2 | 62 |
| foxes | 0/0/100 | 0/0/100 | 60/17/23 | 91/6/3 | 31 |
| mirrors | 0/0/100 | 0/0/100 | 45/43/12 | 85/13/2 | 40 |
| crown | 0/0/100 | 0/0/100 | 46/0/54 | 75/17/8 | 29 |

Usual = the regular coach's play, refusals and all. The page drew that play
until 2026-12-22. It now replaces each refused order by one the player accepts
(`preset`); until the first season win, the first play of a match keeps Nil's
refused pass, to teach it. Pressing Play every time then gives, W/D/L in 100: sunday
0/33/67, bus 0/1/99, hounds 0/4/96, foxes 0/1/99, mirrors 0/7/93, crown 0/8/92
(scratch run; the gate asserts only that no chosen order is refused).
Careless = first legal order for everyone. Obeys-assumed = the careful coach's
one-play search with every player pictured doing as told. Careful = the same
search with the real answers. Asserted ladder order: careful wins never rise.

Middle of the match, in the careful coach's positions, by third (plays 1-5,
6-10, 11-14). "Turned down" = a player would not do what the obeys coach calls.

| opponent | obeys play differs % | obeys play turned down % | orders on offer turned down % | quiet run, mean / longest |
|---|---|---|---|---|
| sunday | 44, 38, 81 | 45, 39, 81 | 13, 14, 26 | 3.6 / 9 |
| bus | 44, 35, 54 | 45, 38, 60 | 12, 12, 27 | 5.1 / 13 |
| hounds | 42, 35, 53 | 42, 38, 53 | 10, 11, 26 | 5.7 / 13 |
| foxes | 35, 27, 32 | 35, 27, 35 | 12, 10, 18 | 6.3 / 13 |
| mirrors | 47, 36, 55 | 45, 39, 55 | 10, 12, 30 | 4.8 / 12 |
| crown | 37, 53, 66 | 34, 47, 67 | 10, 13, 23 | 4.3 / 9 |

Also asserted: on the first play of the first match (100 seeds) Nil refuses the
usual pass to Efe (`norm:snub`) and names her own pass; every finished run
(2785) replays exactly from its saved JSON (season, carried start, set pieces,
dailies); HF controls flip when the cause is removed.

## Weak points (read before retuning)

- The Breather is almost never on offer to a good coach. 600 matches each, 8,400
  plays (2026-12-22, scratch run, after the change on the bench): careful 4 plays,
  0 of 4 refused; obeys-assumed 2,946 plays (35%), 8 of 3,224 offers refused, all
  by Efe. The usual coach, who ignores every no: 7,800 plays, 1,004 of 15,608
  refused, all by Nil. Pressing Play on the chosen orders: 1,261 plays, 100 of
  1,269 refused, all by Nil.
- Before the "not heard" rule the gaps were 27, 27, 10, 23, 3 and 7 points.
  That rule (a turned-down call costs ♥; at ♥0 HF defers effort to "hold") is
  what makes ignoring the players cost 29 to 62 points.
- At ♥0 every order with effort reads "→ Hold". The way out is the Breather
  order (2026-12-22): offered only at ♥0, the player stands still one play, gets
  one ♥ back, and it uses one of the three subs. With no subs left there is none.
  Tried and dropped: a free breather (any Hold at ♥0, or once a match each) made
  the careful coach win 100 of 100 on all six sides and cut the gaps to 9..30.
- Quiet runs: the assert allows a mean longest run of 7 plays (it was 6, and
  Hounds at 6.2 and Foxes at 6.3 failed it). The longest single run is 13 of 14.
- The forecast line shows the exact result of the play. A person who reads it
  has what the careful coach has: 100, 99, 96, 91 wins on the first four sides.
- Opponent settings came from a random search (scratch script, not kept).

## Storage and kit

- `substitute:club` holds one JSON save. `open:{season,pieces,daily}` is the match in
  progress of each mode; the old single `current` is moved into its mode on load.
  Before each change the page reads the save again and merges it: counts take the
  higher, lists the union, hearts and grudges come from the higher `seed`.
  A season match with a lower `seed` than the save was already ended in another tab: it is
  neither credited nor kept. If two tabs play different season matches at once, only the first to end counts.
- Undo of a change on the bench brings back the three orders from before it, so orders
  picked after the change are lost. Start new on a match that is already over shows its end card first.
- Also `substitute:set:sound|motion|pace|arrows|kit`
  (kit/settings.js). Kit-wide keys it touches: language and music.
- Kit modules: seed, daily, save, i18n, lang, settings, lab (slug `substitute`),
  audio, fx, screens, pause, zoom, home, tomorrow, took, people/hf.

## Not verified / no person has played

- No person has played this. Fun, pacing and whether the refusals feel fair
  are untested. All balance numbers come from three bots that look one play
  ahead; a person may find a line they miss.
- The repairs of 2026-12-22 (layout of the end card, tips under the pitch, name tags
  under the feet, numbers on the red arrows, focus) ran only in the stand-in
  browser. Nobody has seen them on a screen. The list below is from before them.
- Looked at in Chromium at 360x660 and 740x360: menu, play, a pass in flight, end
  card, squad room, a puzzle, a daily, Turkish. Never looked at: a goal or a loss
  as it plays, real phones, Safari, Firefox, a screen reader, sound by ear.
- At 360x640 the play screen overflowed by 4 px. Turkish was not read by a native speaker.
- Holding everyone while ahead (bot test): 100 of 100 against Sunday Legs (they
  equalise, you score again), 16 to 30 against the rest. Keep-ball passing untested.
- Ela's refusal to foul leaves her holding, which stops nothing; the new option is the bench.
- Puzzles are all two plays long and none starts with a grudge.
- `answers.js` holds 1121 moments. A position outside them asks HF live in the
  page (about 17 ms each on a desktop; not timed on a phone).
- Season balance with carried trust and traits is not measured; the gate uses a fresh squad.
