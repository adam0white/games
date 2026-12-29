# Two buyers at Bell Ferry

[Play Exile](https://pocketpicnic.party/exile/) · [Market rules](../../../experiments/exile/TRADE.md) · [The simulation](ferry.mjs)

Rowan paid 8 crowns for two logs at Greywood Camp. The last time Rowan
looked, Bell Ferry offered 10. There are two ways to sell that load.
**Sell** takes the stall’s current bid. **Deliver** fills a customer’s
order. Both use the same two logs.

| When Rowan sells | Buyer | Paid to Rowan | Profit | XP earned | Today’s order |
| --- | --- | ---: | ---: | ---: | --- |
| 10:28 | Stall | 10 | 2 | 2 | Open |
| 11:45 | Stall | 11 | 3 | 2 | Open |
| Either time | Customer | 16 | 8 | 11 | Filled |

With a second player, [Two loads for Bell Ferry](two-loads.md) shows how
the order of your sales changes what you each earn.

## What changed at 11:45?

Ivo finished fishing. He used one log and brought in two trout. The ferry had
nine logs left. The [stall](../../../experiments/exile/frontier/economy.js)
now paid 6 for the first and 5 for the second. The customer still offered 16.
Rowan’s note still said 10.

In a separate copy we put back just that one log. The stall bid went back to
10. Waiting helped only with the stall. If Rowan has two more logs to
spare, the order stays open after a stall sale. On another trip a wagon
or another traveller might reach the stall first.

## Does Rowan reach level 2?

Discovery earns 8 XP per new place. Buying the logs earns 2 XP.
The order pays the same on all three routes. Level 2 takes 25 XP.

| First stop | XP on return to the ferry | XP after delivery | Crowns after delivery | Logs left |
| --- | ---: | ---: | ---: | ---: |
| Bell Ferry | 10 | 21 | 23 | 4 |
| Lambing Hill | 18 | 29 | 23 | 4 |
| Mara’s cart | 18 | 29 | 26 | 6 |

Mara gives Rowan 3 crowns and 2 logs for saving her cart. That choice earns
the same 8 XP as discovering Lambing Hill. The first two runs skip Mara
and start with 15 crowns. Only the third has the cart reward.

## Replay the three routes

From the games root on Node 26, use the following commands. The first
goes straight to the ferry. The second visits Lambing Hill. The third
saves Mara’s cart first.

```sh
node docs/research/exile-2.2/ferry.mjs --direct
node docs/research/exile-2.2/ferry.mjs
node docs/research/exile-2.2/ferry.mjs --cart
```

All three runs use the Exile 2.2 host, Hearth, seed 1347552443. Each follows
the road with movement inputs, reads the local board, buys the load and
replays an exported household. Every time shown above starts from the
unsold load. Each sale runs on a separate copy. The program checks both
purses, both timber counts, the order, XP, level and the restored receipt.
It also repeats the comparison at 12:49 after the stall’s purse changed.
The extra log appears only in the final price check.
