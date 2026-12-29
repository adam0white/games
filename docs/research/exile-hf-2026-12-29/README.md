# A fixed day for comparing HF builds

This is the game side of a Human Framework (HF) timing experiment.
The two simulations must offer the same work to the same people.
A new buyer at a stall changes later decisions. Even a change in the order
of two offers can change who works. Running the latest game against an
earlier timing would compare both the engine and the game.

Use this directory to reconstruct the earlier Exile 2.2 test build.
For measurements of the release with networking and saves, see
[the room study](../exile-2.2/README.md). The public game doesn't read
these files.

## Run the reference engine

Use Node 26.12.0 in the games root at the revision that added this
directory. This command uses the actual HF 5.1.3 bundle shipped with
Exile and a new temporary directory.

```sh
node lab/scripts/suite-lock.ts -- sh -eu <<'SH'
set -eu
host="$PWD/docs/research/exile-hf-2026-12-29"
run="$(mktemp -d)/day"
node "$host/fixture.mjs" prepare "$PWD" "$run"
mkdir -p "$run/build/A"
cp "$run/fixture/exile/hf/engine.js" "$run/build/A/bundle.mjs"
(
  cd "$run"
  unset EXILE NODE_OPTIONS
  HF_AB_ARM=A SEATS=6 MODE=road WARMUPS=3 WARM_TICKS=155 \
    node "$host/paired.mjs" 6000 87201 1 11 > day.ndjson
)
node "$host/fixture.mjs" verify "$run"
echo "$run/day.ndjson"
SH
```

The output has one row per Road valley after three short warmups.
All six travellers move and periodically sprint. Each day takes 6,000
ticks. `tickCPU` measures main-thread CPU time after opening decisions.
`tickWall` includes elapsed time between steps. Both are in milliseconds.
`openCPU` and `openWall` cover the opening separately. `private` is the
digest of the ending snapshot, including HF. `seats` covers all six
projected views. Equal digests at day’s end cannot establish that each
intermediate tick matched.

## Reconstruct the inputs

* [fixture.json](fixture.json) names the 115 imported modules and their
  release and test digests. [fixture.mjs](fixture.mjs) reads those files
  and copies them to the temporary directory. It checks the file set and
  both sets of digests.
* [fixture.patch](fixture.patch) rewinds only the copies. It includes
  earlier rules for route selection and practice. Never apply it to the
  checkout or serve the reconstructed game.
* [paired.mjs](paired.mjs) is the recorded harness, including its old
  comment about `warm.mjs`. Use the command above. Six-seat and one-seat
  comparisons each use repeated process orders ABBA and BAAB. Each build
  runs once in each process position. A candidate must reproduce the
  corresponding snapshot and view digests.

The original HF sources, release evidence and
[forecast study](https://github.com/adam0white/human-framework/blob/main/docs/forecast-reuse.md)
live in the framework repository. Exile keeps its pinned engine for replay.
