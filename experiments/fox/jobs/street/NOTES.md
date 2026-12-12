# The street · Job 6 · 0.1.0

Adam accepts the feel by playing. The question for the first play is whether the player can see when to lift at the corner and explain why a longer gap paid more. The coordinator owns host wiring, browser checks, git and release. GPT-6 Codex built the whole job. Two read-only GPT-6 reviewers checked rule exploits and first cues.

The job brief, the coordinator’s PLAN.md draft 4 §§1, 3, 4 and 8, [host contract](../../CONTRACT.md), [first plays](../../NOTES.md), [Bird](../bird/NOTES.md) and [kit principles](../../../../docs/design/principles.md) set the targets. The brief specifies Bird and Bite for gait, Moon for flicker and optional Call timing. I also used Lamp’s three outgoing values. The gates before building were a continuous three-minute take, a safe and a risky playable layout, recovery after interruption, one clean long crossing, the unchanged contract, 90+ expert, 60–80 at 250 ms, at least 30 and a completed lesson at 600 ms, and zero from still, repeat and primary.

## Play

Open [demo.html](demo.html) on the coordinator’s static test host. Choose Learn, Take, Helper, Street 1, 10 or 40, or Trick. Helper uses the latest complete recording on a different street. Retry keeps the seed. Go on advances to the next scene. The card overlays the scene and compares the three parts and best score in this mode. The board mirrors captions into a live region.

- Tap the lit lamp to start. Press the next lamp as its first ring closes. Hold while the keeper raises it. Lift when the pin reaches the star. The green line is where both lamps can reach her. A dark wall loses the fox. Two silhouettes show an overlap. A release off the star shortens her stride until she catches up.
- Space or Enter follows the active lamp. B banks. In placement, up or down chooses one of the two middle lamps. Left or right moves it. Run accepts the arrangement, including even spacing. P or Escape opens Options. One captured pointer owns a gesture. Lifting selects the transfer time even if the finger moved away. Cancellation pauses without a lift. A cancelled layout drag reverts that drag.
- Learn waits for both edges at the first gap, long gap, corner and crossing. A final gap runs freely. A miss repeats that crossing only. A held starter or misplaced press asks for a lift and a new press. The first three seconds show carried values without delaying input. The demo offers Quiet and Wide swing example summaries. The host supplies real takes.
- I chose Glow by default in the demo, standard pace, sound on after input, and system motion. Reduced motion holds decorative flutter, camera sway, gait animation and lighting still. The route, moving handoff and score cues remain. Gentler lengthens travel by 14% before the span cap and adds 11 ticks of common reach. Learn uses those allowances too. The loft shortens travel and the square lengthens it.
- Paper and Glow share the same scrolling print and silhouettes. Glow adds light falloff and four soft impressions. Backstage uses [light3d](../../cast/light3d.js) for the wick, paper, rods, cloth and shadow pass. The HUD keeps the same targets. The shared cast supplies every figure. Local details available to lift later are the lantern housing, two hinged running legs under the cast fox, canal arch, shutters and street fronts. The sound wrapper uses wood for the two hand edges, rising notes for clean transfers, paper for loss or doubling, and an answering knock at the end of a passing take.

## Rules and recovery

[street.js](street.js) generates a seeded street. [rules.js](rules.js) runs it at 60 Hz. The two beams intersect around a wall mark. Their common reach extends 7–51 ticks on each side (117–850 ms). A keeper takes at least 24 ticks to raise the next beam. Distance, corner, wind and the answering keeper move its starting cue. Six ticks of fading light bridge up to 100 ms before a drop. The old beam ends at lift or its range limit. The new beam starts when raised and in range.

A scoring gesture needs both edges, at least six held ticks, both edges within 65 ticks of their marks and a new beam before the end of the wall. Missing gestures earn three zeroes. Unbroken loses 1/40 per dark tick. Single loses 1/34 per doubled tick. Pace loses 1/36 per tick of release error. Scores stop at zero. The fox loses 55% of a stride tick per tick of mistimed release, capped at 44 ticks of error, and recovers over 50 ticks. Only shared `quality(parts)` combines the means.

A hit permits no darkness, up to 12 doubled ticks and at most 32 ticks of release error. Learn permits 45 ticks because the 600 ms hand carried the last gap continuously but missed the pace cutoff. A take needs 65% hits, at least one hit of each kind, a shown last exchange and quality .55. The audience answers only on a pass. A trick is one long open crossing. It needs a hit, zero doubling and quality .70, .85 or .96 for bands 1, 2 and 3.

The production repeats three gaps between squares. The two inner lamps move between fixed ends, with separation from .160 to .374 of the board. Even at 320 px the movable targets have 51.2 px across. The next keeper stops at .864 of the screen so the ring remains visible. The kit gradient increases the number of squares toward 17 and shortens base travel toward 218 ticks. Paired keepers alternate their lead even on the first even street. A fixed hold had previously earned 99 there.

The stake rises by crossing quality times `1 + 3 × max(0, distance − 1.01)²` times `1 + .04 × prior streak`. Distance uses even spacing as one. The first dark tick or 13th doubled tick ends the production immediately. Any other failed exchange ends it at the wall. Failure loses the entire stake. Bank at a square to finish or tap the lit lamp to continue. The choice waits indefinitely. The end banks automatically. Only paid movement earns credited seconds. A partial bank never replaces the assigned take. A full passing production can supply a take.

- The first gap on set 1 goes from 28 ticks of reach per side to 11 when moving the second lamp from .367 to .457. Rise changes from 38 ticks to 52. The same 18-tick late hand can bank the even first square and drops on the long route. A Gaussian 250 ms spread with zero bias would place a single edge inside those ranges about 94% and 54% of the time using the kit model. That estimate excludes the second edge and afterglow. No human rate was measured.
- Every tape has a start, one anchor per gap and a finish. Dense rows store the anchor index, elapsed ticks, press with horizontal offset or lift, visible beam bits and progress in ten-thousandths. The helper retimes the edge events and plays the original offsets through the new physics. It keeps the lamp placement and number of crossings. The smaller hand, lift, visible shadows and shortened stride show the quirks. The style pair both score 93 and arrive five ticks early or late. Replays cannot produce a replacement take.
- The source summary supplies Bird width through `swingFrom`, Bite reach in ticks bounded to ±65, Moon amplitude and frequency through `airFrom`, Lamp side, distance and shake, and Call offset in ticks bounded to −12…18. Raw upstream recordings go through `summary`. A missing or damaged recording gets bounded defaults. The standalone examples are local data. On December 11 a separate Node run feeding all five actual careful recordings through the current modules gave swing 1.2337, reach −34, wobble .1 at .111 Hz, Lamp (.0072, .4312, 0), Call +1 and a 181.8 s take.
- `carried(summary)` sends Answer the mean signed first appearance at the next wall, the corresponding corner mean and the mean absolute deviation in ticks. Clamp both means to ±36 and spread to 0–36. Each points to a representative actual gap. A street without corners reports zero corner offset at the end mark. Missed gestures do not set the style. These are proposed inputs for the future Answer job.
- Checkpoints retain applied commands, layout, inherited facts and bank choice. Restore recomputes the score. Regrip the marked lamp to resume an interrupted overlap. No pointer survives. The offline demo uses kit save at `fox:street:demo:v1` and separate demo settings. It never opens the host save or a lab recording. The host owns `fox:run:v1`, settings and lab events including version, take parts, retry, promotion and end.

## Evidence and handoff

Run from the repository root with Node 26.12.0.

```sh
node experiments/fox/contract.mjs street
node experiments/fox/jobs/street/bots.mjs
node experiments/fox/jobs/street/check.mjs
```

Seed 12, standard pace. [players.js](players.js) delays observations by 15 or 36 ticks, with up to 5 or 6 ticks of variation and 6 or 10 px of pointing error at 390 px. The slower retry anticipates by 23 ticks. The expert adjusts one lamp. The first take has 34 gaps in 179.15 seconds.

| Hand | Take | Hits | Street 1 bank | Trick |
|---|---:|---:|---:|---:|
| Careful | 98 | 34 | 44.63 | 3 |
| Noisier first try | 89 | 32 | 0 | 2 |
| 250 ms | 78 | 27 | 0 | 0 |
| 600 ms | 48 | 3 | 0 | 0 |
| 600 ms retry | 80 | 26 | 0 | 0 |
| Sloppy | 51 | 2 | 0 | 0 |
| Still, repeat, primary each second | 0 | 0 | 0 | 0 |

| Set | Street and keepers | Gaps | Seconds | Long / even work |
|---|---|---:|---:|---:|
| 1 | Steady row, paired leads | 27 | 141.70 | 44.63 / 40.32 |
| 10 | Brake into a dogleg, inside then outside | 36 | 160.88 | 66.55 / 60.13 |
| 40 | Sprint and coast over open squares, staggered relay | 45 | 180.95 | 91.96 / 83.10 |

[check.mjs](check.mjs) covers omitted terrain and abandoned endings, 400 fixed-duration hands with one accurate edge, a memorized changed run, all bands, earned and forfeited stakes, damage and interruption. It exercises actual handlers with DOM doubles, draw commands at all five sizes, both motion settings, sound triggers, 3D transforms with a mock renderer, context loss and fallback. Browser pixels, GPU performance, audible output, real input, human play, recording and host progression remain unverified. In particular, the delayed scripts lost the first production. Adam’s play decides whether the first risky crossing is legible.

The current roster ends at Bite. Add Lamp, Call and Street in order. For keyboard play map held Space or Enter to `{ ...job.primary(g), down: true }`, then release with `down: false`. Forward the four arrow keys in placement and Bank at squares. Use `words.tip` on the host card and these link labels on the thread. Lamp and Call already publish their links. Moon, Bird and Bite would need their Street edges added for those three lines in the host strip. No edit outside this folder is part of this job.
