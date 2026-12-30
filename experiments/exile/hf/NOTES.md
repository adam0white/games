# Alder Valley · Human Framework 5

The [solo worker](solo.js) and [party Worker](../../../workers/exile/README.md)
start new valleys on [HF 5.3.1](engine-5.3.1.js). Residents use the engine
recorded in their valley. In households and parties created since 2.2,
each traveller also has a private run on that engine. The opening lessons
keep no traveller history. A 2.3 household keeps [HF 5.2.0](engine-5.2.js).
Earlier full households keep [HF 5.1.3](engine.js).

HF 5.3.1 keeps each person's episode counters separate when trimming
a restored run. Every older copy still needs its original build.
The display uses the shared [experience module](residents.js). A new
solo worker [loads one engine](../../../scripts/exile-engine-load.test.mjs).
The title can refresh missing offline files for existing slots. A file
replay can also request a parent's engine. If an engine is missing, the
worker preserves the household and its backup.

New Game+ can cross editions. Each ancestor replays on its original engine
before a new generation inherits a custom. The [edition tests](../../../scripts/exile-hf-editions.test.mjs)
also check a rejected archive swap and a partial practice window. Only the
owner sees the last gain in Skills. The host adds HF’s direct practice
credits for the last window with paid work. The book subtracts the two
displayed totals so a change from 30 to 43 minutes shows a gain of 13.
The private readings and receipts stay
on the [host](KERNEL.md). See the [resident census](ENSEMBLE.md).

Run this in the games root to compare all three runtimes, the shared HF 5.2.0 projection and the HF 5.3.0 price appraisal with their published packages byte for byte. The build uses separate temporary npm installations with lifecycle scripts disabled. Omit `--check` to rebuild only HF 5.3.1. To check one existing installation, set `EXILE_HF_BUILD` to its directory instead of using `--published`. Select a different package with `--learning` for HF 5.2.0, `--earlier` for HF 5.1.3 or `--appraisal` for the HF 5.3.0 price estimate.

```sh
node experiments/exile/hf/build-residents.mjs --published --check
```

The game supplies the available actions, stakes, observations, travel times,
weather, materials and results. HF compares plans, matches collections, evaluates
workload and relationships, tracks learned expectations and handles negotiations.
See [the trade study](../TRADE.md). A graphics frame never runs the resident
simulation. Ordinary play and shared nights advance the same actor clocks.
A checkpoint keeps the world, the pending requests and the private HF runs
together. The player sees only a [seat projection](host.js).

# Original campaign · HF 4 experiment

## Run it

```sh
scratch=$(mktemp -d)
npm install --prefix "$scratch" --no-audit --no-fund esbuild@0.28.2 @adam0white/human-framework@4.17.0
EXILE_HF_BUILD="$scratch" node experiments/exile/hf/build-hf.mjs
node experiments/exile/hf/check-hf.mjs
node experiments/exile/hf/check-hf.mjs --mutate-determinism
```

The last command intentionally exits nonzero after changing one action in an otherwise identical trace. The committed bundle is the browser artifact and includes the upstream MIT and Sun fdlibm notices.

Open `/exile/convoy.html?hf=1` to load the bridge before Unity starts. The shipped Unity build still needs the separate C# and `.jslib` integration to call it. TODO for the play-record integration. `experiments/kit/lab.js:38–44` accepts `version` and writes it to `build.a`. It has no field for a boolean HF arm. Play records lack the arm tag.

## Host choices

- The run uses an empty norms catalog for secular medieval fiction. HF's exported `DEFAULT_NORMS` is available for a setting that calls for its authored rules and terminology.
- Unity owns stores, the roster, night and building counts. HF sees an offer book derived from that snapshot. Game-side wood, stone and food production stays outside the bridge. A completed meal spends one ration and reports its physiological intake to HF. An interrupted meal spends nothing. Simultaneous completions draw from the same remaining stock. A villager absent from the snapshot receives no offers and cannot start work or consume food. HF retains their person state.
- Profiles use seed and game ID for deterministic traits, values, starting condition, trust and work preferences. The bridge preserves the external ID type and uses separate HF IDs. Work choices respond to low stores and night watch demand. Homes change how much rest an offer promises. With no work history, the return-to-work suggestion uses the villager's seeded work preference.
- A rally edge closes current activities and opens a fresh HF choice with one ordinary suggestion per present villager. This applies to both edges and can cut a meal or rest short. Follow is offered while rallied. The bridge forwards HF's verdict and narration on the edge, then reports the actual action on each tick. Outside edges it forwards a new HF intention when food or rest is the strongest positive motive of an eat or rest decision. The renderer cannot supply a standalone hunger complaint when eat is unavailable and no HF event gives hunger as a reason.
- The host keeps one fine-fidelity run. Offer revisions are sent on a change in availability or incentive bands. Input changes enter one simulated millisecond before the target to allow same-tick scheduled reconsideration. Arrivals enter one millisecond earlier. Equal or very closely spaced game timestamps may advance by two to three simulated milliseconds to respect closed ingress. Input validation leaves the run available for retry. An HF failure during tick advancement requires reinitialization.

## HF 4.17.0 API findings

- `createPerson` closes after the first step. `person.arrived` accepts the actual newcomer when first present. Arrival and the first offers use separate steps because HF admits input recipients before consuming the batch. [Admission](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-admission.ts#L75-L86) · [Closed ingress and recipient validation](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-admission.ts#L255-L271) · [Arrival dispatch](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-dispatch.ts#L1994-L1996)
- Reproduced a rally assent that never started the chosen action. During an activity review HF emits the verdict and clears the queued suggestion, interrupts the current activity, then schedules a new decision one millisecond after settlement. Ending activities explicitly at rally edges preserved the suggestion until the fresh choice. The benchmark checks that every rally-on assent starts follow by the end of that tick. [Suggestion clearance and active review](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-dispatch.ts#L1092-L1139) · [Decision scheduling](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-dispatch.ts#L1213-L1227) · [Settlement](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-dispatch.ts#L1552-L1560)
- HF requires at least 31 days of chronicle retention. Its decision renderer describes the strongest positive motive. The bridge uses that same motive to select food and rest lines. [Retention validation](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-admission.ts#L77-L86) · [Decision narration](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/narrate/literal.ts#L262-L275)

## Measurements

Measured on Apple M4 (darwin arm64, Node v26.12.0). The bundle is 808,527 bytes raw and 192,470 bytes gzip.
Five seeds per cast size ran 20 game minutes, sampled every 5 game seconds including both endpoints. The table pools ticks across the five seeds. Init and tick times are in milliseconds.

| Villagers | Init p50 / p95 / max | Host tick p50 / p95 / max | End-to-end tick p50 / p95 / max | Rally-edge host tick p95 |
| ---: | ---: | ---: | ---: | ---: |
| 8 | 3.522 / 5.085 / 5.085 | 27.835 / 53.188 / 104.763 | 27.845 / 53.200 / 104.790 | 66.839 |
| 16 | 5.239 / 6.269 / 6.269 | 84.878 / 331.803 / 914.208 | 84.892 / 331.839 / 914.229 | 440.250 |

Host timing includes HF stepping, settlement, narration and response assembly. End-to-end timing adds JSON encoding and decoding on both sides. The 16-villager host p95 exceeded the 4 ms target.

| Villagers | Seed | Wood | Stone | Farm | Eat | Rest | Guard | Follow | Idle | Eating | Resting |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | 5 | 59 | 65 | 102 | 24 | 652 | 65 | 64 | 889 | 1.3% | 34.0% |
| 8 | 17 | 51 | 34 | 73 | 25 | 599 | 102 | 70 | 966 | 1.3% | 31.2% |
| 8 | 29 | 80 | 17 | 66 | 25 | 614 | 107 | 69 | 942 | 1.3% | 32.0% |
| 8 | 43 | 65 | 32 | 85 | 24 | 660 | 91 | 74 | 889 | 1.3% | 34.4% |
| 8 | 71 | 80 | 38 | 79 | 24 | 684 | 69 | 61 | 885 | 1.3% | 35.6% |
| 16 | 5 | 111 | 120 | 156 | 45 | 1284 | 142 | 161 | 1821 | 1.2% | 33.4% |
| 16 | 17 | 110 | 78 | 160 | 54 | 1225 | 170 | 130 | 1913 | 1.4% | 31.9% |
| 16 | 29 | 119 | 72 | 178 | 55 | 1257 | 156 | 140 | 1863 | 1.4% | 32.7% |
| 16 | 43 | 127 | 88 | 143 | 45 | 1300 | 166 | 159 | 1812 | 1.2% | 33.9% |
| 16 | 71 | 158 | 79 | 142 | 54 | 1323 | 150 | 121 | 1813 | 1.4% | 34.5% |

Action counts sample villagers at the start of each five-second interval. The final endpoint contributes latency but has no duration. Rest and eating shares estimate villager time. Two rallies per run produce four edges.

| Villagers | Assented | Deferred | Modified | Refused | Complied | Commanded |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | 154 | 0 | 0 | 6 | 0 | 0 |
| 16 | 304 | 3 | 0 | 13 | 0 | 0 |

The fixture loses its rations at second 480 and withholds farm output until second 750. The second rally starts at second 600 during that shortage. Work includes wood, stone, farm and guard. The two intervals also differ in simulation time, night and rally state, so this comparison is descriptive.

| Villagers | Stocked work share | Zero-food work share | Rallied with zero food (assented / deferred / modified / refused) |
| ---: | ---: | ---: | ---: |
| 8 | 43.5% | 5.1% | 56 / 0 / 0 / 0 |
| 16 | 44.1% | 3.5% | 111 / 1 / 0 / 0 |

Food first reached zero between seconds 195 and 310. The 8- and 16-villager runs spent 855–970 and 880–935 seconds respectively with no food at tick ingress. They consumed 123 and 243 rations in total without overdrawing stock. Work fell sharply and persisted in some intervals. At the depleted rally onset, the only non-assent was a deferral. HF narrated it as “This time, I put off acting on the advice. I need to rest first.” Sampled refusals cited physical capacity. The fixture supplies no water outcome and HF still models thirst, so the work shares do not identify a hunger effect in isolation.

Seed 5 repeated exactly at both cast sizes for actions, verdicts, lines and food debits. See `hf-measures.json` for per-seed init and tick times, follow counts at each edge, sampled food levels, depleted durations and HF narration.

A separate 25-minute, 16-villager replay of seed 43 completed under the Node CPU profiler. HF step was on stack for 90.0% of samples and its advance functions for 68.3%. The largest self-time source files were memory validation and bookkeeping (20.1%), body span integration (11.4%) and canonical JSON work (10.8%). Garbage collection was 8.4%. Scope and timings come from the unprofiled runs above. [Step probes](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-step.ts#L247-L293) · [Per-person physiology](https://github.com/adam0white/human-framework/blob/v4.17.0/packages/human/src/run-advance.ts#L310-L355)

The benchmark, intentional determinism mutation and repository lane checks passed. A Node module smoke test loaded the actual bundle from the page script, verified the query gate, and observed bridge registration before the stubbed Unity start. The sandbox denied the phone test's localhost bind, so WebGL and the real browser integration remain unverified.

## In the game (2026-11-26, exile-unity PR 8)

- The host now runs in `hf/worker.mjs`, a module worker; the page exposes `window.exileHFAsync.send/poll` and the
  Unity build (`Assets/Plugins/WebGL/hf.jslib`, `Assets/Scripts/Hf.cs`) sends a snapshot once a game second and
  applies answers when they arrive. Nothing on the frame waits for HF.
- `?hf=1`: HF's act drives every villager. `?hf=2` (hybrid): HF's `idle` hands the villager back to the scripted
  camp routine. Play records carry version `0.6-hf` or `0.6-hf2`; each run sends `hf` events (step ms, lag,
  verdicts, act counts) every 30 s and at the end.
- Headless bot, Knight, speed 4, one run each (n=1, descriptive): scripted reached the Reign at game second 280;
  hf=2 at 296; hf=1 had not by second 1170 (idle 2136 and rest 1384 of about 4700 samples at 823 steps; wood 173).
  Step cost in the worker: mean 8 ms, max 36 ms; request to answer 85 to 124 ms. 0 errors. Rally verdicts: 6
  assented, 0 refused in both runs.
