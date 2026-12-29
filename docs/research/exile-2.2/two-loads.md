# Two loads for Bell Ferry

[The clock in a party](party-clock.md) · [One traveller at the same stall](ferry.md) · [Replay both loads](two-loads.mjs)

You and a friend each have three logs to sell. Both of you saw **22 crowns**
on the board. Who should sell first?

You can each fill an order for two logs at 16 crowns. The stall also buys
timber at a price that falls as stock rises. Both kinds of trade put logs
on the same shelf and take money from the same till.

## If you both go on foot

On Hearth seed 43 the first buyer paid 12 crowns at Greywood. The second
paid 14. Both reached Bell Ferry at 09:04 and the first buyer traded first.
All three plans left the stall with nine logs.

| What both of you do | Stall pays, in sequence | Your profit | Friend’s profit | Together | XP each at Bell Ferry |
| --- | --- | ---: | ---: | ---: | ---: |
| Sell three each | 22 + 18 | 10 | 4 | 14 | 2 |
| Deliver two each, then sell one each | 16 + 16 + 6 + 6 | 10 | 8 | 18 | 13 |
| Sell one each, then deliver two each | 8 + 7 + 16 + 16 | 12 | 9 | 21 | 13 |

**Sell** placed the first two loose logs while the stall was short of wood.
**Deliver** still earned the agreed 16 for each order. That left 173 crowns
in the till. Selling both full loads left 180. Both orders stayed open
in the latter case.

## If you come back for another load

The plan that earned the least by 10:00 earned the most by 11:12.

| First trade | First trip | Second trip | Total profit | Your purse | Friend’s purse | Crowns left at Bell Ferry |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sell all three | 14 | +15 | **29** | 33 | 26 | 135 |
| Deliver two | 18 | +1 | 19 | 26 | 23 | 145 |
| Sell one | 21 | +1 | 22 | 28 | 24 | 142 |

Both of you started the morning with 15 crowns. After the first sale you
checked prices again. At Greywood, **Trade routes** suggested one log for
5 with an estimated bid of 6. It considers stall bids. You also know
whether you have an order left. This time each of you chose **Buy 1**
three times. You paid 15 apiece. At 10:37 you reached Bell Ferry.

Each of you sold one log first. The stall paid 6 and then 5. With orders
left, each of you delivered two logs for 17. Without orders, each sold
the last two logs for 10.

Where did the extra seven crowns come from? Compare the first and last rows.

- Four logs sold earlier brought in 25 instead of 20. The stall paid more
  while its stock was low.
- Each order paid one more crown on the second trip. By 10:37 the travellers
  with open orders had 26 and 23 minutes of Trade practice. Both saw a
  5% bonus before rounding.

Waiting delayed 11 XP apiece. By 11:12 both players had 23 XP and four
logs in their packs. Greywood had six logs, Bell Ferry had fifteen, and
both daily orders were filled. Reversing the seats preserved every price
and XP gain for the same buyer role.

These are three plans on one morning. More visitors, a shift ending or
another day’s orders could change the result.

## If only you pay for the cart

You bought first. At 09:00 you leave the edge of Greywood closest to Bell
Ferry. Your friend sprints. This time you both plan to sell all three.

| Your route | In trading range and free to act | Walking practice gained | Your profit | Friend’s profit |
| --- | ---: | ---: | ---: | ---: |
| Stay on the cart | 09:09 | 0 | 5 | 8 |
| Get off as soon as you can trade | 09:03 | 0 | 9 | 4 |
| Get off a step earlier, sprint the last step | 09:03 | 14,398 ms | 9 | 4 |
| Sprint the whole way, sell first | 09:04 | 259,198 ms | 10 | 4 |

Your friend can trade at 09:04 in all four runs. Every cart trip costs one
crown here. In the first run, asking your friend to wait until after your
sale switches the profits to 9 and 4. Even if they sold first, you could
still earn 9 by delivering two logs and selling one.

The early exit wins by only four ticks, **0.2 seconds at 20 Hz**. A player
reading the board or waiting for a reply could lose that lead. This is
a short trip. [Lambing Hill](party-clock.md) is a longer ride where
staying on the cart saves 24 game minutes.

## What the comparison holds fixed

Both travellers visited the ferry at 08:20 and copied its board. It had
three logs and 220 crowns. They turned around as soon as they were in
reach. The first buyer paid at 08:25, the second at 08:30. Both saw 12
before the first purchase. The second traveller had to read the new price
before paying. Each retained the ferry’s earlier bid of 22. Both had four
original logs before buying and four after selling.

The [driver](two-loads.mjs) used movement inputs and each seat’s own
actions from the projected market, price notes and travel screens. For
whole loads it allowed two seconds to read a quote. It gave the first buyer
one tick of priority on a tie. An outdated quote failed without taking
goods or crowns. The second seller refreshed and tried again one second
later. Split trades used a fixed schedule one second apart.

The comparison reverses purchase order and changes who takes the cart.
It restores each of the 20 outcomes at 10:00 and checks both players’
balances, XP, practice, load receipts and the shared market. This is a
local host run with synthetic players. It excludes network delay.

Run from the games root on Node 26.12.0.

```sh
node docs/research/exile-2.2/two-loads.mjs > two-loads.json
node docs/research/exile-2.2/two-loads.mjs --again > return-trip.json
```

The first command prints the 20 first trips. The second replays both buyer
orders on foot for each of the three plans, with one more load from 10:00
onward. Each player’s ledger uses the change in their own purse. Each
trade comes from their own page. The till and stock checks use the
reopened host.

| File | SHA-256 |
| --- | --- |
| `two-loads.json` | `3e26a0dc1e8c67cc525fb16109c297588a207d1e40f419cc84bfee995b2cb764` |
| `return-trip.json` | `83a1005b2493576b0377a6c7925c20531fd88d6e060e1ada1944da9a8eb81e06` |
