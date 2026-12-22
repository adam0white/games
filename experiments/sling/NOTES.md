# Seed Sling

Sling seeds from flower to flower until every patch blooms. A portrait page with no build step. All of it is in this folder.

- `sim.js` every rule, on a fixed 1/60 s tick in a 360×560 world. No browser state, no `Math.random`, no clock.
- `page-notes.js` page-only reading of a flight (why a seed did not take, the practice garden, bests). The Worker does not import it.
- `levels.js` the 24 gardens as data. `routes.js` one searched par route per garden (written by the bots).
- `main.js`, `index.html`, `words.js` the page: drawing, input, sound, saves, English and Turkish.
- `bots.mjs` rule probes and scripted players. `check.mjs` the page in real browsers.

## What the player does

Press anywhere and pull back; a dotted arc shows the flight; let go. A press on a flower slings from that flower.
Every flower grown can sling. The garden is won when every glowing patch has a flower. The pouch is finite: when it
is empty with patches still bare, the garden is lost. Par is the fewest throws a search found; 3 stars at par, 2 at
par + 1, 1 above that.

What the 24 gardens add, in order:

| Garden | New thing | Measured choice (see Evidence) |
| ---: | --- | --- |
| 1 | pull and let go; two patches | none |
| 2 | every flower slings | none |
| 3 | the pod: a seed on it blooms every patch in its ring | pod first 2 throws, patch by patch 5 (the whole pouch) |
| 4 | tap a flower to sling from it; water | none: aim only |
| 5 | water and thorns take a seed, stone bounces it | none: aim only |
| 6 | walls bounce seeds | none: aim only |
| 7 | wind: the arc sways, let go when it lands right | none: timing only |
| 8 | a pod sets off another pod | pods first 2 throws, closest first 5 |
| 9 | the acorn: breaks twig fences, ignores wind | none: the fence needs the acorn |
| 10 | the bird eats seeds on its line | none: timing only |
| 11 | the lily: an extra flower that costs a seed | not measured |
| 12 | the puff: floats much higher, the wind shoves it | none: the high patch needs a puff |
| 13 | a pod behind a bird | pod first 2 throws; closest first loses |
| 14 | the thistle: after each throw it takes the patch it ringed; only an acorn or a pod clears it | the ringed patch first 4 throws, most-blooms-first 5 |
| 15 | the bee carries a seed along its arrow | none |
| 16 | an acorn on the thistle's root ends it | closest first loses |
| 17 to 24 | no new pieces: the pieces above in pairs and threes | the two plans end differently in all eight; closest first loses five |

Twelve of the 24 gardens have a measured choice of order. The other twelve are single-piece lessons where the
skill is aim or timing, with the pouch as the cost of a miss.

Today's garden: nine patches from the UTC date, up to two pods, wind on about two days in three, a bird, thorns. Built from the date
alone, checked by the solver before it is shown, with a shared board (read after a daily win, write only on the Share
button, `{id, n, s, r, p}`, score `1,000,000 - seeds × 1,000 - seconds`). Since 2026-11-30 the board is today's
(`sling-daily`): it starts empty each UTC day and shows three labelled bots.

Board, tickets, proof and bots (2026-11-30; full text in `workers/lab-ai/README.md`, "Sling's daily board and its proof"). The board
refuses a score without a run ticket: a device that has shared before sends `{start: true, r}` when today's garden starts, and
Share sends the score with that `r` and `p = { d, t }`, the throws as `[tick, flower, kind, dx, dy]` (`proof.mjs`; `fling` rounds
the pull to 1/100 before it reaches the rules). The server replays them with this `sim.js` and takes the score only if they win
with the same seeds and no fewer seconds than the ticks allow. A device's first Share posts nothing: it saves the name. The three
bots (`policies.mjs`) follow the route the build found; pages number people only and tag a bot.

Keys: arrows aim, Space slings, F cycles flowers (Tab then Enter picks one and returns focus to the garden), 1 2 3 pick a seed, R restarts, P or Escape pauses.

## Rules worth knowing before changing anything

- Gravity 650 units/s², pull gain 5.2, pull capped at 100 units. Patches are crossed from above only.
- Seed kinds (`KINDS` in sim.js): dandelion `g 1, wind 1, gain 1`; acorn `g 1, wind 0, gain 0.86`, breaks twig
  fences, clears a thistle patch and blooms it, ends the thistle on its root, birds leave it; puff `g 0.4, wind 2.2,
  gain 0.8` (rises about 333 units at full pull; the dandelion 208, the acorn 154).
- A pod schedules a burst every 9 ticks for each open patch inside its ring; a pod inside the ring bursts too. A
  burst clears a thistle patch.
- The thistle marks the open patch nearest to any of its plants and commits to that throw. It throws after the
  player's throw has settled, even when the player bloomed that patch first (the throw is then wasted). A dandelion
  or puff landing on a thistle patch or the root is lost. With a thistle patch on the board and no acorn and no
  usable pod left, the garden is lost at once ("overgrown") instead of letting the player throw seeds at nothing.
- Wind follows the garden's tick, also while the player waits. The arc is drawn from the rules for the present tick.
- Difficulty scalars come from one gradient, `tune(progress)` = `grade(progress, 6)` from `kit/curve.js`, with
  floors: patch width ×1 → ×0.6 (never under 30 units), spare seeds 3 → 2 (never under 2; a garden can add one with `more`), wind 16 → 64 units/s², bird crossing
  520 → 300 ticks, arc dots 46 → 9. The daily garden sits at the last garden's progress.

## Saves

- `sling-save` is written exactly as before the rebuild: `{v, stars[15], best, days, sound, look, level, runs}`.
  `stars` and `level` belong to the fifteen lessons the game had before and are never changed again.
- `sling-gardens` (new key): `{v:1, g:[24 star counts], at}`. `at` is the furthest garden reached. A player whose
  old save had reached lesson n finds the first n + 1 gardens open; their old stars stay where they were and do
  not count on the new gardens, because the gardens are different.
- `sling-name`, `sling-board-id`, `sling:hint` unchanged. Settings are stored by the kit under `sling:set:<id>`.
- A finished save: every entry of `g` in `sling-gardens` is 1 or more and `at` is 23.
- `sling-bests` (new key, 2026-12-22): `{v:1, g:{<garden key>: [seeds, seconds]}}`, fewest seeds then shortest time, keyed by the
  garden's name in levels.js. Practice never writes it. Nothing else reads it.

## Settings (kit/settings.js, each recorded in the run's start)

| Setting | Values | Default | What changes |
| --- | --- | --- | --- |
| Aim arc `guide` | auto, full, short | auto | auto shortens the arc along the gradient (46 dots → 9); full always; short always 9 |
| Flight `pace` | steady, quick | steady | quick runs flights 1.35× faster; a held press hurries a flight ×3 (not today's garden) |
| Pouch `pouch` | tight, roomy | tight | roomy adds two dandelions to every garden; stars still count from par |
| Practice `help` | off, wide | off | wide: patches ×1.5 about their centres and the whole arc; no stars, best, unlock or home win; never today's garden |
| Light, Sound | dawn/dusk, on/off | dawn, on | kept in `sling-save` as before; changes recorded |

## Pass lines and evidence from the rebuild (2026-11, compressed)

Lines written before measuring: an idle player and a one-throw player finish nothing; the pouch empties and the garden is lost;
every garden has a stored par route found over throws that survive a 3-unit slip (and 8 ticks late where wind or a bird is);
a random player loses over 90% of runs; a careful thumb (±3) finishes every garden at least 80%, a clumsy one (±7) the first
three at least 85% and none under 30%; the two plans end differently in at least 8 gardens. Page: first garden inside 15 s of
play, gardens 1 to 3 in the first minute; everything on screen at 320×568, 390×844, 768×1024, 1280×720 in both languages.

`node experiments/sling/bots.mjs` (211 checks on 2026-12-22, all pass; minutes on a loaded machine). `--mutate`, `--off pods`,
`--off pouch` each fail checks and exit 1.

| Garden | Par | Pouch | Careful ±3 | Clumsy ±7 | Clumsy stars | Most-blooms-first | Closest-first | Pods as plain soil |
| ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| 1 first | 2 | 5 | 100% | 100% | 2.3 | 2 won | 2 won | |
| 2 step | 3 | 6 | 100% | 95% | 1.8 | 3 won | 3 won | |
| 3 burst | 2 | 5 | 100% | 100% | 2.5 | 2 won | 5 won | 5 won |
| 4 pick | 4 | 7 | 100% | 90% | 1.7 | 4 won | 4 won | |
| 5 stone | 3 | 6 | 100% | 90% | 1.7 | 3 won | 3 won | |
| 6 wall | 5 | 8 | 100% | 70% | 1.6 | 5 won | 5 won | |
| 7 wind | 3 | 6 | 100% | 90% | 1.8 | 3 won | 3 won | |
| 8 chain | 2 | 5 | 100% | 95% | 2.6 | 2 won | 5 won | 5 lost |
| 9 acorn | 4 | 7 | 100% | 90% | 1.9 | 4 won | 4 won | |
| 10 bird | 4 | 7 | 100% | 65% | 2.0 | 4 won | 4 won | |
| 11 lily | 4 | 7 | 100% | 70% | 1.8 | 4 won | 4 won | |
| 12 puff | 3 | 6 | 100% | 60% | 2.0 | 3 won | 3 won | |
| 13 exam | 2 | 4 | 100% | 90% | 2.2 | 2 won | 4 lost | 4 lost |
| 14 thistle | 4 | 7 | 100% | 55% | 1.1 | 5 won | 4 won | |
| 15 bee | 3 | 5 | 100% | 85% | 2.4 | 3 won | 3 won | |
| 16 race | 6 | 8 | 100% | 60% | 2.1 | 6 won | 4 lost | |
| 17 fence | 3 | 5 | 100% | 80% | 2.0 | 4 won | 5 won | 5 won |
| 18 gust | 2 | 4 | 100% | 40% | 1.9 | 2 won | 4 lost | 4 lost |
| 19 flock | 4 | 6 | 95% | 40% | 1.8 | 4 won | 6 lost | 6 lost |
| 20 siege | 6 | 8 | 100% | 45% | 1.4 | 6 won | 4 lost | 7 won |
| 21 hive | 3 | 5 | 100% | 70% | 1.8 | 3 won | 5 lost | 5 lost |
| 22 cross | 5 | 7 | 100% | 35% | 1.7 | 5 won | 6 won | |
| 23 thicket | 6 | 8 | 90% | 40% | 2.0 | 6 won | 7 won | 8 won |
| 24 full | 5 | 9 | 100% | 40% | 1.0 | 6 won | 9 lost | 9 lost |

The thumb players follow the par route with every pull off by up to 3 or 7 units on each axis, and plan again with
the greedy guide after a miss. They measure how much a slip costs, not how a person plays. Clumsy thumb: first
eight gardens average 91%, last eight 49%. The two plans end differently in 12 gardens; closest-first loses 7.
With pods switched to plain soil every one of the 10 pod gardens costs more seeds and 6 are lost.
Lines that moved: the careful and clumsy floors failed for the puff, the thistle and the last garden; the gardens changed (spare
floor 1 → 2, a second puff, one more dandelion), the lines stayed. Review after the rebuild fixed: the wind sock's direction, a
thistle ring on a patch its throw could not reach, the hand staying on a spent seed kind, silent landings, quick pace scoring
higher on the board. Left: gardens 9 and 12 need their special seed; twelve gardens have one productive order; the pod's ledge
(not its bud) is the target; water, stone and lily look like shelves; the root looks like scenery.

## Tried and dropped

- A stone bounce as the only way to a patch (a flat direct throw always works). A thistle patch retaken by a plain dandelion
  (endless take and retake). The thistle choosing its patch as it throws (unreadable; it marks in advance).
- A seed that splits in flight, bonus patches that pay a seed: pods and the pouch already carry that decision.
- First puff (`g 0.5, wind 2.4, gain 0.72`): no real height. Par 1 for gardens 1 and 3: one throw and stop would have won.
- New stars inside `sling-save` (broke the rule that the old save keeps its field list). Heavy search in the page. A spare-seed
  floor of 1 (clumsy thumb 0% in the last garden). Today's garden built on the page's thread (up to 3 s frozen).
- Wall-clock pass lines in the browser check: they measured the machine. The check asserts on the page's play clock.

## Not known

- No person has played this version. The records before the rebuild (2 players, 15 runs, 13 won) say only that the old slinging
  held for a few minutes. The 15 s line for the first garden is flight time; a person also aims.
- Whether the thistle reads as a rival or as noise, whether 35 to 45% for a clumsy thumb in the last gardens is too hard, whether
  the lily is ever worth its seed, and whether aim and timing alone carry the twelve gardens with no choice of order.
- A wasted puff or acorn can leave a garden that cannot be finished while seeds remain; only the thistle case is called.
- A returning player's old progress opens up to 15 gardens at once. On its side a phone shows the garden at about 0.43 scale.
- How long today's garden takes to build on a real phone (a worker builds it; without a worker the tap waits).

## Stable daily (2026-12-03)

Owner, 2026-12-03: "not changing the daily selection and data when adding new games". The daily garden is graded as the last campaign garden was when it began: `DAILY_PROGRESS` in `sim.js` (23), not `LEVELS - 1`, so more campaign gardens never change a day's garden. The lab-ai bots build the same garden, so a new step needs a lab-ai deploy before its date. Rule and steps: `kit/daily.js`, AGENTS.md "Consistency for players"; checked by `scripts/stable-picks.test.mjs`.

## 2026-12-14 — hold to hurry, the pull's limit (lab-6tue)

From a blind playtest (a six-seed garden was mostly waiting; 125 px and 145 px of pull gave the same arc with no sign). A press held during a flight runs it at three times the pace (`HURRY`), in the campaign gardens only: the daily board's run ticket must be at least as old as the replay takes at the quick pace (`slingProof` in workers/lab-ai), so a hurried daily shared at once would be turned away (automated review, PR 900), and today's garden does not hurry; the clock counts garden time, so it buys nothing on today's board, and the rules, the recorded throws and the server replay are unchanged (the same throw landed on the same spot held and not held). While pulling, a faint dashed ring shows where the pouch stops, and it turns solid colour at full power. The Flight setting's words mention the hold. The clock adds the same garden time per tick held or not, so the server's time bound holds; `check.mjs` holds a press through every flight of its judged daily run and asserts the run is not hurried and that `proof.mjs` takes the throws and the score. `check.mjs chromium` passes; its Tab step now allows the first Tab to go to the browser's bar. Garden 2 still requires landing from above. A flower grows at the crossing, clamped inside the patch edges (`sim.js` grow). The reported Garden 1 offset is explained in the 2026-12-22 section.

2026-12-21 (lab-4418, lab-6tue). A held pull keeps its flower even if F is pressed. The page keeps the last pull for Space and shows its arc only when the player aims again. The Garden 1 and Garden 3 steps in `check.mjs` cover mixed input and keyboard selection. The full check passed in Chromium on 2026-12-22 (see below).
## 2026-12-22 — full-treatment round (lab-1arb)

Played first, at 360×740 touch in Chromium: gardens 1 to 4 cold (with deliberate misses and a lost garden), gardens 7 to 24
through real pointer pulls planned by the sim's own `guide` (all 18 won; 13 at par), gardens 10, 14, 16, 24 with pulls 12 units
off, today's garden at 390×844, keys at 1280×720. A hit costs about 1 s of waiting per throw (1.4 to 7 s per garden); the wait
is in the misses.

| The player decides | What makes it matter | As found |
| --- | --- | --- |
| where to pull and how hard | the pouch is finite; par sets the stars | clear; the arc is honest |
| which flower to sling from, and in what order | pods, the thistle's ringed patch | real in 12 gardens (table above) |
| when to let go | wind and birds move on the garden's clock | clear in 7 and 10; gardens 17 to 24 never said what they ask |
| whether to play a won garden again | stars | the card never said what 3 stars take; nothing kept a best |

Five weakest things, before any change (B seen in the browser, C read in code, N measured in Node):
1. A lost seed said nothing unless water, thorn or bird took it. A seed that flew out, fell just past a patch or landed back on
   a bloomed patch got particles only (B).
2. lab-6tue item 5, explained (N, then B): patches are crossed from above only, so the par throw of garden 1 RISES through the
   first patch and comes down further along it. Of 94 pulls that bloom that patch 59 rise through it first, and in 58 the flower
   grows more than 40 units from where the seed passed (up to 174). It reads as "hit here, grew there".
3. The end card: "3 seeds · par 2 · 14s" with no word on what three stars take; a lost card gave the same tip whatever happened;
   no best per garden, so a won garden had no reason to be played again (B).
4. Gardens 13 and 17 to 24 open with "0 / 5 patches" and no line; today's garden never showed its own line `i_daily` (B, C).
5. The opening demonstration drew half-pulled arcs that fall short of the first patch (B; lab-8g0v 5). A seed chip picked from
   the keyboard kept focus, so Space pressed the chip again (C; lab-8g0v 4). The aim arc drew over the top bar and under the
   ground (C; lab-hqr9).

Pass lines (written before each slice) and results. Nothing in `sim.js`, `levels.js`, `routes.js`, `policies.mjs`, `proof.mjs`
or `daily-worker.js` changed (`git diff` is empty for them); `fling`, the `thrown` list, the clock and "today's garden never
hurries" are as they were.

- Why a seed did not take. Line: every lost seed leaves a word at the place it was lost ("Flew out", "Just missed" beside the
  patch it fell past within 30 units, "Only from above" where it rose through a patch and left, "Already in bloom"); the last
  flight's trail is visible after landing and gone within 1.5 s and at the next press (so it is never an aim guide, lab-6tue 4);
  a seed above the garden has a mark at the top edge; arc dots stay inside the garden. Result: `check.mjs` steps hold each.
  "Only from above" as a LOSS is rare: in gardens 1, 2, 4, 5 no pull from the first flower gives it (N), so that word and its
  footer line were checked on the notes only, not seen in a garden.
- Demonstration and focus. Line: the demonstration draws the arc of the full pull, which blooms the first patch (bots.mjs runs
  that block of main.js and throws the pull); after a
  chip is picked by keyboard, focus is on the garden and Space slings that seed. Result: bots.mjs and `check.mjs` hold them. bots.mjs runs two blocks of main.js's drawing with a fixed
  list of names: a new name inside them breaks it (it did, once, this round).
- The end card and a reason to return. Line: a win under 3 stars says "3 stars: every patch in N seeds"; a second win with fewer
  seeds or less time says "New best"; `sling-bests` holds the garden's best; a lost card names the commonest cause with its
  count; every button of the card is on screen at 360×740 and 320×568 in both languages. Gardens 13, 17 to 24 and today's open
  with one line saying what they ask. The garden list tints a garden won at par.
- Practice (setting `help`, default off; the owner's question on garden 2's landing window stays open, lab-6tue). Line: patches
  are exactly ×1.5 wide, the arc is whole, and a practice win changes none of `sling-save` (but `runs`), `sling-gardens`,
  `sling-bests`, and the home counts no win (outcome `practice`); "Play it for stars" makes that garden real, restarts
  included, until the player leaves it.
- Wildcard, "Watch it bloom": the won run thrown again by the rules from its recorded throws at 1.5×, aiming time cut out. Line:
  it ends on the same card with the same flowers and writes nothing; the throws Share would send are untouched; a tap that
  closes it does not press the card button that appears under the finger. One lab event `film` counts its use. To remove it: the
  `film` button, `filmStart/End/Frame` and `#filmBar`.

Checks can fail. `replayThrow` without its step to the recorded tick: `check.mjs` stops at "garden 7: the replay ends as the
run did" (Node part, 48 replays: every stored route, real and practice patches). `why()` returning the rules' reason always:
`check.mjs chromium --round` stops at "A seed that rises through a patch and flies out is told apart". `check.mjs chromium --round` runs only this round's steps; `SLING_CHROMIUM_ARGS=
--disable-audio-output` gives the page a silent sink on a machine whose sound device is busy (on this Mac under load the
check stopped on "The AudioContext encountered an error from the audio device"; a play script on the unchanged page logged
the same error, so it is the machine). New lab fields: `practice` in a
run's start and end, `lostTo` on a lost run, events `miss` and `film`. Options fits 360×740 again with the fourth setting.

Review the same day, eight findings, all taken: the replay's lab event carries `practice`; closing the replay keeps Share off
while a post is on its way; the upward crossing is interpolated; an acorn beside a thistle-held patch "just missed"; the
thistle line names the acorn and the pod's burst; "Already in bloom" stays below the HUD; the miss line is kept as a key; "New
best" is judged after other tabs' bests are merged. The crossing and the acorn case failed first in `check.mjs` (Node part);
the Share, HUD and language fixes have no step.

Tried and dropped this round: dimming the seed while it passes behind a patch (unreadable at phone size; the trail and the
word do the job); a footer rule line after every miss (noise; kept only for "only from above"); best throws stored per garden
for a ghost of the best route (lab-0buu; the key would grow and the idea needs an owner look first).

Not verified: no person has played this round. The words' wording in Turkish was written by the builder, not read by a native
speaker. "Only from above" was not seen in play. The replay ran in the browser in garden 1 and today's garden only (and in
Node for all 24). WebKit was not run (it fails on this Mac). Checks on 2026-12-22, Chromium: full `check.mjs` passed with the silent-sink
flag, `kit/check/phone.mjs sling` passed, bots.mjs 211 checks with the same lines as before the round bar timings.
Not done: lab-mef4, lab-5ljv, lab-mwpp (need a lab-ai deploy); Stop sharing; held-arrow repeat without `?keys=1`; the clock
that runs while aiming; gardens 17 to 24 still add no new piece.
