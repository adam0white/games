# The Fox Ate the Moon · 0.1.0

Adam judges the joined late game by playing it. The coordinator owns browser, audio, lab registration, catalogue, git, CI and deployment. One Codex builder owns the page and Node evidence. Source is the 2026-12-11 brief and fox/PLAN.md draft 2. The earlier play showed an appetite for beating a score. The owner wants the player's own work to matter again at a larger scale.

## Acceptance written before measurement

Use the page's actual fixed steps and pointer inputs. Run both careers. A successful performance needs 60/100 and the required pictures or path. Permit continuing with a rough take. No score on an unfinished path. No synthetic judgement of fun.

| Probe | Required result |
|---|---|
| Careful vs sloppy | Careful (about 95% aimed gestures, 250 ms reaction and pointer noise) passes and scores at least 1.5 × sloppy (about 60%) separately on 7, 8 and 9. |
| Shortcuts | Holding still, repeating one gesture and pressing the primary control every second each fail on all three jobs. A metronome fails 7. Always choosing the leftmost picture fails 8. A straight drag fails 9. |
| Inheritance | Print both staggers, town tempos, drift and entry. Replaying the exact Steady input tape on Quick loses at least 15 points versus a fresh careful Quick player on each job. |
| Practice | Repeat the first attempt with smaller errors and beat it on each job. |
| Agency | No interval over eight simulated seconds with no useful input available. Include both promotions. |
| Duration | Careful play takes 240–390 simulated seconds through the ending. |
| Independence | Show two plays for each of nine parts that change that part while keeping both others equal. |
| Recovery | Interrupted play resumes. Invalid saves cannot block a new start. Options, retries, input cancellation, both layouts and a poor inherited take get explicit checks. |
| Human acceptance | Play cold, muted and with sound, in all five requested viewports. Can a person finish unaided and name what to improve? This remains with the coordinator and Adam. |

## Results in Node 26.12.0

All 16 checks and 29 bot rows passed. The two careers start with the same layout. All runs below used Standard. The main comparison uses three incoming pictures. Scores are out of 100.

| Bot or measure | Steady 7 / 8 / 9 | Quick 7 / 8 / 9 |
|---|---|---|
| Careful | 87 / 88 / 83 | 87 / 85 / 80 |
| Sloppy, carrying its own takes | 44 / 52 / 46 | 39 / 29 / 40 |
| Sloppy, starting each job from careful's previous take | 44 / 44 / 45 | 39 / 29 / 41 |
| Less noise, carrying its new takes | 93 / 92 / 91 | 92 / 92 / 88 |
| Less noise, same job starts | 93 / 90 / 91 | 92 / 93 / 89 |
| Two pictures, careful | 87 / 84 / 83 | 87 / 89 / 80 |
| Two pictures, sloppy | 44 / 48 / 45 | 39 / 43 / 41 |
| Two pictures, less noise | 93 / 92 / 91 | 92 / 90 / 89 |
| Still | 0 / 0 / 0 | 0 / 0 / 0 |
| Repeated gesture | 0 / 2 / 0 | 0 / 2 / 0 |
| Primary each second | 0 / 0 / 0 | 0 / 2 / 0 |
| Metronome / leftmost / straight | 30 / 42 / 0 | 15 / 43 / 0 |
| Steady input tape | 87 / 88 / 83 | 25 / 3 / 0 |
| Active seconds | 103.5 / 115.0 / 76.7 | 99.3 / 93.5 / 75.3 |
| Longest measured gap in play, seconds | 2.03 / 0.50 / 1.00 | 1.35 / 0.50 / 1.00 |
| Including two pullbacks and the hatch | **309.3 seconds** | **282.2 seconds** |

A zero includes an unfinished job. The complete Steady tape on Quick stalled at the fourth harbour light. Replaying each job separately from a careful Quick start gave the same three scores. Each separate replay gives the last input another 25 seconds to settle. The full replay preserves the original input and promotion times.

| Inherited value | Steady | Quick |
|---|---|---|
| Street handoff offsets in beats | .42 .87 .24 1.05 .58 .11 .72 .29 | .06 .35 .92 .18 .83 .67 .14 .98 |
| First eight projection rates | .914 .780 .892 .865 .872 .864 .871 .952 | 1.215 1.082 1.026 1.250 1.068 1.060 1.241 1.128 |
| Wobble at phase .35, in moon radii | .315, −.097 | −.824, .353 |
| Fox entry x, y, speed in normalized scene units | .167, .453, .126 | .183, .409, .159 |

Each row below uses two Steady plays with the same job start. Only the indicated part changed at the displayed integer precision.

| Change to the gesture | Reference parts | Changed parts |
|---|---|---|
| Sweep 250 ms later | 99 / 99 / 100 | 63 / 99 / 100 |
| Take 40% longer to sweep | 99 / 99 / 100 | 99 / 66 / 100 |
| Move the sweep sideways by 8% | 99 / 99 / 100 | 99 / 99 / 70 |
| Shift the incoming picture another 1% of screen width | 92 / 100 / 100 | 74 / 100 / 100 |
| Cut .11 cycles earlier | 92 / 100 / 100 | 92 / 0 / 100 |
| Use the relay towns for five cuts | 92 / 100 / 100 | 92 / 100 / 67 |
| Lead two lights ahead | 99 / 94 / 98 | 90 / 94 / 98 |
| Keep shaking the hand | 99 / 94 / 98 | 99 / 46 / 98 |
| Release 440 ms late | 99 / 94 / 98 | 99 / 94 / 30 |

## Measurement decisions and limits

- Bots use the public step, action and normalized pointer functions. The deterministic error schedule uses the same seed and error directions on replay. The 95% and 60% settings are intended aiming rates. With 32 calls, nine switches and 31 leads the schedule assigns 70/72 and 44/72 ordinary errors respectively. The other errors are larger. On the short nine-switch sample, all nine careful gestures get ordinary errors. The sloppy hand adds 3.6 times the ordinary noise. Practice cuts ordinary noise to 35% and leaves the large-error schedule in place.
- The careful hand anticipates the visible sweep and release cues with 250 ms of reaction time. It tries the next lead 250 ms after a light and repairs an overshoot. It samples the ghost every 250 ms, comparing current positions over possible slides. It knows the circle locations, motion cues and projected coordinates exactly. This is an idealized operator. The times exclude reading, score-card decisions and voluntary retries. No person has played this build here.
- The metronome gets the correct bank each time and a perfectly timed first stroke. It repeats a 333 ms sweep every 3.15 seconds. The leftmost operator still tracks the ghost. The primary bot tries advance, a key hold and a centre press every second. The page harness also alternates the actual Pause and Resume controls.
- Every half second of the careful tape, the availability probe forks state to try a real invitation, a different cut or a different heading or release. It counts both five-second promotions and the four-second hatch as wholly unavailable even though each can be skipped. Score cards accept immediate input. The largest measured interval was five seconds.
- The command audit exercises the five requested dimensions, both motion settings, each clue, both pullbacks and the hatch. The page test feeds the Steady tape through the actual event handlers with doubles for the DOM, storage, animation clock, lab, zoom and audio. It checks pause, save, resume, retry, the three scored takes, promotions and end. Neither test renders pixels or verifies the live service.

## Builder decisions

The primary Codex builder wrote all ten files. Two read-only Codex reviewers inspected the rules and cold-play risks. Neither wrote code. This trial uses only look A and the two requested starting careers. The same shadow geometry, hanging rods, linen texture, vermilion paper, warm lights and dark blue skyline carry through the three jobs. No external assets, purchases, extra game requests or music bed. Short synthesized wood knocks, paper sweeps, plucked notes and a glass sound leave the rhythm exposed. The kit owns the recording notice, switch and its own transport.

- Play in normalized coordinates at 60 fixed steps per second. Cap a delayed animation frame at 100 ms. Pause on leaving the page. Capture one pointer on the canvas. Keyboard activation follows the primary control or the focused native control. Space also braces the moon. Keep menus zoomable. Use 44 px minimum buttons. Render at up to 2× density. Below 660 CSS pixels show two incoming towns. The small-town band is the bottom 30% of the play surface.
- Default to sound on, the system motion preference and Standard. Reduced removes parallax and lantern jitter, limits crowd lift and cuts to the small stage during a promotion. Keep timing, drift, the path, separation and release visible. Gentler widens the sweep, cut and release tolerances by one third. Save a separate best per career, job and pace. The current take always supplies the next job. A retry keeps the old best and the earlier jobs. A low score can continue. Each subsequent career replaces the active run and retains bests.
- Store the versioned run and bests under `fox-late:run:v1` through kit/save.js. Checksum the snapshot for accidental damage. Save on completed gestures, decisions, pause and every 1.5 seconds of play. Reload offers Resume on the recording screen. Discard an unfinished grip and restart the last count-in. Reject old versions and broken data. Blocked storage leaves the page playable. No away-time calculation.
- In `sim.js`, `hands` defines the early-take contract. Store equally spaced x/y samples between knocks, release in beats from knock three and knock offsets from the first. Store peck intervals, swing width, strides per beat, lamp drift at transfers and each crowd's offset from its handoff. Only event offsets and ratios drive the next job. The current scene's clock exists for resuming and drawing. A changed career supplies no score bonus.
- Each part is a percentage. For fractions a, b, c in display order, round each part first and then round the total to the nearest point. Pass at 60 and the required coverage. Keep the whole observed score visible even on a rough take. The chick appears after a completed path even if the release missed.

### 7 · The answer

Four phrases call each of eight sections once. The player crosses the lit ring from above, following a falling bead. The first light waits for the player. Later unanswered cues count as misses. Reply delay is .13 seconds plus the inherited handoff offset at one beat per second. A short delay makes the section answer early relative to its neighbours. A faster sweep pulls the next beat closer. The next starting interval is 3.15 seconds times the stroke multiplier, bounded to .82–1.18, with increasing syncopation. Each crowd repeats the three saved knocks at .29 seconds per beat. A fading wave travels across the heads for each one. A passing take cracks the moon.

Score reply timing and separation, how closely each sweep sustains the requested speed, and the fraction of the bank reached by the hand. Blank strokes lose all three parts. Require at least 20 majority replies. Total is `100 (abc)^0.65`. The half-window shrinks from 920 to 575 ms using kit/curve.js. Given unbiased Gaussian error with an assumed 250 ms standard deviation, kit hitChance gives 99.98% to 97.86% inside those edges. Credit declines from the centre. Human errors remain unmeasured.

### 8 · One night everywhere

Each of forty projections uses its section's average stroke speed and pause, with a bounded tempo so an instantaneous swipe cannot ruin the night. Nine story marks sit .23 cycles apart in reverse order on the closed flight. The live projection moves forward. The next mark usually needs most of one orbit. Every incoming picture has the requested clue. Two relay towns alternate on the left. The other slots bring fresh towns. Twenty visiting towns can appear during nine cuts plus the opening town. All forty squares stay lit at the harbour.

Press below the live image. Horizontal travel of 48% screen width scrubs one cycle in either direction. Keep the chosen town's phase when releasing. The two nose dots and arrows show position, direction and speed. The clue window is ±.081 cycles. Breaking continuity draws a fracture at the moon. Match quality multiplies distance credit, direction agreement and speed agreement. Multiply by the fraction of clues shown and a distinct-town factor. Total is `100 ab(.35 + .65c)`. Require six clues and five different towns. A new town alone cannot rescue a bad cut.

### 9 · Moon night

Start the head at the actual last cut's position and speed. Cross to the opposite side, then curl around the moon. Resample the route every .068 scene units. Light each successive point within .042. Four hundred lights use twenty depths of kit/feel.js trail from 65 to 1,623 ms. The bird sets their stride. The nearest move first. Large separations disperse the lights and fade the paper outline. Score the worst separation on each leg. Integrate moon drift only over new progress toward the next light. Extra time standing still adds nothing.

Holding within .012 for 240 ms steadies the moon. Space does the same while the fox walks toward the last aim. At the end, lifting before knock one resets the count. A held count repeats if missed. Release error falls to zero credit at ±640 ms (98.95% modelled inside with the same 250 ms assumption). A miss retains some path credit. Total is `100 sqrt(ab)(.32 + .68c)` after the whole path and a release. The chick repeats the first knock pattern. The five-second pullbacks, four-second hatch and all score decisions are skippable or immediately actionable.

## Tried and dropped

- The first equal geometric mean let weak continuity ride on two high parts. Steady scored 95 against 77, below the requested ratio. Making continuity and clue delivery both count multiplicatively fixed that. The first crossing took about 52 seconds. Slower carriers with the same visible lead moved it toward 80 seconds.
- The first clue windows overlapped and a reviewer could show several clues with almost the same pose. Separated the marks and slowed the orbit. Bounded inherited stroke rates after a fast-swipe probe. Changed shape scoring to charge the worst split on each leg, including detours.
- Subtracting one floating-point step lost or doubled knocks. The original careful tapes emitted 95 and 97. Comparing exact tick boundaries gives 96 on both. The first cue now repeats its demonstration while waiting. Before the first final knock, a regrip no longer drops the moon. After cut nine the final picture fills the cloth, avoiding a nonexistent tenth town selection.

## Coordinator handoff

From the games repository root, reproduce the scoped results.

```sh
node experiments/fox-late/check.mjs
node experiments/fox-late/bots.mjs
cmp experiments/intern/_headers experiments/fox-late/_headers
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

Use the test browser at `http://127.0.0.1:4173/fox-late/?labRunSource=agent`. Check mouse at 1280×720 and 1222×883, touch at 320×568, 390×844 and 414×725. Check the notice, focus, 44 px targets, fitting the end card, no play scroll, the two-picture ghost at both edges, audio unlock and mute, reduced motion, pause and reload during each drag. Compare the final split and recovery with the moon steady and drifting. Stop the local server and close test-owned browsers afterwards.

The coordinator owns the trial catalogue entry and registration in human-framework `LAB_PROTOTYPES` before recording can be verified. On a consenting test run, read back the build, settings, each take's named parts, retry, both promotions and end. The kit suppresses normal localhost uploads. Run the phone suite on the baseline and integrated tree, then the lane check on integration.

```sh
node experiments/kit/check/phone.mjs
npm run check:lane
```

No browser, human play, real audio, live recording, git operation, shared check or deployment ran here. The next useful evidence is an unaided muted phone run and a desktop retry. The specific play question is whether a player can tell when to shorten the lead before the lanterns separate on the curl.

