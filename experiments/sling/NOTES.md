# Seed Sling

Sling seeds from flower to flower until every patch blooms. A portrait page with no build step. All of it is in this folder.

- `sim.js` every rule, on a fixed 1/60 s tick in a 360×560 world. No browser state, no `Math.random`, no clock.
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

Run tickets (2026-11-30). The board refuses a Sling score without a run ticket (`LIMITS.sling` in
`workers/lab-ai/src/board.mjs`: need, max 999,000, perSecond 1,998,000). When today's garden starts on a device that
has shared before (`sling-board-id` set), the page sends `{start: true, r}`; Share sends the score with that `r`. A
device's first Share sends nothing: it saves the name and the next run of today's garden posts. An unused ticket is
kept across retries. Sling's score is set at the win, so perSecond is a minimum run length, not a growth rate: a score
s needs a ticket s / 1,998,000 seconds old (0.5 s for 999,000; the page holds a won garden 0.9 s before Share shows).
The ticket refuses unticketed and replayed posts; it does not prove the garden was won.

Server proof (2026-11-30). Share also sends `p = { d, t }`, the run's throws as `[tick, flower, kind, dx, dy]`
(`proof.mjs`; main.js `fling` records each throw and rounds the pull to 1/100 of a unit before it reaches the rules). The
board replays them on the day's garden with this `sim.js` and takes the score only if they win it with the same seeds
and no fewer seconds than the ticks allow (aiming ticks counted at the quick pace). A page from before this change
sends no throws and gets 422 ("The board did not take this run"). Bounds, bots and what it does not stop:
`workers/lab-ai/README.md`, "Sling's daily board and its proof".

Bots (2026-11-30, `policies.mjs`): all three follow the route the garden's build found (`dailyRoute`), with no search, so
seeding a day costs about a millisecond. Quick bot throws it at once (par, a few seconds); Careful bot pauses a whole wind
and bird cycle and pulls up to 1 unit off; Shaky bot pauses one cycle longer and pulls up to 4 off. A throw that misses
the route's patch is thrown again at the same phase of the cycle. One day's three runs share 30,000 ticks. Over the 150
days from 2026-12-01: 150, 150 and 112 finished; on 4 days a lower bot scored above a higher one. Pages and `/today/`
number people only and tag a bot.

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

Decision: the new progress went under its own key and not into `sling-save`, because the shared phone check holds
`sling-save` to its old field list, and a second key keeps the old format byte for byte.

## Settings (kit/settings.js, each recorded in the run's start)

| Setting | Values | Default | What changes |
| --- | --- | --- | --- |
| Aim guide `guide` | auto, full, short (shown as Fades, Full, Short) | auto | auto shortens the arc along the gradient (46 dots → 9); full always 46; short always 9 |
| Pace `pace` | steady, quick | steady | quick runs flights 1.35× faster |
| Pouch `pouch` | tight, roomy | tight | roomy adds two dandelions to every garden; stars still count from par |
| Light | dawn, dusk | dawn | palette (kept in `sling-save.look` as before, changes recorded) |
| Sound | on, off | on | kept in `sling-save.sound` as before |

## Pass lines

Written before each slice was measured. Numbers under "Evidence".

Slice 1, one contested garden (pouch, pod, loss):
- an idle player grows nothing and wins nothing; a player who throws once and stops finishes no garden;
- the pouch empties and the garden is lost; no throw is accepted after that;
- with pods switched off (`--off pods`) the pod checks fail; with a pouch that never empties (`--off pouch`) the
  loss and random-player checks fail; with water that takes nothing (`--mutate`) the water probe fails.

Slice 2, the set of 24:
- every garden has a stored route that wins in par, found by search over throws that each survive a 3-unit slip
  (and letting go 8 ticks late where wind or a bird is in the garden);
- a random player finishes garden 1 less than half the time, gardens 2 and 3 less than 15%, any later garden less
  than 3%, and loses more than 90% of all its runs;
- a careful thumb (±3 units on each axis) finishes every garden at least 80% of the time; a clumsy thumb (±7)
  finishes the first three at least 85% and no garden under 30%; its last eight gardens average at least 15 points
  under its first eight;
- choices: "worth most now" and "closest patch first" end differently in at least 8 gardens; closest-first loses
  at least 4; switching pods to plain soil costs seeds or the garden in every pod garden and loses at least half.

Slice 3, the page:
- first garden won within 15 s of the tap on Play; gardens 1 to 3 inside the first minute; a pod by garden 3;
- at 320×568, 390×844, 768×1024 and 1280×720 the whole garden, the top bar, the idea line and every pouch chip are
  on screen, and every button of the menu, pause and end cards is on screen, in English and Turkish;
- no console or page errors; pause freezes the garden and cancels a held pull; leaving the page pauses; a phone
  turned on its side keeps the garden whole and playable; a save from before the rebuild keeps every field.

## Evidence

`node experiments/sling/bots.mjs` (184 checks, all pass; about 25 s of CPU). Samples: 200 random runs and 20
thumb runs per garden, 10 daily dates; `--full` runs 60 thumb runs and 45 dates.

- Idle (no input for 2 minutes): grows nothing, wins nothing, in all 24 gardens.
- One throw then nothing (the par route's first throw): finishes 0 of 24 gardens.
- Random (random flower, kind and pull until the garden ends): 2 wins in 4,800 runs (both in garden 8, 1%);
  garden 1: 0 of 200. More than 90% of its runs end with an empty pouch.
- Stored par routes: all 24 replay to a win in par inside the real pouch, and to the same tick twice.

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

The checks can fail. `--mutate` (water takes nothing): 1 check fails. `--off pods`: 4 fail (the pod probe, the
chain count, the two-plans line drops to 5 gardens, pods-off costs nothing in 4 gardens). `--off pouch` (the pouch
never empties): 4 fail (the loss probes; the random player then wins up to 75 of 200 in a later garden and loses
only 795 of 4,800 runs). Each exits 1.

Dailies: 10 dates build twice to the same garden and are finished by their own route inside par + 2 seeds; mean
par 6.5 for 9 patches. A build costs from 20 ms (a still day) to about 3 s (a bird and wind) in Node on a loaded
machine, which is why the page builds today's garden in a worker (`daily-worker.js`) when it opens.

Pass lines that moved, and why:
- "Careful thumb at least 80% in every garden" and "clumsy no garden under 30%" failed on the first run for the
  puff (35%), the thistle (25%) and the last garden (0%). The lines stayed; the gardens changed: the spare-seed
  floor went from 1 to 2, the puff lesson got a second puff, and the thistle lesson and the last garden got one
  more dandelion (`more` in levels.js).
- "Pods off loses at least half of the pod gardens" failed at 4 of 10. The line stayed; gardens 8, 18 and 21 each
  got one more patch inside a pod's ring.

In browsers (`PLAYWRIGHT=~/code/human-framework/node_modules node experiments/sling/check.mjs`), with pointer input:

- WebKit as iPhone 13 (390×844 CSS px) and Chromium as Pixel 7: gardens 1 to 3 from the stored routes; garden 1
  won in 1.8 to 3.2 s of the page's own clock (two throws, no aiming time); a pull cancelled by pause; page-hide
  pauses; a garden lost by an empty pouch and retried; today's garden with a stubbed board (read once, the first
  Share posts nothing, the next run takes one ticket and Share posts with it, 404, offline and 422 readable); the three settings change the pouch, the pace and the run record; Turkish
  across menu, play and end card and kept over a reload; the acorn breaks the fence; the thistle takes the patch it
  ringed; a save from before the rebuild keeps every field and opens six gardens; the plain legacy save and a
  broken save load; the way back to the small games shows only with `?from=small`, on the menu and the end card,
  and a win is written to `hub:results`.
- Chromium at 320×568, 768×1024 and 1280×720: menu, options and garden list in both languages, the last garden
  (three pouch chips) whole on screen, the keyboard on the desktop size, the end card. A phone turned to 844×390
  during garden 2 keeps the flower, shows the whole garden (small) and finishes; turned back, Next is on screen.
- Today's garden opened 62 to 370 ms after the tap with the longest frame gap under 20 ms.
- `node experiments/kit/check/phone.mjs sling` passes on WebKit and Chromium before and after, with
  `sling-gardens` added to its seeded keys.
- No console or page errors in any of the above.

## Review (one outside read of the diff, lens: first ten seconds and fake choices)

Fixed after it:
- The wind sock and streaks pointed the wrong way in gardens whose wind starts leftward (the strength was divided
  by a signed number).
- The thistle ringed a patch its throw could not reach (its seed hit its own ledge), said "Blocked!" and ringed
  the same patch again. It now rings only a patch the rules carry its throw to. Gardens 23 and 24 got new routes
  (same pars), and garden 24 one more seed after the clumsy thumb fell to 25%.
- After the last acorn or puff the pouch kept showing it as the seed in hand. The hand now moves to a seed that is
  left as soon as the throw leaves.
- A seed on a patch that already blooms, and a bee letting go, had no sound or motion.
- A tap with no pull showed "Release to sling". The line now waits for a real pull.
- The first garden pulls the sling itself, with its arc, until the first throw (the kit hint goes away on the
  first touch).
- Quick pace made the same throws score higher on today's board. Flight now counts in garden time.
- The lily's line promised an easier route in a garden that needs the lily.

Left, and why:
- Gardens 9 and 12 need their acorn and puff; gardens 1, 2, 4 to 7, 10 and 15 have one productive order. They are
  lessons; the table above already counts them as "no choice".
- In garden 8 either pod wins in two; in garden 14 a dandelion on the ringed patch does what the acorn does.
- Fades and Full draw the same arc in the first four gardens (the gradient has not shortened it yet). Roomy
  applies from the next garden or restart.
- Reading without words: the pod's ledge (not its bud) is the target; water, stone and the lily look like
  shelves; the bird's track does not say that it eats seeds; the root looks like scenery. Not redrawn.

## Tried and dropped

- A stone bounce as the only way to a patch: patches are crossed from below, so a flat direct throw always works.
  Stone stays as an obstacle that sends a seed somewhere else.
- A thistle patch retaken by a plain dandelion: gave an endless take and retake. Now only an acorn or a pod clears it.
- The thistle choosing its patch at the moment it throws: harsher and unreadable. It marks its patch in advance.
- A seed that splits in flight on a tap, and bonus patches that pay a seed: not built; pods and the pouch already
  carry that decision.
- First puff (`g 0.5, wind 2.4, gain 0.72`): no real height over the dandelion. Now `g 0.4, wind 2.2, gain 0.8`.
- Par 1 for gardens 1 and 3: a player who throws once and stops would have won. Each got one more patch.
- The new stars inside `sling-save`: broke the shared check's rule that the old save keeps its field list.
- Heavy search in the page: campaign pars are stored; the daily garden uses the greedy solver only.
- A spare-seed floor of 1: the clumsy thumb won 0% of the last garden. The floor is 2.
- Today's garden built on the page's own thread: up to about 3 s with no frame drawn on a loaded machine. It is
  built in a worker when the page opens.
- Wall-clock pass lines in the browser check: they measured the machine, not the game. The check asserts on the
  page's own play clock and prints wall time.

## Not known

- No person has played any of this version. The play records before the rebuild (2 players, 15 runs, 13 won, 2
  left within seconds, median run about 16 s) say only that the old slinging held for a few minutes.
- The 15 s line for the first garden is flight time. A person also aims; the old median run of about 16 s was for
  one patch, and garden 1 now has two.
- Whether the thistle reads as a rival or as noise, whether 35 to 45% for a clumsy thumb in the last gardens is
  "comfortably hard" or too hard, and whether the lily is ever worth its seed.
- Twelve gardens have no measured choice of order (table above). Whether aim and timing alone carry those.
- A wasted puff or acorn can leave a garden that cannot be finished while seeds remain. The rules only call the
  thistle case ("overgrown"); the other cases end when the pouch empties or the player taps restart.
- A returning player's old progress opens up to 15 gardens at once, past the pod and pouch lessons.
- On its side a phone shows the garden at about 0.43 scale. It plays; it is small.
- The time today's garden takes to build on a real phone. The worker keeps the page alive; if the worker cannot
  start, the page builds it itself and the tap waits.

## Stable daily (2026-12-03)

Owner, 2026-12-03: "not changing the daily selection and data when adding new games". The daily garden is graded as the last campaign garden was when it began: `DAILY_PROGRESS` in `sim.js` (23), not `LEVELS - 1`, so more campaign gardens never change a day's garden. The lab-ai bots build the same garden, so a new step needs a lab-ai deploy before its date. Rule and steps: `kit/daily.js`, AGENTS.md "Consistency for players"; checked by `scripts/stable-picks.test.mjs`.

## 2026-12-14 — hold to hurry, the pull's limit (lab-6tue)

From a blind playtest (a six-seed garden was mostly waiting; 125 px and 145 px of pull gave the same arc with no sign). A press held during a flight runs it at three times the pace (`HURRY`), in the campaign gardens only: the daily board's run ticket must be at least as old as the replay takes at the quick pace (`slingProof` in workers/lab-ai), so a hurried daily shared at once would be turned away (automated review, PR 900), and today's garden does not hurry; the clock counts garden time, so it buys nothing on today's board, and the rules, the recorded throws and the server replay are unchanged (the same throw landed on the same spot held and not held). While pulling, a faint dashed ring shows where the pouch stops, and it turns solid colour at full power. The Flight setting's words mention the hold. The clock adds the same garden time per tick held or not, so the server's time bound holds; `check.mjs` holds a press through every flight of its judged daily run and asserts the run is not hurried and that `proof.mjs` takes the throws and the score. `check.mjs chromium` passes; its Tab step now allows the first Tab to go to the browser's bar. Garden 2 still requires landing from above. A flower grows at the crossing, clamped inside the patch edges (`sim.js` grow). The reported Garden 1 offset remains unexplained.

2026-12-21 (lab-4418, lab-6tue). A held pull keeps its flower even if F is pressed. The page keeps the last pull for Space and shows its arc only when the player aims again. The Garden 1 and Garden 3 steps in `check.mjs` cover mixed input and keyboard selection. Browser verification pending.
