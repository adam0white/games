# Moon night · job 9 · 0.1.0

One GPT-6 Codex builder. Adam accepts the feel by playing. The coordinator owns host wiring, browser and device checks, git and release. Read-only reviewers checked the teaching and inheritance interfaces.

## Acceptance before implementation

Use the [host contract](../../CONTRACT.md), PLAN.md draft 4 §§3–4 and 8, the [two first-play rounds](../../../fox-late/NOTES.md), [Street](../street/NOTES.md), [kit principles](../../../../docs/design/principles.md) and the port brief. Require the unchanged contract, an untimed lesson completed by the 600 ms hand, scores of at least 30 at 600 ms, 60–80 at 250 ms and 90+ for a practiced hand. Require zero success from stationary, repeated and primary actions. Check each side of a bank or break, changed-set replay, held input at pause, the three looks and captions. The play question is whether the player can see which hundred is falling behind and bring it back before the fox breaks.

## What to play

Open [demo.html](demo.html) on the coordinator's static test host. The menu offers Learn, Take, Helper, Show 1, 10 or 40, and Trick. Helper becomes available after a take. Retry keeps the seed and the reminder count. Go on advances one menu entry. The scorecard shows all three parts, their evidence, a best per mode, pace and example, and a tip. It opens at release so the hatch never delays another attempt.

- Press the gold nose. Follow the travelling light to the star. Hold while the last rows catch up. A fine line shows the rest of the route. A larger dot shows the next light. The active ring fills over the move. The moon ring changes colour when the hand settles. The last star leads to three filling rings. Lift on three.
- Learn waits for a real drag, fifteen ticks at the star and a lift. It shows flashes at 21, 60 and 99 ticks. The last flash waits indefinitely. Slipping out of the hold or lifting early lets the player try again. Learn is separate from Take so a new attempt can start immediately.
- Take has six lights along the harbour and thirteen on a tightening curl. The [late slice](../../../fox-late/sim.js) let the leading hand set the pace. I gave each move a travelling light and a settling interval. This makes the arrival time visible ahead, lets a helper replay against the beat and keeps a hand from earning by waiting. If Towns leaves the nose near the middle, round the near pier first. A short direct line here caused 5 misses in 50 runs with 6 px aim noise at 320 px. The revised entrance passed all 50 in [check.mjs](check.mjs).
- A signed mark at the hand compares the settled arrival to the light or the lift to flash three. It lasts 81 ticks. A silent miss has no fabricated offset. A release before the first scored flash restarts just the count. After flash one a lift ends the take, including a miss. Holding through the whole count repeats it. Two consecutive missed lights or counts show the cause and one example. The score clock freezes. A matching gesture, a skip command or 150 ticks ends the example. Regrip the gold dot. The demo carries the two-example cap through reload and Retry. A fresh mode starts a fresh allowance. Pass the previous result's `reminders` as `used` on a host retry.
- Trick asks for two lights and the same lift in about eight seconds. Quality .70, .83 and .95 earn bands one to three. There is no rehearsal payout.
- In Show the first side starts with one circle. At a corner Bank ends the run. Otherwise tap a group to reset its drift and keep one circle, or split into two smaller rings for the next side. Start the next side at the nose. The corner waits without cost. Four groups of a hundred continue across all turns. The stake grows on each successful move and release. If any group reaches 100% drift, a required move breaks or the player misses the lift, the full stake is lost. The last turn banks automatically. Only banked play contributes credited seconds. A production never replaces the scored harbour recording. A four-light side of the square has different anchors.
- The demo follows the [Street shell](../street/demo.js). One captured pointer steers in both dimensions. Space or Enter grips or activates the primary action. Steer with arrows while holding. Press 1–4 at a corner to correct one group, S to split, B to bank, P or Escape for Options. Lost capture, cancellation, losing the page and long frame gaps pause without a release. Regrip to resume. The demo uses kit drag, zoom, keys, pause, settings, the host's kit audio wrapper and kit save at `fox:night:demo:v1`. It uses local fixtures and has no recorder or network calls. The host owns `fox:run:v1`, lab start, take, retry, promotion and end. No changes outside this directory.

## Decisions on scoring and inheritance

[course.js](course.js) supplies seeded paths and timing. [rules.js](rules.js) advances one 60 Hz sample at a time. The standard take lasts about 53 s. The three parts replace the slice's 20/20/60 budgets. Only [quality](../../take.js) combines them. The weakest counts twice. Pass needs a scored picture at every light, 70% hits, a release inside the window and quality at least .55, before rounding. The 600 ms hand can finish and see its score without passing.

| Part | Measurement |
| --- | --- |
| Fox together | Peak separation of the last ranks relative to the move, plus hand error along the moving light. Only a travelled move with a settled hold and the actual nose within .079 earns credit. |
| Steady moon | The hand holds within .012 for 15 ticks to shrink drift. Measure remaining drift at the star from 27 ticks after the light arrives to the end of the move. Missing the star costs the whole sample. |
| Last flash | Linear absolute release error inside ±640 ms, scaled by the share of scored pictures. Trick uses ±417 ms. Split uses 25% more time. Gentler widens timing by a third and adds 12% to each move. At 250 ms Gaussian error with zero bias, kit hitChance models 98.95% inside the standard release window and 90.44% inside Trick. Those are single releases, not predicted pass rates. |

The shape and moon hit floors are .28 and .13. Split reduces these to .14 and .08. Initially a split could get paid with only four proper moves out of 48. The check now drives to the corner of the screen before every subsequent star and proves the stake disappears. The motion uses kit follow and trail. Shortening the lag in a split and lowering the per-light base from 1.8 to 1.35 follow the [host economy](../../econ.js). Split reduces drift to .11/.26, halves much of the accumulated separation and lets both rings settle. The one-circle premium increases with each turn. Each light pays for its two measured parts and group cohesion. I reduced the effect of accumulated drift on pay after splitting beat accurate correction on sets 10 and 40. The kit grade curve raises drift and turns and shortens spans. A change of motion, crossing and flash rhythm makes the late sets distinct.

| Source | Value consumed |
| --- | --- |
| Moon | airFrom bounds signed lean, amplitude, frequency and knock offsets. The first three shift the rings. The fourth removes 26 ticks of fall and changes the chick's answer. |
| Bird | tempo in pecks per second modulates the walkers' stride. |
| Street | overlap, the mean hand-off duration divided by 120 ticks, bounded to 0–1. |
| Answer | Spread in ticks, the range of the eight section pauses, bounded to 0–60. Also accepts a summary with spread directly. |
| Towns | exitX, exitY and exitSpeed set the starting nose and speed. The bounds match its carried values. |

The stagger in the twenty rows combines amplitude, absolute lean, overlap and spread. It affects physical lag and the four groups' rate of drift. The first and last rows follow at different speeds. Inputs accept assigned takes via summary or the same summary data directly. Bad prior recordings fall back to bounded defaults. On seed 12 the eight earlier careful recordings gave amplitude .1, lean .004, .111 Hz, .1583 pecks/s, overlap .4451, spread 40 ticks and entrance (.497, .6254) at .1811. The two examples in [players.js](players.js) exist only for tests and the offline demo.

Night is job nine. There is no tenth job. `carried(summary)` returns a Night edge for the chick's reply with the actual final hand mark and signed lift offset bounded to ±38 ticks. The same value shifts when the chick starts repeating the kitchen knock in the ending. The 60 Hz path stores anchor, elapsed ticks, hand x/y, grip, nose x/y, drift and light x/y in ten-thousandths except the grip bit. Recording the light alongside the hand prevents sliding during holds on changed routes. The helper uses retime, reflects the signed deviation when the shore changes sides and runs it through the receiving physics. It never produces a replacement take. The original path, events, parts and style must reproduce before replay. Checkpoints keep applied commands and corner choices, with the current example state and budget. Restore reconstructs the score without a live pointer. Hit-testing uses the same precision as the recording so a grip on the boundary restores.

## Art, sound and evidence

The default demo look is Glow, standard timing, sound on after interaction and system motion until changed. Paper uses rods and sharp silhouettes. Glow uses a second soft impression and local light. Backstage uses [light3d](../../cast/light3d.js) for cloth, wick, shadows, paper hinges and a handle. All three sample the same shared fox's alpha once for 400 lanterns. Forty town windows remain along the harbour. The same moon opens around the shared bird. Reduced motion keeps timing and lag visible and removes decorative light movement, flutter, the slow turn and the hatch transition. Notes mark settling, wood counts the flashes, paper signals a miss and three higher knocks answer the lift. Every label comes from [text.js](text.js) and the demo mirrors the painted captions into DOM text.

Run from the repo root with Node 26.12.0.

```sh
node experiments/fox/contract.mjs night
node experiments/fox/jobs/night/bots.mjs
node experiments/fox/jobs/night/check.mjs
```

Seed 12, standard timing, no prior recordings. Delays are observation queues of 15 or 36 ticks with seeded 6 or 10 CSS px radial aim error. Expert uses a tick and one pixel. The retry comparison uses eight ticks and five pixels on the first attempt. Still presses the actual nose. Repeat sweeps the same line. Primary presses the changing primary control once per second.

| Hand | Learn | Take | Bank | Band |
| --- | --- | ---: | ---: | ---: |
| Expert | Pass | 96 | 140.83 | 3 |
| Noisier first attempt | Pass | 87 | 132.29 | 1 |
| 250 ms | Pass | 76 | 119.01 | 0 |
| 600 ms | Pass | 37 | 67.60 | 0 |
| Sloppy | Pass | 24 | 0 | 0 |
| Still, repeat, primary | Waiting | 0 | 0 | 0 |

| Set | Motion, route and flash timing | Turns | Seconds | Correct / split |
| --- | --- | ---: | ---: | ---: |
| 1 | Even, quays, even | 12 | 162.55 | 140.83 / 114.21 |
| 10 | Surge, zigzag, long then short | 14 | 176.30 | 162.90 / 140.18 |
| 40 | Ebb and flow, inward loops, syncopated | 16 | 187.48 | 202.03 / 165.92 |

December 11. The unchanged contract passed. The roster loaded Night at 9. The local check includes the contract, 240 fixture takes over five sizes and eight seeds, 50 further 320 px runs with actual prior summaries, all three bands, loss and banking, corruption, paused reminders, original and changed replay, 2,340 hand-feedback placements, 760 mock shadow and camera passes, context loss, audio calls and demo input handlers with DOM doubles. No person has played this port here. The coordinator still needs to verify pixels, actual alpha sampling, WebGL and frame pace, sound, real touch and mouse, and end-to-end host saving, recording and progression. In particular the demo keeps rendering the hatch behind the immediate scorecard. Verify that the host's result screen keeps that view drawing long enough to hear the answer. No shared suite, git operation or deployment ran here.
