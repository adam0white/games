# Why some stalls still go hungry

29 December 2026 · [Results](../../../experiments/exile/ALMANAC.md#eight-years-on-hf-513--2026-12-29)

These are synthetic comparisons. We tested changes to jobs, travel, rest and meals
under the same starting conditions. A missed breakfast is one settlement
without a portion at breakfast. One paid stop means a workshop arrival that
delivered goods. An injured person can survive a year without working.

## Who gets the next sack

A later [four-run granary comparison](overflow/README.md) used a different opening.
After the road kitchens took their share, we tried putting up to two spare units of
barley on Greywood’s shelf. With six travellers, Greywood filled one more order but
the valley missed 29 more breakfasts in 64 dawns. We kept the existing rule. The
[checker](overflow/check.mjs) recomputes the comparison from the daily totals.

## Repeat a comparison

Use Node 26.12.0, Git and tar. Run from the games root with the historical
commit available locally. Each call writes observations to `dawn.ndjson` and
the last paired world and HF state to `dawn.gz` in a new directory.
The loader checks the previous report against that state before resuming.
The following pair compares the first sixteen days after dawn 65.

```sh
node lab/scripts/suite-lock.ts -- sh -eu <<'SH'
study=docs/research/exile-economy-2026-12-29
out=$(mktemp -d)
echo "$out"
prior=-
for i in 1 2 3 4; do
  node "$study/repeat.mjs" control 1 "$out/$i" "$prior"
  prior="$out/$i/dawn"
done
node "$study/repeat.mjs" control 1 "$out/control5" "$prior"
node "$study/repeat.mjs" combined 1 "$out/combined5" "$prior"
SH
```

For each branch continue blocks 6–8 using its own preceding `dawn`
prefix. For a fresh run, supply `-` as the previous prefix. A final
argument of 1–16 overrides the default batch size of 16 days.
Each day takes 6,000 ticks. The six connected Road seats make no inputs.
The historical engine simulates 27 residents with HF. It predates
traveller practice. We count the people at the dawn **after** each row.

| Arm | Seeds | First day | Change |
| --- | --- | ---: | --- |
| control | 1, 461, 20261229 | 1 | Original rules |
| plots | 1 | 65 | Let an idle household crew supply its own kitchen |
| plots | 461, 20261229 | 1 | Same rule from the beginning |
| table | 1 | 65 | Offer post workers a meal when they return |
| worth | 1 | 65 | Include the value of scarce cargo in the decision to deliver |
| priority | 1 | 65 | Serve the people with least health first |
| combined | 1 | 65 | Apply plots, table and priority together |
| rested | 1 | 65 | Let an injured workshop owner rest at a stop |
| supper | 1 | 65 | Let a hungry injured owner buy an available meal at the stop |
| stalled | 1, 461 | 65 | Harvest a nearby field when a crew lacks materials for its usual job |
| crew | 1 | 65 | Debit a reachable field for a spare crew, plus table and priority |

For late branches compare with the same control on days 65–128. Check all
four resident groups at dawns 97, 113 and 129. Report any earlier loss,
fewer people able to stand, or increased misses by kitchen. Sum
`market.paid` and count each appearance of a site in `market.missed`.
Check `market.gap` every day. A gain in the valley total can hide a loss
at a single settlement.

## Compare two valleys

To repeat the field comparison on seed 1, run the control through year 8.
Branch `stalled` from the control’s fourth checkpoint. Save each trial
year under `$out/stalled5` through `$out/stalled8`. The following command
assumes the eight control directories are numbered 1–8. Use Bash or zsh.

```sh
node "$study/compare.mjs" "$out"/{1..8}/dawn --with "$out"/stalled{5..8}/dawn
```

For a trial that starts on day one, give all eight trial prefixes after
`--with`. [The comparison](compare.mjs) checks every synthetic checkpoint,
the continuation from the previous year, the engine build, the seed, weather
and the food and money records. It prints the first loss, the head count at
dawns 97, 113 and 129 and the totals for the trial period. The two traces
include the shared years. A setback means a stall missed at least two more
breakfasts than its control in a single year.

The field rule reduced misses at the Keep. It failed the local test.

| Seed | Year | Where more breakfasts were missed | Additional misses |
| ---: | ---: | --- | ---: |
| 1 | 7 | Toll Fort | 5 |
| 1 | 8 | Cinder Mine | 5 |
| 461 | 7 | Cinder Mine | 4 |
| 461 | 7 | Reed Marsh | 2 |
| 461 | 8 | Reed Marsh | 2 |

## When a teacher never sets off with you

On dawn 81 Merryn bought one iron at Greywood. It cost 14 of her 15
crowns. She rode to Cinder Mine to learn joinery from Cora. The dawn
notice gave a possible departure. By day 104 Cora had died. No lesson
started. Neither traveller learned the pattern. See the [original
events](lesson-day-81.ndjson) from the historical host.

The [driver](lesson.mjs) could only ask when Merryn could act. A missed
meeting does not tell us whether the teacher had no trips, whether another
traveller could have joined one or whether an earlier start would have
worked. Both the purchase and the approach changed the control.

To replay the attempt, reconstruct the saved dawns with the old host.
Run this batch from the games root using Node 26.12.0, Git and tar.

```sh
node lab/scripts/suite-lock.ts -- sh -eu <<'SH'
study=docs/research/exile-economy-2026-12-29
out=$(mktemp -d)
echo "$out"
prior=-
for i in 1 2 3 4 5; do
  node "$study/repeat.mjs" control 20261229 "$out/$i" "$prior"
  prior="$out/$i/dawn"
done
node "$study/repeat.mjs" lesson 20261229 "$out/late" "$out/5/dawn"
cmp "$out/late/lesson.ndjson" "$study/lesson-day-81.ndjson"
SH
```

Two checks remain open on 29 December 2026. Use the printed directory
as `out` below. The first uses the same rule at dawn 17. The
[second](forks.mjs) separates buying the iron and pursuing the lesson.
It ends at dawn 97 and therefore cannot establish what caused a death on
day 104. Keep every outcome and any failed comparison.

```sh
out=/path/to/the/printed/directory
node lab/scripts/suite-lock.ts -- sh -eu -s "$out" <<'SH'
out=$1
study=docs/research/exile-economy-2026-12-29
node "$study/repeat.mjs" lesson 20261229 "$out/early" "$out/1/dawn"
node "$study/repeat.mjs" forks 20261229 "$out/forks" "$out/5/dawn"
node "$study/forks.mjs" "$out/forks" > "$out/check.json"
cmp "$out/check.json" "$out/forks/forks.json"
SH
```

## Source and limits

The original controls for seeds 1 and 461 and the first plots, table
and worth runs used a development checkout based on
`6b6501df3fa627c587c89a44dbfa864749742a39`. Its exact earlier working
tree was not preserved. For the remaining trials we froze a later copy.
[repeat.mjs](repeat.mjs) reconstructs this copy in a temporary directory,
applies [12 changes](frozen-runtime-base.patch) to that commit's source
files, and checks [all 103 imported modules](modules.sha256) before running.
The engine is HF 5.1.3, build `bad8c4a2d849`, world revision 10.
The benchmark receives the selected changes through [a loader](overlay.mjs).
Its separate room restore process always uses the unchanged control.
Field experiments use relative imports for their shared helper.
The game does not import these study files.

The original dawn 65 digests in `paired` are

- Seed 1 · `0b822dfdf12041379c2bfb19c8694358163ee4370257e885942f669fa3f30009`
- Seed 461 · `830e735ccb295f0ec7834e5d4b59a097790c415954f05c328ebae19cd180b796`

Compare digests before comparing a late branch. A matching digest verifies
the saved state for that dawn. It cannot establish source identity.
