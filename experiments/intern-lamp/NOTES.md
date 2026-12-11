# Lamplight · 0.3.0

Adam accepts this direction by playing the phone trial. The coordinator owns registration, browser checks, CI and release.

## Round 3

The second first-time player finished 0.2.0 twice and noticed each promotion. The player reported 68% with careless night orders versus 79–80% with careful orders.

The six watches now use the almanac in `sim.js`. Each forecast gives the hazard, matching cargo, cost in shutter boards and number of windows Wren can keep alone. The cart serves one landing. The player can place two boards across three landings. Short wicks withstand gusts, oil lasts through a long burn, and new glass withstands a wave. Wren can keep up to two windows using the cut or pour copied from the chosen plates. A ship can save one window during its watch. The fourth window also depends on the coast repair. Each committed grid earns eleven seconds per lit window. Reading and absence consume no watch.

Watches two and five have a pilot window. The player gets five playable seconds to pour or trim after starting the repair. A hit relights it. Both pilot windows together change the careful bot’s grade. Beacon keeper starts at 83%, Harbor keeper at 45%. The lost shore offers a fresh night with the same apprenticeship. A new apprenticeship requires confirmation.

Cart journeys last 1.2 seconds. Recorded light remains available for mooring ships. The recording notice lives on the cover card. Reloading straight into play resumes the save without starting a recording. Existing save keys stay in use. An unfinished 0.2.0 watch reopens for planning with all previously scored watches intact. An existing end card retains its original score.

Node v26.12.0, seed 2971. Run `node experiments/intern-lamp/check.mjs` and `node experiments/intern-lamp/bots.mjs`. The A1 rows exhaust legal allocations under both lessons and replay the winning and crossed orders through the sim inputs. No plan wins under both lessons on any watch, for the 79% or 95% craft policies tested. A4 starts both night policies from the same apprenticeship. Forecast-blind taps kept 43% (43.7% mean across 256 input seeds). Careful play kept 85%. The ward regression failed against 0.2.0 with all three landings tended, one ship moored and Night locked.

Independent Node controller probes covered the two relights, pausing, the pour tick, daybreak tap protection, restart confirmation, scored plate selection, live Motion settings, the cover-only notice and the trim drag threshold. They used DOM, canvas and audio doubles. The rendered 320×568 layout, audible tick and the owner’s play verdict remain unverified.

## Round 2

The 414×725 first play of 0.1.0 reached the coast, then stopped at the cowl. The player saw the street cart running before dispatch and could not tell what Send had done. This revision keeps the workshop drawing, the copied lesson, and the window-by-window night score.

- The lamp and ruler show the same target. Trim measures distance on the glass or ruler. Pour and strike wait 850 ms after the preceding release. Each release gives a word, colour and tone. A missed repair leaves the last position visible. The first retry shows a moving hand and allows a wider band. Three consecutive failures widen it again. A near cowl repair succeeds with a lower fit score. A tight cowl can shelter one further exposed window in the first gust.
- Wren copies the plate number shown on the Teach button. The most recent impression of that recipe supplies three quarters of the lesson and the best previous impression supplies the rest. The proving room, cart desk and bench inspection cite the same plate. The 5.4-second demonstration accepts taps to advance. The player pumps the bellows and draws oil at half and full load. Each load changes the applied pressure and the flame reading. A further tap finishes that exposure.
- Three windows at each landing make the street goal. Only a dispatched cart earns street light. Each delivery credits newly lit windows and the lamps persist across orders. The drawn route pulses while the cart stands at the workshop. Selecting a landing enables the existing Send button in place.
- In 0.1.0 the stop button discarded clicks with a positive event detail. The pointer path selected the stop, then the panel replaced the disabled Send element and a previously empty message row appeared. A Node controller run reproduced all three state or layout changes. Send already had a click handler outside the scene's pointer capture. In 0.2.0 a tap uses the native click, a drag traces distinct landings, and both the stop and Send retain their DOM nodes as their state changes.
- The handoffs to street, coast and night take 2.8 seconds and accept a tap to skip. The lit bench collapses into its working inset. A coastal stamp or a signal is placed on the board. At night the player can shutter one dark window per watch as well as assign the tender and send relief. The shutter earns measured window-seconds until the bell. The final card has two lines. The board carries the score and the four causes at the selected landing.
- Version 0.1.0 saves use the same key. A restored old run retains its taught plate and completed coast work. A pending trip or proving chamber resumes at its corresponding fraction of the new duration. An old street save only recorded its most recent delivery, so only those lit windows can be carried into the new cumulative street goal. The English strings live in `text.js`.

### Round 2 measurements

Node v26.12.0, seed 2971. The first-play policies allow 2.3 s to find a control, make nine impressions, repeat a proof, and answer three ships. The recovery run aims for 92% craft accuracy, misses the cowl once, accepts a loose fit, and corrects a wrong flag. The direct policy allows 0.45 s per control, takes the first eligible handoff and calls one ship.

| Policy | Mean plate accuracy | Street handoff | Daybreak |
| --- | ---: | ---: | ---: |
| Sloppy | 60.7% | 3:07 | 6:06 |
| Practiced | 80.7% | 3:11 | 6:10 |
| Careful | 95.7% | 3:14 | 6:04 |
| First visit with recovery | 92.7% | 3:14 | 6:18 |
| Direct | 95.0% | 1:05 | 2:41 |
| Idle or center taps at 1 Hz | No plate | None | None in 25:00 |

The careful run reached the coast at 3:51 and the Long Night at 4:50. At the coast it made 13 successful board inputs in 59.8 s (13.0/min). In the Long Night it made 12 in 73.4 s (9.8/min), with 10 in its quietest full minute. These counts include fitting a repair, installing an effective stamp, answering a flag, sheltering a dark window and assigning a tender or relief that lights a window. Navigation, elapsed time and wrong answers contribute zero. The denominator includes reading, travel and the promotion. The storm bot checks the visible verb at the instant of each touch.

All 26 Node checks and 28 bot rows passed. The repository translation test passed after the rename. The trim, parked-cart and plate-identity regressions each failed against 0.1.0 before the behavior changed. Node controller checks exercised native-style positive-detail click, touch release with compatibility click, and a two-landing drag. A read-only layout audit checked 441 canvas labels in 23 scene states across nine scene sizes. A font-metrics model checked button wrapping at 320×568, 414×725 and 1280×720. At desktop width the CSS reserves at least 38 px below the card contents. The sandbox rejected the phone runner's loopback bind. Browser hit testing, rendered layout, audible cues and a person's completion time still need a phone play.

## Build 0.1.0 archive

### Acceptance written before measurement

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

### Decisions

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

### Measured results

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

### Coordinator verification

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
