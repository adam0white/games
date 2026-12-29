# Can we still reach Mara?

[One clock, three travellers](party-clock.md) · [Run this case](last-cart.mjs)

Mara promised each of us 10 crowns for 2 barley. We both signed. My friend
stayed at Greywood Camp. I went up to Lambing Hill. We had until dawn on Day 3.

The day changes at 08:00. At **07:38** near the end of Day 2, I could
still pay a crown for the cart and get back in time. Even with sprint held,
I couldn’t make the delivery on foot.

| Leave the hill | Reach Mara by cart | Reach Mara on foot |
| --- | --- | --- |
| 07:24 | 07:37 · paid | 07:58 · paid |
| 07:38 | 07:51 · paid | 08:12 · late |

I started with 15 crowns and 3 barley. If I arrived in time I gave Mara 2
barley and finished with 24 crowns by cart or 25 on foot. If I ran too late
or stayed on the hill, I kept all 3 barley and the 15 crowns. Mara lost trust
in me. My friend handed over a separate delivery at 07:59 and finished with
25 crowns every time.

## Could we get 13 on the next job?

At 08:15, Mara offered 10 crowns again. After I arrived late, she refused
when I asked for 13. My friend asked for the same 13 and Mara agreed.
The stall had the same barley and cash for both requests.

We tried it again with both of us at camp before dawn. Only one of us
handed over the barley. We switched who delivered, then who asked first.
Every time the stall started with 19 barley and 243 crowns. Every time
Mara agreed to pay 13 to the one who delivered and refused the other.
She set aside those crowns for the next delivery.

## Check the arrival before paying

The Map quotes when the cart will arrive if you leave now. **Day 3 · 08:00**
is too late. The [agreement](../../../experiments/exile/frontier/contracts.js)
ends at dawn, before that tick’s [cart arrival](../../../experiments/exile/frontier/simulation.js).
I still paid the fare and finished with 14 crowns and all 3 barley.

Two carts in separate runs left while the clock read 07:46. One reached
Mara at 07:59, one tick before dawn. The other left one tick later and
reached her at 08:00. My friend handed over the barley while I was still on
the road in both runs.

## Reproduce

Run from the games repository on Node 26.12.

```sh
node docs/research/exile-2.2/last-cart.mjs
```

The driver creates a two-player Hearth party on seed 87201. It signs both
jobs, rests by agreement and follows the road to the hill. Seven travel
choices and four bargaining comparisons start from the same save.
The Map button supplies the fare and duration. In the travel comparison
the driver hands over goods as soon as Mara is within reach if the
agreement is still open.

At 20 Hz, one tick gives you 50 ms. Leave time to speak to Mara.
The simulation excludes network delay, menu navigation and human reaction time.
