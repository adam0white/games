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

In both histories the paused state matched between runtimes at tick 768,000.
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
  yaw += Math.atan2(Math.sin(difference), Math.cos(difference)) * 0.48;
}
```

| Runtime | Second angular difference (rad) | Final heading (rad) |
| --- | ---: | ---: |
| Node 26.12.0 | 0.39520000000000005 | −0.028895506432 |
| Local workerd | 0.3952 | −0.028895506431999996 |

On the second turn, `atan2` received identical sine and cosine inputs. Its
outputs differed by one representable value. The reduced case predicted
each runtime’s final heading exactly. Substituting just that number in a
diagnostic copy reproduced the other digest in both histories. We kept
the original failure and made no change to the game or either save.
For a party, the room is authoritative. This test establishes no general
bound on how far two independent simulations could diverge.
