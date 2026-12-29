# A day with six travellers

[Play Exile](https://pocketpicnic.party/exile/) · [What each person knows](../../../experiments/exile/hf/KERNEL.md) · [One clock, three travellers](party-clock.md) · [Room and save formats](../../../workers/exile/README.md)

In a new Exile 2.2 party each traveller has a private Human Framework run.
An older party keeps its original player rules. On the same Mac the
six-seat host took **0.862 ms per tick** with personal practice and
**0.682 ms** with the earlier player rules. Preparing the larger checkpoint averaged
39.71–40.82 ms per save across the two runs, before any SQLite writes.

## One world per run

The [room benchmark](../../../workers/exile/bench-room.mjs) drove 1, 2 or 6
travellers on Road seed 87201. All kept steering and periodically sprinting.
Each run lasted 6,000 ticks, one in-game day or 5 minutes at 20 Hz.
Both rulesets use HF 5.1.3 for residents and the same 2.2 host. The switch `--classic`
selects the earlier player rules on this build.

| Traveller rules | Seats | Mean ms/tick | p95 ms by run | Ticks over 50 ms / 12,000 | Slowest ms | Mean ms/save by run |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Earlier | 1 | 0.673 | 4.37–4.666 | 9 | 70.0 | 24.4–25.05 |
| Earlier | 2 | 0.616 | 4.261–4.275 | 8 | 58.4 | 23.93–24.22 |
| Earlier | 6 | 0.682 | 4.311–4.534 | 8 | 68.6 | 23.98–24.11 |
| Personal practice | 1 | 0.674 | 4.415–4.901 | 10 | 68.6 | 26.67–26.97 |
| Personal practice | 2 | 0.671 | 4.232–4.358 | 8 | 56.4 | 29.36–29.87 |
| Personal practice | 6 | 0.862 | 4.535–4.546 | 14 | 63.5 | 39.71–40.82 |

[Measurements](room.ndjson) come from Node 26.12.0 on an Apple M4 on
December 29, 2026. The table uses the two incremental runs. The middle two
runs send plain packets. The clock covers simulation, packet encoding and a
checkpoint every 20 seconds. Checks, network and actual SQLite writes are
outside the measurement. The mean per tick pools both incremental runs.
The p95 and mean save columns give the range across those runs.
Production capacity and billing require measurements from the deployed host.

## What crossed the connection

| Traveller rules | Seats | First view B | Incremental B/s per seat | Plain B/s per seat | Saved by updates | Peak stored B |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Earlier | 1 | 20,631 | 2,315 | 14,353 | 83.9% | 862,448 |
| Earlier | 2 | 21,516 | 2,795 | 16,027 | 82.6% | 865,512 |
| Earlier | 6 | 25,050 | 4,541 | 22,679 | 80.0% | 877,108 |
| Personal practice | 1 | 20,729 | 2,316 | 16,788 | 86.2% | 988,151 |
| Personal practice | 2 | 21,614 | 2,843 | 21,893 | 87.0% | 1,119,373 |
| Personal practice | 6 | 25,147 | 5,611 | 45,217 | 87.6% | 1,648,342 |

The first view is the largest initial JSON packet. Rates exclude that packet.
Plain delivery still sends movement rows between full views. Incremental
delivery sends changes to the last view and movement rows. The host keeps
the private HF records. Only a traveller's own screen gets their practice.

Across the 24 runs the benchmark sent **219,420 packets**, reopened **360**
checkpoints and advanced **144,000 ticks**. Each incremental view matched
its reference. For each seat count and ruleset the four final snapshots
agreed, including the private runs. The peak byte count includes the
compressed runs and world in a memory store. SQLite overhead is extra.

## What happens overnight

A separate [actor test](../../../scripts/bench-exile-kernel.mjs) checked six
travellers at rest in Road seed 31. Resting from one dawn to the next took 3.46 s of
wall time on day one and 4.15 s on day two. The host simulated all 6,000 ticks
each time. The benchmark recorded each batch of 125 ticks separately. The longest batches took
240 and 324 ms respectively. Each dawn reopened with the same state
and six matching views. A party with no active seats waits for a return.

## What happens to an earlier choice?

An old save can replay a choice even if the dialogue sounds different.
The [comparison](choices.mjs) runs 21 test files from Exile 2.1. The old
engine keeps control of each scenario. At each call to the household,
treaty or inquest decision function, the checker gives a copy of the same
input to 2.2. It compares the resulting state and return values. It
ignores only the result’s display title and message. The copy receives
the two host facts the dialogue reads about people who died or left.

| Calls from 2.1 tests | Accepted | Refused | Changed |
| --- | ---: | ---: | ---: |
| Household | 9,618 | 387 | 0 |
| Treaty | 708 | 52 | 0 |
| Inquest | 580 | 30 | 0 |

These are calls from fictional scenarios. One decision can invoke another.
This checks the meaning of an older choice. It cannot tell us whether the
new wording is clear. In a temporary copy we changed a turn counter and
allowed a refused choice in files that reached those paths. All 192
original tests passed. The comparison rejected 28 changed calls.

From the 2.2 checkout on Node 26, pass the path to a clean games checkout
at commit `967bee3273882750cfe2971f8a9d8b70664182cd` with its dependencies installed.

```sh
node docs/research/exile-2.2/choices.mjs /path/to/games-2.1
```

In a new household, [Two buyers at Bell Ferry](ferry.md) follows three
opening routes to the same stall. [Two loads for Bell Ferry](two-loads.md)
compares two friends selling the same six logs. Their combined profit
ranged from 14 to 21 crowns on foot. A second trip reversed the result.
In [One axe, two roads](senna.md),
buying medicine ten minutes later changes where a joiner goes to teach.

At Lambing Hill, [Can we still reach Mara?](last-cart.md) compares a paid ride
with a sprint. The next morning, she agrees to a higher wage for just one
traveller. [Did you put the wool back?](wool.md) follows one debt through
three generations. Selling and returning wool can leave the stall with
identical stock and the family with different obligations.

[What a granary changed](granary.md) follows six travellers for eight
years in one earlier comparison. It separates the residents who survived
from those who could stand and counts deliveries in the final year.
[After a restart](wake.md) explains a one-ULP difference in one heading
between Node and local workerd. Each runtime restored its own save exactly.

To compare HF builds on the same valley, [replay a fixed day](../exile-hf-2026-12-29/README.md).
That experiment uses an earlier 2.2 test build. The room benchmark below
uses this release.

## Reproduce the room benchmark

Install the repository dependencies. From the games root run this batch.
The first two commands produce the six lines in `room.ndjson`.
Check the state digests and packet counts separately from machine timings.

```sh
node lab/scripts/suite-lock.ts -- sh -eu <<'SH'
node workers/exile/bench-room.mjs --classic
node workers/exile/bench-room.mjs
export EXILE_STUDY_LIVES=1 EXILE_STUDY_TRAVELLERS=1
node scripts/bench-exile-kernel.mjs 2 6 31 road tick prime
node scripts/bench-exile-kernel.mjs 2 6 31 road rest prime
SH
```
