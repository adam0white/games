# The lamp · job 4 · 0.1.0

Adam accepts this job by playing. The question for the first play is whether the hand can tell when to leave the sharp moon and risk lighting both shadows. The coordinator owns registration, host screens, real browser and device checks, git and release. GPT-6 Codex built the whole job. A second GPT-6 reader checked the host and ran read-only probes.

The brief for job 4 supersedes the length in the plan. I used the owner’s plan in `fox/PLAN.md` beside this checkout, [the agreement](../../CONTRACT.md), [the shared take format](../../take.js), [the prior play notes](../../NOTES.md), [the trial](../../../intern-shadow/NOTES.md), [Bird](../bird/NOTES.md) and [the kit](../../../kit/README.md).

## Play

Open [the demo](demo.html). The scene selector offers Learn, Take, Replay after a take, Show 1, 10 and 40, and Trick. Direct entry also accepts `?mode=production40&look=c`. The demo generates real earlier recordings with the previous jobs' careful or retry players. Options selects which company performs next. The host supplies the player's assigned takes.

- Drag anywhere on the lower boards. Slide left to cast right. Up makes a bigger, softer shadow. Down sharpens it. I put the hand below the action and the feedback just above the finger. Use one pointer. For keys, hold Space or Enter and use arrows. Release between scenes to keep Bank available. Press Space or Enter again to bank.
- The first three seconds show the earlier stages with their own thumbnail functions. Their lines lead to the lamp. The first grip works immediately. In Learn each picture stops on entry, meeting and exit until the hand reaches the ring. The lamp still moves while the clock is stopped. The star gives half a second of lead. A second star during the rest shows the next destination. A knock opens the frame. A higher knock marks the meeting. A clear frame earns a chord or note, a miss a paper sound.
- I chose warm cut paper by default. The cloth look adds cooler linen and eight edge samples. Both use the same perspective. Backstage uses [light3d](../../cast/light3d.js). Position the cutouts on the actual rays from the flame to the judged cloth coordinates. The moving camera sees the rods and paper, while a separate canvas keeps the guide fixed. Paper is the fallback when projection fails. Reduced motion holds the camera, flutter and decorative movement still. The physical targets still move. Sound defaults on after a gesture. No new figures or assets need lifting.
- The demo uses the host's kit audio wrapper, kit settings, save, zoom, keys, drag and pause. Its isolated key is `fox:lamp:demo:v1`. The host alone owns `fox:run:v1`, lab consent, events, best assignments and promotion. The preview does not send scripted plays or read the host save. Options and interrupted capture release the grip. A malformed demo save starts a new lesson.

## Rules and decisions

[optics.js](optics.js) uses one projection for geometry, scoring and painting. For distance d between 0 and 1 and puppet depth z, magnification is (1.81 + 3.45d) / (1.81 + 3.45d − z). The moon and fox have depth 1, the bird .61. Thus the moon can move into the bird even though their rods are apart. The readable contours use a circular moon and a bird body radius of .64 of its drawing unit. A bite deliberately puts the moon into the jaw. This contour model and the area estimate are approximations. No pixel readback affects a verdict.

- I chose thirty six-second pictures, eight of the moon, twelve crossings and ten bites. The square compresses time to 88%. The loft shortens lateral travel. Gentler adds 45 ticks per picture and widens tolerances. Learn has three pictures. Trick asks for one clear crossing, with bands at .80, .90 and .96. Band three also requires every frame above the framing and edge thresholds.
- [rules.js](rules.js) scores only the central exposure, normally ticks 126 through 292. Require over .064 of actual travel, both ends, the middle and at least 61% of the frames in bounds. A missed picture contributes zero. The lesson and Gentler need 40%. A scored pass needs 70% successful pictures, at least half of every kind, and shared quality of .55. Framing measures the worst projected centre error and size error. Sharpness measures excess spread and size error. Flow charges for jumps over .026 in a tick, excess travel and reversals, including during the previous rest. Small reversals inside .027 do not count. The visible parts round to percentage points before shared quality. Arrival records entry into a .025 radius. Early feedback requires actually getting ahead of the guide.
- In Show each scene has three pictures. Follow the lower ring for a small sharp moon or the upper one to risk parallax at the crossing. Either route starts at the hand's last position. The stake integrates projected disc area × optical sharpness × frame and edge control, divided by 1.68 per tick. The bird adds area only while passing over the moon. A rough sweep can cost up to half that picture's work. Five overlapping ticks or a missed picture lose everything. Bank ends the show. Keeping the grip continues through the next scene. The final successful scene banks automatically. Only Take offers a replacement recording. A run that ends early cannot replace the full story.
- [The kit gradient](../../../kit/curve.js) uses set number minus one, half-distance 12, and a clearance from .019 toward .008 stage widths. The main change is the route and beat. Set 40 plays two different forward flights. Turn the rod across the seam without moving either peck. [Design principles](../../../../docs/design/principles.md) informed the bounded clearance and immediate control.

## Inheritance and recovery

[helpers.js](helpers.js) calls the original jobs' replay functions, which retime and resimulate the hand. Keep the moon's recorded drift, including its strongest slip. Centre the crossing and catch clips on the first, fourth and final beats of the respective recordings. Reuse those clips as the tale repeats. Preserve the bird's flight, height, thread and signed peck position, and the fox's head, moon and closing positions. The new blocking changes stage scale and origin. Interpolate neighbouring 60 Hz samples for a changed beat. The stored clips let a helper repeat an older performance after its sources leave the library.

Moon's release shifts the beat by up to 24 ticks. Drift displaces the lamp target with a limit of 1.4 radii. Bird's swing and Moon's air also supply fallback motion when only summaries exist. Bite's give changes how far the lamp dips and side changes its lateral position. Export both existing Bite labels from `reads` at the bite. A damaged source falls back independently. The first three seconds display sway, swing, dip and side.

Each lamp row stores anchor index, ticks after it, x and y in ten-thousandths. Anchors are start, open, meet and shut per picture, then end. The replay keeps every signed deviation from the guide on the retimed path. Both the light cone and the helper's smaller hand show the deviation. Original replay matches every hand sample. Style records mean distance, signed arrival in seconds, mean resting side relative to centre and shake. [Street](../street/street.js) consumes side, distance and shake. `carried(summary)` returns those three bounded fractions to Street, marked at the end. [Call](../call/score.js) currently does not consume arrival.

Checkpoints contain packed positions, scene parameters, source clips, intro age and whether the player banked. Restore by rerunning the controls, then wait for a new grip. Never restore a live pointer or trust a saved award. A full inherited seed 12 take occupies about 267 kB as JSON. The host's combined storage budget still needs checking.

## Reproduce from the repository root

```sh
node experiments/fox/contract.mjs lamp
node experiments/fox/jobs/lamp/bots.mjs
node experiments/fox/jobs/lamp/check.mjs
```

Node 26.12.0. The [job check](check.mjs) also calls the unchanged host contract and [bot table](bots.mjs). These are mechanical pass lines. No person has played this build here.

| Hand | Learn | Take / 100 | Bank | Stars |
| --- | --- | ---: | ---: | ---: |
| Careful | pass | 98 | 88.24 | 3 |
| Noisier first attempt | pass | 84 | 58.31 | 1 |
| 250 ms | pass | 77 | 35.24 | 0 |
| 600 ms | pass | 41 | 0 | 0 |
| 600 ms using the lead star | pass | 75 | 44.68 | 0 |
| Sloppy | pass | 10 | 0 | 0 |
| Still, repeat, primary each second | waiting | 0 | 0 | 0 |

[players.js](players.js) delays actual visible samples by 15 or 36 ticks with 6 or 10 px peak noise on a 390 × 650 cloth. Careful follows the current sample with half a pixel of noise. The noisier first attempt uses nine pixels. The isolation probes use exact trajectories. Equal lateral offsets on opposite sides keep quality and change both the connections and the drawn replay.

| Set | Motion, crossing and cue | Clearance | Crossings | Chase | Hold |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | Single sweep, overhead pass, even | .0190 | 30 | 88.24 | 59.69 |
| 10 | Out and back, swoop, long then short | .0143 | 30 | 88.00 | 58.38 |
| 40 | Weave, two passes, offbeat | .0106 | 60 | 81.48 | 56.23 |

Every standard set above lasts 180 active seconds at seed 12. A repeated blind sweep originally banked 40.52. Seeded safe positions and counting transition jumps now defeat it. The second reader repeated the failure on all three sets. That reader also measured a .10-width jump between recorded flights. After blending the turn, the largest step there was .0078 on seed 12 and .0083 on 173. Replacing only the moon with a shaky recording drops the same lamp input from 98 to 76. A fresh careful hand can still pass. A real projection overlap after the first bank opportunity destroys the stake.

The local check exercises all four checkpoint paths, a second pointer, actual demo listeners, a whole simulated touch take, keyboard, mouse, recovery before and after banking, blocked WebGL fallback and caption parity. It uses DOM and canvas doubles at all five requested sizes. The C test uses real scene objects with a renderer double. It does not verify pixels, shaders, audio output, frame cost, physical touch, human understanding, host storage, lab delivery or live progression.

The coordinator needs to append `lamp` to [jobs/index.js](../index.js), add the host rig, button, helper, goal and text including `tips.lamp`, and handle Lamp in [copy.js](../../copy.js). Its current non-Moon, non-Bird branch assumes a Bite drop. Use the last start anchor through end and the lamp's meet cue. Copy the three Street labels verbatim for the thread. No parent file, registry, build configuration or other job was changed.
