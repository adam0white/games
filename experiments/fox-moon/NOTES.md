# The Fox Ate the Moon · 0.3.0

## 0.3.0 changes to port

Port the following together. Files and the renderer entry points stay in place. The 0.2.0 notes below are historical.

| File | Changed or added functions and values |
| --- | --- |
| sim.js | `version`, `MARK_TICKS`, `script`, `judge` (including `points`), `peakOf`, `record`, `teach`, `habit`, `lesson`, `grip`, `lift`, `finish`, `primary`, `markedSlip`, `skipTo`, `tick`, `save`, `restore`. Keep ticking ready during grace. |
| main.js | resize callback, `measureSlip`, `stats`, `advice`, `timing`, `learned`, `scoreCard`, `prompts`, `canSkip`, `show`, `changed`, `travel`, pointermove callback, `steer.mouse`, onLeave callback. Pass the measured slip rectangle to the renderer. |
| looks/theatre.js | `pose`, `composition`, `theatre` with `sheet`, `resize`, `draw`, `room`, `moonFace`, `annotations`. Keep the foreground call for B. |
| looks/marks.js | `marks`, `stream`, `swing`, `fist`, `count`, `timeline` (including `gap`), `review`, `pathLine`, `signature`, `compare`, `ghost`, `introduce`. The old comparison's `xAt` and `yAt` are gone. |
| looks/room.js | `windowScene` now takes the run, left margin and usable height. |
| text.js, style.css | Port the English table, including `countdown`, `aim`, `timing`, `smooth`, `factor`, `before`, `after`. Remove `offRing`. Port the full-stage positioning, cue and card rules together. |
| Test helpers | harness.mjs adds `moonX` and `steering` with `delta`, and extends the command spy. bots.mjs moves `moonX` to the harness, changes `newcomer`, adds `attempt`, `playSlow` and new probes. check.mjs adds `labels` and the round 2 tests. The old test callbacks for version, timing, tap, ties, handler walkthrough, phone marks, layout, replay and safe replacement follow the new boundaries. |

No edits to index.html, sound.js, looks/a.js, looks/b.js, looks/paper.js or _headers.

## Round 2 acceptance · 2026-12-11

Source is the second cold play report (fox/reports/cold-fox-moon2.md), the round 2 brief and PLAN.md draft 4. Adam accepts the feel and look through play. The coordinator owns integration and live checks.

- From the first held frame in practice and the scored take, show the waiting fist, three knock outlines and time to knock one. Show wind separately. Recover one mistaken release in the second before it ends the take. A timeout or another early lift reports timing.
- Introduce Nell before teaching. Keep the full canvas under a translucent slip. Keep the stage subjects and raw trace clear. Mark all three knocks, the actual release and the time before knock one.
- Measure signed travel at 1222×883 from actual mouse events and canvas commands. Require 1 px per px within rounding by frame four at 60 Hz. Include still air, the first crest and the sudden reversal.
- Trace every raw sample in two seconds. Match the largest error on both moons and at the window. Equal scores with opposite errors must change the habit and the visible replay. Require the same focused ring and moon in both looks.
- At 600 ms reaction and ±10 px, catch in practice, score at least 35 on the first full take and improve from the tip under the same lag and noise. Keep the 250 ms mouse near 65–70 and an expert near 90. Retain the anti-idle, repetition and safe-retake checks.

## Round 2 results and decisions · 0.3.0

GPT-6 built this round. A second GPT-6 session reviewed the rules and event handling read-only. Its two findings were a grace period expiring on blur and a missing label when the largest slip fell on release. Both have regression tests.

**Reproduction.** Node 26.12.0 passed the 33 original checks and 23 bot rows on 0.2.0. I ran the old page handlers on a 1222×883 stage. A stationary mouse released 15.8, 13.2 and 4.3 seconds early scored zero each time. The first and third cards also blamed the ring. The first frame showed no canvas labels. The old 600 ms script missed in practice and scored 25 in the full take. The very first frame of teaching drew 3,296 line segments across the scene for a 1,645-sample recording. The comparison clipped movement beyond 1.9 radii. The rod ran behind the fox, and the ghost and moon often overlapped. In B the blurred sprite at copy tick 100 had a 240-unit box against 222 for focused paper. These are controlled inputs and command traces. The cold player's individual pointer paths were unavailable.

1. The first lesson teaches steering alone. Practice and the full take show the waiting fist, three numbered outlines and whole seconds to the first knock from the first frame. Only actual contacts fill the seals. Hang pointed teal gust flags over the flame. The first pre-knock lift in each scored take freezes the recorded frame for 60 active ticks, including a down and up on the same frame. A new grip resumes there and costs up to two steady-hand points. A second early lift is final. If nobody regrips, judge the original release on timeout. Settings and loss of focus suspend the countdown. Cancellation remains free. Record a single take event when the decision is final.
2. Use “gust” and “knock” throughout. The card counts held gusts and shows In the ring, Letting go and Steady hand. Timing wins over position when both fail. Show one tip and the actual deduction for gripping again. A player can keep playing after a zero. The best total and the take Nell keeps remain separate.
3. Name Nell beside her face while her hands are on the fox. Show the player's larger hand entering from the other side. One of Nell's hands rises for the knocks. Her two star cuffs close around the moon pole during teaching.
4. Keep the stage mounted at full viewport size. Lay translucent paper on the left in landscape and low on the cloth in portrait. Use the measured card bounds for review and the final window. A host with an inset canvas must supply the slip in stage coordinates. The vertical path and numbered time scale remain on the cloth. Move the grips below the fox's face for review.
5. Place the release dot on three evenly spaced knocks with a teal catch interval. A break before knock one separates the long hold from the beat scale. Map that stretch from the original grip to knock one. A 5 s early release now says 3.2 s before the first knock. A 15 s early release says 13.2 s before it. Label very late releases after a second scale break.
6. Set relative travel to one CSS pixel per pointer pixel for both mouse and touch. Rebase the mouse at the travel stop. Only touch and pen have edge continuation. Move the lower grip with the commanded hand and let the pole tilt toward the paper. The arrow by the ring and the flame lead the wind by 18 ticks. Keep the original gusts, anchors and 60 Hz recording. The reported large movement is possible during the reversal even without input. This does not identify the cause in the cold player's particular frames.
7. Trace every raw moon coordinate in order over 120 ticks. Fit one linear scale to the whole trace and hold the last dot for 12 more ticks. Pick the largest absolute error, breaking ties near mid-take. Keep the onsets and strengths around it unchanged on Nell's set, including the adjacent onsets needed for the replay clock and fade. Change the other gusts as before. Play the original at its corresponding source tick beside her, with the ghost on the left. Stamp both positions with the same star for up to 100 ticks, even across release. Skip first approaches the slip. Name a missed knock, wide release, sustained drift, timing bias on a nearly centred take or isolated slip, in at most six words. At the window exaggerate displacement with bounded scaling while preserving its sign. For a timing fault show knock three against the drop, limiting the staged time difference to 48 ticks. The signed recording retains the full difference. The window depicts the just-played candidate even if the end card keeps an earlier take.
8. Keep the early limits and original score curve through 250 ms late. Allow 45 ticks late in practice, 40 in the scored take and 48 on Gentler. Beyond 250 ms, subtract half a point per tick, then taper at two points per tick to eight on the last catch frame. A slower first curve gave 37 on desktop but as little as 30 with phone noise. I adjusted only the late credit. No change to the required gusts, time inside, perfect score or pass threshold. The tip asks the player to match the gap between knocks one and two.
9. Draw the held moon and chalk together on the focused foreground at unit magnification with no halo in both looks. Keep light, cloth motion and depth for B's other shadows. The moon can soften away from contact during the drop.

**Save compatibility.** Keep `fox-moon:run:v1` and the sample layout below. Optional `grace` is the remaining active ticks for the frozen lift. Optional `regripped` on the run and the affected recording preserves the deduction. Missing flags mean zero and false. Recompute peak, penalty, replay and scores from recorded inputs, including on an older v1 save. The wider late allowance can change the previous best. A same-frame release now has a one-sample recording.

### Signed mouse travel in CSS pixels

Run `node experiments/fox-moon/bots.mjs`. The before columns are measurements saved from 0.2.0. The script measures the current build via the kit listeners and the translation of the unblurred moon sprite on look A. At 1222×883 and 60 Hz the first crest is flat from tick 97 through tick 183. The turn begins at tick 795. Each cell gives displacement after 100 ms and 500 ms.

| Mouse px | Calm before | Calm after | First crest before | First crest after | Turn before | Turn after |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | −14.30 / −217.57 | −14.30 / −217.57 |
| 10 | 9.01 / 9.01 | 10.01 / 10.01 | 9.01 / 9.01 | 10.01 / 10.01 | −5.28 / −208.55 | −4.28 / −207.55 |
| 30 | 26.98 / 26.98 | 29.98 / 29.98 | 26.98 / 26.98 | 29.98 / 29.98 | 12.68 / −190.58 | 15.69 / −187.58 |
| 100 | 90.01 / 90.01 | 100.02 / 100.02 | 90.01 / 90.01 | 100.02 / 100.02 | 75.71 / −127.56 | 85.72 / −117.54 |

The new response was present by the first simulated frame (16.7 ms). After subtracting zero-input movement it stayed within 0.07 px of the input at all three sample times. This excludes hardware and browser latency.

### First play and retry

The slow bot starts on a broken save, clicks the title, steers through both lessons on one grip, catches the practice drop, plays the full take, reads the tip and presses Retry. It samples the displayed error 36 frames late, corrects every nine frames, adds seeded ±10 CSS pixels to each aim and rounds pointer coordinates to pixels. Retry uses identical movement and noise. It schedules release one observed gap after knock two, allowing the same 36 ticks to react. It never reads the scripted knock times. Only the middle score changes.

| Viewport | Practice | First | Retry |
| --- | --- | ---: | ---: |
| 1222×883 mouse | Caught | 42 (18/16/8) | 66 (18/40/8) |
| 1280×720 mouse | Caught | 41 | 65 |
| 320×568 touch | Caught | 37 | 61 |
| 390×844 touch | Caught | 38 | 62 |
| 414×725 touch | Caught | 39 | 63 |

The 250 ms ±6 px mouse scored 69 and touch scored 64. All twelve additional noise patterns passed on both. The 100 ms ±2 px mouse scored 90. Parking scored zero. Zero of 27,200 periodic sweeps per pace passed. A reversed set defeated the memorised recording. The primary-only hand stayed in lesson one.

**Local evidence.** All 47 tests and 35 bot rows passed on Node 26.12.0. The headers matched. Run `node experiments/fox-moon/check.mjs`, `node experiments/fox-moon/bots.mjs` and `cmp experiments/intern/_headers experiments/fox-moon/_headers`. The tests include sign-opposed equal scores, a one-tick excursion to each of ±5 radii, exact inversion of every drawn trace vertex, a last-frame slip and the window drop against knock three. I also inspected temporary Node Canvas stills of both looks, using rectangles for the slip bounds. This revealed the fox overlap and poor timeline contrast. The frames omit DOM text, browser layout and the WebGL pass. The coordinator still owns browser and physical-device checks, audio, performance, real storage and lab delivery, cold human play, integration and release. No repository or phone suites ran here.

## Historical notes · 0.2.0

Stage 1 only. Adam picks a look by playing the same part in both. The coordinator owns browser and phone checks, lab registration, listing and release. Source for the design is the 2026-12-11 Stage 1 brief and PLAN.md draft 4, sections 1, 3, 5, 6 and 8. The earlier trial's first-time grip misses in intern-shadow/NOTES.md motivated a relative drag anywhere on the cloth.

## Round 1 acceptance before tuning · 2026-12-11

Source is the 0.2.0 fix brief, the coordinator’s cold-fox-moon report and PLAN.md draft 4. The acceptance tests use the page handlers and renderer commands as well as the simulation. Adam accepts feel and the look through play.

| Finding | Pass line |
| --- | --- |
| 1 | One grip crosses the lesson change. A mistaken early practice lift freezes the frame and asks for a hold immediately. |
| 2 | At +0 and +7 ticks, distinguish wide from on target even with no pictures. Flash and card agree. Show what lost points. |
| 3 | One and two predict three, including a slow frame between beats. Only three contacts. |
| 4 | Measure a 40 px drag in still air. Gain below one. A player reacting to visible error 250 ms late with 6 px noise and lifting 250 ms late must pass at ≥60 on both 1222×883 and 414×725. Retain all earlier anti-idle and skill checks. |
| 5 | Numbered knocks at least 36 px across on the smallest phone. Distinct hit and miss symbols on the ring. |
| 6 | Stage and results occupy separate layout tracks. Review shows the recorded path, release position and signed timing. |
| 7 | Each part has a measured explanation. Each miss has one actionable instruction. |
| 8 | A saved replay offers Continue and Start fresh. Switching looks leaves the checkpoint intact. |
| 9 | Distinct learned faults, aligned paths before motion, and a source ghost during replay. |
| 10 | B has its own lighting, crisp foreground, changing projection scales and visible cloth motion. Check images if the host allows. |

## Round 1 findings and decisions · 0.2.0

GPT-6 built this round. Two read-only GPT-6 reviewers checked rules and visuals. One builder changed the page. No purchase, new dependency, commit or deployment. The earlier results below describe the build the player saw.

**Reproduction.** The 0.1.0 baseline passed its 16 tests and 14 bots. The new checks for findings 1–3 and 5–10 failed on that code. The two gain probes and two pointer bots for finding 4 failed too. The source report is the coordinator’s `fox/reports/cold-fox-moon.md` of December 11. Its three full scores were 4, 0 and 0. The following is a reconstruction from the code and controlled inputs. The original three recorded paths were unavailable.

1. The transition discarded the live grip and prompted a release. That up event found the page already waiting for another grip. There was no second reset in the rules. The page now rebases the same mouse, finger or keyboard grip into practice. A premature practice lift pauses at that tick and asks for another hold. On the scored take, even a very early deliberate lift after the tap threshold gets an immediate verdict and tip. The script starts the practice knocks after 18 seconds of held time. The reported four seconds remains unexplained.
2. The flash “On the nose!” meant the moon bounced off the fox’s nose. Every miss got it. Three and the judge used the same tick. On the old build, a release seven ticks late with all pictures scored 27 for a centred drop and zero at 1.2 radii. A centred drop with no pictures also scored zero because their share multiplied all three parts. Neither +1 nor +109 ms by itself explains a late verdict with the old ±283 ms window. The saved offset for that specific miss is unknown. The current judge supplies the flash, card and points. The lab event now includes signed position, signed lift ticks, verdict, missed requirement and time inside as a fraction. The page tests replay +1 and +109 ms after the displayed Three with a centred moon. Both catch. Another test isolates late, wide and zero-picture drops.
3. Keep 63 ticks between practice knocks, 54 on the full take and 72 on Gentler. Both intervals in one take match. This preserves the recorded anchors. The old frame loop discarded elapsed time above 100 ms and fired taps on rendering frames. A 200 ms frame between one and two reproduced a stretched beat. Allow up to 500 ms of visible catch-up. Schedule one synthesized wood sample three times on the kit audio clock, starting the schedule half a second before one. Cancel future sounds on pause, regrip or impact. The hand travels a full arc per beat, makes exactly three contacts and stays on the room side. The test checks the cue clock separately from the audio schedule.
4. Keep the relative drag. A 40 px move in calm air measured 1.241× on 1222×883 and 1.240× on 414×725, including rounding. The command gain was 1.24×. Both now measure 0.900×. The old edge continuation added 0.067 radii per tick after a drag to the last 10 px. Keep edge access but reduce it to 0.045. The measurement excludes wind and this separate edge motion. A multiple of normal pointer travel was not reproduced in calm air.
5. Use three numbered seals with an approaching beat, an oversized fist, impact rays and a sleeve. A 320 px phone gets 36 px seals before their outline. These are indicators. The whole stage is the input. The ring now shows every push in order, a live highlight, a tick for a hold and a cross for a miss. Put these marks over the swelling shadow. A copy reveals only the frames Nell has played.
6. Use separate CSS grid tracks for the result and stage. Put the card on the right on wide screens and below on phones. Resize the scene at the transition. Freeze the lifted moon above the fox. Read the actual path down toward the ring, with a pale band showing the allowed position. A dot on the lower line marks release against the third knock and the green window. Extremely early or late lifts expand that line’s time scale.
7. Aim measures closeness. Drop measures a catch and the timing error. Smooth moves measures control inside the ring. Report the time inside, the signed lift error and the smoothness score before the wind factor. Show the exact wind fraction on both affected parts and a single instruction for a miss. Details below.
8. A restored title always offers Continue and Start fresh. An empty title starts on the first grip. Start fresh and the Settings restart return to the opening lesson and keep best, taught take, previous take and attempts. Switching looks keeps the checkpoint. A valid look query selects that saved setting on load. Missing or lost WebGL still falls back to A. Settings, regrip, interruption and both fallback paths are checked with page doubles.
9. Show both full traces during handoff, before Nell plays. During the replay the two cursors follow corresponding anchors. The dashed ghost follows the original moon on the cloth. Nell receives the recorded hand, including the player’s errors, in changed air. Describe one habit from the source only. Prioritise a missed beat, a wide drop, persistent lean, noticeable timing bias, then the largest slip or steady centre. At the drop confirm what Nell actually repeated. A +0.5 radius bias now has a regression where the player held the first push but Nell loses it in stronger wind. Also checked a 0.6 s early lift through the page. Nell repeats it and says so.
10. The old B mostly cancelled magnification and blurred the near child. B now uses blue window light around amber linen, stitched hems, a moving pool of light and an independently drawn, sharply lit room. The entire fox projects about a common origin, the jaw and body share depth, and the moon rises from contact to 0.30 of the light distance. The fox reaches 0.195. The flame shifts the shadow edges. Compensate the moon’s steady parallax to keep the hand’s aim true, retaining small flicker. The WebGL pass bows and shades the cloth between fixed hems. The ghost moves with it. The foreground canvas keeps the candle, hand and Nell still relative to the room. A stays the default. Reduced motion disables decorative movement and depth changes.

### Evidence on Node 26.12.0

| Page pointer through the kit | Radius in CSS px | 0.1.0 total | 0.2.0 Aim / Drop / Smooth moves | Additional noise runs |
| --- | --- | --- | --- | --- |
| Mouse 1222×883 | 55.629 | 40 | 68 (27 / 27 / 14), 7/7 | 12/12 passed, 67–69 |
| Touch 414×725 | 28.152 | 36 | 64 (26 / 27 / 11), 7/7 | 12/12 passed, 63–65 |

The pointer bot in `bots.mjs` sends whole screen pixels to the actual page handlers at a 1× pixel ratio. It reads the drawn moon and ring from Canvas commands in `harness.mjs`. Every 150 ms it corrects the miss it saw 250 ms earlier, assuming 1× travel and adding a seeded ±6 px error to each aim. It eases the pointer over nine frames and lifts 250 ms after reading Three. The 12 additional runs change only the noise pattern. This tests a delayed hand on the opening set. A human pass rate remains unknown.

All 33 tests and 23 bot rows passed. Flame reader 96 vs sloppy 61. Less noise on Retry raised 84 to 96. The independent pairs were Aim 27 to 40, Drop 31 to 40 and Smooth moves 3 to 20. Parking scored 0, the original repeating sweep 6, reverse-wind memorisation 0 and knock one 54. Primary every second stayed on the first lesson. Nell repeated the left/early bounce and centred/late catch. The zero-point take reached the window. The complete careful run took 108.38 simulated seconds.

**Failed tuning case.** A 2.2 s sine at 1.9 radii scored 70 under an intermediate rule that widened the picture window. It could cross all seven marks without holding. Count smooth movement only in the ring and require 60% of the hold inside. That sine now scores 57. Of 27,200 sweeps per pace, zero passed. The grid covers periods 0.5–14.0 s by 0.1 s, 20 starting phases, ten amplitudes from 0.8–2.6 radii and a perfectly timed lift. A separate regression checks that a 61-point sweep cannot replace a 60-point passing take.

**Visual evidence and remaining checks.** The installed Chromium headless shell failed at macOS Mach port registration with permission denied. No server or browser session ran. I used the host’s existing Node Canvas runtime for disposable stills from both actual draw functions at corresponding mid-take frames. I compared the old and new looks, the small knock sequence, review, replay and desktop composition. The first render exposed obscured ring marks and tight review labels. I adjusted both and rendered again. The Node output includes the foreground and projected sheets, without browser CSS or the WebGL pass. Temporary images were removed. The audio clock, DOM, storage and WebGL-loss checks use doubles. Browser layout and shader compilation, sound output, real input, frame rate, live recording and another cold human play remain with the coordinator. Reproduce with the commands at the end.

## Original pass lines set before measurement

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

## Historical results on Node 26.12.0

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

## Current builder decisions

GPT-6 built this stage, both looks, audio and checks. In 0.1.0 three read-only reviewers of the same model checked rules, input and geometry. No other builder or paid assets. See the dated brief for the owner requirements. These choices are local to this stage.

- A single horizontal relative drag moves the rod. One moon radius of pointer travel moves the hand 0.90 radii. A drag reaching the last 10 CSS pixels continues steering until it turns back. Limit hand travel to ±3.5 radii and the drawn displacement to ±4.55. The simulation retains the full displacement. Hold Space or Enter with the arrows for the same job. Release the held key to drop. Space or Enter also activates the primary menu action. Native focused controls keep their own keys.
- Fixed 60 Hz, seed 12 for both looks, all retries and both paces. The flame leads the displacement by 18 ticks. Move opposite its lean. The first lesson is 20 s with at least one real correction. Without one, only the final puff repeats. Lifting in lesson one pauses. Practice pauses on a lift before the release window. Short taps in the first 200 ms of the scored take regrip. Later scored lifts attempt the drop. A held rod never releases by itself. At a full minute past knock three the simulation freezes the last sample until release to bound recording size. Longer delays share this maximum.
- Practice holds 18 s before three knocks 1.05 s apart. The scored hold is 25 s before knocks 0.90 s apart. The fourth and fifth gusts overlap once. The kit's grade and toward vary strength from 1.26 toward 2.55 radii before the seeded variation. Gentler applies 82% strength, longer rises and a 1.20 s beat. Changing pace takes effect at the next fresh grip. Look, sound and motion apply immediately.
- Catch within 0.9 radii and ±383 ms in practice, ±333 ms scored or ±433 ms on Gentler. The paper travels 26 ticks to impact. The fox reaches toward a miss. The nose rustles on failure. A catch answers on wood.
- Each wind picture needs 12 frames within 0.9 radii with a counter-movement greater than 0.28 radii, from six ticks before peak to 45 after. The share held scales Aim (40) and Smooth moves (20). Aim integrates closeness to centre. Smooth moves penalises abrupt changes over 2, 3 and 6 ticks and gives no credit outside. Both divide by a fixed duration through the first valid release tick. Drop (40) requires a catch. It pays 40 minus 32 times the cube of the absolute timing error as a fraction of the window’s half-width, rounded to an integer. The steep edge retains the same eight points while a 250 ms reaction earns 27. Pass requires a catch, at least five of seven pushes, at least 60% inside and 60 points. Any take can advance.
- Retry keeps the best total for comparison. Teach Nell previews the take just shown. Nell retimes each recorded interval between matching events. Her gusts start at different times and change strength. The final plateau matches the original so a successful release remains a catch. She repeats the actual knock offset. The sound inside the moon echoes the recorded impact at the same phase of a later beat. The preview plays in full by default. A button can jump to the knocks or past a very late hold. Reduced motion removes the zoom, ripple, depth breathing, drifting dust and idle movement. Essential motion and silent knock cues remain.
- The first preview establishes Nell's take, even at zero. At the end of a later preview a pass beats a failure, then a higher total wins. A tie favours a catch over a miss. Otherwise keep the old take. Best always tracks the highest total. The v1 reader judges retained recordings again under the same current rules and recomputes the best among them. Retain the previous chosen take. Settings can replay the lessons after promotion without erasing the records.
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

A uses Canvas 2D. B projects each part with magnification `1/(1-z)` at fractional depth z, flame parallax `(1-m) × displacement` and disc-source penumbra radius `(m-1) × sourceRadius`. It averages 24 source positions at cache creation with seven moon blur levels and continuous magnification. Rod centres are aimed along their projection rays. One WebGL pass bends and relights the whole cloth. B caps each full-size backing surface at 1.05 million pixels and falls back to A on missing WebGL, failed initialisation or context loss. This is a performance budget, not a measured frame rate.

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
