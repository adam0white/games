# The Fox Ate the Moon: contracts every job and the host share

## Host 0.1.0 clarifications · 2026-12-11

- A v1 path is dense. It includes ticks 0 through `ticks` at 60 Hz, at least one numeric channel and at most 36,001 samples. Use unique, ordered anchor names starting with a tick-zero anchor. Use signed integer offsets for events. Numeric dictionaries and set data must survive JSON. `validate` returns a boolean. A job also checks its own channel geometry. All jobs use `quality(parts) = (sum + min) / (count + 1)`. Eligibility is a separate boolean.
- `retime(take, newAnchors)` returns a take with the new anchors, interpolated channels, retimed events and original set metadata. Supply the same anchor names in the same order. Interpolate between anchors and preserve elapsed ticks after the last one. Replay the input through the new physics. Never use a retimed result as a replacement recording. Moon channels are hand displacement and error from the current ring, in radii. `summary(take)` returns the style fields, quality, signed release offset and an array of knock offsets in ticks. Moon includes three cues then impact. Impact is 26 ticks after lift.
- `sets(seed, n, venue = 'kitchen')` is one-based. The choices are `loft` and `square`. Return a small JSON object including `n`, `motion`, `crossing` and `cue`. Those three properties must describe different physical patterns at 1, 10 and 40. Use the returned set for production. Pass `inherit` as an object keyed by prior job id. Read takes through summary and retime only. The host adapts relative steering to normalized scene controls. Moon x of 0.5 means centre, and one radius changes x by 0.1.
- A production exposes `view().bank` while banking is possible. Accept `step({key:'bank'})` then. Return numeric `work`, `banked`, `streak`, seconds, normalized score parts and an optional best passing passage in `take`. A trick returns `band` (zero for a miss). The host credits the bank once. For reload, supply `pause()`, `checkpoint()` and `create({...checkpoint, checkpoint})`. The checkpoint must survive JSON and cannot retain a pointer.
- Import shared puppets as `import * as cast from '../../cast/index.js'`. Call `moon`, `bird`, `fox`, `nell` and `hand` with context, x, y, radius, pose and a boolean for look B. Pose is radians for moon, hand, Nell and wing, and jaw openness for fox. See the module for rod, cloth, lamp and crowd. `thumb` gets a CSS-pixel rectangle `{x,y,w,h,lit}`. `mount` gets `look` a or b and `motion` full or reduced. It can throw for unavailable projection and return false from draw on context loss. The host replaces the canvas and falls back to A.
- For the command-line proof extend `bots` with `retry` (the noisier first attempt), `styles` (two input functions with equal quality), and `isolate[part]` (two input functions that raise only this part). Run `node experiments/fox/contract.mjs bird` or substitute the job id. The harness drives every input function at 60 Hz. It compares actual thumbnail commands. A job-specific rule may demand additional checks.

Original agreement from the coordinator on 2026-12-11. The host builder implements `take.js`, `cast/`, and `contract.mjs` to this text and may tighten it; job builders build against those files and may not change them.

## 1. One record of a take (`experiments/fox/take.js`, pure, node-importable)

A take is what a helper repeats. Every job saves the same shape:

```js
{ v: 1, job: 'moon',            // job id
  seed, set,                    // the set it was played on (a small plain object the job defines)
  hz: 60, ticks,                // fixed step; length
  anchors: [{ name: 'knock1', tick }, ...],   // events of the scene, in order
  path: [[anchorIndex, ticksSinceAnchor, ...channels]],  // raw input and result, anchored to events, never to the clock
  events: [{ name: 'release', anchor: 'knock3', dt }],   // what the player did, relative to anchors
  parts: { steady: 0..1, release: 0..1, quiet: 0..1 },   // two or three named score parts
  style: { bias, amplitude, hz, tempo, ... },            // how it was done; numbers only; two equal scores can differ here
  passed: true }
```

- `quality(parts)` is one shared function: the mean of the parts, counting the weakest part twice. Nothing else may turn parts into quality.
- `retime(take, newAnchors)` maps a take onto a changed set by moving each sample with its anchor. Helpers always perform through this, so a tighter early take pulls later ones along.
- `validate(take)` rejects anything else. `summary(take)` gives the few numbers later jobs inherit (for the moon: wobble bias, amplitude and rhythm, release offset, knock offsets).
- Later jobs read earlier takes only through `summary` and `retime`.

## 2. One contract for a job (`experiments/fox/jobs/<id>/`)

`rules.js` (pure, deterministic, node-importable, seeded randomness only):

```js
export const meta = { id, number, parts: [...], controls: 'drag' | 'drag-hold' | ... };
export function create({ mode, seed, set, inherit, pace })   // mode: 'learn' | 'take' | 'production' | 'trick'
  // -> sim with: step(input)  one 60 Hz tick; input = { x, y, down } in 0..1 of the scene, plus { key } when a key was pressed
  //              view()       everything a renderer needs, plain data
  //              done()       boolean
  //              result()     { mode, passed, parts, take?, work?, banked?, streak?, seconds }
export function replay(take, set)        // -> sim-like object driven by the take (the helper performing), same view()
export function sets(seed, n)            // -> the n-th set of a production; the fortieth must differ in kind from the first
export const bots = { careful, sloppy, still, repeat, primary };   // each (sim) => input for this tick
```

- `learn` teaches the instrument in steps with almost no words. `take` is the scored scene. `production` is the continuous piece described in the plan (connected passages; the job's named risk shape is in the hand play; ends when the player banks, fails, or finishes the posted windows). `trick` is a short pure-skill challenge with a band 1 to 3.
- Every mode has required pictures or a required path; score is control while doing them. Standing still scores nothing.

`view.js` (browser only):

```js
export function mount(canvas, { look, cast, sound, motion }) // -> { draw(view, t), resize(), dispose() }
export function thumb(ctx2d, rect, view, cast)               // cheap small drawing of the same view, for the host's stage
```

## 3. One cast (`experiments/fox/cast/`)

One module draws the fox, the moon, the bird, Nell, the rods, the lamp, the cloth and the crowd for every job and both looks. No job draws its own fox. Start from the puppets in `experiments/fox-moon/looks/paper.js`.

## 4. The conformance check (`node experiments/fox/contract.mjs <id>`)

Fails unless, for the named job: a take validates and round-trips; careful scores at least 1.5 times sloppy in `take` and earns at least 1.5 times the work in `production`; still, repeat and primary fail both; a second careful attempt with less noise beats the first; each score part can be moved alone; `replay` of a take on a changed set is deterministic and visibly carries its style (two takes with equal quality and different style give different replays); production sets 1, 10 and 40 differ in kind (print them); `thumb` and `mount` accept a fake context; the rules file uses no clock and no unseeded randomness.

## 0.4.0 · From one job to another

In each job's pure rules module add the following export.

```js
export function carried(summary) {
  return [{ to: 'bird', label: W.links.breeze, value: summary.amplitude, from: summary.marks.drift }];
}
```

Use the actual bounded value the recipient reads. The example assumes amplitude is already bounded. The host calls this function with `summary(assignedTake, assignmentId)` from take.js. The second argument is optional for unassigned recordings. An assigned summary includes the source `job` slug and numeric `takeId`, style, quality, release and knocks, and named `marks` of shape `{anchor, tick}`. Each mark names the active anchor and an **absolute 60 Hz tick** on the original path, including tick zero. For a whole-take measurement pick a representative moment. For a release use the hand's last sample. Moon's answer is 26 ticks later.

Each edge has exactly four fields. Use the destination slug for `to`, a unique English phrase from text.js for `label`, a finite number for `value` and a mark for `from`. Keep the list and each summary JSON round-trippable. The host pairs the source slug with the assignment id, which is local to that job. A future consumer can distinguish the first Moon from the assigned Moon by keeping this pair. The strip derives all connections from these exports. Its units are moon radii for wobble and lean, ticks for timing, a multiplier for swing, pecks per second for walking and fractions of stage height or width for catch movement. Moon's third replay argument accepts `{ original: true }` to inspect the exact recorded set.

## 0.9.0 · Learning from examples

The recording above remains the evidence for scoring, the archive, retiming, summaries and carried marks. Each job has one learner. Its current performance earns the income. The two-argument replay still works for inspecting the example. [take.js](take.js) adds two functions.

- `learn(helperState, takes, seconds = 0, watched = false)` updates and returns the same JSON state. Start with `{efficiency: jobs[number - 1].efficiency, phrase: 0}`. Supply examples oldest first, either validated takes or their stored numeric quality and style. Use the same style keys within a job. A watched example must pass and score at least half. An empty list gives no watched improvement. The host uses the displayed 40/40/20 Moon score as Nell’s ceiling and the shared quality for other jobs. Start at 30% of that ceiling. Practice closes a fraction 1 − exp(−seconds / 183.52) of the remaining distance to 70%. A watched success closes 26% of the gap to 90%. Only the scored five-second exercise may pass `'stretch'` for 45% instead. The pupil never loses deliberate gains to idle practice. Weight habits by (0.08 + quality²) × 0.78 to the power of example age.
- `perform(helperState, set)` returns the learner's quality, current style, lag in ticks and a deterministic `offset(tick)` function. Seed and phrase set the phase. Store only the learner, never the function. Pass `{motor: perform(student, set)}` as the third argument of the job's replay for a helper performance. Apply lag or displacement in that job's own coordinates after validating the original path. The host freezes the learner for the handover and refreshes the house performance at loop boundaries. Moon accepts the recorded pace `opening` for the gentler first gust. The user pace setting remains unchanged.
- [sim.js](sim.js) updates practice on six-second boundaries, including time away. The new game begins earnings from helpers when Nell takes the moon. A saved job with examples and no learner starts about 70% of the way to its target. [Practice](practice.js) saves the demonstrated part of one gust on the learner. Replay applies it only to a matching source and only where it reduces error. The original tape stays unchanged. The helpers' quality drives both the company factor and [rehearsals](econ.js). The player's earned performance bonus remains separate.
- [contract.mjs](contract.mjs) exercises all nine jobs. It checks initial separation, convergence and bounds over 300 performances, practice versus watching, the effect of a raised ceiling, recency, quality weighting, style differences and completion on a changed set. Original validation, retiming and carried-link checks still apply.

## 0.9.0 · Production length

[Sets](sets.js) groups each score’s existing rests into three or four windows. A finished group closes through the same bank action as a player request. The host records the last earned bank at rests. On reload it settles Moon directly, takes a legal bank on other jobs or uses the stored receipt. It then opens the house. [Round checks](round-check.mjs) exercise the page and the contract separately. Raw job simulations still support longer scores for old recordings and difficulty comparisons.

## Kept passages (0.11.0)

A learner may have an optional `flourishes` list. Each entry contains the one-based gust `n`, the `side` of the swing and a bounded series of 60 Hz `offsets` in moon radii from the example. Three distinct gusts per job is the limit. [Practice](practice.js) offers Nell’s actual swing. Keep it to preserve the signed movement at the corresponding gust on future replays. Demonstrations skip kept gusts. The original recording, its score and archive remain unchanged.

For a kept passage [credited](take.js) forgives one seventh of the gap from raw skill to 92% of the best example. Use this capped quality for motor error, income and rehearsal. The audience pays a separate three percentage points of the original telling multiplier per flourish, including at the ceiling. A new assignment retains the learner. For Moon’s outgoing links, the host adds the list to the summary. Each returned link carries optional `flourishes: [{n,side}]` in addition to its original measurement. The [thread](thread.js) lists their names. The premium remains part of the company rate in later jobs. [Contract checks](contract.mjs) compare both link shapes and the earnings of all nine helpers at the ceiling.
