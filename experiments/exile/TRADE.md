# The Alder Valley market

## A day of trade

Open **Market → Price book** at a stall. Up to three suggestions use the current stock,
purse and skill bonuses. The route may include a ford. Buying the load transfers goods to your pack, pays the source
stall and sets a bearing. At the destination, open Market to compare the paid cost and
the current bid. No sale happens until you accept. A route at a loss is possible.
The goods stay in your pack if you change course. Directions and the last price comparison
belong to the current visit. A save retains your actual goods, money and daily purchases.

A load holds one to six units. The stall reprices each unit in order. The entire purchase
fails if a price changes, an item sells out, the till empties or the day changes. A sale
pays less than the lowest price for buying that unit back after the sale, including
a fully trained trader with three household trade benefits. A delivery premium applies
only to the portion of your pack above today's net purchases from that stall. A player
who already held enough can deliver and replenish. The restriction ends at dawn.

Households cook a meal when food is available, maintain fires or tools and consume
their local product. Winter, floods and construction change the amounts. Other hands
gather from local resources. The quay contributes up to twelve crowns per stall at
dawn until its till reaches 650. These are explicit inputs and outputs to an open
economy. A trade transfers goods and money, with each unit appearing on the tally
before the next. Worker decisions precede meetings. Each workshop trades its own
stock and spends its own money. The first arrival gets the first bid, whether players
stay up or sleep.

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

## Results on the final rule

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
