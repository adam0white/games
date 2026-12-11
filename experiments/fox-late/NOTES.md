# The Fox Ate the Moon · 0.3.0

Round 2, 2026-12-11. Adam accepts this slice through play. The coordinator owns the browser, shared checks, catalogue, git and release. One GPT-6 Codex builder changed this folder. One read-only Codex reviewer reproduced interruption, timing and layout defects. The owner's second first-play report and fox/PLAN.md draft 4 set the targets. The older notes below record earlier rules.

## What changed and why

| Second first-play report | Reproduction in 0.2.0 (9985410a) | Decision and regression |
|---|---|---|
| Slow-device warning despite 60 fps | A single 126 ms gap on a frame **or input** stopped the clock before 60 subsequent frames. The title alone never ran that clock. A hover could set its origin before the first active paint. No browser trace identifies the source of the player's actual gap. | Only eight consecutive frame intervals above 51 ms in visible scored play can open the warning. Ignore unowned pointer moves. Drop elapsed gaps above 125 ms. Reset sampling on transitions. The page test covers first paint, idle title, menus, a hidden live take and frame rates from 10 through 120 fps. The clock test also drives 4 fps. |
| A different Press dot, then a second motion | The old guide said Drag just 250 ms before a short descent. The player had to infer the relationship between the countdown, grip and stripe. | Show the next section as a labelled stripe. Send the active light down from near the top for at least 2.1 s. Sweep through the stripe in one movement, starting anywhere above it. Test every approach, preview and transition between rounds. |
| Small towns and a lost release | With one idle miss, a Steady player could still see Lift at 12.38 s. The live picture passed the deadline at 12.88 s and removed the grip before a 600 ms release. No reason survived on the page. | Two large town pictures fill the lower 44% at every width. A press anywhere in the starred town switches immediately. The test checks agreement of the two poses, a 600 ms response, a late tap crossing a deadline and a ninth piece. |
| Repeated compulsory practice | All three jobs stopped on a third pair of misses. One 10-hit run needed eleven returns. | Freeze scored time for **one** example after two consecutive misses. Show the cause in the footer. Resume after a correct gesture or 2.5 s. Permit two examples per job, including across reload and Retry. Finish on a terminal miss. A fresh job starts with untimed hands-on practice. |
| 3/100 for ten hits | A ten-frame sweep 100 ms late on every third call gave 10 hits. The same missed calls reduced all three factors in the old product. | That input now earns 14 points for coverage and 15 for timing, or **29/100**. Ten centred hits earn 31. The card prints each contribution, one line of evidence, the best and a tip. |
| Missing words and distant feedback | The old prompts named noses, clues and knocks. The hand indicator for a first left sweep sat at x=1125 on a 1222 px canvas. | Say story pieces and count visible flashes. Print signed timing beside the actual crossing, tap, aim or final release. Clear it after 1.35 s. A silent miss has no invented hand time. Check the placement against the next target on the full Steady tape at all five sizes. |

### The answer

The falling light crosses a diamond 350 ms before the Sweep label. The last part takes 360–470 ms. A quiet falling tone marks the start of that part. Practice marks a completed stroke with Lift if the player is still holding. The stripe accepts a downward crossing after at least 10.5% of the canvas height in motion. Interpolate the crossing between pointer samples. The four rounds start from intervals of 3.15, 3.56, 2.82 and 3.37 s. The player's speed, inherited handoffs and individual crowd delays still change the rhythm. The old constant interval let the metronome score 66 in an early revision. It now scores 23 on Steady. Keep the inherited three replies and crowd waves. The stroke's speed affects the next interval and the town performances. It carries no separate score.

### One night everywhere

Each town plays its own inherited projection. Schedule the incoming fox to meet the live fox at the same point and in the same direction. The other fox moves the opposite way. Keep the selected position and velocity, including on a rough switch. The crossing alternates between the upper and lower parts of the path. Start with a short demonstration that holds the meeting. Use a separate pair of practice towns so the first scored choice always changes the scene.

A shrinking ring and a tone mark the meeting. A tap more than 1.8 s early gives feedback without using the next picture. This also prevents one late tap from missing twice. After the deadline record a missed picture and keep the live town. Each scored pair brings fresh towns, so collecting six pieces already requires six towns. The nine pictures on the paper moons fill the Story pieces row as they arrive. Put both labels above the row on phones. Keep the ninth picture in the result scene. The last projection still supplies the fox's entry into Moon night.

### Moon night and the cards

Keep the path, head tracking, carrier lag, moon drift, hold and release window. Fill the three numbered rings in turn. A reminder demonstrates just the missed movement or just the three flashes. Pausing a count reminder retains the flashes already shown. The card reports moves with close lanterns, drift and the signed release time. The final card retains the other two totals and bests. Retry remains available during the hatch.

| Job | Points and required work |
|---|---|
| 7 | 45 for landed calls, 55 for precision across all 32. Require 20 hits to pass. Standard half-windows narrow from 940 to 730 ms. |
| 8 | 45 for collected pieces, 55 for smoothness across all nine. Require six pieces. Standard half-window 900 ms. Smoothness includes timing, distance, direction and speed at the switch. |
| 9 | 20 for shape, 20 for a steady moon, 60 for the release. Require the complete path and a release. Keep the 640 ms standard half-window. |

Round the component percentages, then each point contribution. Sum the printed points. A passing take also needs 60 points. Jobs 7 and 8 allow 30 ms at the centre, then decrease precision linearly to zero at 490 and 620 ms respectively. More room widens times by one third. Hits outside the precision band still earn coverage. Every result can continue. A bias over 100 ms late in job 7 earns the diamond tip.

Keep the existing kit controls, storage key and checksum. Migrate active 0.1 and 0.2 saves through the new practice while retaining progress, completed takes and bests. Old cards keep their original total. New take events record component percentages under landed/timing, pieces/continuity or shape/moon/release. Start includes version, career, job and settings. No free text. Hide or blur silently suspends input and audio. Return counts 3, 2, 1 at half-second intervals before continuing. An explicit menu stays open.

## Evidence and acceptance

Run from the repo root with Node 26.12.0.

```sh
node experiments/fox-late/check.mjs
node experiments/fox-late/bots.mjs
node experiments/fox-late/cost.mjs
cmp experiments/intern/_headers experiments/fox-late/_headers
```

37 checks and 30 bot rows passed. Steady hands, Standard timing, seed 5821 for the newcomers at 1222×883.

| Scripted player | The answer | One night everywhere | Moon night |
|---|---:|---:|---:|
| 600 ms, 10 px | 45 | 46 | 40 |
| 250 ms, 6 px | 78 | 77 | 73 |
| Expert | 98 | 98 | 95 |

The slow hand finished the initial practices in 2.08, 1.45 and 3.17 s. It earned 32 calls and nine pieces. Its late sweeps earned no precision points. On Retry the identical hand started at the diamond and scored 78. The 250 ms hand hit all eight opening calls. Both use only the drawing guide and English labels via hand.mjs. The expert uses cue times with small seeded errors. The 320-career check covers both hands, both reaction times, all five viewports and seeds 1–16. No career needed another practice. The stationary, repeated gesture, once-per-second primary action, metronome, leftmost town and straight path all failed. The careful Steady career took 258.9 simulated seconds including transitions. Quick took 251.6 s.

An additional in-memory comparison loaded the 0.2.0 simulation and bots from the checkout's original revision 0ed356ead1b3. It sampled both careful careers every 600 ticks and at job completion. All 66 snapshots migrated with bests intact. All sampled unfinished jobs reached a card or hatch under the new precision script. The checked-in tests also cover both old formats and broken data.

The page test uses DOM, recorder and audio doubles. Canvas tests check drawing commands, captions and coordinates. No browser, port, shared suite, catalogue change, commit or deployment here. The coordinator still needs to check actual pixels, mouse and touch, frame pacing, audible cues, live recording and a fresh human play. In particular, can a first-time player make the sweep from the falling light, then see a single fox continue across the first town switch?

---

# The Fox Ate the Moon · 0.2.0

Round 1, 2026-12-11. Adam accepts the page by playing it. The coordinator owns the browser, audio, recording service, catalogue, shared checks, git and deployment. One GPT-6 Codex builder made the changes. Two read-only Codex reviewers measured the baseline and checked failure paths. The brief and the sibling fox/PLAN.md draft 4 set the targets. The 0.1.0 notes are preserved below as historical evidence.

## What failed

The first desktop player never scored in fourteen minutes. I could reproduce these mechanics in Node. I could not reproduce their exact mouse movements, frame rate or experience.

| 0.1.0 probe | Observed result | 0.2.0 regression in check.mjs or bots.mjs |
|---|---|---|
| Leave the first call untouched, then park a pressed pointer | The untouched scene held at tick 155. One stationary press took it to 32 calls and a zero score at tick 6,094. | All jobs wait for a gesture. Practice alone cannot complete a take. Two misses stop the show. |
| Tap nine times below the live picture | All nine switches scored at time zero. | A slide and correct release are required in practice. Taps and stationary grips return to practice. |
| Press on the fourth light without dragging | The fox reached four lights. No feedback appeared. | The nose, hold and third knock must all be tried before any path credit. |
| Inspect feedback, counters and labels | Only an end caption, no hand time or hit count, and no accessible label on the bar. The round display could lag the ninth call. | Signed marks, silence, the ninth call, progress label and vocabulary checks. |
| Exercise the old 100 ms frame clamp | At four frames a second only 400 ms of each second ran. Pointer times came from the last rendered step. | Four frame rates exercise the same page timer and timestamped event handlers. |
| Intersect the old second-column track with the fox polygon | 142 of 186 sampled vertical pixels at 1222×883 lay on the silhouette. The cues were painted last but shared its outline. | All eight grips clear the clipped puppet band at all five sizes. Wave tests compare distance, delay and scatter. |
| Inspect the old careful bot | It could read precise cue times, simulated positions and future target coordinates. | A second controller reads only what the page draws. Test both hands, multiple noise directions and all five sizes. |

## Decisions

- Use one practice step per job, including retries. No timer can complete it. A wrong gesture resets the grip. If a grip expires while pressed, the player sees a reminder to lift. The next attempt is immediate. Scored time and inheritance stay still. Practice never adds a hit. The first correct motion starts the show without another button.
- **7.** Press the gold dot. Drag down when it turns green. Cross the stripe with the light. Lift. A slow pulse demonstrates the direction during practice. The dot changes to Drag 250 ms before motion. The minimum approach is 1.48 s, so the next cue remains visible after a late call. Hold time before the drag does not set the requested speed. Use the interpolated crossing between pointer samples. A stroke that expires cannot spend the next call. The hit requires a majority response within the time window. Timing, drag speed and crowd reached still score separately. Show both the whole take and the current eight calls. A take consisting solely of expired calls keeps its last call open.
- **8.** Practise on one highlighted town with the live fox stopped at the clue. Slide left to the star and lift. In the show any incoming town works. Invert the town's changing projection speed to draw the matching position. Repeat the sight line above a finger. Lift appears when the noses and clue align. The score uses the actual released position, direction and speed. A press alone never switches towns. A slide wider than 0.8% of the canvas does. Small corrections above 0.2% restart the idle check. The last missed switch replays the ninth picture with its original choices.
- **9.** Drag from the nose to the star, hold for a quarter second, then lift on three. Practice holds the third knock indefinitely. The target leads the carriers by one light. If progress stalls for a second the star returns to the missing light. The next star fills over 400 ms. Its timing mark is advice. The path still scores shape and steadiness over new ground, then the actual final release. Only offer Lift during its release window. Keep the forty towns lit at the foot of the stage.
- **Recovery.** Two consecutive misses freeze the take on guided practice. A call can expire, a town switch can fail or miss its window, and the fox can stall or miss a count. Four seconds without starting a slide or gaining ground counts as one missed prompt. A held slide is evaluated against passing clue windows. The slower demonstration waits on the same crowd, clue or lead. On a repeated hold the inherited knock intervals stretch by 25% before waiting at three. A correct rehearsal resumes at the saved place. Hits clear the miss count. Untimed practice, pauses and time away add no misses.
- **Feedback.** A gold line marks the light. A coloured dot marks the hand on the early or late side. The caption gives the difference in ms or seconds, even on hits. Silence has no fabricated hand time. The marks compare the stripe crossing, the incoming town's clue and the star or last knock respectively. The progress bar names what it counts. Use hand actions on the canvas. The option now reads Timing / More room and keeps its old stored value and one-third wider tolerances.
- **Art and sound.** Keep the warm paper silhouettes. Separate the puppet band from the audience. Build the crowd out of cached groups in fifteen rows. Send three waves from the called section at the inherited knock intervals. A close call raises lamps together and adds a rising chord over a low wood sound. Larger errors scatter the wave and shorten and detune the answer. Carry the reply into the footlights and harbour windows. Reduced motion retains essential timing and removes crowd lift, decorative pulses, jitter and zoom. Cache roofs, scenery, cloth grain, repeated figures and the projection paths. Cap backing density at 1.25× from 900 CSS px and 2× below it. Keep all play coordinates in CSS pixels.
- **Persistence.** Keep the kit keys, recording event fields and save envelope. Validate the old checksum before migrating 0.1.0. Retain job progress, inherited takes, cards and bests. Bring an active old job back through its lesson. A cancelled or reloaded grip never counts as a release. Invalid data falls back to the start screen.

## Time

clock.js advances fixed 60 Hz steps against monotonic animation and input timestamps. Each callback consumes all complete steps and keeps the fraction. Input also uses the fraction to judge a crossing, cut or release. A frame gap over 125 ms pauses before catch-up. At most eight steps fit a frame including a carried fraction. Six consecutive frame intervals totalling over 306 ms also pause, including uneven delivery below about 20 fps. The pause dialog says the device is too slow and offers Resume. Resume starts a new clock origin and discards time spent away.

The page harness drove 10, 30, 60 and 120 fps. The same 2.637 s stroke crossed 37 ms late. The reply was due at 3.187 s in all four runs. The clock test also compared all six knock ticks of two calls. At 10 fps the harness pressed Resume after each automatic pause and excluded seven-second breaks from active time. A separate 250 ms gap advanced zero ticks.

## Measured in Node 26.12.0

Run from the repository root.

```sh
node experiments/fox-late/check.mjs
node experiments/fox-late/bots.mjs
node experiments/fox-late/cost.mjs
cmp experiments/intern/_headers experiments/fox-late/_headers
```

32 checks and 31 bot rows pass. The first success below is the first scored hit from job entry, including practice. The score is for the whole job. Steady hands, Standard timing, seed 5821.

| Viewport | Job | Practice done | First scored hit | Score |
|---|---|---:|---:|---:|
| 1222×883 | 7 | 0.92 s | 3.55 s | 79 |
| 1222×883 | 8 | 0.87 s | 12.25 s | 86 |
| 1222×883 | 9 | 2.48 s | 3.12 s | 69 |
| 414×725 | 7 | 0.92 s | 3.53 s | 78 |
| 414×725 | 8 | 0.87 s | 11.55 s | 69 |
| 414×725 | 9 | 2.48 s | 3.15 s | 69 |

hand.mjs imports only text.js. It sees the visible handle coordinates, words and targets from guide.js. It reacts after 250 ms, aims six pixels off in seeded directions and rounds to whole pixels. It presses first, then uses a fixed 400 ms drag on every call. It follows the visible star and waits for Lift. The harness sends viewport pixels through the same pointer mapping as main.js. It assumes 1× density and no safe-area inset. The header and footer consume 178 px on desktop and 154 px on phones. This tests the instructions a hand could follow. It cannot measure how long someone takes to understand them.

All 64 additional careers passed on seeds 1–16, both hands and both target sizes. Minimum scores were 73, 65 and 66. The latest first hit was 12.60 s. The other three requested sizes passed on the primary seed. Precision bots scored 87 / 88 / 83 against 44 / 53 / 45 on Steady and 87 / 85 / 80 against 39 / 34 / 41 on Quick. Less noise improved each score. Stationary, repeated-gesture and primary-every-second players each failed all three jobs even after receiving the correct lesson. The Steady replay on Quick stopped in job 7 at re-teaching. The separate job replays failed too.

### Drawing cost

The brief reports 40 fps on desktop in headless Chromium, approximately 25 ms per frame, and 60 fps at 414×725. This sandbox has no browser. The 60 fps desktop target of about 16.7 ms remains unverified. The following are rounded means per sampled frame on a 1222×883 canvas, including offscreen work. cost.mjs warms the opening twice and samples the Steady precision tape every 15 ticks, including later cache refills. Count context methods, excluding property writes and gradient stops. Paint operations are a subset. Neither count measures GPU, compositing or browser frame time.

| Job | Samples before / after | Context calls before / after | Paints before / after | Gradients before / after |
|---|---|---|---|---|
| 7 | 415 / 417 | 22,864 / 357 | 1,332 / 144 | 10 / 1 |
| 8 | 460 / 463 | 5,118 / 1,201 | 1,794 / 191 | 15 / 0 |
| 9 | 307 / 317 | 3,447 / 870 | 1,073 / 573 | 43 / 2 |

The coordinator still needs rendered layout, frame times, real mouse and touch, sound, live recording and cold human play. The human targets are understanding within 20 seconds and first success within 40 seconds per job. No browser, server, network request, shared suite, git action or deployment ran here.

---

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

