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

## Bots, 40 seeds, 8 waves (2026-11-30, final code)

| Bot | Wins | Tissue kept | Wave reached | Minutes (1x) | Inflammation | Lost cell-s | Leaks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| idle | 0% | 0% | 3.0 | 2.6 | 0.0 | 33.4 | 22.0 |
| random | 0% | 0% | 4.5 | 4.1 | 1.5 | 90.5 | 19.6 |
| sensible | 100% | 55% | 8.0 | 7.8 | 6.0 | 144.6 | 3.8 |
| sensible-nosignal | 100% | 27% | 8.0 | 8.6 | 0.0 | 160.7 | 16.1 |
| only-eat | 43% | 7% | 8.0 | 8.0 | 6.5 | 165.4 | 14.0 |
| only-rush | 0% | 0% | 8.0 | 7.7 | 5.4 | 578.0 | 15.7 |
| only-mark | 0% | 0% | 4.0 | 4.1 | 1.2 | 0.0 | 21.0 |
| spam | 0% | 0% | 5.0 | 3.9 | 22.0 | 34.1 | 0.0 |
| no-collect | 0% | 0% | 3.0 | 2.9 | 0.0 | 60.3 | 20.6 |

The full table (rushers spent, signals, protein home) prints from bots.mjs.

## Pass lines: what was checked

Verified 2026-11-30 on this machine:

- bots.mjs 40 seeds: lines 1, 2, 3, 4 (x3), 6 (x2), 8, 9, 10 all ok, exit 0.
- check.mjs 30 seeds: 21 passed, 0 failed (lines 1 to 13, words keys, no names). Mutations at 8 seeds: nobind,
  noinflame, nomemory and unversioned each exit 1.
- phone.mjs: `defence` and `hint defence` ok on Chromium and WebKit; `experiments` (two cards) ok on Chromium and
  WebKit. The WebKit `experiments` run failed once on a page error fetching the Lantern preview video, then passed
  on rerun; not caused by this page as far as seen, unresolved.
- Layout sweep (scratch script, not kept): 320x568, 390x844, 768x1024, 1280x720, English and Turkish, Chromium and
  WebKit: no overlap, no scroll, no page errors; the signal hold creates a zone.
- `npm run check:lane`: 220 pass, including lab-slugs.

Not verified:

- No person has played it. First choice inside 20 s and run length are sim estimates; a person spends time choosing.
- Sound was never heard; only the `fx` log shows each action is answered.
- No real iPhone. WebKit with iPhone emulation only.
- The Turkish text has not been read by a native speaker.

## Tuning: tried and dropped

- Signal burn 0.13, then 0.07 per second: the signal lost tissue on every timing (a fake choice). Now 0.045, and a
  hot zone slows pathogens (x0.6).
- Bot signal trigger at a crowd of 6, 8 and 11 near any pool: worse than never signalling. Now pools at the lane
  crossing only, a crowd of 5 or the fungus, one zone at a time.
- Eater cap [1,2,2] and 12 damage a second: only-eat won 100%. Now cap [1,1,2], 7 a second with a 2 s rest.
- Tissue health 30 and 24: only-eat and only-rush won too often. Now 22.
- Waves waited for infected cells to clear: only-rush stalled forever. Now cells scar after five sheds.

## Open for the owner

- Start difficulty (tissue 22 or 26), default speed (1x or 1.4x), whether a run can be restarted mid-run, how many
  range rings show at once, and whether the immune names appear in play or only after the run.
