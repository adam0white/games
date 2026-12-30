# What a granary changed in three valleys

[Room costs](README.md) · [Earlier idle valleys](../../../experiments/exile/ALMANAC.md#eight-years-on-hf-513--2026-12-29) · [Reopen a room at dawn 129](wake.md)

On the first morning, two travellers each bought materials from a third.
One started fitting five timber. The other started fitting four stone.
In one run both stopped before fitting a part. In the other they finished
the granary. No player issued another command in either run.

## One earlier comparison

Road seed 20261229, HF 5.1.3, six connected travellers and 27 residents.
We picked the seed after seeing its history. The comparison used an earlier
development build. Timed journeys came later. The [two reports](granary-pilot.json)
come from the original observations. A later build can give different results.

| Measure | Cancelled | Finished |
| --- | ---: | ---: |
| Residents alive at dawn 129 | 18 | 27 |
| Residents on their feet at dawn 129 | 16 | 22 |
| Workshop owners on their feet, out of six | 0 | 3 |
| First dawn with a loss | 105 | None |
| Kitchen portions served | 305 | 430 |
| Portions supplied by stalls | 309 | 248 |
| Portions supplied by the granary | 0 | 188 |
| Kitchen stock left | 4 | 6 |
| Missed settlement breakfasts | 322 | 308 |
| Paid workshop arrivals over eight years | 329 | 346 |
| Paid workshop arrivals in year eight | 0 | 24 |

The first granary contribution appeared at dawn 25. The kitchens took 61
fewer portions from stalls. They had two more left at the end. That accounts
for the increase of 125 served. A settlement missing breakfast and a person
eating a portion are different observations. We cannot infer a cause for any
particular death. Five survivors in the completed valley could not stand at
the final count.

## Three comparisons on the timed 2.2 build

We ran the pilot seed again and chose the two further seeds before seeing their outcomes.
The [six reports](granary-2.2.json) use the timed 2.2 rules and HF 5.1.3.
Each cell reads **cancelled → finished**. The first count covers 27 people
at dawn 129. The six workshop owners are part of those 27. Someone can
be alive and down, or standing and unable to work.

| Road seed | Alive | Standing | Owners standing | First dawn with a loss | Deliveries | In year eight |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 20261229 | 18 → 27 | 16 → 22 | 0 → 3 | 105 → none | 329 → 346 | 0 → 24 |
| 23047 | 22 → 27 | 22 → 27 | 5 → 6 | 95 → none | 398 → 413 | 33 → 39 |
| 81283 | 18 → 27 | 18 → 27 | 1 → 6 | 95 → none | 344 → 408 | 13 → 30 |

| Seed | Missed breakfasts | Served | From stalls | From the granary | Left | First granary deposit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 20261229 | 322 → 308 | 305 → 430 | 309 → 248 | 0 → 188 | 4 → 6 | Dawn 25 |
| 23047 | 276 → 261 | 253 → 357 | 271 → 189 | 0 → 186 | 18 → 18 | Dawn 26 |
| 81283 | 330 → 286 | 309 → 340 | 313 → 159 | 0 → 187 | 4 → 6 | Dawn 19 |

The keep missed breakfast on dawn 128 of the third finished valley.
The last kitchen serving on record went to King Varric there that day.
At dawn 129 he could stand. In the cancelled valley he was down at dawn
113 and dead by dawn 129. The annual saves identify the latest guest across all the kitchens.
We cannot trace a serving to its source or explain why a person died.

The finished granary supplied 187 portions in that valley. Stalls
supplied 154 fewer and the kitchens kept two more in reserve. The
difference was 31 additional servings. Even before the first transfer,
Dov spent four crowns on supper in one run and kept them in the other.
Fitting the building also consumed the materials and changed where
people could walk. These pairs compare the complete decision.

A delivery is one workshop receipt with goods delivered. It can be
local fieldwork. A kitchen can pay in advance. In 23047 the smith
Cedric made 75 deliveries after cancellation and 64 after completion,
even though deliveries increased across the valley. The keep missed
55 and 73 breakfasts respectively. A single total hides both reversals.

### Reproduction and limits

The [driver](granary.mjs) runs both histories, checks weather and seasons,
reopens each of sixteen annual snapshots and reads the daily reports.
One game year is 16 days. One day is 6,000 ordinary ticks. The seats stay
connected so the party clock advances. A truly empty party would wait.

For the timed rules use games `e96ff9a4` and Node 26.12.0. The original
run used the timed release candidate. Of 451 checked inputs only a phone
test selector differed from that commit. One additional static import,
`workers/exile/src/store.mjs`, matched the commit. The 81283 process stopped
during year seven on a checkpoint read. The complete repeat matched all
12 earlier compressed saves and all 192 daily game and resident reports.
The strict storage comparison failed. On 16 days the header and row
counts differed by 24–43 bytes. The original V8 buffers were not retained.

Each pair needs a fresh directory. Omit the edition flag for 2.2.
Pass `--learning` before both `--run` and `--read` for the [2.3 comparison](../exile-2.3/granary.md).
Use `--current` for the newest rules.

```sh
node lab/scripts/suite-lock.ts -- sh -eu <<'SH'
out=$(mktemp -d)
echo "$out"
study=docs/research/exile-2.2
for seed in 20261229 23047 81283; do
  node "$study/granary.mjs" --run "$seed" "$out/$seed" > "$out/$seed.json"
  node "$study/granary.mjs" --read "$seed" "$out/$seed" > "$out/$seed-read.json"
  cmp "$out/$seed.json" "$out/$seed-read.json"
  node --max-old-space-size=256 "$study/wake.mjs" "$seed" "$out/$seed" > "$out/$seed-wake.ndjson"
done
SH
```
