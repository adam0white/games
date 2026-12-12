# The bird · job 2

The [0.11.0 host notes](../../NOTES.md) and [flight rows](flight.js) supersede the historical take length below. New takes have 12 flights. Old recordings retain 24. The closing ring reaches its mark two ticks before centre. The next input applies on the following tick. [Boundary checks](check.mjs) cover both ends of the cue.

## Original decisions · 0.1.0

Adam accepts the hand skill, look and sound by playing. The coordinator owns integration and browser checks. I built the job and demo with GPT-6 Codex. A second GPT-6 Codex reader checked the integration assumptions and repeated the defect probes. No other builder changed these files.

The job brief supersedes the draft ladder's five-minute window scene. Twelve neighbours watch at a small booth in the square. The first promotion should feel different from holding the moon. Move early, let the thread carry the bird, lift at the moon, then slow the bird before the perch. The preview starts with the lesson. Use the scene selector for a take, its replay, three productions or the trick. The two looks are in Options. Direct previews accept `?mode=production40&look=b` and `?mode=take&look=a`.

## Reproduce from the repo root

```sh
node experiments/fox/contract.mjs bird
node experiments/fox/jobs/bird/check.mjs
node experiments/fox/jobs/bird/bots.mjs
```

I used Node 26.12.0. The local check calls the unchanged contract, prints the bot table and checks the specific claims below. Sources are [the contract](../../CONTRACT.md), [the rules](rules.js), [the flight model](flight.js), [the players](players.js) and [the checks](check.mjs). The owner brief and the coordinator's PLAN.md sections 1, 3 and 4 set the acceptance targets.

## Decisions about play

- The input is horizontal position in the whole canvas. The rod runs from 0.10 to 0.90. A finger can stay below the action. Height follows the route so the same hand can also peck. Lifting pecks and leaves the rod where it was. Drag again to move it. Hold Space or Enter and steer with the arrows. Release the key to peck. An interrupted grip pauses without a peck.
- Each flight has a destination, a beat and an arrival. A ring with a short dotted arrow shows one efficient way to move the rod. It comes from the inverse pendulum equation for a smooth trip between two resting points. The forward simulation only sees the player's rod. It integrates a damped small-angle pendulum at 60 Hz and draws the rise of its arc. The rod can accelerate or brake the bird. At the limit of the thread the model removes only outward speed. This is a planar approximation with a changing thread length.
- The lesson has three flights. The first waits for a push, a pull back and a move to the perch. The second waits for a lift at the moon and a new grip. The third puts them together at speed. A miss repeats only that flight. The lesson has no take to keep. Each scored mode waits for a grip. Once moving, the peck and arrival have deadlines. The next perch appears before takeoff. The first moving gap is visible from the previous perch.
- A standard take has 24 flights, 150.27 seconds at seed 12 with no prior moon. Each flight asks for an actual stroke, a start near the last perch, a forward crossing, a swing at least 18% as wide as the trip and travel over at least 79% of the distance. The bird must settle for the landing and meet the moon for the peck. Misses count in the denominator.
- Landing measures position, speed and signed timing over 19-tick spans. A pass through the perch at speed loses the landing even if an earlier span was perfect. The final span must settle. Rhythm uses the first lift within 800 ms either side of the beat and its distance from the moon. Extra lifts in the interval divide the credit. The first lesson flight and trick use arrival timing in place of a peck. Economy requires a complete flight. It penalizes travel above 1.5 times the distance and reversals beyond three strokes. Reversals under 2.2% of the cloth do not start another stroke.
- Use shared `quality(parts)`. A complete take needs 65% successful flights, nonzero parts and quality of at least .55. The lesson requires all three flights. The trick asks for 43% swing width and landing at least .90. Two pushes or fewer earn band 3, three earn 2, more earn 1 if the score parts remain positive. The check reproduces three bands at the same landing score.
- Gentler adds 20 ticks before the peck and 40 before landing, widens the lift allowance to 967 ms each side and eases distance and speed limits. The loft shortens trips by 16%. The square multiplies the breeze by 1.4. The demo defaults to standard pace, amber paper, sound on and system motion. Pace applies to the next run. Reduced motion removes decorative drift and wing flutter and keeps the moving targets.
- Both looks use the shared cast. A uses warm cut paper. B uses the cooler woven cloth and enlarges the bird with depth, adding six diffuse shadow samples. This is a Canvas 2D approximation. The cut branch, hanging washing, feet and booth roofs are local scenery or details. No new figure needs lifting into the cast. The host sound wrapper supplies a lead note, two wooden knocks for beat and peck, rising landing notes, paper on a miss and the echo for a burst.

## Stored swing

When a gap follows, the star marks a short stop that keeps the thread taut. The line marks a safe stop above the perch. The next landing may ask for the other direction. The last 13 ticks of tension through contact cap what survives. Pulling after landing cannot recreate it. Damping can still discard it. A missed picture cannot supply the next launch. Releasing a loaded thread changes actual initial velocity. Two hands then making identical movements reach the gap at different times.

A complete damped landing pays 1.15 times that flight's quality. Saving at least half the swing pays .55 times quality. Crossing every opening with that saved swing pays twice the saved fraction immediately and consumes it. A perch offers Bank for 1.2 seconds while the rod stays held. Lifting there holds the choice indefinitely. Bank credits work once. Three consecutive misses end the production. Earned work survives. Only a full passing production can offer its recording. An early bank never replaces a saved take.

| Set | Motion and route | Beats | Flights | Seconds | Careful bursts | Work |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 1 | One rising gap on alternate crossings | Even phrases | 24 | 165.47 | 12 | 42.43 |
| 10 | Opposing hems open and close on a staircase | Long then short | 27 | 181.23 | 13 | 46.92 |
| 40 | Two gaps move in opposite phases on switchbacks | Syncopated | 30 | 203.90 | 20 | 59.77 |

The kit gradient reduces the opening half-height from .094 toward .043 of the cloth. A hand that damps every landing earns 26.48 work and no bursts on set 1. It reaches the second opening too late on set 40 and fails. The check also tries no pecks, stillness away from centre, a repeated gesture, one press per second, a fast exit after a good approach and a memorized take on a changed set.

## Copy and recovery

- Read the prior moon through `summary`. Bias, amplitude and dominant frequency move the thread and the moon. Cycle the four knock offsets through the beats. Remove the last knock's 26 ticks of falling time. Limit inherited errors to 18 ticks each way. A damaged prior recording defaults to calm.
- Each path row stores anchor index, ticks since anchor, rod and bird x in ten-thousandths. The anchors are start, then beat, landing and rest per flight. The player's pecks and successful arrivals retain their signed offsets. Style stores average swing width normalized to .32, arrival offset in 48-tick units, actual pecks per second capped at one and average signed peck offset in seconds. The host should pass the original to the next job.
- Validate geometry, events, style and score by resimulation. Retime the raw path and events onto the new anchors. Scale the recorded rod to the new pair of perches. Recompute the bird through the new physics. The helper has a smaller hand and the moon follows the last flight home. Two takes at .835 quality have widths .6269 and .6799 and peck 200 ms early and late. The contract compares their thumbnail drawing commands on a changed set. A replay cannot offer a replacement take.
- The checkpoint contains normalized options, inherited air, an integer per tick and an early-bank flag. Restore by running the recorded movements and returning to ready. A live pointer is never saved. The demo uses kit save under `fox:bird:demo:v1` and isolated kit settings. The host alone owns `fox:run:v1`, the lab notice, recorder and promotion. This keeps the standalone preview offline and out of the player's company. The current host roster already loads job 2 and supplies normalized x, chosen moon, bank, sound and result tips.
- The two delayed hands follow a queue of rendered guide positions. Their bounded pointing noise is measured against a 390 px cloth. Reaction delays of 15 and 36 ticks apply again before regripping. The slower hand scores 48, then 66 with the same noise and a 20-tick earlier lift. The 250 ms hand scores 78 and careful scores 96. These are scripts. No human success probability has been measured.

## Remaining verification

Node drove the demo's actual handlers with DOM, canvas and storage doubles. A complete simulated touch take matched every sample. The checks also cover keyboard steering, mouse movement, interrupted capture, save corruption, reload, replay, retry and both looks and motion settings at all five requested sizes. They inspect command arguments and sound calls. The coordinator still needs browser pixels, real mouse and touch feel, audio output, live recording and host progression. Adam's play decides whether the first pull back and the choice before a moving gap read clearly without help.
