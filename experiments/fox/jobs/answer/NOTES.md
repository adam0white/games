# The answer · Job 7 · 0.1.0

Adam accepts the feel through play. The first play should show whether someone can anticipate the falling light, explain the diamond after a late sweep, then choose a smaller wave to protect a song. The coordinator owns browser play, shared checks, host wiring, git and release. GPT-6 Codex built the job. A read-only GPT-6 reviewer reproduced input and forecast faults and rechecked the fixes.

The brief, PLAN.md draft 4 §§1, 3, 4, 5 and 8, [host contract](../../CONTRACT.md), [Street](../street/NOTES.md), [late slice 0.3.0](../../../fox-late/NOTES.md), [original trial](../../../intern-shadow/NOTES.md) and [design principles](../../../../docs/design/principles.md) set the pass lines. Preserve the sweep, explain misses, require the full crowd, test a 600 ms hand through practice and above 30, a 250 ms hand at 60–80, an expert at 90+, and reject idle, repeating and one-second presses. A shaped production must beat a safe one and an overlap must cost the stake. Replay must preserve two different hands of equal quality.

## Play and integration

Open [demo.html](demo.html) through the coordinator’s static test host. Learn starts immediately. The scene menu offers Learn, Take, Helper after recording, Song sets 1, 10 and 40, and Trick. A mode change starts fresh. Retry repeats that set. Go on advances through the menu. Use `?mode=production10&look=b&example=wide` for a particular comparison. A saved game resumes paused on reload. A mode query explicitly starts that scene again.

- Use one finger or the mouse. Start above the stripe. Sweep down through it with the falling light. Lift. The open stripe shows who answers next. A small diamond gives a 350 ms head start on Sweep. The final descent takes 22–28 ticks. Every scored approach lasts at least 126 ticks. Call timing uses the interpolated crossing, including sparse down/up gestures. The stripe spans 20.4% of the board. The shortest accepted approach is 10.5% of its height.
- Space or Enter draws one stroke while held. Release between calls. Shift gives the demo keyboard a faster stroke. At a song break use Bank, B, Space or Enter to finish. Tap the scene or press C to continue. The host can call `primary(g, age)` with age in ticks. Double age for a quick stroke. Send `{key:'continue'}` or a fresh down at a song break. P or Escape opens Options in the demo.
- The demo follows Street’s offline boundary. It uses kit settings and save with separate keys under `fox:answer:demo:`. It uses kit drag, keys, zoom and pause with the house sound wrapper. The host owns `fox:run:v1`, lab notice, settings snapshot, version and take, retry, promotion and end events. A demo never opens the host save or sends play records. Use the job’s `captions(g)` and `tips[result.tip]` in the host. The demo mirrors every canvas label in a live region. All English copy lives in [text.js](text.js).
- Default to C, standard timing, sound after first input and system motion. A uses the shared paper silhouettes. B adds falloff and offset shadows. C uses the shared [light3d](../../cast/light3d.js) cloth, flame, cone, shadow pass, paper hinges and rods with the cast bird, fox, hands and moon. The top sheet holds the same cues in all looks. A failed context replaces the canvas and falls back to A. Reduced motion fixes the camera, wing and jaw, removes the practice hand animation and keeps the crowd seated. The falling light and reply order still carry timing.
- The two-tier audience uses eight groups of shared cast silhouettes. Cache the background and five lit strips. Each group answers in three travelling rows of light at the inherited knock spacing. Rough timing scatters the lamps. The sound wrapper gives a high note at Sweep, a wood strike under the hand, three answering strikes with notes or paper rustle, then an echo on success. A passing take cracks the shared moon. The caption gives the crowd the missing half of the tale.

## Rules and decisions

[score.js](score.js) lays out the music. [rules.js](rules.js) runs it at 60 Hz. Learn waits for one crossing and lift in each row. It does not judge timing. Take keeps the four original rounds of eight. The player’s stroke speed stretches the next phrase. Seed, venue and inherited delay also move the crossing time. After two consecutive misses, freeze scored time and show the cause with one example. Resume on a correct stroke and lift or after 150 practice ticks. Two examples maximum. Supply `used: previousResult.reminders` on Retry to retain that limit, as the demo does.

The feedback strip marks the hand against the light in milliseconds. Silence has no hand time. A grip crossing late belongs to the expired call. A very early crossing shows Too soon and leaves the light in play. Earlier code consumed 32 calls in 64 ticks and then waited 85 seconds. The regression tries six intervals in all four columns. A held eighth stroke used to skip Bank. A fresh press now has to follow a lift.

| Measure | Rule |
| --- | --- |
| Calls landed | Hits divided by required calls. The standard half-window narrows with kit grade and toward from 56 to 44 ticks, about 933 to 733 ms. |
| Timing | Mean precision over all calls. Hits within 30 ms earn full precision. Precision falls linearly to zero at 490 ms. A miss earns zero on both parts. More room scales both timing limits and the hit window by 4/3. |
| Take | Only shared quality combines the two parts. Require 20 hits, all eight sections reached and quality at least .60. Ten centred hits earn 31. Omitting any one section fails even with 28 hits. A signed bias over 100 ms changes the card’s tip. |
| Trick | Three lights across both rows. All three must land. Precision ends at 300 ms on standard. Quality .70, .85 and .96 earns bands 1, 2 and 3. |

With 250 ms standard deviation and no bias, kit hitChance gives 99.98% and 99.66% inside the first and last time windows. That model excludes aim and precision. The delayed bots instead react to the visible Sweep label with a fixed delay and a 400 ms stroke. They use 6 or 10 CSS pixels of pointing error. Neither test measures people.

### Production

Six songs of eight calls share one crowd. The kit gradient shortens the underlying interval from 207 toward 173 ticks. A sweep below .78 board heights per second reaches its section and immediate neighbours. A faster sweep recruits out to four steps, across all eight sections, and brings the next call forward. Each step takes 36 ticks plus its share of the inherited stagger. Each section stays active through the third knock and another 39 ticks. A wave earns work as each group joins. Its contribution is proportional to distance plus one, the singing streak up to 24 and the timing precision. The displayed voices use 15 people per unit before the precision adjustment.

The warning projects two fast strokes with five ticks of timing error on either side. This margin covers a late call followed by an early one that collided in five of the first 25 set-10 runs. It is advice, not a guarantee. The actual simulation uses each stroke’s speed, time and the full active intervals. Two waves meeting in one section show where they met and lose the unbanked crowd at that tick. A missed call also ends the song. Require quality .55 at each break. The break waits without charging time. Bank ends the night. Completing the last song banks automatically. Lost work and helper playback credit zero seconds. A partial bank never replaces a take. Only a complete passing production can offer a new recording.

| Set | Falling light | Route | Rhythm | Expert seconds | Shaped / slow / always fast work |
| --- | --- | --- | --- | ---: | ---: |
| 1 | Straight | Across each row | Even base | 167.9 | 328.25 / 101.20 / 0 |
| 10 | One bend | Diagonals | Long then short | 173.3 | 196.56 / 101.00 / 0 |
| 40 | Two bends | Switchbacks | Offbeat | 159.4 | 183.29 / 101.40 / 0 |

### What carries

- The host supplies actual assigned takes. Read them only through [summary](../../take.js), or accept the same facts directly. Moon uses airFrom for its four knock offsets, removing 26 ticks of fall from impact. Call lead is bounded to 0–120 ticks. Street arrival and corner are bounded to ±36 ticks and spread to 0–36. A missing or invalid source has neutral defaults. Eight distances, two street means and alternating shares of spread and lead yield section delays of 7–78 ticks. The reply spacing and the hand’s cue both change. [examples.js](examples.js) supplies only the demo and checks. Its two histories give first cues at 182 and 164 ticks and replies at 0/17/33 and 0/17/50 ticks.
- Each section keeps its mean sweep tempo multiplier (.82–1.18) and delay plus signed timing error (0–90 ticks) across landed calls. Summary stores tempo0…7 and pause0…7 with whole-take fallbacks. Towns uses each pair for five towns. `carried(summary)` sends two links to `towns`. For each it picks the stroke closest to the whole-take mean, reports its section’s bounded value and points at the original call anchor. The host and Towns now both name job 8 `towns`. Call currently publishes its offset to Street only. Its lead reaches Answer through summary and has no separate incoming line in the host strip.
- Dense rows store active anchor, elapsed ticks, normalized x and y in ten-thousandths, and grip state with a cancellation bit. Signed sweep events name their call. Validate the original by playing the commands again and comparing the entire record. The helper retimes to the new call anchors. It interpolates moving samples, keeps discrete grip edges and shifts aim relative to the new section. A continuous source index prevents interpolation toward idle coordinates. Rebase between grips as the new speeds change subsequent intervals. Replay cannot produce a replacement tape.
- Checkpoints store historical commands, mode, set, inherited values, practice progress and bank choice. Restore recomputes work, releases any live grip and never awards a crossing for cancellation. Ignore stale versions and recover from invalid demo data in Learn. A hidden page pauses the demo. Drop short stalls over 125 ms and pause on gaps over 500 ms.

## Evidence · 2026-12-11

From the repository root on Node 26.12.0 run

```sh
node experiments/fox/contract.mjs answer
node experiments/fox/jobs/answer/bots.mjs
node experiments/fox/jobs/answer/check.mjs
```

Seed 12, standard, neutral prior values, 414×725 with 55 px above the stage. The expert take lasts 106.7 seconds. The second slow hand follows the diamond tip.

| Script | Learn | Hits | Take | Bank 1 | Trick |
| --- | --- | ---: | ---: | ---: | ---: |
| Expert | Pass | 32 | 99 | 328.25 | 3 |
| Noisier first try | Pass | 32 | 87 | 290.62 | 1 |
| 250 ms | Pass | 32 | 73 | 74.73 | 0 |
| 600 ms | Pass | 32 | 33 | 0 | 0 |
| 600 ms with diamond | Pass | 32 | 73 | 74.68 | 0 |
| Sloppy | Waiting | 18 | 24 | 0 | 0 |
| Still | Waiting | 0 | 0 | 0 | 0 |
| Repeated sweep | Waiting | 4 | 7 | 0 | 0 |
| Primary each second | Waiting | 0 | 0 | 0 | 0 |

[check.mjs](check.mjs) calls the unmodified contract. It covers five sizes and two histories, all trick bands, omission, memorised timing, collision onset, held and interrupted input, banking, damage, recovery and exact and changed helpers. An actual sequence through jobs 1–6 gave Moon impact +6 after fall, Call lead 71.7872, Street arrival 1.0588, corner 1.1429 and spread .6644 ticks. A separate Node run fed an Answer recording to the Towns sources function and checked its eight pairs. Scene tests ran 600 mock render passes, at most 18 visible meshes in one pass. The fake renderer checks the projected moon within two CSS pixels. DOM doubles exercised the demo’s own touch, mouse, keyboard, retry and reload handlers. This is command and matrix evidence only.

Still for the coordinator as of December 11: real pixels and bank control clearance, WebGL and frame pacing, actual touch and audio, host progression and recording, and a cold human play. No browser, server, shared suite, commit or deployment ran here.
