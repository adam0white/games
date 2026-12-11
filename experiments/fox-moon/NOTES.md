# The Fox Ate the Moon · 0.1.0

Stage 1 only. Adam picks a look by playing the same part in both. The coordinator owns browser and phone checks, lab registration, listing and release. Source for the design is the 2026-12-11 Stage 1 brief and PLAN.md draft 2, sections 1, 3, 5, 6 and 8. The earlier trial's first-time grip misses in intern-shadow/NOTES.md motivated a relative drag anywhere on the cloth.

## Pass lines set before measurement

| Script | Required result |
| --- | --- |
| Read the flame | With 250 ms reaction and small noise, pass and score ≥1.5 times a late, noisy hand on the same scored set. |
| Park | No pass holding still, even with a timed lift. No release by waiting. |
| Repeat | No pass cycling a fixed gesture or replaying a memorised hand on an opposing set. |
| First knock | No pass releasing on knock one despite a controlled hold. |
| Primary only | One press per second for three minutes cannot complete the stage. |
| Try again | Retrying the same set with less noise improves the total. |
| Three parts | Give one pair per part. Change that part while holding both other displayed parts fixed. |
| Teach | A left-biased early hand and a centred late hand leave distinct positions, timings and catch outcomes on Nell's changed set. |
| Forgiveness | Carry a terrible scored take through the promotion to the end. |
| Duration | Careful from first input to end, without skipping, takes 100–150 simulated seconds. No assumed reading or thinking time. |
| Human acceptance | See the mark and flame, release on three without audio, recognise your own motion in Nell's hands, see twelve faces and choose a look. Verify 60 fps for B on a phone. Pending coordinator play. |

## Measured on Node 26.12.0

Build 0.1.0. All 14 rows passed in `bots.mjs`. Part order is steadiness, release, quiet hands.

| Probe | Result |
| --- | --- |
| Careful vs sloppy | 86 (38/29/19) vs 13 (7/4/2), 6.62× |
| Park | 0 even lifting on three. Still holding after 180 s without a lift. |
| Same sweep | 0 for a 3.5 s sinusoid of amplitude two radii |
| Memorised | 0 on the opposing wind set with the careful recording |
| First knock | 54 (36/0/18), bounce and no pass |
| Primary only | Still on step one after 360 presses, 100 ms down per second |
| Less noise on Retry | 74 (35/29/10) → 86 (38/29/19) |
| Steadiness | 27/40/20 → 40/40/20 |
| Release | 40/16/20 → 40/40/20 |
| Quiet hands | 36/40/3 → 36/40/20 |
| Nell, left and early | Mean −0.591 radii, −350 ms, bounce |
| Nell, centred and late | Mean −0.011 radii, +167 ms, catch |
| Terrible | Zero-point take reached the window and end card |
| Full first performance | 108.38 simulated seconds including both drops, handoff, replay, answer and pull-back |

The careful script reads the flame from 15 ticks ago, adds two small sine waves with combined peak ≤0.062 radii and lifts 100 ms late. Sloppy uses a 43-tick reaction, ≤0.43 noise and +233 ms. Retry cuts noise from 0.32 to 0.062 with identical reaction and lift. The isolation pairs use the exact cue delay and change mean offset, lift time or the frequency of reversals at the same absolute offset. These are deterministic comparisons of specific hands. They say nothing about the distribution of human scores.

All 16 tests in `check.mjs` passed. They cover cue lead, position and timing boundaries, early and long late lifts, a periodic shake, replay anchors and rhythm, two paces × twelve seeds, interruption, recovery, safe replacement and a tie, corrupt data, header identity, projection maths, finite draw arguments and the page handlers. The last two use drawing and DOM doubles. The handler test disables lab transport, starts with broken storage and missing WebGL, steers from the edge by touch, cancels, pauses, uses mouse with a second pointer present, scores 100, skips to the knocks, reaches the end and retries by keyboard. It never opens a port. No browser, pixels, shader compilation, sound output, device performance, live storage, recording delivery, human play or deployment verified here.

## Builder decisions

GPT-6 built this stage, both looks, audio and checks. Three read-only reviewers of the same model checked rules, input and geometry. No other builder or paid assets. See the dated brief for the owner requirements. These choices are local to this stage.

- A single horizontal relative drag moves the rod. One moon radius of pointer travel moves the hand 1.24 radii. A drag reaching the last 10 CSS pixels continues steering until it turns back. Limit hand travel to ±3.5 radii and the drawn displacement to ±4.55. The simulation retains the full displacement. Hold Space or Enter with the arrows for the same job. Release the held key to drop. Space or Enter also activates the primary menu action. Native focused controls keep their own keys.
- Fixed 60 Hz, seed 12 for both looks, all retries and both paces. The flame leads the displacement by 18 ticks. Move opposite its lean. The first lesson is 20 s with at least one real correction. Without one, only the final puff repeats. Lifting in lesson one pauses. Short taps under 200 ms in later lessons regrip. Later lifts attempt the drop. A held rod never releases by itself. At a full minute past knock three the simulation freezes the last sample until release to bound recording size. Longer delays share this maximum.
- Practice holds 18 s before three knocks 1.05 s apart. The scored hold is 25 s before knocks 0.90 s apart. The fourth and fifth gusts overlap once. The kit's grade and toward vary strength from 1.26 toward 2.55 radii before the seeded variation. Gentler applies 82% strength, longer rises and a 1.20 s beat. Changing pace takes effect at the next fresh grip. Look, sound and motion apply immediately.
- Catch within 0.9 radii and ±367 ms in practice, ±283 ms scored or ±433 ms gentler. With an assumed normal 150 ms late bias and 160 ms spread, kit hitChance predicts 91%, 79% and 96% timing success respectively, conditional on centring. No measured player error model yet. The paper travels 26 ticks to impact. The fox reaches toward a miss. The nose rustles on failure. A catch answers on wood.
- Per gust, show a counter-movement exceeding 0.28 radii with the moon within 0.85 radii for 12 of the 24 ticks around the crest. Each stitch on the chalk ring records that picture. Multiply all three parts by the share shown. Steadiness (40) integrates closeness to centre. Quiet hands (20) penalises abrupt changes in movement over 2, 3 and 6 ticks. Both divide by a fixed duration through the first valid release tick, so shortening a hold gains nothing. Release (40) needs a catch and declines linearly with absolute error. Pass means a catch, at least 70% of pictures and 60 points. Any take can advance.
- Retry keeps the best total for comparison. Go on teaches the take just shown. Nell retimes each recorded interval between matching events. Her gusts start at different times and change strength. The final plateau matches the original so a successful release remains a catch. She repeats the actual knock offset. The sound inside the moon echoes the recorded impact at the same phase of a later beat. The preview plays in full by default. A button can jump to the knocks or past a very late hold. Reduced motion removes the zoom, ripple, depth breathing, drifting dust and idle movement. Essential motion and silent knock cues remain.
- The first preview establishes Nell's take, even at zero. Only at the end of a later preview does a higher total replace it. A tie favours a catch over a miss. Otherwise keep the old take. The same numeric ordering applies to best. A high-control miss can outrank a low-scoring catch, but can never outrank a pass. Retain the previous chosen take. Settings can replay the lessons after promotion without erasing the records.
- Cut paper by default, sound on after interaction, live system motion preference until explicitly set, standard pace. The score phrase rises only for a new personal high after a prior score. A separate room gain runs through the kit context. The only outbound feature is the required kit recorder with its notice and switch. The page supplies fixed event names, numeric outcomes and settings, never text input or its saved path. The kit manages its own consented trace. Start includes version and the settings snapshot.
- The title always appears before resuming for the notice and switch. Save on transitions, every two simulated seconds during a performance, and on page exit. Loss of focus, pointer cancellation and Settings freeze play. A fresh grip resumes a held frame at its previous hand offset. A broken or incompatible checkpoint starts fresh. A failed write shows a warning and play continues in memory.

## Save contract

Read `fox-moon:run:v1` with kit/save.js. `save(g)` returns a plain JSON object. Settings use the kit's separate `fox-moon:set:<id>` keys.

| Field | Meaning |
| --- | --- |
| `v, seed, step, pace, phase, t` | Format 1, wind seed, zero-based lesson, active pace, scene, tick within scene. An interrupted hold saves as ready. |
| `attempts, improved, replaying` | Scored take count, new personal high, whether Nell is performing. This distinguishes the two drop scenes. |
| `takes` | Deduplicated array of completed recordings. |
| `chosen, previous, current, best` | Zero-based indices into takes. −1 means absent. Use `data.takes[data.chosen]` for later stages. |
| `path` | Unfinished input at the ready checkpoint. Empty elsewhere. |

Each recording has `step, seed, pace, anchors, path, lift, answer, wobble, steady, release, quiet, score, pictures, caught, passed`. All times are integer ticks at 60 Hz. Anchors are absolute ticks in order of start, gust onsets (five in practice or seven in the full take), then knocks one, two, three. Each raw simulation sample is `[anchorIndex, ticksSinceAnchor, handX, moonX]`. The time is `anchors[anchorIndex] + ticksSinceAnchor`. Positions use 0.001 moon radii with right positive. The hand is the commanded offset, before the breeze. The moon is the result on the cloth. There is one sample per tick, including the initial grip and the release frame. Pointer coordinates in device pixels are unnecessary.

`lift` is signed from knock three. `answer = lift + 26` records impact timing, including a nose impact. `wobble.bias` is signed mean moon position, `amplitude` is RMS displacement about that mean and `hz` is the strongest non-DC Fourier bin through 6 Hz, zero for negligible variation. `restore` validates anchors and positions and derives scores and replay from inputs. `teach(take)` returns the changed set and Nell's derived recording. Only the source needs storage.

## Renderer contract

Add `looks/c.js`, import it alongside A and B in `main.js`, include it in `looks` and add its short label to `text.js`. The settings panel and query validation enumerate that object. Each module exports four functions.

| Function | Contract |
| --- | --- |
| `init(canvas)` | Receive a fresh, mounted full-size canvas. Acquire the context. Return false on unsupported hardware. |
| `resize()` | Read CSS width and height, set backing dimensions and rebuild caches. Called directly after init and on resize. |
| `draw(state, t)` | Read `{ g, title, reduced }` and active seconds. Never advance the game. Use `g.phase`, `g.t`, `g.set`, `g.path` and `g.copy?.path` for gameplay. Use `t` only for idle effects. Return false for context loss. |
| `dispose()` | Release textures, handles and cached surfaces. Safe after partial init. |

A uses Canvas 2D. B projects each part with magnification `1/(1-z)` at fractional depth z, flame parallax `(1-m) × displacement` and disc-source penumbra radius `(m-1) × sourceRadius`. It averages 24 source positions at cache creation with seven moon blur levels and continuous magnification. Rod centres are aimed along their projection rays. One WebGL pass bends and relights the whole cloth. B caps the backing surface at 1.05 million pixels and falls back to A on missing WebGL, failed initialisation or context loss. This is a performance budget, not a measured frame rate.

## Tried and dropped

The initial 50/30/20 split let the first-knock miss earn 61 and beat a 60-point pass. The 40/40/20 split and catch tie-break close that case. Sampling only at six ticks missed a shake repeating every six ticks. A regression now tests that exact waveform. The first idle probe used only 180 taps, too few to test the corrective requirement. The final probe doubles it. The original two-second late cap lost real lift timing. A ten-second late lift now has an exact regression. Review also caught overlapping keyboard hints, a mixed-input second grip, a malformed phase array, insufficient travel at the edge, a detached sleeve on tall screens, a hidden knock behind Settings, a jumping moon after a miss and fingers appearing before their faces. These received code fixes. Their appearance needs a rendered check.

## Coordinator handoff

Before integrating, run the kit phone baseline. Register and deploy `fox-moon` in human-framework's `LAB_PROTOTYPES` before recording tests. List `/fox-moon/` once in the experiments catalogue. This is a standalone experiment. It has no games.json slug or registered-game matrix entry. From the games repository root, run the following after integration.

```sh
node experiments/fox-moon/check.mjs
node experiments/fox-moon/bots.mjs
cmp experiments/intern/_headers experiments/fox-moon/_headers
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

Open `http://127.0.0.1:4173/fox-moon/?look=a&labRunSource=agent` and repeat with `look=b`. Test 1280×720 and 1222×883 with mouse, then 320×568, 390×844 and 414×725 with touch. Check the 44 px targets, first notice, colours, cloth edges, rods, table taps, legibility with a thumb down, dragging from the edge and no play scroll. Compare both looks at the same point by opening Settings during a hold and regripping. Try sound off, reduced motion, a hidden tab, a reload during the replay and a failed WebGL context. Hear the impact and its answer. Compare a left/early and centred/late preview. Verify replacement only at the end and count twelve faces. Stop the server and test-owned browsers.

On a physical phone, measure B's frame times during cross-gust, handoff and pull-back against 16.7 ms at 60 Hz. Verify audio unlock and separation of the three wood taps, answer and echo. On a registered staging origin with recording enabled, read back the stored version, settings, take parts, retry, promotion and end. Localhost normally sends nothing. The shared suites do not establish those results. The next pass should follow a cold mouse and touch play, especially whether Nell's copied habit is recognisable before the reveal.
