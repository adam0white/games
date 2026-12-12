# The Call · job 5 · 0.1.0

## Acceptance before implementation

Adam judges the hand skill and production choices by playing. The coordinator owns host edits, browser and device checks, Git and release. This folder alone supplies the job and its isolated demo. Sources are the owner's job 5 brief, PLAN.md draft 4 §§1, 3, 4 and 8, [the contract](../../CONTRACT.md), [host findings](../../NOTES.md) and [Bird](../bird/NOTES.md).

- At 60 Hz require all four directions, actual delayed entrances and joint timing. Idle, repeated, primary-only and memorised play on a changed set fail. Expert scores at least 90, 250 ms scores 60–80, 600 ms clears the lesson and scores at least 30. A cleaner retry improves the score.
- The unchanged contract must pass, including isolated score parts, two distinct equal-quality replays, and production work at least 1.5 times sloppy. Require a real tempo cap, margin protecting later entrances, tempo loss, a persistent bank decision and no credit for empty time.
- Check inherited physics, visible timing, exact replay, pause and JSON restore, damage detection, one pointer, keyboard and captions at the five requested sizes in Node. The coordinator verifies actual pixels, gestures and audio.

## Run and integrate

Open [the demo](demo.html) on the experiments server. Direct routes include `?mode=take&look=a`, `?mode=production10&look=b` and `?mode=trick&look=c`. The selector also includes Learn, Replay after a take, and shows 1 and 40. A link to the saved mode resumes it. Retry starts that mode over. Go on advances to the next mode.

```sh
node experiments/fox/contract.mjs call
node experiments/fox/jobs/call/bots.mjs
node experiments/fox/jobs/call/check.mjs
```

The last command includes the first two. The unchanged contract loads directly by slug. The coordinator needs to put `call` after `lamp` as the fifth job in [the roster](../index.js), add the job labels and result tips, and connect the promotion and earlier jobs' outgoing links. For those links use the four source labels in [text.js](text.js), the same values as `carriedIn` in [score.js](score.js) and Moon end, Bird beat and Bite catch as the marks. The host should pass normalized x and y, down, and preferably `aspect: stage.clientWidth / stage.clientHeight`. Keep both ends of a flick that starts and ends between frames. Arrow keys work as the host's existing key strings. WASD gives long strokes. The demo also passes `firm: e.shiftKey` with an arrow.

GPT-6 Codex built this job. A second GPT-6 Codex reader ran independent read-only probes. The demo uses kit settings under isolated keys, kit save at `fox:call:demo:v1`, the kit stick for capture, pause, keyboard and zoom helpers and the host's kit sound wrapper. The host owns the lab notice, recorder, promotion, best assignments and `fox:run:v1`. No second recorder or host save in the demo. All player text is in [text.js](text.js). No shared file changed.

## Hand and score decisions

- Moon ↑, Bird ←, Fox →, Drum ↓. The drummer repeats the knock from inside the moon. I named the fourth helper Kit. Nell, Pip and Nan keep their prior crews. Show the critic's visit, the rise, pecks, chase, bite and answering knock across five scenes. A standard seed-12 take is 94 flicks on 60 beats in 181.4 active seconds. The longest gap between the careful calls is 4.4 seconds.
- A star travels left to a ring, then the crew's answer travels to the gold line. A shared vertical thread joins stars due together. Release anywhere. The longer axis selects the crew. Ignore strokes below 4.2% of the shorter side. At 13.2% use a long call, advancing the actual landing by seven ticks. The ring moves to match. The demo keeps the down point even if the first move precedes the next frame. Escape or P pauses. Space or Enter starts, resumes, banks, skips demo playback or goes on from the result.
- Wait at the first four directions, first long call, each half of the first joint and the first speed decision. The lesson accepts the right stroke up to six ticks early. The last pair and all four play live. A wrong stroke at a hold keeps the same cue. The lesson needs six successful beats. Later modes start on touch. The trick asks for one four-way entrance. All four must arrive within 12 ticks of the beat without wasted calls. Spreads up to 3, 6 and 9 ticks earn three, two and one star.
- The first call within 46 ticks of the light ring commits the crew. Later attempts cost calm. Entrances averages each required answer's remaining fraction of 40 ticks of accuracy, 56 in Learn and Gentler. Together averages the remaining fraction of a 28-tick spread across all shared entrances. Missing a member zeros that joint. Calm divides successful calls by required calls plus twice the extras. Misses stay in each denominator. Use only shared `quality`. A normal hit needs every answer within 30 ticks and inside the set's joint spread. Gentler adds 12 and 6 ticks respectively and lengthens the musical pulse by 15%.
- A take needs all crews, at least 50% calm, positive parts, at least 55% quality, 65% hits, a successful joint per scene and one successful four-way entrance. Learn and Trick apply the crew, calm and positive-part requirements too. The demo shows each part, best, one specific improvement and immediate Retry or Go on. Every scored take is replayable. Only a passing full production offers a new tape.

## Where earlier hands go

The job accepts original takes through [summary](../../take.js) or summaries directly. Missing or invalid recordings fall back per crew. The demo offers On time, Early and Late examples in Options for the next run. During the first 180 presentation ticks, the four source values and names appear on the strings and beads move to the corresponding response rings. The first input works immediately.

| Crew | Prior value | Base delay in ticks |
| --- | --- | --- |
| Moon | Signed release bounded to ±24 ticks | 106 + release / 3 |
| Bird | Tempo in pecks per second from 0 to 1 | 78 + (0.16 − tempo) × 110 |
| Fox | Signed reach bounded to ±60 ticks | 50 + (reach + 24) / 3 |
| Drum | Fourth knock minus 26 ticks, bounded to ±18 | 22 + knock / 2.8 |

Round each adjustment to an integer and limit it to ±6 ticks. Earlier hands also affect drift. Each new bar adds a set-specific change and seeded variation, stronger in the square. Short calls add one tick of drift and long ones remove three. Timing error adds its sign. The crew recovers half its drift at scene changes. Keep the final change within −2 to +6 ticks of base so one thumb can reach all four calls.

The path stores anchor index, relative ticks, position and stroke vector in thousandths, direction and strength code, and a landing bit mask. The start and every beat are anchors. Every flick, including a wasted one, keeps its signed offset. `unpack` resimulates the channels and checks the resulting recording. A checkpoint stores sparse movements and active ticks. Restore rebuilds the score, clears the live pointer and preserves a pending bank. A failed save cannot prevent a new run.

The smaller helper hand repeats the player's timing, direction, stroke length and chosen crew. The thumbnail holds the last gesture between beats. Style stores average lead, crew favoured relative to its normal delay, share of long calls, mean signed arrival error and a representative landing. Retiming uses [retime](../../take.js) one bar at a time. Recompute the next speed from the new physics before mapping the next bar. A replay never supplies a replacement recording.

`carried(summary)` sends one `Call → lift` edge to Street. Use mean signed arrival error rounded and limited to −12…+18 ticks. The mark is a real landing closest to the mean, using the active anchor even for an early arrival. Two recordings at .925 quality used all light and all long calls. With the current [Street rules](../street/street.js), feeding those original tapes to Street at seed 12 changed its first lamp rise from 38 to 50 ticks, matching −6 and +6. This was a local cross-job probe. The standalone checks do not require the concurrent Street build.

## Production decisions

Each of five scenes contains three groups of four beats. The first call of each group goes to the crew with the lowest speed limit. A long call within 12 ticks raises that crew's limit by 12 beats/min, capped at 106. A short one instead builds six ticks of shared room, up to twelve. Earn either by completing the group with at least half calm. Room widens both the timing and spread allowances and is spent when needed. A miss removes it. Successful groups request eight more beats/min, capped by the slowest crew. A failed group drops the requested pace by twelve to a floor of 56. Work per successful group is 4 × quality × (pace / 74)². Only successful groups supply credited seconds.

Bank waits indefinitely after each scene. The last scene banks automatically. Continuing risks a quarter of the last scene's points. Three failed groups in a row end the show, losing that stake and the unfinished scene. No unattended clock advances play. The risk is shown before continuing.

| Set | Movement | Entrances | Pulse | Spread limit | Careful time | Work |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 1 | Crews fall behind | Solos into pairs | Even | 350 ms | 177.92 s | 96.06 |
| 10 | Opposing pairs drift apart | Pairs answer | Long then short | 250 ms | 178.20 s | 97.37 |
| 40 | A different crew rushes each beat | Three into four | Offbeat | 183 ms | 179.97 s | 96.03 |

The spread limit follows kit `toward(21, 9, grade(n - 1, 9))` rounded to ticks. With perfect timing, taking speed every time earned 99.20 against 60.00 for room. Give Bird the same 400 ms slip on beat eight. Speed drops from 78 to 66. Room absorbs the slip and holds 74.

## Presentation and evidence

- Default to Paper in real light with Cut paper fallback and Cast shadows selectable. [c.js](c.js) uses the shared light, cloth, hinge, rods, bird and camera. The drum with its moving stick is the only new prop for potential lifting into the cast. Its cut paper and the theatre boxes live in [theatre.js](theatre.js). B uses an offset shadow. Reduced motion removes decorative drift, camera movement, cloth motion and the audience wave. Essential timing and gesture marks stay. Default to system motion, Natural pace and sound on after interaction. The drummer marks approaching pulses. Each landing plays that crew's note. Joint successes sound an answer.
- [players.js](players.js) queues five-frame flicks from visible ring crossings with a 15 or 36 frame reaction delay and deterministic timing and pointing error. The 600 ms retry anticipates by 23 frames. Node 26.12.0 scored careful 97, noisier retry 88, human250 78, slow600 50 then 78, sloppy 46, still 0, repeat 5 and primary 0. All three negative controls earned zero. These are scripts.
- [check.mjs](check.mjs) verifies the contract, lesson holds, real upstream recordings, changed-set timing, trick bands, bank, restore, every original replay sample, corrupted recordings and the demo handlers. Independent probes exposed blind cycling pay, memorised same-tier inputs, missed final scenes, a stale replay speed, a held pointer skipping Bank, a start-tap error and a dropped pre-frame swipe origin. Regressions cover these cases. The reviewer reproduced both corrected demo gestures. One interrupted run comparison initially used two different phases of the bot's pointing noise. Both runs now receive the same fresh hand after pause.
- DOM and drawing doubles cover 414×725, 320×568, 390×844, 1280×720 and 1222×883. The real Three scene graph yielded up to 33 visible draws across the camera and shadow passes in the test double. No shader ran. The coordinator still needs browser layout and pixels, actual WebGL and fallback, sustained frame rate, audible sync, real touch and mouse, human cold play and the full host route including lab and reload. No repository-wide suite, phone suite, network request, commit or deployment ran here.
