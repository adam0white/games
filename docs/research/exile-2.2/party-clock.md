# One clock, three travellers

[Play Exile](https://pocketpicnic.party/exile/) · [Room measurements](README.md) · [Run the comparison](party-clock.mjs)

A friend can reach Lambing Hill before you and have time to trade. Your clock
keeps running. Their ride costs one crown and earns no Walking practice.

In a new party on **The road**, three travellers met at Greywood Camp at 09:30.
All three had already visited the hill. Each had 14 crowns. We compared the
figures sent to Skills at 10:30 after both arrivals.

| What each person did | Reached Lambing Hill | Crowns left | Walking before → after |
| --- | --- | ---: | ---: |
| Took the cart | 09:45 | 13 | 39 → 39 min |
| Followed the road with sprint held | 10:09 | 14 | 40 → 79 min |
| Stayed at Greywood | — | 14 | 41 → 41 min |

The party spent an hour in the valley. Each person’s own HF clock also advanced
one hour. The passenger got 24 more minutes at the hill. The runner kept a crown
and learned from the trip.

## What if we switch places?

We reopened the same save and rotated the three roles until each traveller had
tried all three. The arrival times and costs stayed the same. Every run on foot
earned 2,390,396 ms of Walking practice. Riding and waiting each earned zero.
The three travellers took slightly different paths to discover the hill from
their starting positions. The game rounds their cumulative minutes. Subtracting
two rounded totals gives either 39 or 40 minutes here.

Each player sees their own pack and practice. The host staggers the three
[practice updates](../../../experiments/exile/hf/travellers.js) across separate
ticks. The comparison includes pending time and checks each player’s view for
another person’s private fields.

## What do the extra minutes buy?

[Can we still reach Mara?](last-cart.md) follows two travellers who each
promised her barley. Arriving before dawn changed what Mara would pay on
the next order. The two set out with the same terms.

## Why might your screens differ?

The host accepts a booking when it receives your choice. A second player
may see the next minute sooner. With [two delayed screens](clock-delay.md)
the button said 09:09, and both travellers received the same arrival
time of 09:10. The ride itself still took 40 ticks.

## Leaving and coming back

If you go Away mid-ride, you keep the part of your journey still to come.
Your friends can carry on. When the last person leaves the valley pauses.
Leaving during a rest vote never sends the party to dawn. Everyone still
online must agree and be sheltered. If the last holdout left, someone still
there must confirm. [The room checks](../../../workers/exile/test/transit-durability.test.mjs)
cover a stored journey. [Rest rules](../../../experiments/exile/frontier/simulation.js)
determine who can vote.

## Reproduce

Run from the games repository with Node 26.12.

```sh
node docs/research/exile-2.2/party-clock.mjs
```

This is a local Exile 2.2 simulation on seed 31 with its bundled HF 5.1.3.
The script uses movement, paid tickets, a saved room and three player views.
It prints nine observations. It measures game time. Network latency and
rendering time fall outside this comparison.
