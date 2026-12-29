# What a granary changed in one valley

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

## Repeat on the release source

The [driver](granary.mjs) runs both histories, checks weather and seasons,
reopens each of sixteen annual snapshots and reads the daily reports.
One game year is 16 days. One day is 6,000 ordinary ticks. The seats stay
connected so the party clock advances. A truly empty party would wait.

The release comparison is **pending** as of 29 December 2026. Repeat the pilot
seed and keep both additional seeds, 23047 and 81283, regardless of outcome.
Report the change in residents alive at dawn 129 first, then standing counts,
kitchens, first loss and workshop visits. Preserve partial output on failure.
Use Node 26.12.0 in the games root. Each pair needs a fresh directory.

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
