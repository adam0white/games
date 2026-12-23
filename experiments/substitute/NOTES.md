# The Substitute

Coach three-a-side footballers who sometimes ignore your drawn play. The five
players are Human Framework (HF) people who decide for themselves. Big-leap lane.

## Run

- Page: `experiments/substitute/` (three.js from `../kitchen/vendor/r187`).
- Gate: `node experiments/substitute/check.mjs` (about 28 s of CPU; it runs `season-check.mjs` and `page-check.mjs` too). `CHECK_ALL=1`
  asks HF again for every stored answer instead of a sample of about 210, and
  searches blind scripts on all six sides instead of two.
- After any change to rules, briefings or bots: `node experiments/substitute/build.mjs`.
  It rewrites `answers.js` (HF's answers for every moment the check meets, asked
  live). A stale file fails the check. `build.mjs pieces` also searches set pieces
  anew and rewrites `pieces.js`: not for a rule change, saves keep solved puzzles by number.
- `?auto=1` plays the first match through real clicks with the careful coach and
  sets `body[data-auto=won]`. It skips sound, saves and recording.
- `page-check.mjs` runs the real `main.js` in Node on a stand-in browser
  (`page-stub.mjs`). `check.mjs` runs it last. It sees no layout and no picture.
- `club.js` (pure): the save, merging two tabs, crediting a match, `carry()` (the one rule for hearts,
  grudges and traits between matches; the page and `season-check.mjs` both use it), the talk, the orders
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
- Shot clock (`CLOCK`, `s.poss`, 2026-12-22): the side that ends four plays in a row
  with the ball and no goal gives it to the other side in the same lane (event `late`).
  Nobody moves, no heart is lost. A steal, a goal and half-time empty the count. No whistle
  on the last play before half-time (kick-off follows anyway). Both sides; not in puzzles.
  Shown as four dots on a plate over the top of the pitch, in the forecast and in the pitch's text.
- Covering defender (`covers()`): when we have the ball, a defender away from it, whose man
  is on row 2, makes for his goal line half the time. Own hash, so the other draws
  did not move. The arrow shows it before the orders. Not in puzzles.
- Legs (⚡): a move costs 1 (sprint 2). Legs return only on the bench (+1 a
  play) and at half-time (+1). Three legs each, Ela five.
- Trust (♥ 0..3, sent to HF as trust .1/.3/.6/1): a call the player turned
  down costs 1 ("not heard"). A goal from your call gives 1 to the scorer and
  to the passer. Calling what a wanting player wants gives 1, once a match.
  A followed call that loses the ball costs 1. Taking off a fresh player costs 1.
  A Breather at ♥0 gives 1 and uses a sub. HF answers it as an order of its own: a player who wants
  a shot or a dribble refuses with that reason, does that instead, and no sub is spent.
- Three subs a match. The bench restores legs and ends a grudge.
- Gifts and reasons to say no (`people.js`): Efe long shot / wants his goal,
  Nil passes never cut / wants to dribble, holds grudges, Umut shields / wary
  until ♥♥, Kaan sprints two rows / stops at one ⚡, Ela five legs / never fouls.
  HF gets principles `spent`, `snub`, `foul` and needs esteem, autonomy, safety, leisure.
- HF only: `people.js` builds the briefing, `kit/people/hf.js` `ask()` answers,
  the sim does what the answer says. `answers.js` is a store of those answers.

## Modes and things to earn

- Season: six opponents in the order of `season` in `sim.js` (places in `teams`, which must
  never be reordered: the daily picks by index). Trust, grudges, line-up and traits carry between matches.
  Overnight ♥♥♥ becomes ♥♥ and ♥0 stays ♥0. A match you scored in leaves a grudge: Nil at Efe if he scored
  most, else Efe at whoever did.
- Dressing room (2026-12-22): every season match starts there once one has ended. Five players, each with
  one true line about the last match (`notesOf`), and one talk: a heart (up to two) or a grudge. The talk is
  given at Kick off; Menu keeps it waiting. Not after a puzzle or a daily.
- Second leg (places 6..11, `leg:2` in the record): opens when all six are beaten, after an ending screen (an old
  save with six beaten goes straight in). Each side starts a goal up. One challenge a match for a star (`dares`).
  `conceded()` leaves the first goal out of the points, the clean-sheet trophy and the Brave trait.
- Brave (Umut's trait) was "never wary". It took away his only reason to say no and the coach who assumes yes won
  98 to 100% late in the season. Now he stays wary of their goal line only.
- Puzzles (`pieces` in code): 12 real match positions, "score within 2 plays", one sub. Each
  fails for the usual play and for the obeys-assumed coach. Ordered by the
  share of first plays that still score: 18% down to 2%.
- Daily: one fixture per UTC date (seed and opponent from two hashes of the
  day), fixed squad, no traits. Seven days of 2027 are pinned in the check. To
  add an opponent, append and add a `TEAM_STEPS` step; never reorder `teams`.
  Careful coach over 360 days: 320 wins (sunday 61/0/0, bus 51/0/0, hounds
  48/2/1, foxes 60/2/6, mirrors 47/18/3, crown 53/0/8).
- Earned: 5 traits (one per player), 9 trophies, 6 stars, 5 kit colours by trophy count.
  Traits count season matches only.
  Squad room: line-up swap, trust, grudges, traits, kits, cups.

## Gate numbers (check.mjs, 100 seeds each, same start per coach, W/D/L)

| opponent | first order | ignores no | only Play it | assumes yes | asks first | gap | sits on lead |
|---|---|---|---|---|---|---|---|
| sunday | 0/0/100 | 0/25/75 | 0/21/79 | 66/34/0 | 100/0/0 | 34 | 91/9/0 |
| bus | 0/0/100 | 0/4/96 | 0/1/99 | 50/38/12 | 93/4/3 | 43 | 100/0/0 |
| hounds | 0/0/100 | 0/7/93 | 0/4/96 | 31/26/43 | 94/3/3 | 63 | 94/6/0 |
| mirrors | 0/0/100 | 0/5/95 | 0/4/96 | 45/41/14 | 88/10/2 | 43 | 96/4/0 |
| foxes | 0/0/100 | 0/5/95 | 0/1/99 | 48/25/27 | 84/6/10 | 36 | 97/3/0 |
| crown | 0/0/100 | 0/5/95 | 0/4/96 | 48/0/52 | 80/12/8 | 32 | 80/20/0 |

- First order (`careless`): the first order in the list. Ignores no (`usual`): the regular plan,
  whatever the players answer. Only Play it (`press`): the orders the page has chosen (`preset`: the regular
  plan with each refused order replaced by one the player accepts; until the first season win the first
  play keeps Nil's refused pass, to teach it). These three hardly defend: they show that a match
  needs thought, not that the players matter.
- Assumes yes (`obeys`): looks one play ahead, pictures everyone doing as told. Asks first (`careful`):
  the same search with the real answers. Their gap is the evidence that the players matter.
- Sits on lead (`keep`): asks first until he leads, then keeps the ball, avoids their shot, does not score.

Press lost 67 to Sunday before the covering defender, 79 with it (302 of 400 on seeds 101-500).
The shot clock plays no part: that bot never keeps the ball four plays. The cause is on the
screen before the whistle: the red arrow drops onto the runner and the chosen orders ignore it.

Carried seasons (`season-check.mjs`, 60 seasons, 120 for assumes yes + talk; wins % by place, first leg then second):

| coach | first leg | second leg |
|---|---|---|
| asks first + talk | 100 98 98 98 100 100 | 100 100 98 100 97 100 |
| assumes yes + talk | 54 53 44 49 40 50 | 61 46 45 55 50 59 |
| assumes yes, no talk | 57 25 8 15 17 13 | 8 2 3 2 3 2 |
| assumes yes + talk, each match again until won | 56 21 34 33 49 58 | 60 40 46 40 43 54 |
| assumes yes, the carry rule before this (20 seasons) | 45 65 75 85 90 85 | 100 70 85 95 95 100 |

Asserted: asks first at least 70 and 20 above assumes yes at every place, and assumes yes at least 40 from the second
match on. That last one is for matches played once: a coach who repeats each match until he wins falls to 21 at the Bus.
Second leg with a fresh squad: asks first 95 80 93 88 77 78, assumes yes 67 27 20 17 25 12.
Stars, share of asks-first wins that meet the challenge without trying: 57 57 49 50 24 60% (asserted 5 to 80). Tried and
dropped: win without a sub (0%), a grudge ended by a pass (0 to 1%), no goal let in (97 to 100%).

Season order over 500 seeds, careful wins %: sunday 100.0, bus 92.8, hounds 92.4, mirrors 87.8,
foxes 83.0, crown 80.8. Asserted: never up by more than 2 points from one to the next. Bus
and Hounds are level for careful; Hounds is third because the obeys coach wins 35% there and
51% against the Bus. The Foxes' habit became mix, mix, jockey so that the Crown is the hardest.

Also asserted: a tester's opening called blind scores in at most 85 of 100 seeds (58 to 79, was 99 to 100),
and so does the best three-play script the search finds (scripts that score on seed 1, 2 or 3, no change, no
Breather). The first aim, no script that scores on all 12 of seeds 1-12, holds on five sides and
fails on Hounds: 189 scripts do, before and after these rules. The best of them gets 79 of 100.
No possession over four plays. Mean longest run of plays with no goal, cut, tackle, block, foul or
whistle: careful 2.1 to 3.0 (limit 3.2; was 3.8 to 4.9), keep 3.2 to 3.3 (limit 4; was 6.5 to 8.2).

By third of the match (plays 1-5, 6-10, 11-14; the check prints each side), in the asks-first coach's positions:
what the assumes-yes coach would call differs in 29 to 62%, a player turns it down in 31 to 60%,
and 10 to 28% of all orders on offer are turned down.

Also asserted: on the first play of the first match (100 seeds) Nil refuses the
usual pass to Efe (`norm:snub`) and names her own pass; every finished run
(3985) replays exactly from its saved JSON (season, carried start, set pieces,
dailies); HF controls flip when the cause is removed.

## Weak points (read before retuning)

- Sitting on a lead still works. The target was that `keep` wins at least 15 fewer than careful;
  it wins 80 to 100. A coach who reads the whole forecast can defend any lead one play at a time.
  The clock only makes something happen meanwhile. Tried without success: the side behind goes
  all out, a free step for the side that gets the ball, three dots for the leader, a cover
  chance per side. The next idea must act on more than one play at a time.
- The Breather is almost never on offer to a coach who asks first: 4 of 8,400 plays; 35% for the
  coach who assumes yes (measured before the shot clock).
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
  has what the careful coach has: 100, 93, 94, 88 wins on the first four sides of the season.
- Opponent settings came from a random search (scratch script, not kept).

## Storage and kit

- `substitute:club` holds one JSON save. `open:{season,pieces,daily}` is the match in
  progress of each mode; the old single `current` is moved into its mode on load.
  Before each change the page reads the save again and merges it: counts take the
  higher, lists the union, hearts and grudges come from the higher `seed`.
  A season match with a lower `seed` than the save was already ended in another tab: it is
  neither credited nor kept. If two tabs play different season matches at once, only the first to end counts.
- Matches are stored as `v:2` since the shot clock; the club save around them stays `v:1`. A
  half-played season or daily match with `v:1` is dropped on load and the menu says so once. A `v:1`
  puzzle goes on: neither rule applies there. A match finished under the old rules whose end card
  was never reached is dropped too, so that one win is not credited.
- `clockTold`: the shot clock tip was shown. Someone with wins from before the clock gets it once.
- `beaten` holds the ids of beaten sides. The old `unlocked` (a count in the order of `teams`)
  is turned into ids on load and removed; `opened` keeps the side that was next, so nothing locks again.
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
- The shot clock plate, its warning, the notice about a removed match and the new season order ran
  only in the stand-in browser. By the CSS the plate is 16px high at the top edge and adds no row.
- Ela's refusal to foul leaves her holding, which stops nothing; the new option is the bench.
- Puzzles are all two plays long and none starts with a grudge.
- `answers.js` holds 2528 moments (197 kB before compression). A position outside them asks HF live in the
  page (about 17 ms each on a desktop; not timed on a phone).
- Dressing room, ending and second leg ran only in the stand-in browser. By the CSS their main button sticks to the
  bottom of the screen; with long notes the five cards scroll behind it at 360x640. The five figures of the ending are plain CSS.
- For the coach who asks first the second leg with a carried squad is not harder than the first: earned traits and
  trust outweigh the goal. It is harder only for a fresh squad.
