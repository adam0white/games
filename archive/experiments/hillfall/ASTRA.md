# Hillfall · Honey Run

14 December 2026 · Starting commit `b4bf77cd`

I made the first fight a robbery. Your ants reach the same drop as the red colony. The first fighter to touch it turns for home, stops attacking and slows to a crawl. A loaded wasp flies low enough for a soldier to bite. If the carrier dies, either team can pick up the honey. My favorite decision is whether to spend Rush getting there or save it for the trip back.

**The play question for Adam** is whether stealing the drop on its way home feels better than taking it first. In particular, does the camera let you see the moment to use Gnats? Nobody has played this version on a real phone. A bot win rate cannot answer either question.

## What was weakest

| Area | What I saw in the starting build |
| --- | --- |
| Fun | A lot of ways to produce ants and little reason to care about a particular ant. The first windfall came after 75 seconds. It was another food pile. In 16 of the first 40 bot games the clock had to start crumbling hills at nine minutes. |
| Feel | The hill could be rich while one egg occupied the entire queue. Fresh fighters stopped near home after the army left. A group order went stale almost immediately. One pixel of finger drift counted as a camera pan. Airborne picking compensated for altitude in the wrong direction. |
| Look | The models had a clever instancing system. From play distance the small brown heads, thin legs and tiny team markings were hard to distinguish. Flowers were dots on sticks. Much of the graphics budget went to drawing individual crumbs. The menu covered a distant orbiting battle. |
| First minute | The regular Play button followed the daily, maps, difficulty and twists. Harvest gave you no fighters. The first tip asked for a soldier regardless of the opening. In a 12-seed Node sample, fighting began 30–53 seconds in. A first-time player had to figure out what a stump was and move the camera before finding a reason to fight. |

These are judgments from code, simulation and inspection of generated geometry. I could not run the original page in a browser.

## What changed

- **Honey Run** is the default skirmish. Raid sends three soldiers and a spitter. Wings sends two wasps with a spitter. Harvest sends two extra workers and two spitters and starts at 200 food. The fighters race automatically. The first drop lands at six seconds. The next one is marked for 14 seconds after a delivery. Each delivery launches a visible, two-second swarm that takes a third of the rival hill's full health, rounded up. A surviving hill releases up to three defenders within its population cap. Three deliveries or a direct attack can finish the game.
- **Siege** keeps the original hill and stump victory rules. **Last Stand** keeps the raids. They share the new opening groups, shorter hatch and capture times, and reworked powers. The daily uses Honey Run. Its date seed, map, rival and twist selection are unchanged. I left `maps.js` alone.
- **One thumb** can hatch, tap a power, then tap Honey to target the moving drop. Aiming runs at 24% speed. Tap the same power to cancel. The preview shows the radius. Army orders set a rally for future fighters, while a separate detachment can take a stump without changing the rally. Honey recalls the fighters to escort duty. The score button follows without issuing orders. Dragging releases the camera. Follow and Free are settings, with Free the default for reduced motion.
- **The garden** has a close-up title scene, enamel shells, faces and jaws, a horned beetle, leaf flags, a cutaway mound, layered food, petals, clover, reeds, lily pads, dew and glints. I changed the light, terrain shading, projection and contact shadows. The stump sinks out of the way when crowded by the drop. A gold trail marks the carrier. Lunges, delivery chords and the swarm's flight and impact give actions distinct cues. A full food pile now uses three meshes instead of sixteen. A hill uses two instead of fourteen.
- **Rules and recovery.** A wasp killed over water drops honey on ground connected to both hills. Exact grid traversal fixes a route that alternated forever at a rock corner. Workers now act on their existing flee timer. Four gnats live eight seconds. The old six lasted twenty. Income per minute uses elapsed simulation ticks at every pace. The save stays at `hillfall:save` and preserves existing fields. Both window inspection hooks remain.

I used Codex (GPT-6) for the simulation, AI, camera, staging, effects, sound, interface and tests. A parallel Codex agent using the inherited model built the insects, props and vegetation. Separate readers investigated balance, navigation and phone interaction. No new packages, external art, audio files or network integrations.

## What I dropped

The first race rewarded getting there first too heavily. The opening scorer won 55 of 60 games and both sides scored in only five. I delayed the first pickup, slowed carriers, let soldiers reach burdened wasps and gave each surviving struck hill a visible reserve. In the final 60 games both sides scored in 39, the opening scorer won 26 and there were 82 steals.

I tried giving Harvest a beetle. Median first contact rose to 15.9 seconds in a 20-game comparison. I also tried faster first hatches. That failed to help its simple build order. I kept the two spitters and the food advantage. **Harvest is still the least forgiving opening.** The comparison below also suggests the AI needs a better response to powers cast at the drop.

I dropped the orbiting menu background in favor of the staged face-off. Watch still runs an actual match. I also dropped a fixed target preview that could stay behind after the carrier moved.

## Evidence

From the repository root, run the following commands.

| Command | Result |
| --- | --- |
| `node experiments/hillfall/bots.mjs 40` | All 40 finished. Seat wins 18–22. Median 1.6 minutes, range 1.0–2.1. None reached nightfall. Baseline median was 6.8 minutes. |
| `node experiments/hillfall/bots.mjs 40 --mut=giants,skies,brood,storm,feast,sudden` | All 40 finished. Median 1.5 minutes. Neither run reported a determinism failure. |
| `node experiments/hillfall/measure.mjs 60` | Median first hit 5.85 seconds. Median duration 92.45 seconds. |
| `node --test experiments/hillfall/*.test.mjs` | Nine passed. Includes the Garden seed 27 isolated bank, Dunes seed 11 corner, delayed strikes, orders, mode separation, finite geometry and real Three.js projection and picking at 390×844 and 1280×800. |

I also repeated all 40 standard games independently and compared the digest plus the final units, teams, hills, piles, stumps, honey and result. All pairs matched. A separate Node sweep got 500 solo escorts home and found reachable landing sites for 48,848 forced wasp deaths.

### How much does an order change?

`node experiments/hillfall/measure.mjs 20 --openings` uses the same 20 map, seed and rival combinations for every row. The build alternates soldiers and spitters every three seconds when affordable. The last column adds simple once-per-second decisions to cast at the honey. Counts are player-side wins out of 20.

| Opening | No further orders | Hatch only | Hatch and cast |
| --- | ---: | ---: | ---: |
| Raid | 0 | 11 | 17 |
| Harvest | 0 | 3 | 10 |
| Wings | 0 | 6 | 17 |

### What I could not verify

The sandbox refused the local server bind on 8378. The supplied Chromium headless shell launched and then aborted at macOS Mach port registration with permission denied. The Playwright connector also required unavailable approval. **No browser playthrough or browser screenshots.** I inspected temporary CPU rasterizations of the title and battle geometry at phone and desktop sizes, including 390×844 and 1280×800 battle frames. Those omit the HTML overlay and GPU effects. A temporary Node DOM harness drove Watch, Play, opening choices, taps, drag, power use, pause, restart, victory, defeat, saved progress, rematch, modes and the daily. It used the actual page module with a simulated DOM and stubbed canvas and WebGL output. CSS layout, shader compilation, sound and device performance remain unverified.

The shared phone check stopped before and after at the missing Hillfall entry in `experiments/kit/games.json`. Both lane runs reported 611 passes, one skip and two failures. Hillfall is absent from the shared catalogue and from `SLUGS` in `experiments/kit/move.js`. All three registrations are outside this task's allowed folder.

## Another day · 15 December

1. Play on a small iPhone and a midrange Android. Check thumb reach during a steal, the swarm camera at 2×, thermal load and first-frame shader stalls. Compare Follow and Free with the same seed.
2. Watch one person play cold. Record when they first recognize which ant is carrying, when they redirect a group and whether they understand what each delivery cost the other hill.
3. Test Harvest against the same rivals with a build that spends the opening 200 on evolution. Measure whether a stump detour ever beats staying on escort. If the answer is rarely, try a mature stump as a forward hatch site and test for runaway leads again.
