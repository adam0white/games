# The Alder Valley market

## A day of trade

Open **Trade** at a stall to copy its posted prices and stock. The map and price
list show live prices only where you stand. If you read a local quote there, you
copy that item alone. A **?** on the map means you have no price for the item.
Choosing a distant stall can show a dated note or a [dispatch](#a-bid-from-long-quay--2026-12-29).

Select an item’s name to compare it across stalls. **Larger lots** shows
the full cost or proceeds for two to six units, including the price change
after each unit. A solo purchase advances no game ticks. The
[phone check](../../workers/exile/check-repeat-order.mjs) buys three timber
for 13 crowns when the first timber costs four.
Opening **Road kitchens** directly from News leaves your price notes unchanged.

When your price notes show no affordable run in either direction, **Trade routes**
can show what the local stall would pay for one nearby harvest by hand.
The quote covers the whole harvest. It uses today's till and your field
practice. No one holds the price or reserves a patch. Other travellers
and workshops can get there first. **Find materials** adds a bearing and
a way back to the bid. Opening the bid never sells anything.

**Pack → Prices paid** shows the household’s average cash cost. The traveller
has a separate [estimate](frontier/appraisal.js). Give one barley away
and you can see the cost of replacing it. **Stall asks** is the cost of
buying. **Stall pays** is the income from selling. A gift transfers only
the barley. If Nell offers you food, **Review gift** shows what she can
spare. Compare the value of the whole gift with the local price.
**Take** puts it in your pack. You can also walk away.
[The phone test](../../workers/exile/check-actions.mjs) checks your bag
before and after each decision.

Open **How I judge prices** on a comparison to see the traveller’s evidence.
Recent purchases and time spent gathering matter for up to four weeks.
Each hour of field work starts at four crowns in the estimate. Skill
lowers the perceived cost. Fatigue raises it. A market estimate needs
enough recent observations. A single quote can still tell you what
the stall asks for the whole lot or for one item.

| Label | What it means |
| --- | --- |
| Bad | At least 10% worse than usual for this side and quantity |
| Good | At least 10% better than usual |
| Best | At least 25% better and strictly better than every other comparable quote |
| None | An ordinary price, weak evidence or a trade the traveller would pass up |

The [HF comparison](hf/KERNEL.md#price-memory) uses your own observations
at two or more other stalls in the past seven days. Notes are dated to dawn.
After 168 valley hours a note stops earning a grade. Recent observations
weigh more. A report can suggest a route. It cannot establish a grade.
Someone who gathered plenty for little effort can pass up a low ask.
Selling the last barley promised to a neighbour never earns an endorsement.
Read the wage or delivery fee separately from the value of the goods.

Open **Trade → Trade routes** at a stall. Up to three estimates use your purse,
the local asking prices and bids from your visits or a dispatch.
The walking and riding times cover the outward journey. Estimated profit
excludes cart fares. **Mark only** sets a bearing for free.
The route may include a ford. **Buy & mark** transfers goods to your pack, pays the source
stall and sets a bearing. At the destination, open Market to compare the paid cost and
the current bid. No sale happens until you accept. A route at a loss is possible.
The goods stay in your pack if you change course. A save keeps your open load, its original estimate,
partial sales and actual payments. Spending cargo on another action ends the comparison.

A load holds one to six units. The stall reprices each unit in order. Your notes
keep the total bid for each quantity the buyer could afford then, and
the total ask for each quantity that was available. Buying fails
if the local quote changes, the stall sells out, you lack crowns or the day changes.
The buyer can run out of money before you arrive. A sale
pays less than the lowest price for buying that unit back after the sale, including
a fully trained trader with three household trade benefits. A delivery premium applies
only to the portion of your pack above today's net purchases from that stall. A player
who already held enough can deliver and replenish. The restriction ends at dawn.

Households cook a meal when food is available, maintain fires or tools and consume
their local product. Winter, floods and construction change the amounts. Other hands
gather from local resources. Under 650 crowns the stall retains at most six crowns
for a served breakfast and six prorated to work completed. Above that reserve it
can pay workers up to twelve crowns for actual goods gathered. These household
and labour budgets sit outside the tracked purses. See the [revision 9 controls](ALMANAC.md)
for operating costs, actual kitchen deliveries and the Marsh Bell reserve. A trade transfers goods and money, with each unit appearing on the tally
before the next. Worker decisions precede meetings. Each workshop trades its own
stock and spends its own money. The first arrival gets the first bid, whether players
stay up or sleep.

In a new 2.4 valley, build a granary and watch Greywood after the wagon
delivers. The stall offers four crowns for two hours filling a wheel rut.
Mara gets first refusal until noon unless she has another commitment or
enough saved. A visiting trader can take the shift. The stall needs one
stone and must keep 24 crowns after paying. If either runs short before
the shift ends, the worker earns nothing. The stall report names the worker
it paid. Mara can spend her earnings on supper at the current price.
If she cannot afford supper when she chooses, she can take a communal
meal while the stall has food. A last-minute price increase can leave her
hungry with her pay still in hand.

### Island bids

In a new 2.3 valley a pier buys one loose import at a time, up to four in
stock. It must have enough crowns after reserving freight fees. It never
bids for its own produce. [Every dawn](frontier/coast.js) households take
one of each import they have. Local production continues through a storm.
A bid can reopen tomorrow.

An incoming crate and a spare item in your pack are separate sales.
The crate can close a bid. If the pier wants both, check the loose
item first. Your promised goods stay reserved. A sale debits the pier,
credits the traveller and puts one more item on the shelf. The
[price checks](../../scripts/exile-imports.test.mjs) include two
travellers competing for the last sale.

**Try the choice at Westlight.** In a Hearth test, seed 1, we started
at Long Quay with 15 crowns. On day two we bought rope for 8, sold it
at Westlight for 9 and handed over a separate crate for 6. We bought
three charcoal there for 18. The two return trips took different bids.

| Sale at South Roads | Sale at Long Quay | Purse at home |
| --- | --- | ---: |
| One charcoal for 7 | Two for 29 | 40 |
| None | Three for 42 | 46 |

The extra six crowns depended on a local bid surviving the voyage.
The notebook can tell you what you saw. It cannot reserve that price.

### When a trader changes course

A trader can spend fifteen minutes arranging a purchase. If the stall
changes its price in the meantime, the trader can try the new price or
choose different work. Check **Walk together** before committing to a
lesson. [Senna’s two mornings](../../docs/research/exile-2.2/senna.md)
show the same lesson ending in different towns.

### Buying on the road

From 2.2 onward a workshop quotes from the cost of the lot it
carries. It adds a quarter of the unit cost, rounded up to a whole
crown. Goods gathered in the field use the usual price as their cost.
A workshop standing at a stall can see the bid on that board. The
[road test](../../scripts/exile-road-voices.test.mjs) follows the joiner
and two travellers on Hearth seed 1.

| Action | No sale ahead of you | Another traveller sells four timber at Bell Ferry first |
| --- | ---: | ---: |
| Buy one timber from the joiner | 5 crowns | 5 crowns |
| Sell it at Bell Ferry | 6 crowns | 5 crowns |
| Profit | 1 crown | 0 crowns |

Your [materials bearing](../../scripts/exile-dispatch.test.mjs) can lead
you to a usual supplier with unknown stock. A companion buying the last
piece there cannot change your route until you get news of the sale.

### What a save keeps

Continue on the same device to keep the price notes for that household. A new
household, a backup restore or a file import starts with an empty notebook.
This browser keeps [separate notes](../../workers/exile/check-party-prices.mjs)
for your last six party seats. Return from the title, enter a code or open
an invitation to pick up that seat’s notes. When you open a seventh seat,
the browser drops the least recently opened notebook. Notes stay on this
device. If storage is blocked, they last until you close the game.

When your price notes show no affordable run in either direction, **Trade routes**
can show what the local stall would pay for one nearby harvest by hand.
The quote covers the whole harvest. It uses today's till and your field
practice. No one holds the price or reserves a patch. Other travellers
and workshops can get there first. **Find materials** adds a bearing and
a way back to the bid. Opening the bid never sells anything.

**Pack → Prices paid** uses crowns spent divided by units bought across
the household’s recorded purchases. Gathering, gifts and goods already held on upgrade have no
assumed price. An open load still carries its original estimate and date. The game checks the
dated bid against your note or the local dispatch before you buy. The simulation
checks your purchase and pays the actual bid when you sell. Older recordings still check
the destination bid at departure. See the [map and replay checks](../../scripts/exile-trade-map.test.mjs)
and the [browser checks](../../workers/exile/check-seen-prices.mjs).

### A bid from Long Quay · 2026-12-29

In a new household, learn **Counterweights** and build Greywood’s granary.
Bring three timber, two iron and one rope to Greywood to set up the
**Dispatch ledger**. A workshop carrying goods can bring a dated bid from
the stall it left. The next stall posts the report only after handover.
The report stays there. Your own note from the same day takes priority.

In the [Chromium check](../../workers/exile/check-dispatch.mjs) on **Hearth**,
[seed 1](../../workers/exile/dispatch-journey.mjs), Minta brought Long Quay’s
16-crown bid for one medicine to Reed Marsh. The rider paid 12 and saved on
the road. **Continue** kept the estimate. The rider had never visited Long
Quay and had no copy of its board. On arrival the stall paid 14, a profit of
two. Back at Reed Marsh after a second reload, the map and price list used
the 14-crown bid the rider saw. A dispatch lets you plan a first visit
without reserving a price.

## Two ways home

In [Hearth, seed 5](../../docs/research/exile-2.2/trout.mjs), we copied the board
at Greywood and rode to Bell Ferry. At 08:16 we bought one trout for five
crowns. Greywood had offered six. We saved there and tried both ways home.

| Outcome | Walk to the stall | Pay for a cart |
| --- | ---: | ---: |
| First sale | 08:24 | 08:26 |
| Cart fare | 0 | 1 |
| Sale price | 6 | 6 |
| Purse, starting from 15 | 16 | 15 |

The walker could sell at the edge of Greywood. The driver stopped farther
inside. A longer trip or a different bid could change the choice.

Route estimates compare goods alone. On a cart bound for the buyer, check
what you would earn at the recorded bid. Once you board, the driver holds
the fare. If you get off early, only the amount the driver keeps goes on
the receipt. Detours count while you track the load. Rescue fees stay separate.

Earlier versions kept no cart receipts. **Goods margin** gives the difference
between the sale and purchase price when those fares are unknown.

```sh
node docs/research/exile-2.2/trout.mjs
```

### A trade through a reload · 2026-12-28

This run predates personal price notes. To plan this load today, first copy
the board at Bell Ferry and return to Greywood Camp.

In a 320 × 568 Chromium guest session, The road seed `974701947` offered
three timber at Greywood Camp for 12 crowns. **Buy & mark** spent 12 of
15 crowns and increased the pack from four timber to seven. After 17 m,
**Menu → Save & quit**, reload and **Continue** kept the same load and the
remaining 26 m. **Open market** at Bell Ferry offered 18. Accepting left
21 crowns and four timber in the pack. The stall balance fell from 260 to
242. The receipt and the balance survived reopening. The nearby conversation
with Ivo offered work independent of this sale.

A second guest run followed the compass, continued on the map after the
automatic switch from 3D and earned the same six crowns. These runs used
the ordinary controls. A later arrival can get a different bid. For an
example of a delivery that depends on a bridge, see the [third winter](ALMANAC.md#three-years-on-the-revised-rules).

### One sack and the price of rope · 2026-12-28

On **Hearth**, seed `258`, open Map, choose Lambing Hill and use **Follow
road**. Sprint with Shift and W. Press R to face each new marker. The
[guest check](../../workers/exile/check-hill.mjs) reached the market before 09:00.
Sell the starting salve and buy five barley. After Oda takes breakfast,
**Journal → News** warns that one shift will have to stop. Keep the
barley or use **Local stall** to sell one back for two crowns.

| At 10:03 | Your crowns | Barley at stall | Flatbread at stall | Rope at stall | Cost of one rope |
| --- | ---: | ---: | ---: | ---: | ---: |
| Keep all five | 18 | 7 | 5 | 4 | 19 |
| Sell one back | 20 | 6 | 5 | 7 | 16 |

[Lev bakes first](hf/ENSEMBLE.md#why-taking-one-more-matters). With that
extra barley, Dena can use two and still leave six in reserve. Her three
coils of rope lower the price for the next buyer. Keeping the grain
leaves you one crown short. Selling the sack lets you buy a coil and
leave with four crowns.

## Sending one item with the wagon

Choose **Catch wagon** within 20 metres of an outbound wagon.
You run or ride to the driver. Steer to stop. You can also approach
by hand. While moving, the driver offers up to 20 seconds to decide.
A different price ends the offer. You can ask again.
Only **Send 1** hands over an item. The buyer sets aside the crowns
at that point. The first shipper can earn an extra crown if the
drover checked the lashings and the stall can afford it.

Check **Journal → News** or **Market → Why prices change**. The next
stop changes as the wagon travels. Anyone can bring a rope to King’s
Ford before 01:00 if high water strands the wagon. If it turns back,
your item returns to your pack when the wagon gets home. The buyer
keeps the money. The sender’s **News** shows the actual payment or the returned item
until the second dawn after arrival. The stall and other travellers see the route and
public cargo. The game keeps at most one personal wagon receipt per traveller.
The controls in `scripts/exile-prices.test.mjs` send wool in both conditions, restore
the household, check the pack and crowns, and inspect a second traveller’s updates.

## Helping with a shift

In revision 10, [Dena and Lev](hf/ENSEMBLE.md) can use the same barley.
Open **Trade → Market** at their stall. The line above the table names the
shortage and time. **Why prices change** shows what each shift needs,
the reserve and the last direct food withdrawal by the local worker today.
Watch **Journal → News** for what actually arrived.

If one sale would cover the shortage, the stall can offer the exact lot
at its current bid. It checks your pack, signed goods, other tracked loads,
the till, the remaining time and the price. Another traveller can fill the
gap first, even at the same price. The host rejects the stale shortcut and
leaves both purses alone. The ordinary trade table stays open. Selling
goods never guarantees who will use them.

Workers also fetch supplies in person. At the home stall, the local
report changes from a planned collection to the goods actually carried
back. It names the source once a delivery arrives. The stall's dawn
report includes money from the households or wages paid to local
hands. A travelling workshop can give a separate account of the sale,
lodging, repairs and supper at its last stop.

## Test registered December 27

Six travellers remain at Greywood Camp. Every player must agree to rest. Read all
eight residents each morning for 90 days, starting on day two. At each reading,
the first four travellers rotate asking Mara for supplies, offering a measure of
barley on odd mornings when they can spare one. Count actual transfers separately
from willingness to help. Reload the complete world after every morning. A forecast of
consent measures willingness to answer a hypothetical request. This test excludes visits.

The exploratory cases paired seeds 87201, 3 and 11 with Hearth, The road and Long
winter respectively. The holdout uses each of seeds 20261227, 20261228 and 20261229
with **every** one of those settings, repeating the same traveller order for each seed.
For every combination require 25–95% productive resident-days, at least one actual
pickup of a missing input, at least one paid travelling sale and identical saved
state on every reload. Count rest, unsuccessful searches, workload and grants even
where zero. These bounds reject complete stagnation and compulsory work. A scripted
party at camp cannot establish what a human will enjoy.

From the games checkout run

```sh
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-economy.mjs
```


### Intervention after the first measurement

The first nine 90-day trials passed the work and inventory criteria. Across 768
requests Mara gave no supplies. A separate seven-day test on seed 20261227 found a
different problem. After the first morning a traveller who gave her barley every
day still got no timber. The rule charged her for a new haul, even with a full yard.
A friend can now collect **one** spare unit locally. This requires prior help,
at least seven of the product and four of the input. Taking the last unit,
rest days, repeated pressure, a second favour and collecting on another
person's standing stay out of reach under this rule. The ordinary two-unit
offer still depends on her willingness to take on a full job.

We used those nine worlds to discover a problem. Their reruns are regression
cases. The following comparison uses three fresh seeds, 271828, 314159 and
161803. Make two copies per setting and seed with two travellers in camp.
In one copy give Mara one barley a day on days 1 and 2. Buy it from the stall
if needed. In the other, keep it. In both, ask once per day on days 3 to 10.
Do not repeat a refused request. Keep all stock, money, contact, weather,
production and lending feedback. Check each reload. Require at least one
additional transfer per difficulty in aggregate and at least one refusal
in the experiment. Report each pair even if the rule fails. A difference
includes the gift's effect on the stock at camp. It cannot isolate goodwill.

The local collection rule alone made 96 of 768 requests succeed on the original
nine 90-day cases. In the short comparisons giving barley led to 71 transfers
in 72 attempts against 7 in 72 when keeping it. This meant too few refusals.
Accepting supplies now records a meeting in which the traveller contributed
nothing new. Older aid still matters. Each household keeps at least three
units after a gift, four in winter. These are limits on gifts. A purchase
or ordinary consumption can take the stock below this level. On the same
short comparison there were 37 transfers against 7.

For a final separate check, derive the first six seeds from successive
eight-digit groups of the fixed HF build identifier
`e26d24ee387fd476a3ca9b9e7e5f9f2d28b37ecae930386860073ecaf54981db`.
Use the same ten days and both travellers in each of the three settings.
Require more accepted requests after help in every setting in aggregate,
plus refusals after help in each setting. Require the reserve after each
grant and identical reloaded state. A winter buyer must count the amount
spent on barley. This experiment does not require a shop to buy back timber.

## Results on the 27 December rule

All nine 90-day settings met the registered work, trade and reload bounds.
Each includes 720 resident-days. Across the nine settings, 3,822 were productive
(59.0%), 1,022 were rest and 1,636 were spent seeking supplies. Of those
searches 1,077 found stock and 559 did not. Every one of the 810 saved
mornings restored exactly. The caravan and the itinerant workshops keep
different accounts. The sales below sum the workshops only.

| Seed | Setting | Work | Rest | Found / sought | Paid sales | Help offered | Timber grants / asked |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 20261227 | Hearth | 425 | 144 | 94 / 151 | 626 | 6 | 2 / 84 |
| 20261227 | Road | 425 | 144 | 94 / 151 | 626 | 6 | 2 / 84 |
| 20261227 | Long winter | 418 | 123 | 107 / 179 | 590 | 2 | 0 / 88 |
| 20261228 | Hearth | 481 | 21 | 146 / 218 | 740 | 6 | 2 / 84 |
| 20261228 | Road | 481 | 21 | 146 / 218 | 740 | 6 | 2 / 84 |
| 20261228 | Long winter | 482 | 15 | 153 / 223 | 694 | 2 | 0 / 88 |
| 20261229 | Hearth | 354 | 194 | 115 / 172 | 373 | 6 | 2 / 84 |
| 20261229 | Road | 354 | 194 | 115 / 172 | 373 | 6 | 2 / 84 |
| 20261229 | Long winter | 402 | 166 | 107 / 152 | 531 | 2 | 0 / 88 |

In the long runs Mara handed over timber on 12 of 768 requests. None of
the 264 requests in Long winter succeeded. The party offered barley only
twice over 90 days in each of those worlds. Repeating requests with scarce
provisions is a poor strategy.

### The paired ten-day test

Each cell counts successful timber transfers out of eight attempts for
a traveller who kept the barley, then for one who gave it on days 1 and 2.
The first three seeds informed tuning. The bottom six were withheld.

| Seed | Hearth | Road | Long winter |
| --- | ---: | ---: | ---: |
| 271828 | 0 → 3 | 0 → 3 | 1 → 5 |
| 314159 | 1 → 4 | 1 → 4 | 1 → 5 |
| 161803 | 1 → 4 | 1 → 4 | 1 → 5 |
| 3798803694 | 0 → 3 | 0 → 3 | 1 → 5 |
| 947901558 | 0 → 4 | 0 → 4 | 0 → 2 |
| 2747964318 | 0 → 3 | 0 → 3 | 0 → 1 |
| 2120195885 | 0 → 1 | 0 → 1 | 0 → 1 |
| 682852042 | 0 → 2 | 0 → 2 | 0 → 3 |
| 3912251496 | 0 → 1 | 0 → 1 | 0 → 1 |

Across the six fresh seeds, helping raised transfers from 0 to 14 of 48 in
Hearth, 0 to 14 of 48 on the Road and 1 to 13 of 48 in Long winter. Mara
still refused 34, 34 and 35 requests from helpers respectively. Both
directions of the paired comparison recovered every checkpoint. Every
grant debited the stall by the actual number of logs and left the stated
reserve. Each winter helper spent four crowns to replace barley. No one
missed Mara at the yard. Hearth and Road produced the same counts for
these stationary parties. Count those as two configurations of the same
test. They supply no independent replication.

The controlled result and the long runs answer different questions.
A traveller who plans for two days of help can earn access to supplies.
A party that stays at camp without buying replacement barley seldom does.
The conditions do not justify treating generosity as a reliable wage.
