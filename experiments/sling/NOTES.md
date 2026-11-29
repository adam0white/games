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

| Garden | New thing | The decision it brings |
| ---: | --- | --- |
| 1 | pull and let go | none: two patches, par 2 |
| 2 | every flower slings | which flower to throw from |
| 3 | the pod: a seed on it blooms every patch in its ring | pod first (2 throws) or patch by patch (4, and the pouch holds 5) |
| 4 | tap a flower to sling from it; water | order of patches |
| 5 | water and thorns take a seed, stone bounces it | the safe arc or the short one |
| 6 | walls bounce seeds | under the wall or off it |
| 7 | wind: the arc sways, let go when it points right | when to let go |
| 8 | a pod sets off another pod | which pod starts the chain |
| 9 | the acorn: breaks twig fences, ignores wind, one in the pouch | where to spend the one acorn |
| 10 | the bird eats seeds on its line | when to throw |
| 11 | the lily: an extra flower that costs a seed | spend a seed for an easier next throw, or not |
| 12 | the puff: floats much higher, the wind shoves it | where to spend the one puff |
| 13 | a pod behind a bird | timing against the pod's saving |
| 14 | the thistle: throws after every throw of yours at a patch it marks; only an acorn or a pod clears its patch | bloom the marked patch first, or let it go and pay the acorn |
| 15 | the bee carries a seed along its arrow | the bee or the long way |
| 16 | an acorn on the thistle's root ends it | acorn on the root early, or keep it to clear a patch |
| 17 to 24 | no new pieces: the pieces above in pairs and threes | two demands on the one acorn, the one puff, and the pouch |

Today's garden: nine patches from the UTC date, up to two pods, sometimes wind, a bird, thorns. Built from the date
alone, checked by the solver before it is shown, with the same board as before (read after a daily win, write only
on the Share button, `{id, n, s}`, score `1,000,000 - seeds × 1,000 - seconds`).

Keys: arrows aim, Space slings, Tab changes flower, 1 2 3 pick a seed, R restarts, P or Escape pauses.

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
  floors: patch width ×1 → ×0.6 (never under 30 units), spare seeds 3 → 1, wind 16 → 64 units/s², bird crossing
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
| Aim guide `guide` | auto, full, short | auto | auto shortens the arc along the gradient (46 dots → 9); full always 46; short always 9 |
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

EVIDENCE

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

## Not known

NOTKNOWN
