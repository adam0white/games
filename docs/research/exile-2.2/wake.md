# Returning to an eight-year valley

Use [wake.mjs](wake.mjs) after [granary.mjs](granary.mjs) has finished both rooms.
Run from the games root on Node 26.12. Substitute the original seed and output directory.

```sh
node --max-old-space-size=256 docs/research/exile-2.2/wake.mjs 20261229 /path/to/study
```

The reader checks the eight annual reports in each history and the matching dawn 129 save.
It writes fresh databases in a temporary directory. It leaves the studies untouched.
Each line of output describes one room.

1. All six travellers leave. The last departure commits the valley and the private HF records.
2. Advance the simulated wall clock by one day with the room empty. Close SQLite. Allow 28 more days to pass before reopening it. The party is still within its 30-day lifetime. Its game clock must still read 08:00 on day 129, tick 768,000.
3. Rejoin all six. Compare the complete saved state and each traveller’s view with a second copy that stayed in memory. Both copies process the same departures and returns. Each person keeps their own pack and skills.
4. Four travellers walk and two sprint. Each gets five pending Walking ticks. Compare the complete state with five ordinary ticks in the second copy. Close and reopen again to check that pending work survives.
5. Remove the first stored block of the sixth traveller’s HF run inside a local transaction. Loading must fail. Roll back and compare the whole valley again.

After all six leave for the first time, `jsonBytes` measures the UTF-8 snapshot
before compression. `bodyBytes` sums the compressed HF bodies. `valuesBytes` also counts
the header, the synthetic seat table, expiry, block counts and V8 serialization overhead.
`sqliteBytes` measures the database file including page allocation. A 524,288-byte
actor block can occupy a 524,295-byte value after V8 serialization.

This uses the [room handlers](../../../workers/exile/src/index.mjs), [production codec](../../../workers/exile/src/store.mjs)
and local SQLite. The Durable Object bindings, sockets, timers and elapsed wall time are simulated.
The byte counts describe these fixtures on this runtime. Cloudflare billing, browser save limits,
network latency and the cost of loading a live room require separate measurements.

## Why the fifth tick had a different digest

We also opened the [earlier eight-year saves](granary.md) in local workerd.
The worker ran the production codec over local SQLite. The harness drove
departures and five movement ticks directly. A fresh process reopened the
saved room for each stage. The simulated 29-day wait belongs to the Node
test above.

In all six histories the paused state matched between runtimes at tick 768,000.
Each runtime recovered its own state exactly after the walk and another restart.
**The cross-runtime snapshot comparison failed at tick 768,005.**
We compared every field. Only the fourth traveller’s heading differed.
The clocks, positions, private HF records and inventories matched.

Here is the smaller case. Start with the recorded heading, face north
and apply the [turn](../../../experiments/exile/frontier/mechanics.js)
five times using the same [angular difference](../../../experiments/exile/frontier/valley.js).

```js
let yaw = -0.76;
const target = Math.atan2(0, 1);
for (let i = 0; i < 5; i++) {
  const difference = target - yaw;
  const sin = Math.sin(difference), cos = Math.cos(difference);
  const angle = Math.atan2(sin, cos);
  yaw += angle * 0.48;
  console.log(i + 1, sin, cos, angle, yaw);
}
```

| Runtime | Turn 2 angle (rad) | Turn 4 angle (rad) | Final heading (rad) |
| --- | ---: | ---: | ---: |
| Node 26.12.0 | 0.39520000000000005 | 0.10686208 | −0.028895506432 |
| Local workerd | 0.3952 | 0.10686208000000001 | −0.028895506431999996 |

On turns 2 and 4, `atan2` received identical sine and cosine inputs in the
two runtimes. The angle differed by one representable value each time.
After turn 3, both headings were exactly −0.10686208 radians. The second
difference accounts for the final gap. The reduced case predicted
each runtime’s final heading exactly. Substituting just that number in a
diagnostic copy reproduced the other digest in all six histories. Changing
any of four control values still failed comparison. We kept the original
failures. No saved world was edited.
For a party, the room is authoritative. This test establishes no general
bound on how far two independent simulations could diverge.

## When it matters to a player

We found a separate case where a player can face the wrong way. From
camp, walk north for 55 ticks with the camera one millionth of a radian
east of north. Reverse for a tick. The westward component rounds to
negative zero. JSON turns that into positive zero. The two signs make
`atan2` choose opposite sides of a half-turn. At 48% per tick the headings
end up 172.8° apart. A shield can miss, and replay can reject a valid export.

From 2.3, the camera preview and newly recorded solo controls use the
same zero as the exported file. Earlier saves keep their turn calculation.
Fresh 5.2 households and rooms take the shortest signed difference
directly. Within 10⁻¹² radians of a half-turn they turn toward positive π.
The [transfer check](../../../scripts/exile-account.test.mjs) compares a
fresh export, its replay and the complete HF state for each edition.
The [shield check](../../../scripts/exile-guard.test.mjs) compares the host
with the same seat after JSON transport.

Three synthetic files written by 2.2 reproduced the failure. They came
from one household under the earlier rules, one under the 2.2 rules and
one with two reversals. The importer now tries one more replay if an
otherwise intact file fails after an ambiguous legacy reversal. It uses
negative zero on the last such row before the mismatch and recomputes
the whole journey. No field repairs are permitted on that pass. All
three recovered exports matched byte for byte. The check also rejected
an extra crown and left the previous slot intact.

An affected import may take twice as long. A different reversal, several
lost signs, or another discrepancy can still prevent recovery. The
importer never searches combinations.
