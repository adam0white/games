# Lamplight · 0.1.0

Adam accepts this direction by playing the phone trial. The coordinator owns registration, browser checks, CI and release.

## Acceptance written before measurement

| Pass line | Observable |
| --- | --- |
| Do nothing | A started game left for 25 minutes has no lamp and no promotion. |
| Press the obvious | Activate the primary control or tap the large tool once a second for 25 minutes. No ending. Less than 80% of careful light. |
| Sloppy, practiced, careful | About 60%, 80%, 95% measured craft accuracy. All reach handoff in 3–6 minutes on the first-play script. End times differ by at most 1.5×. |
| Careful duration | From starting the shop to the end card in 360–540 simulated seconds, passing through the actual checkpoint. Print each stage. Also report a direct route without optional work. |
| Craft speed | A learned three-stroke lamp takes less than 12 seconds. |
| Availability | Longest continuous interval after handoff without an available consequential input is under 8 seconds. Do not count decorative controls or opening a menu. |
| Lesson transfer | Same seed, same post-teaching inputs, different lamp pattern at the coast. Print the named lights and taught trace. |
| Strategic choices | Show a situation with a strict advantage on each side of the lesson, route, hand/rule, rule stamp and storm assignment choices. Print light, lamp or slot outcomes. |
| Long Night | Six 11-second watches. Each needs a player's dispatch. Credits, storm duration and lamp attribution survive reload. |
| Idle parity | Identical light for equal elapsed time open and away. Absence advances no fault, audition, signal or storm. |

## Decisions

- I built the ten files in this directory. Two agents reviewed source and measurement independently. The trial uses one reproducible city seed, 2971. Replaying keeps the city so the player can compare lessons.
- Three commissions give Wren a stairwell, rooftop and ferry seal. Each needs two impressions and one audition. The player can make more impressions. The final handoff gives Wren the entire lamp job.
- The first input cuts a wick at the position of the shears. Holding pours oil. A lateral swipe releases the striker at its current phase. The first lamp reveals each instruction as its tool becomes available. Targets change with the blank and recipe. Quality measures signed error against each mark. An indefinitely held pour or missed spark cycles back. A missed repair can be tried again.
- A wind plate shortens the wick. A long-burn plate carries more oil. Wren learns signed deviations from the two best plates of the chosen type, weighted 3:1. A single plate carries its own full weight. The measured shortening and actual reserve determine storm performance. Copying the recipe name alone cannot keep a window lit.
- Every audition uses a new combination of blank wick and oil level. Wren operates all three tools in twelve seconds. Opening the bellows and long-burn chambers for four seconds each exposes what she learned. Her settlement marks and the player's plate appear together. A copy at 48% or higher earns the seal. Redemonstration remains available after any completed proof.
- One street serves three landings. A direct order requests three lamps. A circuit requests five and reserves the first two built for the first stop. Plate quality and pour error cap production. Three alternating orders reward different routes. The checkpoint opens after the first delivery. Extra deliveries and hulls are optional. It keeps the actual lesson, light, stock route and working bench.
- The coast contains one district with two reusable rule slots and three geographically ordered faults. Both the map and the tray open the affected landing. The crack accepts a hand-fitted splint for six watches. The gust needs shelter again after one watch. Hand filling covers three. Flutter rules cannot distinguish a crack from a bending wick. The last flutter rule takes precedence. A player can lift a stamp to free its slot. Wrong rules dim neighboring windows. Hand work and at least one effective rule are both required for the night.
- One matching three-flag reply admits the player to the night, once the landings are tended. Up to three ships return. Each mooring uses one light and can support a distinct landing during one watch. A wrong flag repeats the call. No ship leaves.
- Six 11-second watches score the integral of twelve illuminated windows. There is one tender. The cart and Wren continue to work. The player can redirect the tender, redraw the cart route or dispatch relief in the final four seconds using the next watch's forecast. A queued relief crew takes over at the bell. Without relief the completed watch waits. The last bell opens the results. Touching a landing reveals the individual causes for its four final windows.
- The one resource is light. Its base rate is the same open and away. Elapsed wall time is supplied only by the page. Away time, settings and bench inspection earn light and pause active work. A saved pointer gesture restarts at the unfinished stroke. A return restores the pending location or decision. New apprenticeship starts from the completed card.
- I drew the workshop, Wren, lamp, industrial coast, boats and window states with Canvas. The default enamel is deep teal, with mulberry available. The default sound is on after first touch. Motion follows the system until explicitly changed. Reduced motion keeps informative instrument and production movement and removes decorative drift, rain travel and touch rings. Short tones, noise and a resolving chord distinguish progress, errors and seals.
- English is the only language in 0.1.0. The opening note belongs to the missing founder. The returning fleet answers with her guild mark. The end card reserves district apprentices, oilworks and a larger coast for the full game.
- The page uses the kit's recorder, notice and recording switch. Each start includes the version, settings and resume flag. Teach, audition, handoff, checkpoint, typed coastal decisions and end are recorded. Input tracing is disabled. All game content, drawing and sound are local. The required recorder owns its recording preference and eligible transmissions.

## Measured results

Node v26.12.0, seed 2971. The careful first-play policy takes 2.3 seconds to locate a new control, follows one return stroke of the striker, makes nine lamps, revisits one proof, serves three cart orders and signals all three ships. The direct policy takes 0.45 seconds per control, uses the first strike, makes six lamps, serves one cart order and signals one ship. These are simulated interactions. A person's reading and gesture times are unknown.

| Bot | Mean accuracy | First handoff | End |
| --- | ---: | ---: | ---: |
| Do nothing after Start | — | None | 0 lamps in 25 min |
| Tap the primary control/center tool at 1 Hz | — | None | Stuck at strike, 0 light after 25 min vs careful 2,599 |
| Sloppy | 60.7% | 3:15 | 6:16 |
| Practiced | 80.7% | 3:19 | 6:20 |
| Careful | 95.7% | 3:22 | 6:23 |
| Direct, first eligible checkpoint | 95% | 1:31 | 3:01 |

All 25 bot rows passed. The careful player reached the coast at 4:19 and started the storm at 5:13. The stage took 70.6 seconds including decisions, with 66 scored seconds. Slowest careful lamp took 9.0 seconds. The longest sampled post-handoff gap was 0.0 seconds at intervals of at most 0.2 seconds. This checks whether a consequential action is available, including visiting a place where a repair changes projected windows. It does not measure whether a person notices that action.

| Comparison | Observed result |
| --- | --- |
| Same city, route, signals, treatment and tender orders | Deep pour ended ●●·● / ●·●● / ●●●●. Short wick ended ●·●● / ·●·● / ●●●●. Groups are Steps, Kiln, Quay. |
| Same deep-pour recipe with an early release | ●··● / ···● / ●●●●. The missing oil changes actual windows. |
| Direct or circuit | Concentrated order served 3 vs 2. Split order served 2 vs 5. Reversing circuit order exchanged which landing got the third lamp. |
| Hand or rule | With a working hood, hand-splinting the crack preserved 5 ward condition points vs 3 for the competing splint rule. A returning gust scored 1 by hand vs 2 with a hood. Filling by hand used zero slots for three watches. A fill rule used one for six. |
| Stamp | Hood/splint/fill gave 2/0/1 on gust, 0/2/1 on crack and 1/1/2 on dry. Two is tended, one is untreated and zero is worsened. |
| Tender assignment | Each landing was uniquely best in a reachable situation. Lit totals for assigning Steps/Kiln/Quay were 10/9/9, 9/11/10 and 9/9/10. |
| Ships and repeat demonstrations | A second berth cost one light and could add one window-watch. The direct plate yielded 95% versus 96% after redemonstration. |
| Idle parity | Equal hour-long open/closed intervals ended at 7,464.8 light with the storm decision waiting. A separate check partitions seven days of earnings on a mid-watch save. |

The first run exposed a 2:34–2:42 handoff. The two physical proving chambers added an observable test of each lesson. Review also exposed 93.7 seconds of player time in a 66-second scored storm. Dispatching relief during the current watch brought the full stage to 70.6 seconds. The final hand/rule comparison uses the best crack rule and scores the whole district. The cart now shows the next order while out, and a hand-protected lamp gives distinct feedback when a rule misfires.

Fifteen Node checks passed, including failed audition recovery, tap-only failure, overlapping rules, over-capacity rejection, cancel/reload, week-away accrual, fractional watch rollover and per-window scoring. Node linked the page's eleven ES modules. Controller stand-ins exercised the cover, three pointer strokes, persistence, three later screens and a recorded crew dispatch. Canvas stand-ins checked finite coordinates and text on 60 scene/size combinations. These checks did not render pixels, synthesize audible output or contact the recorder.

## Coordinator verification

Register the trial under TRIALS, in the kit games list and the lab recording allowlist as appropriate. The shared phone runner checks the kit games list even when selecting one game. The trial is an experiment and does not have a games.json entry.

Run these from the repository root on the pinned Node version after registration.

```sh
node experiments/intern-lamp/check.mjs
node experiments/intern-lamp/bots.mjs
npm run check:lane
node experiments/kit/check/phone.mjs
```

Serve the unbuilt page for direct testing.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory experiments
```

Open `http://127.0.0.1:8000/intern-lamp/`. Use 414×725 for the cold play. Also inspect 320×568, 390×844 and 1280×720. Check the smallest screen with a rule already installed. Verify repairs, route tracing, a wrong flag and its recovery, the copied marks, audio after touch and a reload mid-watch. Check full and reduced motion. Tap the map at daybreak to read the reasons. Localhost disables kit transmission by default. The coordinator owns any registered recording check and deployment.

The owner’s play question is whether Wren’s copied stroke explains a window that held or went dark. The next change should address the first place where the player loses that connection.
