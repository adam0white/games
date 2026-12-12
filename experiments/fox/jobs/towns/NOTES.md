# One night everywhere · Job 8 · 0.1.0

Adam accepts the feel through play. The coordinator owns the host, browser, git and release. The play question is whether the moving fox makes the moment to tap clear and whether a player can explain why a distant town puts the chain at risk.

Before implementation I used the job brief, PLAN.md draft 4 §§3–4 and 8, the [contract](../../CONTRACT.md), [Street](../street/NOTES.md), [0.3.0 play fixes](../../../fox-late/NOTES.md), [original trial](../../../intern-shadow/NOTES.md) and [design principles](../../../../docs/design/principles.md). The acceptance tests are the unchanged contract, a held practice for both sides, nine named pictures, a 600 ms hand through practice and above 30, a 250 ms hand at 60–80, an expert above 90, no pass for held, repeated or one-second taps, contrasting inherited clocks, exact original and changed helper playback, recovery and a measured reason to choose each production route. No test speaks for a human player.

## What to play

Open [demo.html](demo.html) from the local static host. Choose Learn, Take, Helper, Show 1, Show 10, Show 40 or Trick. Helper needs a completed recording. For a direct comparison use [Show 1 in Glow](demo.html?mode=production&look=b&example=quiet) and [Show 40 Backstage](demo.html?mode=production40&look=c&example=quick). Try banking after three cuts. Retry and take the first double star. In a fresh take, compare a tap just after the word “Tap” with one as the ring closes.

One finger or the primary mouse button plays. Left and right choose the corresponding panel. Space or Enter takes the single star in the demo. B banks, P or Escape opens Options. On the card, Space or Enter continues. The demo uses kit settings, pause, keyboard, zoom and save, and the host sound module over kit audio. Defaults are Glow, sound after interaction, system motion, natural timing and Quiet steps. “More room” widens timing by a third. The two examples in [players.js](players.js) supply summaries only to the demo and tests. The job has no career selection.

This folder is a job in the host. The host owns the company save `fox:run:v1`, recording, promotions, best takes, headers and release. The demo makes no requests to the lab. It stores its own scene, bests per mode/example/pace, reminder count and last recording under `fox:towns:demo:v1`. Settings have separate demo keys. A version mismatch, bad tape or invalid checkpoint starts Learn. A hidden page, lost pointer, interruption over half a second or reloaded active scene waits for Resume. Short missed frames above 125 ms do not count as play. A pointer press is delivered even between paints. No lift can make a second cut.

## Play decisions

- Keep the tested 0.3.0 **two large panels and one press** over the earlier three-panel slide proposal in PLAN §3. They occupy the lower 44% at every width. The current and incoming foxes meet nose first. The single star previews the next town from the start of the approach. A ring closes in the last two seconds. The sign changes from Watch to Tap at the meeting. A signed timing label follows the hand and avoids the star. A silent miss has no fabricated timing.
- Learn waits indefinitely at both meetings. The first example starts 51 ticks before the right-hand meeting. The second starts 136 ticks before the left. A very early second press repeats just that approach. Wrong presses leave the picture in place.
- Take has nine required pictures from feather to heartbeat. A press more than 108 ticks early gets feedback and spends nothing. Pressing a wrong town switches to it. Silence leaves the live town playing. The normal window is ±54 ticks at 60 Hz. Two consecutive misses explain the error and freeze scored time for one example. Tap to return or let it end after 150 ticks. At most two returns per take. The demo preserves the allowance across retries and reloads. The host can pass `used` to carry it between attempts.
- Story pieces counts hits divided by nine. Smooth switches sums timing, position, direction and speed agreement over the same nine. Each miss contributes zero to both. Timing gets full credit within 30 ms and reaches zero at 620 ms. Shared `quality` counts the weaker part twice. Passing needs six hits and quality ≥0.60. The card shows both parts, total, best, average absolute error on hits, last signed tap if present, Retry and Go on. Trick uses the last three pictures and requires all three, with bands at 0.68, 0.83 and 0.95.
- Paper and Glow use the shared cast, with cached town prints. Backstage uses the shared light3d cloth, lamp and shadow pass. The same fox hinges, light rays and projected nose positions carry all three pictures. Reduced motion keeps the required paths and timing but stops decorative leg, jaw, wing and light motion. The thumb shows the same live and incoming pictures. All canvas labels come from [text.js](text.js) and are also exposed to the host and demo as DOM captions. A failed 3D context falls back to Paper in the demo.

## Inheritance, recording and recovery

[Rules](rules.js) read assigned v1 takes via `summary` or accept their published summaries. A replacement changes only the supplied inputs. The eight Answer measurements each govern five of the forty towns. Local clocks use a deterministic variation by town plus the following terms.

| Source | Measurement | Effect |
| --- | --- | --- |
| Bird | tempo 0–1, swingFrom 0.60–1.55 | common pace and arc of the crossing |
| Call | offset rounded to −12…18 ticks | adjusts pace and drift by town. Call publishes timing as an offset |
| Street | arrival and corner −36…36, spread 0…36 ticks | entry phase, interval and drift |
| Answer | tempo0…7 0.82–1.18, pause0…7 0…90 ticks | local pace and drift, falling back to overall values |

The live film sets the next meeting. The chosen town determines the following interval. Its native tempo and drift persist across the switch. The loft shortens base intervals by 18 ticks and the square adds 17. Final intervals stay within 284–435 ticks. Even a difficult inherited combination has an attainable matching pose.

`carried(summary)` sends Night three labeled edges, exitX 0.13–0.87, exitY 0.22–0.65 and exitSpeed 0.02–0.65. Each references the actual last switch's absolute tick and active anchor, even if the final picture went unanswered. Night's own `conditions` checks the values in [check.mjs](check.mjs).

The dense path stores anchor index, offset, tap x/y in ten-thousandths (−1 for no tap), live town and live x/y in ten-thousandths. Anchors are start and meet1 onward. A tap has a signed offset, so the final target can be later than the last sample. Validation simulates the original inputs and compares path, events, style and result. A reminder paints a preview while the tape keeps the true live position. Checkpoints rebuild from sparse taps and restore reminder age and banks with no held pointer.

Helpers retime events with the host's `retime`, keep the original tap positions and run the changed physics. If a slower interval moves a tap past the deadline the helper misses and the prior film continues. Later taps stay relative to the actual next meeting. Pass `{ original: true }` as the third argument for the recorded conditions. A helper can illustrate a broken chain but can never earn a bank or supply a replacement recording.

## Production

The broadcast continues across 27 switches. Every third clean switch completes a story piece. Bank before the next switch to end with the current value or continue with it all at risk. The ninth piece banks automatically. A mismatch, missed window or silence breaks the chain, ends the broadcast and loses unbanked work. Only a complete clean broadcast offers a recording. Partial banks earn credit once.

- Loop alternates a pair of neighbours and multiplies the chain by 1.06. The other town is 14–20 places away around the coast. Once in the middle three cuts of each five, it also matches and pays ×1.85. Its double star is visible for the whole approach. Work is 8 × (chain − 1). Doing nothing earns zero.
- The two foxes must face the same way with direction agreement ≥0.95 and gap ≤0.062. Speed agreement must reach the smaller of 0.72 and 92% of the ratio reachable at that meeting. A fixed minimum incorrectly ruled out exact matches for extreme Street and Answer inputs. The check exercises those combinations.
- Use the kit curve with grade(n − 1, 14) for intervals and timing. Change the physical crossing at sets 6 and 25. Values below use seed 12, kitchen, standard timing and neutral inherited inputs. Time and work are simulated. The two probabilities use kit hitChance with 250 ms standard deviation and zero bias. They concern the timing gate alone.

| Set | Motion, crossing and cue | Base ticks | Loop / far ±ticks | Timing probabilities | Seconds | Far cuts | Hunt / loop work |
| --- | --- | ---: | ---: | --- | ---: | ---: | ---: |
| 1 | Glide, oval, closing ring | 380 | 32 / 12 | .967 / .576 | 170.07 | 5 | 616.71 / 30.58 |
| 10 | Brake, figure eight, two lights | 349 | 27 / 10 | .928 / .495 | 156.02 | 5 | 616.71 / 30.58 |
| 40 | Two bursts, slanted oval, relay lights | 323 | 23 / 8 | .875 / .406 | 145.52 | 6 | 1082.29 / 30.58 |

## Evidence · 2026-12-11

GPT-6 Codex built this job. A second GPT-6 Codex reader checked inherited fields, exit marks, production and helper failures without editing files. Run from the repository root with Node 26.12.0.

```sh
node experiments/fox/contract.mjs towns
node experiments/fox/jobs/towns/bots.mjs
node experiments/fox/jobs/towns/check.mjs
```

| Scripted hand | Learn | Take | Hits | Bank on set 1 | Trick |
| --- | --- | ---: | ---: | ---: | ---: |
| Expert hunting / looping | pass | 99 | 9 | 616.71 / 30.58 | 3 |
| Noisier first attempt | pass | 87 | 9 | 0 | 2 |
| 250 ms hunting / looping | pass | 75 | 9 | 0 / 30.58 | 1 |
| 600 ms | pass | 38 | 9 | 0 | 0 |
| Sloppy | pass | 47 | 7 | 0 | 0 |
| Held / repeated / primary every second | waiting | 0 / 15 / 0 | 0 / 2 / 0 | 0 | 0 |

The delayed hands use 15 ±3 or 36 ±5 ticks, with 6 or 10 px scatter at the 414 px reference width. An independent check reacts only to the caption “Tap” across both fixtures, four seeds and all five sizes. The check also tries memorized timing on a changed set, a fixed side with perfect timing, corrupt recordings, paused reminders, late retiming, 36 full broadcasts, bank then break and real recorded Bird → Call → Street → Answer inputs through Towns into Night.

The Node harness exercises 320×568, 390×844, 414×725, 1222×883 and 1280×720. It inspects canvas commands, captions, 3D transforms, sound triggers and demo events. The renderer and DOM are simulated. The coordinator still needs browser pixels, GPU performance, audible sound, physical mouse and touch, host recording and promotion checks. No person has played this port here. No repo-wide or phone suite, commit, catalogue change or deployment belongs to this folder.
