# Body Defence: notes

Built 2026-11-30 on branch exp/defence from DESIGN.md. Address: /defence/. Listed in experiments/kit/games.json
(`fresh`) and in experiments/experiments/catalog.js (EXPERIMENTS), not in the small games. First playable slice: one
rung (the gut lining), 8 waves, a win, a loss, and a locked next rung (organ) on the end card.

## Files

- sim.js: the run, pure and seeded, fixed step of 1/20 s. Inputs are a player's only: open a pool, grow it, signal,
  aim the collector. Versioned save `defence:run:v1`.
- bots.mjs: nine bots and the table below with assertions. `node experiments/defence/bots.mjs [seeds]` exits 1 on a
  failed line. The page imports its `drive()` for the `defenceAdvance` test hook.
- check.mjs: pass lines 1 to 13 with known-bad cases, the words keys, and no names in play.
  `node experiments/defence/check.mjs [--seeds=N]`; `--mutate=nobind|noinflame|nomemory|unversioned` must exit 1.
- main.js, art.js, words.js (English and Turkish, same keys), index.html, style.css, _headers (copied from vine:
  no inline script, `script-src 'self'`).

## Design as built

- Eight niches on two lanes that cross near the vessel. Pools: eater (cap 1, slow, cleans infected cells), rusher
  (dies on binding, regrows), marker (antibodies that slow and tag; tagged pathogens take 1.5x). Grow twice; the
  range ring widens.
- One collector follows the pointer, picks up protein that pathogens drop, and carries it home. Protein is the only
  currency.
- Node infection: a virus that reaches a tissue cell hides in it, incubates 7 s, then sheds new virus five times and
  scars (-2 tissue) unless an eater cleans it. Waves end when no pathogens remain; they do not wait for cells.
- Cytokine signal from wave 3: tap a pool, hold its signal button 0.7 s. For 12 s, pools in 100 units act faster and
  pathogens slow; tissue burns while it lasts; one per pool every 20 s.
- Adaptive memory: per kind, 1 + 0.6 x kills/(kills+8); shown as a bright outline and three marks in the top bar.
- Difficulty: kit `gradient` (hp 1 to 2.4, speed 1 to 1.3 over 8 waves). Tissue health 22.

## Round 2 (2026-11-30, branch exp/defence-r2, after the play review and the code review)

Checks were written first; each new line failed before its change (shown in the run log of this round).

- Collector: re-aiming every 2.5 s won 17% before. Now it goes home by itself at three carried and picks up drops
  within 40 units of its resting spot. Slow steering wins 100% (pass line 1b).
- Markers were dominated (markers swapped for rushers kept 64% vs 55%). Now only antibody puffs catch free virus
  particles, and a puff hits 3 (was 2). Swap bots (pass line 4b): the full plan beats every swap.
- The fungus no longer freezes in one eater's grip: it drags the eater at half speed. To keep the boss fair it has 220
  health (was 300) and costs 3 on reaching the vessel (was 5).
- Wave 1: five bacteria at 0.4 health, 3.4 s apart. A lone pool of any kind at niche 5 loses at most 2 (check r2).
- Saves: fromSave checks every field the sim reads (pool and cell-host counts, collector, memory, stats, finite
  numbers, phase). The page also trial-steps a loaded save and drops it if the step throws, and drops a run whose
  step throws during play.
- Landscape (wider than 6:5): the tray is a right-hand column; niche reach is capped at 40 units and at 45% of the gap
  to the nearest niche, so the middle between two niches steers. Short screens: the menu loses its tagline and puts its
  buttons on one row; the end card shows results two pairs per row.
- Also done: tissue cells in a hot zone pulse red and the health bar burns while a zone is up; tap the status line
  between waves to call the next wave (protein bonus: one per 4 s left, at most 3); the top bar reads 0/8 before wave 1;
  the loss card says what was lost to what; rings as above; a stray cost dot on Full is gone; one finger steers (a
  second does not take over); arrows and WASD nudge the resting spot by 30; numbers use the player's language (%59,
  5,0); settings buttons at least 44 px wide; `defenceAdvance` exists only with `?test`; reduced motion skips the
  leak flash; unused word keys removed; a storage event from another tab sends this tab to the menu; the Turkish
  review list applied as given.
- Not done: the collector's own first-time hint (a drag hint from the collector to the first drop). Next round.
- Line 5 changed form and line 8 compares against swap-eat-rush; DESIGN.md says why.

### Decided by agent (from the review's taste calls; changeable)

Tissue stays 22 and wave 1 is softened; default speed 1x with 1.4x in settings plus call-next-wave; no restart in
the pause menu (the main menu still offers Start over for a saved run); immune names only after the run.

### Proposed next round: automate the rung

Not built. Once a rung is held, the player could hand it to an automatic plan (the cells keep the lining on their own)
and move up to the organ, where this rung is one part. To be designed with the owner.

## Bots, 40 seeds, 8 waves (round 2 code)

| Bot | Wins | Tissue kept | Wave reached | Minutes (1x) | Rushers spent | Inflammation | Signals | Lost cell-s | Protein home | Leaks |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| idle | 0% | 0% | 3.0 | 2.6 | 0.0 | 0.0 | 0.0 | 33.4 | 0.0 | 22.0 |
| random | 0% | 0% | 4.3 | 3.9 | 29.3 | 1.3 | 2.7 | 83.1 | 51.8 | 19.4 |
| sensible | 100% | 68% | 8.0 | 7.2 | 191.1 | 5.3 | 10.5 | 143.6 | 118.3 | 1.7 |
| sensible-nosignal | 98% | 30% | 8.0 | 7.6 | 180.4 | 0.0 | 0.0 | 155.5 | 127.1 | 15.4 |
| only-eat | 0% | 0% | 7.7 | 6.7 | 0.0 | 4.1 | 8.3 | 163.9 | 108.9 | 18.2 |
| only-rush | 0% | 0% | 5.0 | 4.1 | 98.1 | 0.3 | 1.0 | 283.9 | 60.7 | 18.0 |
| only-mark | 0% | 0% | 4.1 | 4.0 | 0.0 | 1.1 | 2.1 | 3.0 | 57.7 | 20.9 |
| spam | 0% | 0% | 5.0 | 3.9 | 45.1 | 22.0 | 44.0 | 37.3 | 53.9 | 0.0 |
| no-collect | 0% | 0% | 3.0 | 2.7 | 20.0 | 0.0 | 0.0 | 64.4 | 0.0 | 21.0 |
| sensible-slow-steer | 100% | 38% | 8.0 | 7.5 | 193.2 | 6.1 | 11.8 | 131.7 | 101.8 | 7.6 |
| swap-mark-rush | 0% | 0% | 7.8 | 6.5 | 173.7 | 3.8 | 7.5 | 213.5 | 108.2 | 18.4 |
| swap-mark-eat | 25% | 1% | 7.8 | 6.7 | 135.3 | 3.7 | 7.3 | 176.0 | 110.5 | 18.3 |
| swap-eat-rush | 100% | 50% | 8.0 | 7.3 | 305.1 | 5.7 | 11.0 | 552.9 | 112.4 | 1.3 |
| swap-eat-mark | 100% | 46% | 8.0 | 7.8 | 236.4 | 6.5 | 12.5 | 354.6 | 130.9 | 1.9 |
| swap-rush-eat | 100% | 37% | 8.0 | 7.6 | 0.0 | 6.0 | 11.8 | 131.6 | 122.0 | 7.8 |
| swap-rush-mark | 0% | 0% | 5.8 | 5.4 | 0.0 | 2.0 | 3.8 | 75.8 | 75.7 | 20.3 |
| swap-mark-rush-nosignal | 0% | 0% | 7.2 | 6.1 | 149.3 | 0.0 | 0.0 | 193.2 | 103.2 | 22.5 |

The pass lines printed under the table all hold (exit 0).

## Pass lines: what was checked

Round 2, verified 2026-11-30 on this machine:

- bots.mjs 40 seeds: every printed line ok (1, 1b, 2, 3, 4 x3, 4b x7, 6 x2, 8, 9, 10), exit 0.
- check.mjs 30 seeds: 26 passed, 0 failed. Mutations at 8 seeds each exit 1 and fail their own line: nobind (5),
  noinflame (6), nomemory (7), unversioned (13, both save lines).
- phone.mjs: `defence` and `hint defence` ok on Chromium, then WebKit.
- Layout sweep (scratch script, not kept), Chromium: 320x568, 390x844, 844x390, 768x1024, 1280x720, English and
  Turkish: no scroll, no card scroll, nothing under the pause button or outside the screen, tapping niche 5 selects
  it, a tap midway between niches 0 and 1 steers, holding the signal makes a zone, the loss card gives a reason, no
  page errors. WebKit ran only the phone checks this round.
- `npm run check:lane`: 234 pass.

Round 1 results (superseded): bots and checks passed at 40 and 30 seeds; the WebKit `experiments` page check failed
once on a page error fetching the Lantern preview video, then passed on rerun (unresolved, not this page as far as seen).

Not verified:

- No person has played it. First choice inside 20 s and run length are sim estimates; a person spends time choosing.
- Sound was never heard; only the `fx` log shows each action is answered.
- No real iPhone. WebKit with iPhone emulation only.
- The Turkish text: the review's list is applied; the new round-2 strings (call the wave, loss reasons) are unreviewed.
- Landscape was checked in Chromium only; no real phone was turned sideways.

## Tuning: tried and dropped

- Signal burn 0.13, then 0.07 per second: the signal lost tissue on every timing (a fake choice). Now 0.045, and a
  hot zone slows pathogens (x0.6).
- Bot signal trigger at a crowd of 6, 8 and 11 near any pool: worse than never signalling. Now pools at the lane
  crossing only, a crowd of 5 or the fungus, one zone at a time.
- Eater cap [1,2,2] and 12 damage a second: only-eat won 100%. Now cap [1,1,2], 7 a second with a 2 s rest.
- Tissue health 30 and 24: only-eat and only-rush won too often. Now 22.
- Waves waited for infected cells to clear: only-rush stalled forever. Now cells scar after five sheds.
- Round 2: marker hit 4 with wave 1 at 0.4 health: only-mark won 92%. Marker hit 3, wave 1 of six at 2.6 s: a lone
  marker pool lost 5. A second marker pool in the sensible plan (niche 3): worse for bacteria waves. Fungus at 300
  health, costing 5, dragged at half speed: never-signalling won 38%; 220 health and cost 3 gives 98%.

## Open for the owner

- Round 1's open calls were decided by the agent in round 2 (above); each can be changed.
- The fungus now costs 3, not 5, on reaching the vessel; never-signalling still wins 98% but keeps only 30%.
