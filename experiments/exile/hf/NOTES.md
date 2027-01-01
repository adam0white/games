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
The [host](KERNEL.md) keeps the private readings and receipts.
See the [resident census](ENSEMBLE.md).

The game supplies the available actions, stakes, observations, travel times,
weather, materials and results. HF compares plans, matches collections, evaluates
workload and relationships, tracks learned expectations and handles negotiations.
See [the trade study](../TRADE.md). A graphics frame never runs the resident
simulation. Ordinary play and shared nights advance the same actor clocks.
A checkpoint keeps the world, the pending requests and the private HF runs
together. The player sees only a [seat projection](host.js).

## Check the engine builds

From the games root, compare the committed browser files byte for byte
with builds from the published packages. This uses temporary installations
with lifecycle scripts disabled.

```sh
node experiments/exile/hf/build-residents.mjs --published --check
```

The command checks all four package versions. Add a selector to check
one of the other three. For a single build from an existing installation,
set `EXILE_HF_BUILD` and omit `--published`. Only omit `--check` to rebuild
the selected files. Without a selector, a rebuild uses 5.3.1.

| Selector | HF package | Use |
| --- | --- | --- |
| Default for a single build | 5.3.1 | New 2.4 valleys |
| `--learning` | 5.2.0 | 2.3 valleys and the shared experience projection |
| `--earlier` | 5.1.3 | Earlier full valleys |
| `--appraisal` | 5.3.0 | Read-only price appraisal |

## Earlier experiments

- [Eight lives and One crown](PEOPLE.md) use the 5.1.3 engine in isolated local trials.
- [Convoy](../CONVOY.md#hf-4170-villager-experiment) contains the HF 4.17.0
  bridge, rebuild instructions and November benchmarks.
