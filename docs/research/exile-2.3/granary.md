# More survivors, fewer people standing

30 December 2026 · [Three paired reports](granary.json) · [The same seeds on 2.2](../exile-2.2/granary.md)

Two travellers bought five timber and four stone from a third on the first morning. They either cancelled both fittings or finished the granary. All six seats stayed connected. Nobody issued another command. Each valley began with 27 residents, including six workshop owners. We counted residents separately from travellers.

On seed 81283 the granary delayed the first death by 33 days. At dawn 129 the valley had four more survivors, but two fewer people standing. At dawn 97 every resident in the completed valley was still standing. The last two years change the conclusion.

## At dawn 129

Read each pair as **cancelled → finished**. Each delivery counts a paid workshop receipt with goods, including local work. A standing resident is alive and out of the downed state. The count says nothing about their current duty.

| Seed | Alive | Standing | Owners standing | First dawn with a loss | Paid deliveries | Paid in year eight |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 20261229 | 20 → 23 | 19 → 21 | 3 → 2 | 87 → 109 | 297 → 318 | 5 → 11 |
| 23047 | 21 → 27 | 21 → 27 | 4 → 6 | 94 → none | 382 → 400 | 23 → 36 |
| 81283 | 21 → 25 | 21 → 19 | 3 → 2 | 89 → 122 | 323 → 340 | 18 → 19 |

| Seed | Missed breakfasts | Served | From stalls | From granary | Left | Days short at the kitchen |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 20261229 | 335 → 305 | 290 → 431 | 294 → 245 | 0 → 192 | 4 → 6 | 44 → 34 |
| 23047 | 277 → 271 | 271 → 331 | 289 → 164 | 0 → 185 | 18 → 18 | 36 → 1 |
| 81283 | 352 → 310 | 258 → 409 | 276 → 223 | 0 → 192 | 18 → 6 | 30 → 25 |

A missed breakfast counts one settlement in the market report. A short day counts any increase in the kitchen shortage counter. Neither identifies a death. The kitchen ledger balances in all six runs. In the last pair the granary supplied 192 portions, stalls supplied 53 fewer and the kitchens drew down 12 more from stock. That accounts for all 151 additional servings.

In 2.2 all three completed valleys kept all 27 residents alive. Here only one did. Many rules changed between editions. These pairs estimate the effect of finishing the building within a seed and edition. They do not identify which revision changed an outcome or the fraction of future households that would benefit.

## Scope and repeat

These are **five-minute days** on Road with HF 5.2.0. Each run covers 768,000 ticks, 128 dawns, eight Exile years and 128 HF days. A new 2.3 party gets ten minutes per day. Keep that comparison separate.

The release inputs come from Games `119130c286f5b02068f9931279e7cf65cef7d04c`. We replaced only [the food observer](../../../scripts/exile-food-flow.mjs). Its parallel storm calculation had omitted the edition and evening stories. The [storm controls](../../../scripts/exile-food-flow.test.mjs) exercise the copy. The observer does not feed the game. All six histories came from the corrected observer. Each 16-day interval ends in a saved room. We checked all 48 snapshots and reopened the six final rooms in workerd.

From the repository root, [the driver](../exile-2.2/granary.mjs) selects the retained 2.3 rules with `--learning`. This is an offline comparison. It can take hours. Save the output directory. Compare the reports and daily trace digests with [the recorded pairs](granary.json) before reusing a result. Later code can give different results.

```sh
node lab/scripts/suite-lock.ts -- sh -eu <<'STUDY'
out=$(mktemp -d)
echo "$out"
driver=docs/research/exile-2.2/granary.mjs
for seed in 20261229 23047 81283
do
  node "$driver" --learning --run "$seed" "$out/$seed" > "$out/$seed.json"
  node "$driver" --learning --read "$seed" "$out/$seed" > "$out/$seed-read.json"
  cmp "$out/$seed.json" "$out/$seed-read.json"
done
STUDY
```
