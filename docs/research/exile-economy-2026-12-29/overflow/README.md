# Should Greywood sell the granary overflow?

**Keep the existing rule.** Both comparisons failed the local food limit.
With six travellers, Camp filled one extra barley order. Across nine stalls,
missed breakfasts rose from 98 to 127. Stonemere Keep accounted for 16
of the 29 additional misses.

## What changed

The synthetic household built a rank 3 granary and earned Ropewalk, Rigging,
Counterweights and the Dispatch ledger. Each dawn brings six barley. Existing
road kitchens have first claim on anything above the 16-unit reserve.
The [trial](surplus.patch) put up to two remaining units on Greywood Camp’s
shelf, stopping at eight. This happened **after** local breakfast and
**before** the caravan loaded. Workshops still chose their own routes.

| Over 64 dawns | One, control | One, trial | Six, control | Six, trial |
| --- | ---: | ---: | ---: | ---: |
| Barley to road kitchens | 118 | 133 | 39 | 44 |
| Barley to Camp | 0 | 64 | 0 | 6 |
| Camp orders filled | 3 | 7 | 3 | 4 |
| Barley delivered on those orders | 6 | 15 | 6 | 7 |
| Completed trips | 266 | 266 | 271 | 254 |
| Stops with deliveries | 200 | 199 | 213 | 191 |
| Net workshop earnings | 1877 | 1858 | 2098 | 1562 |
| Low satiety | 474 | 465 | 447 | 454 |
| Urgent need | 3 | 2 | 3 | 2 |
| Workshop low satiety | 136 | 141 | 131 | 130 |
| Workshop urgent need | 1 | 1 | 1 | 1 |
| Missed breakfasts | 101 | 120 | 98 | 127 |

Orders require a receipt for hired barley from Camp. Trips include empty
arrivals. Net earnings count crowns before personal expenses. Low satiety
(below 0.1) and urgent need (HF relief level 2) count resident observations
at dawn. The six workshop owners are a subset of the 21 residents. All
residents and travellers stood at every sampled dawn. The resident clocks
could lead the dawn by up to 0.96 game minutes. The records omit illness.

## Where the shortages fell

One miss records an unfilled local breakfast at a stall. People can
still eat elsewhere. Cells show **misses / longest consecutive run**.
The other five stalls recorded zero in all four arms.

| Stall | One, control | One, trial | Six, control | Six, trial |
| --- | ---: | ---: | ---: | ---: |
| Cinder Mine | 45 / 14 | 43 / 15 | 40 / 13 | 42 / 9 |
| Toll Fort | 21 / 7 | 27 / 7 | 20 / 7 | 23 / 7 |
| Keep | 18 / 5 | 30 / 8 | 14 / 5 | 30 / 12 |
| Reed Marsh | 17 / 3 | 20 / 4 | 24 / 7 | 32 / 16 |

Before testing we allowed one additional miss per stall per 16-dawn
window. The Keep first exceeded it on dawns 20–35 in both comparisons
(7 to 13). Both trials exceeded the limit six times across stalls and windows.

Camp’s quote to the first traveller also changed. Each cell counts dawns.
Price comparisons require stock in both arms. A lower ask helps buyers.
A lower bid hurts sellers. Travellers made no purchases during follow-up.

| Seats | Newly stocked | Newly empty | Lower ask | Higher ask | Lower bid | Higher bid |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 10 | 0 | 31 | 0 | 28 | 0 |
| 6 | 2 | 0 | 2 | 2 | 17 | 1 |

## Follow one change through the six-seat pair

- **Dawn 20.** Camp had four barley in control and seven in trial. A kitchen
  order must leave six at source. In trial the bowyer carried one to Cinder
  Mine that day. The Mine had breakfast at dawn 21. In control it missed.
- **Days 24–29.** In control the smith delivered two food units daily to
  the Keep. In trial no workshop delivered food there over those six days.
  The Keep missed zero versus seven breakfasts on dawns 25–31. The smith’s
  net earnings over the study fell from 338 to 159 crowns.
- **Dawns 52–67.** Workshops delivered eight food units to Reed Marsh in
  control and zero in trial over the preceding days. Misses rose from nine
  to sixteen. The trial streak was still running at the end.

A new order can occupy a workshop’s daily trip and change its next starting
stall. That could redistribute later work. Receipts establish the route
changes. They cannot isolate why the smith stopped supplying the Keep or
attribute the later Marsh shortage to the bowyer’s first order.

## Check the evidence

Run `node check.mjs` in this directory. It checks the [daily aggregates](dawns.csv),
recalculates both tables of outcomes and the quote comparisons, checks the
sequence above and prints every failed limit. A row pairs the preceding
day’s trades with the indicated dawn’s misses, census, deposits and quotes.
`trial=0` is control. `stock`, `buy` and `bid` refer to Camp barley. Zero
prices denote absent stock. `surplus` precedes the shelf transfer.

The 29 December 2026 test used Node 26.12.0, Hearth, seed 1 and world
revision 10. The same 37 accepted actions reached day 3,
tick 12,226. From there each arm ran 383,774 ordinary ticks through dawn 67.
Windows end on dawns 19, 35, 51 and 67. The first day was already 226 ticks
old. In the one-seat pair nobody claimed barley. With five additional idle
travellers the original traveller claimed five after each dawn, 320 in all.
Reserves ended at 16 and 11 respectively in both rules. Weather matched.
Within each pair the snapshots matched until the first shelf transfer at
dawn 18. The recorder reopened each dawn and checked every traveller view.
Granary flows, Camp transfers and daily crown balances reconciled.

[Source hashes](sources.sha256) identify the 124 game and measurement
modules imported by this test build. The patch shows the trial rule with
the recording calls and arm switch omitted. `node check.mjs DIRECTORY`
also verifies the original synthetic file digests and [rebuilds the
aggregates](derive.mjs) if those files are available locally. The public
check reproduces the analysis from aggregates only.
This test covers one opening. Seat count and withdrawals varied together.
It gives no estimate for other seeds, ineligible households or later builds.
