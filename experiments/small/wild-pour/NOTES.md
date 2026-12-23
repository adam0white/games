# Pour (`experiments/small/wild-pour`, served at `/small/wild-pour/`)

Tip a jug, pour a liquid into a glass, stop at the line. The liquid is about 80 real particles, so every pour differs. Sixteen levels on two shelves, a daily pour, and a "by ear" option. History before 2026-12-22 (the first build, three retunes, the frame profiling, the review rounds) was trimmed from this file: read it with `git show 5da44497:experiments/small/wild-pour/NOTES.md`.

## Rules (`sim.js`; pure, seeded, same result in Node and every browser)

- World 100 x 160, fixed step 1/60 s. The jug is a reservoir: the thumb asks for a tilt (0 to 2.4 rad), flow starts at 0.95 rad and is full at 2.25, and follows the thumb with the liquid's lag (juice 0.08 s, honey 0.5 s, soda as juice plus froth that settles). Whole drops leave the spout; in the glass they push apart, cohere and share velocity.
- The earliest a drop can leave after any input starts is about 0.9 s (the jug turns at 2.4 rad/s, then the flow builds); it lands about 0.9 s later. This is the same for a thumb and a key.
- Verdict: spills over the allowance lose at once (`spilled > L.spill`); a glass over the band and calm 0.4 s loses; the last glass in the band and calm 1 s wins; at the deadline the jug stops, falling drops land (up to 2 s) and the same verdict is read (`settle`). Stars: 3 within a quarter of the band, 2 within 60%, 1 anywhere in it (`starLimits`).
- `forecast(s)`: glass + drops in the air above it + a lag term; the page draws it as a dashed line on levels 1 to 3, the daily, and any level after a loss there. A falling drop below the rim is in the glass's count already and is not added again (2026-12-22, round two below).

| Level | Idea | Liquid | Target ± band | Half-width | Spill allowed | Seconds | Clumsy thumb (200 seeds) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Juice (the daily's pour) | juice | 34 ± 9 | 13 | 30 | 30 | 92.5% |
| 2 | Honey | honey | 34 ± 6 | 11 | 26 | 40 | 89.0% |
| 3 | A tall glass | juice | 40 ± 7 | 10 | 26 | 30 | 80.5% |
| 4 | The glass moves | juice | 36 ± 7 | 10 | 22 | 30 | 77.0% |
| 5 | Soda | soda | 34 ± 7 | 12 | 26 | 40 | 67.5% |
| 6 | Honey in a moving glass | honey | 30 ± 5 | 10 | 15 | 45 | 60.5% (all losses are spills, none the clock) |
| 7 | Two glasses, one jug | juice | 24 ± 7 each | 10 | 30 | 45 | 57.0% |
| 8 | A small glass | juice | 22 ± 6 | 8 | 24 | 30 | 39.0% |
| 9 | Two glasses, both moving | juice | 22 ± 6 each | 10 | 28 | 50 | 55.5% |
| 10 | A short glass (rim at 130: the stream falls far) | juice | 30 ± 7 | 10 | 22 | 30 | 55.5% |
| 11 | The jug holds barely enough (44 drops) | juice | 34 ± 6 | 11 | 6 | 30 | 54.5% |
| 12 | Soda in a moving glass | soda | 32 ± 5 | 10 | 16 | 40 | 42.5% |
| 13 | Honey, two glasses | honey | 22 ± 5 each | 10 | 22 | 55 | 40.5% |
| 14 | Soda in a small glass | soda | 22 ± 6 | 8 | 22 | 40 | 43.5% |
| 15 | The glass moves fast (13 units at 2.2 rad/s) | juice | 36 ± 5 | 10 | 21 | 30 | 48.0% |
| 16 | Honey in a short moving glass | honey | 28 ± 5 | 10 | 12 | 45 | 45.5% |

Levels 1 to 8 are `level(n)`, frozen. Levels 9 to 16 are `more(n)` (2026-12-22), a separate table reached with `create(n, seed, { shelf2: true })`; `LEVELS` stays 8 and `level()` still stops at 8. The planner wins 6 of 6 on all sixteen.

## Controls and settings

- Finger: hold and slide sideways; distance sets the tilt. Phone tilt: asked for inside the Play tap, never verified on a device; the button shows at the first reading even when tilt is off, as the way back. Keys: hold Space or Right (P or Escape pauses).
- Settings (kit `settings.js`, snapshot spread into `rec.start`): `clockStart` onOpen (default) / onTilt; `levelTap` selectLevel (default) / playLevel; `keyPour` ramp (default: the jug tips further while the key is held, as always) / steady (the key holds 1.55 rad, Up and Down change it by 0.8 rad/s); `byEar` off (default) / on; `tilt` auto (default: tilt pours from the sensor's first reading) / off (also set by the tilt button in play, and kept); `vibration` withSound (default) / on / off (never under reduced motion). The daily always plays onOpen and never by ear.

## Storage (keys and formats never change)

| Key | Format | Notes |
| --- | --- | --- |
| `wild-pour:save` | `{ v: 1, stars: [8], sound, tries }` | first shelf; merged with disk on every write |
| `wild-pour:more` | `{ v: 1, stars: [8] }` | second shelf (2026-12-22); merged with disk on write |
| `wild-pour:daily` | `{ v: 1, day, off, spilled }` | today's best win; untouched this round |
| `wild-pour:daily-first` | `{ v: 1, day, tries, first, by? }` or `{ v: 1, day, tries, unknown: true }` | the first try; untouched this round |
| `wild-pour:streak` | `{ v: 1, day, n, best }` | days in a row with a daily win (2026-12-22) |
| `wild-pour:hint`, `wild-pour:forecast-seen`, `wild-pour:set:<id>` | kit | lesson seen, forecast explained, settings |

## Daily

Level 1 with a UTC-day seed; from 2026-12-03 the day picks the line from `TARGETS` 27, 34, 41 (`TARGET_STEPS`; a new line goes at the end with a dated step); from 2026-12-10 it plays `settle`. Wins rank by distance, then spills. Which try the daily records is an open owner question (lab-3byo), so the best is as it was and the first try is shown beside it:

- A try counts from its first drop. Leaving a first pour reads "not finished" all day. A day already won before the record existed is `unknown`: only the best shows. Any doubt (a failed write, two tabs) becomes `unknown`; nothing is invented. A pour that crosses 00:00 UTC writes nothing to the first-try key. A `?labPace` daily writes no key. Limit left: two tabs writing in the same instant can lose one count.
- Days in a row (2026-12-22): a day counts when any try wins it, the widest rule, so it takes no side on lab-3byo. Shown on the menu from the second day and on the daily's win card. A tab still on an earlier day writes nothing.

## 2026-12-22 polish round

Only the second shelf's pass line (planner at least 5 of 6, clumsy thumb 25% to 70% on each level) was written before its trial. The other lines below were set while the slice was built, so read them as acceptance checks, not as predictions.

1. **Cold play and fixes.**
   - Pass: the spill row never reads "0" while the pour is alive. Result: at none left it reads "Next spill ends it"; rule unchanged (`check.mjs` 'spill row').
   - Pass: the menu fits 360 x 640 without scrolling in Turkish with every row it can have. Before: the card was 675 px tall and scrolled. After: 21 to 615 px (TR), 25 to 611 px (EN); Play and Daily share a row.
   - Keys "need a 2 s hold": measured in Node, first drop at 1.13 s (juice) and 1.73 s (honey) with the key; starting the key at 1.3 to 1.6 rad instead of 0.9 gains only 0.25 to 0.4 s, because the floor is the sim's 0.87 s. So the start was left alone. What a key lacked was a way to hold a rate (a 5 s hold always ends at full tilt): hence `keyPour: steady`. The key line now says the pour takes "a second or two to start".
   - Found and fixed: at full tilt the jug was drawn empty while holding 50 drops (`jugSurface` clamped the surface to the lip); the wall sign sat under a two-line banner (moved 3 units down).
2. **Honey look and sound** (drawing and audio only; `bots.mjs` first-shelf output identical).
   - Pass: one continuous ribbon from lip to liquid while pouring steadily; no bead in the air that is not a drop of the rules; p95 frame work under 8 ms. Result: the stream is a Catmull-Rom ribbon through the falling drops with a highlight, joined to the surface when its lowest drop follows the last landed one; honey coils where it lands, heaps and levels slowly, and its thread thins and draws back into the lip after a lift (this shows the 0.5 s lag that level 6 was blamed for). Spilled drops are flat puddles. Liquid has a light column, honey a glow; a win runs one glint across it.
   - Sound: glugs from the jug (lower and slower for honey, faster with flow), a swish as the jug leaves the table, a low blop per honey landing, a tick when the thread lets go, a soft settle note. All through the kit's `tone`/`noise`, so Sound off silences them; coil, glint and droplets are off under reduced motion.
3. **Depth.** A second shelf of eight levels (table above; called bonus pours in the game), opened by a star on level 8, in its own key. Level 8's card now says the bonus pours are open and its Next goes to level 9; the closing card moved to level 16. The ninth cell of the level grid turns the shelf (shown locked before). Pass: planner at least 5 of 6 and the clumsy thumb between 25% and 70% on each. Result: 6 of 6 and 40.5% to 55.5% on the tuning seeds; on held-out seeds 4201 to 4400, never used for tuning, 64.0, 55.5, 52.5, 48.0, 47.0, 40.5, 57.0, 51.5% for levels 9 to 16 and the planner 6 of 6 (`bots.mjs --more --from=4201`). The shelf is not harder than level 8 for this bot (39.0%) and does not climb evenly, so its card promises bonus pours, not harder ones. A returning player with a star on level 8 opens on level 9. Plus days in a row (above); on the daily's win card the run joins the first-try row.
4. **Wildcard: Pour by ear** (Level options). The glass is a mug; nothing inside shows and there is no forecast, band chime or rim bar. The pour's pitch climbs 1.6 octaves from empty to the line (it always did); when the stream stops the mug is tapped (its note now) and a bell answers with the line's note; the level starts with that bell. One drop is about half a semitone, three stars about ±1.7 semitones. At the verdict the mug clears to show the pour. Same rules and stars; never the daily; with Sound off it does not apply and says so, and switching the sound off on the pause card ends it for that pour.

Bots (`node bots.mjs`, about 5 minutes): lines for levels 1 to 8 are byte-identical to before the round; the second shelf adds its own block after them (`--more [--shelf=N]` runs only that). `naive.mjs --count=200`: unchanged by that round (later numbers under round two).

## Earlier rounds (full text: `git show 5da44497:experiments/small/wild-pour/NOTES.md`)

- 2026-11-24: liquid surface, clock, daily pour, independent seeds; fresh-seed difficulty and frame pacing; the particle model, one new idea per level, the frozen clumsy thumb (`thumb.mjs`), flow against tilt (`flow.mjs`).
- 2026-11-25 and 11-26: the way back to the small games home; the forecast line (the owner picked "while learning or after a loss").
- 2026-12-03: the daily's line varies by day (`TARGET_STEPS`). 12-08: review fixes. 12-14: a tap on the lost card pours again; level 1 says how to pour in words (lab-i2fq). 12-21: playtest fixes (lab-3byo, lab-i2fq, lab-hqr9).
- 2026-12-22 tester features (PR 1123): first try beside the daily best (three review rounds), star thresholds on the wall sign, why a pour ended, a closing card.

## Review of 2026-12-22 (PR 1164; five medium, six low, seven weak checks; all fixed)

- **The daily's records come first** (second review). `giveUp`, `countTry` and the daily block of `finish` are origin/main's byte for byte (`test/daily-main.txt`; `daily.test.mjs` compares). They run through `dailyWrite`: a daily write that fails while it probes stops the function before its failure path, the run of days is removed and never put back, and the same function runs again from its start, reading storage itself. After two such passes it runs plainly and main's failure path applies. A pass that already saved a first-try record keeps the page's count, so one try is never counted twice (third review: a daily left to its deadline with nothing poured). Two passes, not one, because another tab can write a new run into the freed room. Under a full disk the run of days is lost; that is accepted.
- **Run of days**: written after the daily records by `creditStreak`, one read, one merge, one write, everything swallowed. A win is credited to its own UTC day D: a stored day equal to D or later is untouched, D the day after adds one, anything else starts at 1; a stored date that is not real or is later than tomorrow counts as absent, but its longest run is kept. The card names a run only when it was read back.
- **Bonus stars** (`wild-pour:more`): one read, merge by the most stars per level, one write; a read that throws writes nothing. The read-back only decides what the card says (`owed`: a win not seen on disk says "could not be saved", counts no star, opens nothing, and is offered again when the menu is drawn). The storage listener merges another tab's stars.
- **By ear**: the glass shows until the audio context is confirmed running, then the mug hides it; a second of play without sound ends by ear for that pour with "needs the sound on". The line's bell runs on the game clock (a pause cannot swallow it) and still sounds in the verdict delay after an overfill.
- `daily.test.mjs` replays full-disk and two-tab sequences (from the three reviews, and one that needs the second pass) against main's functions and this build under one size limit and requires the best and the first try to end the same; it also fails one read of the bonus stars before and after their write.
- **The home page** still counts levels 1 to 8 as the game (`catalog.js`, `marks.js` untouched). In the game, levels 9 to 16 are called bonus pours, so "Finished" on the home is true.
- **The menu's levels** are drawn again on a return or another tab's save only when a star changed, and the focused button keeps its focus.
- Also: the key line follows the key setting; spill marks are measured again after a resize; `bots.mjs --shelf` refuses a level outside 9 to 16.

## Round two of 2026-12-22 (lab-gvk7, lab-8bp5)

- **The forecast** counted a falling drop below the rim twice (level 1, seed 1: 43 in the glass, line at 45, nothing falling). It now skips drops that meet `count()`'s own inside test, and its lag factor is 1 (was 0.35, which had been fitted with the double count in). `naive.mjs --count=200`, before and after: level 6 82.5% to 86.5%, level 4 100% to 99.0%, the others 100% both times. The dashed line, its buzz and its tone move slightly; no verdict, seed or save reads it, and `bots.mjs` is unchanged.
- **Tilt off is kept.** The button in play stores the `tilt` setting and says so in the banner; when storage refuses, the banner says only that it is off for now. The button works out the tilt itself, because `options.set()` stays silent when another tab already stored the same value; a new pour in a tab that made no choice of its own follows what another tab stored. The default is as before.
- **The moving hand** goes by stars, not tries: a try is counted at the start, so a start with nothing poured used it up. A player with tries, no star and no `wild-pour:hint` sees it once more. The `tries` count is unchanged (it seeds the levels).
- **Vibration** is its own setting; the default follows the sound as before.
- **The wall sign** keeps a readable size when the world is small (under 2.9 px a unit: a phone on its side, a very short one) and hangs beside the world, under the banner. At 740 x 360 the stars ran into the numbers.

## Tried and dropped

- 2026-12-22, forecast lag factor on level 6 without the double count (measured by the item's author, not rerun here): 0.35 gives 77.0%, 0.7 gives 81.0%.

- 2026-12-22, measured and dropped: a faster key start (starting the key at 1.3 to 1.6 rad gains 0.25 to 0.4 s; the rest is the sim's). Second-shelf variants, clumsy thumb on seeds 1 to 200, several of them changing two numbers at once: level 10 band 5 → 15%, band 8 → 74%; level 11 band 5 → 28.5%, band 7 → 72%; level 12 half-width 11 + band 6 + allowance 24 → 82.5%, half-width 9 + allowance 13 → 0%; level 14 band 5 → 21%, band 7 → 68%; level 15 half-width 9 + allowance 16 → 0%, allowance 20 → 36%, 22 → 68%, half-width 11 + allowance 24 → 100%; level 16 band 4 + allowance 14 → 11%, band 7 + allowance 16 → 94.5%. One step moves a level by 20 to 30 points.
- 2026-12-22, considered, not built or measured: three glasses on the belt (read from the code: at the belt's gap the first glass would leave the world and its drops count as spilled); a no-clock practice setting for level 6 (the bots' level 6 losses are all spills, none the clock, so the clock is not what the model loses to; a person's "lag" may be the honey's 0.5 s, which the new thread now shows); an endless mode.
- 2026-12-21: `?v=b` (forecast always) and `?v=c` (never), removed after the owner picked "while learning or after a loss".
- 2026-11-26: raising level 6's spill allowance from 15 (60.5% → 81% → 92.5% at 16, 17; it breaks the frozen curve's order).
- 2026-11-24: a static background canvas layer (no consistent frame gain); particles in the jug (flow could not be learned).
- Earlier: the old clumsy and sloppy-aim bots (replaced by the frozen `thumb.mjs`).

## Checks

```sh
node experiments/small/wild-pour/bots.mjs            # --mutate must exit 1; --sweep is the held-out run; --more the second shelf
node experiments/small/wild-pour/naive.mjs --count=200
node experiments/small/wild-pour/grid-check.mjs
node experiments/small/wild-pour/daily.test.mjs      # daily, first try, days in a row, first-shelf digests pinned
PLAYWRIGHT=<dir with playwright> node experiments/small/wild-pour/check.mjs chromium
```

`ROUND2=1` before the check runs only round two's steps: 'forecast', 'tilt kept' (EN, TR; a made-up sensor reading), 'tilt, two tabs', 'tilt not stored' (EN, TR), 'still hand' (EN, TR; reduced motion), 'hand after no pour', 'vibration' (a stand-in for `navigator.vibrate`), 'wall sign' (four screen sizes), 'options open' (360 x 640).

`check.mjs` steps: menu, Play, hint, a thumb wins level 1, pause, reload, frame profile (p95 work under 8 ms), full tilt clears the HUD, failed pour restarts on one tap, level options, daily and its best, 'first try' (five steps), 'early end says why', 'second shelf opens', 'closing card' (level 16), 'spill row', 'keys' (read against the game clock), 'by ear' (and the sound switched off mid-pour), 'days in a row', 'menu fits' (360 x 640, EN and TR), then the review's steps in their own context: 'streak refused', 'streak gives room', 'bonus not saved', 'two tabs', 'no audio', 'key line', lab records, home links, zero console errors.

## Not verified

- No person has played the second shelf, the steady key, by ear, or seen the new honey. The sounds were not heard by anyone: they were written from numbers.
- By ear rests on a person hearing a half-semitone step in filtered noise and a tapped note; unknown.
- The tilt sensor, haptics (iOS ignores `vibrate`), a real phone's frame time, the Turkish (not read by a native speaker).
- The clumsy thumb is a model. Second-shelf rates were tuned on seeds 1 to 200; the held-out rates are in the round above.
- The stream's ribbon joins the liquid only from below the rim when the glass moves; whether a joined ribbon ever shows a drop that then spills on a still glass was not measured.
- The small games' home counts this game's progress out of 8 (`experiments/small/marks.js`, `catalog.js` `of: 8`); the second shelf does not show there. That is outside this folder.

## Open

- lab-3byo: which try the daily records (first or best). lab-i2fq, lab-hqr9, lab-naip: playtest items and tuning.
