# Leaving Alder to itself

The revision 9 valley ran for 100 years without a player command. Its
workers earned, spent, changed jobs and went hungry. The traveller stayed
25 in the first generation. No input signed a household transfer.

Revision 10 gives every embodied human NPC a full HF run shared with a
small group. See [the actor host](hf/KERNEL.md) and [the Lambing Hill
test](hf/ENSEMBLE.md) for the current game. A full run can lose a resident
even when plenty of food remains elsewhere. The century result and timing
apply only to the earlier economic model.

## What the player can see in revision 10

Open **History** in the journal. At each dawn the [record](frontier/annals.js)
closes the previous day. It counts kitchens that could not serve breakfast,
wagons that turned back and days with a storm. A storm that lasts three days
counts as three storm days. Breakfast starts on day two. The summary names
the kitchen that missed the most breakfasts. It measures service at the stall.
A resident can still eat from a pack or go hungry after breakfast.

The record holds three years of totals. The permanent list keeps the dates
of inventions and building ranks, without naming a player. The council's
choice for the thirteen families stays visible after the vote. The
[history tests](../../scripts/exile-chronicle.test.mjs) feed 1,600 daily
observations through this record to check retention. The six-seat
[actor tests](../../scripts/exile-actors.test.mjs) exercise the first dawn
with the full simulation.

## What runs

At 20 Hz a day lasts five minutes in solo households and earlier parties.
New 2.3 parties run for ten minutes per day. Four days make a season, four seasons
a year. At either speed, an active traveller lives one HF day per valley day.
An eight-year study covers **128 days** of the person's life.

| Uninterrupted play | Solo or earlier party | New 2.3 party |
| --- | ---: | ---: |
| One hour | 12 days | 6 days |
| Three hours | 36 days | 18 days |
| Twelve hours | 144 days | 72 days |
| One valley year | 80 minutes | 160 minutes |

These are conversions at full speed. Rest can advance the clock faster.
The [calendar checks](../../scripts/exile-traveller-calendar.test.mjs)
compare the same half hour in both editions. The [household book](hf/KERNEL.md#traveller-practice)
can advance one family's story by 22 years without changing the shared day.

The revision 9 century test called the authoritative tick 9,600,000 times,
equivalent to 133 hours and 20 minutes at full speed. One traveller stayed
online in the open world with no commands or movement. The probe reloaded
all 1,600 dawn saves and checked their complete serialized contents.

[The client](frontier/main.js) pauses solo time in menus and hidden tabs.
Choosing to walk alongside a speaker runs solo time at half speed.
Party time runs through menus and conversations. The last paused or
disconnected seat stops the [room clock](../../workers/exile/src/index.mjs).
The Worker stores the world and expires an inactive room after roughly
30 real days. An empty world earns no offline years.

## Full actors on the ordinary clock

The [room study](hf/ENSEMBLE.md#continuing-a-synthetic-study) gives
six idle seats the Road difficulty. On its five-minute clock a year costs
96,000 ordinary ticks. The ten-minute party clock needs 192,000.
At each dawn the host reopens a private copy and compares the result with
the running valley. The seats receive only the public consequences.
Counts of health and hunger below come from synthetic actors.

### Two builders on the first morning · 2026-12-30

In [three pairs of occupied valleys](../../docs/research/exile-2.2/granary.md),
two travellers bought the same timber and stone. After eight years, all 27
residents were alive in each valley where they had finished a granary.
Where they cancelled, 18, 22 and 18 survived. In one valley the smith
made 11 fewer deliveries with a granary and ended up 88 crowns poorer.
These were timed 2.2 worlds on Road. The idle controls below use other
starting conditions.

[The same pairs on 2.3](../../docs/research/exile-2.3/granary.md) also
finished with more survivors when the travellers built the granary.
In two of the three pairs fewer workshop owners could stand. In one
valley the granary delayed the first death by 33 days. The final count
went from 21 to 25 alive and from 21 to 19 standing. We kept the
five-minute clock in both editions.

### Eight years on HF 5.1.3 · 2026-12-29

Three Road valleys ran for 128 days each with six connected seats and no
traveller commands. Each one reopened at all 128 dawns. These controls
used build `bad8c4a2d849` of the HF modules. The last count is at dawn
129. The first loss is the first dawn with someone missing, so the
loss could have occurred during the preceding day. We count deliveries
on days 1–128 and household breakfasts at dawns 2–129.

| Seed | First loss | Posts alive out of 8 | Workshop owners alive out of 6 | Other people alive out of 13 | Missed breakfasts out of 1,152 | Paid stops |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 89 | 6 | 1 | 13 | 318 | 285 |
| 461 | 94 | 5 | 4 | 13 | 324 | 346 |
| 20261229 | 105 | 4 | 1 | 13 | 322 | 329 |

All misses came from four kitchens. The mine missed 106, 94 and 88
breakfasts in seed order. The marsh missed 86, 83 and 89, the Keep
69, 84 and 78, and the fort 57, 63 and 67. These counts cannot tell us
why someone died. A kitchen may run dry while a worker eats from their
own supplies. At dawn 129 on the third seed, one post worker and one
workshop owner were alive but unable to stand.

**Would giving the kitchens more food help?** We reopened the same
seed 1 valley at dawn 65 for each test. The next 64 days include 576
breakfasts at dawns 66–129. We count the people still standing out of the
original 27.

| Change from dawn 65 | First loss | Alive at 129 | Standing | Missed | Missed at Keep | Paid stops |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Existing rules | 89 | 20 | 20 | 207 | 41 | 69 |
| Spare crews feed their kitchens | 96 | 22 | 22 | 61 | 46 | 86 |
| Post workers can eat on return | 109 | 24 | 23 | 194 | 46 | 118 |
| Count the value of scarce cargo | 91 | 21 | 21 | 192 | 34 | 68 |
| Feed the least healthy first | 93 | 18 | 18 | 200 | 42 | 79 |
| A nap at the stall for an injured owner | 90 | 20 | 17 | 205 | 41 | 69 |
| A paid meal at the stall during recovery | 89 | 20 | 20 | 206 | 41 | 69 |
| Spare crews, return meals and health priority | None | 27 | 23 | 67 | 50 | 131 |

We kept the existing rules. In the last row everyone survived, but
four of the six workshop owners were down at the end. The Keep missed
nine more breakfasts. On seed 1 the spare crew rule alone left only
one of six workshop owners alive.

**What if crews have to find the barley?** We went back to dawn 65 in
two valleys. If breakfast ran out and a crew lacked materials for its
usual job, the crew could harvest a nearby barley patch. The patch
then had to regrow. A second usable patch had to remain. The original
job stayed unfinished. This is a household decision at dawn. The test
does not simulate a new worker walking to the field.

| Seed | Field rule | First loss | Alive | Standing | Missed at Keep | Missed at mine | All misses | Paid stops |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | Off | 89 | 20 | 20 | 41 | 59 | 207 | 69 |
| 1 | On | 88 | 21 | 21 | 2 | 64 | 169 | 80 |
| 461 | Off | 94 | 22 | 22 | 59 | 57 | 218 | 117 |
| 461 | On | 118 | 24 | 21 | 0 | 60 | 135 | 142 |

Each site had 64 breakfasts, starting at dawn 66. The last counts of
people are at dawn 129. In the first valley someone died a day earlier.
The mine missed every breakfast. In the second valley two more people
survived, but one fewer could stand. We rejected this rule too. See
[the paired check](../../docs/research/exile-economy-2026-12-29/README.md#compare-two-valleys)
for the losses by place and year.

**Could the tailor afford breakfast?** Bran ended day 78 at Lambing Hill
with 227 crowns. The shelves held no food. He collapsed on day 83. A
workshop owner who could no longer stand could rest at a stall but
couldn't buy food there.

We tried two changes separately. With a paid meal available during
recovery, Bran spent five crowns on barley on day 84. His last balance
was 222 crowns. With a four-hour nap available instead, he kept 227.
He was dead by dawn 90 in the control, 93 with the meal and 94 with
the nap. Neither change saved him.

To check the dates, match the tailor’s last HF event and day in the
chronicle to the dawns when the workshop head count fell. Use the
day 128 checkpoint for each branch. The purse and purchase appear
under `market.trades.tailor` in the daily records. A day’s last
balance can survive its owner.

**What if crews help from day one?** These two trials ran for all 128
days. The last column counts the longest run of missed breakfasts at
the Keep during days 65–128.

| Seed | Spare crew | Missed out of 1,152 | Paid stops | Owners alive out of 6 | People standing at 129 | Consecutive misses at the Keep |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 461 | No | 324 | 346 | 4 | 22 | 22 |
| 461 | Yes | 132 | 422 | 6 | 27 | 40 |
| 20261229 | No | 322 | 329 | 1 | 16 | 40 |
| 20261229 | Yes | 112 | 333 | 0 | 18 | 13 |

On seed 461 the Keep went forty days without a kitchen breakfast even
though the valley missed 192 fewer meals. On seed 20261229 the first
loss came two days later, yet every workshop owner died. A settlement’s
breakfast count alone cannot tell us whether its visitors will survive.

[Reproduce the controls and branches](../../docs/research/exile-economy-2026-12-29/README.md)
from the historical source. These runs cover full HF residents before
traveller practice. Six connected seats kept time moving. A real party
pauses when the last player leaves.

### Where food gets stuck

The first 16 days of seed 1 on HF 5.1.2 closed with 124 units of barley,
flatbread, fish and meals at the nine valley stalls. Four stalls held none.
The mill held 55 of the 124 units. No workshop earned a fare on day 16.
Six workshops finished that day with 71 crowns between them. By the start
of day 31 all six traders, Varric and the two workers in the refuges had
died. Counting goods across the valley concealed who could reach them.

Two separate comparisons in this seed tested access. Both pairs used
HF 5.1.2, all 27 actors, all six seats and no player input. Each pair
covered the first year. Each changed one rule. Neither pair included the
later relief kitchens.

| First-year measure | Old weather | Three-day fronts | Straight approaches and clinic | Also one bend |
| --- | ---: | ---: | ---: | ---: |
| Missed breakfasts at the nine stalls | 19 | 14 | 16 | 14 |
| Units supplied by posts | 190 | 202 | 194 | 192 |
| Paid workshop arrivals | 41 | 39 | 39 | 39 |
| Workshop earnings less cost of cargo, crowns | 333 | 399 | 328 | 328 |
| Final workshop purses, crowns | 71 | 187 | 73 | 73 |
| Final valley stall food | 124 | 143 | 145 | 145 |
| Unexplained crowns | 0 | 0 | 0 | 0 |
| Wall seconds in ticks | 92.45 | 86.68 | 82.31 | 82.22 |
| Thread CPU seconds in ticks | 90.49 | 85.62 | 81.36 | 81.57 |

Each column covers 144 stall breakfasts at dawns 2 through 17. The
food and purse counts come from the last tick before dawn 17.
The [weather change](hf/ENSEMBLE.md#a-valley-through-the-seasons)
first affected day four here. It replaced eight consecutive storm days
with two. The second pair kept the new weather and also included the
new departure times, grazing and breakfast eligibility. Only the second
pair isolates the walking route. Compare columns within each pair.
Times include different observations between pairs and one run per arm.

In the second pair the Keep missed six breakfasts instead of eight.
Across all posts, 237 meals replaced 230. Samples with HF hunger at
least 0.95 fell from 132 to 86 out of 1,536 readings, twelve per post
per day. Varric supplied 20 units instead of 22. The six workshops
kept the same meals and balances. The longer walk bought time for a
hungry worker at the cost of some ordinary output.

The [walk test](../../scripts/exile-field-paths.test.mjs) empties the
Keep kitchen on Hearth in the same valley. Varric can reach stand 530
directly. Taking it would leave nobody else a straight approach. He
goes by the road at (86, −109) to stand 1346, eats one share and walks
two barley back. A player gathering there first can leave him empty-handed.
The route adds at most 12 metres, stays inside a 110 metre walking
budget and checks both legs and the spare patch. The second trip checks
the same public position and receipt after a reload at the bend.

### Crossing day 31

On 28 December, seed 1 with HF 5.1.2 stopped at tick 183,266 on
day 31. A civilian step exceeded the interpolation limit while
recording sleep debt. A single newly authored actor reproduced the
failure in a 57,600 ms HF step. This was a numerical failure. Solving
it let the game continue and exposed a separate survival problem.

We changed only the two generated HF bundles and restarted the same
valley from tick zero. The [paired check](hf/ENSEMBLE.md#checking-an-hf-update)
matched the old world digests, market observations, headcounts and
seat lengths on each of the first 30 days. Every group’s host records
and HF body matched byte for byte at dawns 17 and 31. The table follows
the replacement run through day 48. Closing balances are from the
last tick before the next dawn. Each year has 144 stall breakfasts.

| Year | Missed breakfasts | Post output | Paid deliveries | Workshop purses | Stall tills | Stall food | Tick wall / thread seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 19 | 190 | 41 | 71 | 3,937 | 124 | 103.58 / 100.95 |
| 2 | 60 | 68 | 1 | 35 | 5,090 | 137 | 90.27 / 89.17 |
| 3 | 63 | 32 | 0 | 35 | 5,500 | 135 | 54.11 / 53.57 |

At dawn 49 only three of eight posts, two of seven civilians and all
six guards were alive. All six workshops had lost their traders.
The year-three ledger still balanced. The lower runtime came with zero
journeys and far fewer active people. No player advanced a generation.

Node 26.12.0 on the same Mac recorded 169.13 and 185.08 wall seconds
for the first 30 days in ticks alone, respectively 165.57 and 181.42
thread seconds. One run per build cannot establish performance.
Builds were HF 5.1.2 `0cb632ae5432` and the first 5.1.3 candidate
`7f88c558cd9b`, before the initial body status fix. Fresh processes
resumed private copies after days 16, 30 and 32. All 48 dawns reopened
with identical serialized host and seat data. These were local host
checks. No network traffic or remote room storage was measured.

### Three years on the revised rules

In a fresh Road valley on seed 461, all 27 people survived 288,000
ordinary ticks with no player commands. None was down at dawn 49.
The valley still ran short of food. By the end of the third year the
mill held 30 of the remaining 50 portions and Long Quay held ten.
Cinder Mine missed 13 of 16 breakfasts, Reed Marsh 12, Stonemere Keep
eight and Toll Fort five. The four stalls all had at least 379 crowns
by dawn 49. A full till cannot bring supplies down the road.

| Year | Missed breakfasts | Post output | Paid deliveries | Workshop purses | Stall tills | Stall food | Tick wall / thread seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 10 | 178 | 66 | 202 | 3,837 | 140 | 96.20 / 93.43 |
| 2 | 31 | 76 | 60 | 152 | 4,898 | 89 | 121.52 / 117.86 |
| 3 | 38 | 74 | 53 | 193 | 5,335 | 50 | 123.24 / 119.65 |

The six traders earned 608, 593 and 490 crowns after paying for cargo
each year. Their own spending came to 730, 643 and 449. The smith
finished with 98 of the 193 crowns. All three years reconciled to the
last crown. Households buy actual breakfasts and local services. That
money enters from outside the stall and workshop accounts. The accounts
also pay local hands for supplies. The valley has no closed money supply.

The road kitchens drew 63 portions from the stalls, served 47 and kept
16. The last unmet request came on day 20. Among 1,296 readings at
48 dawns, one post worker reached the critical threshold once. HF
could be up to 1.92 simulated minutes ahead of a dawn. These readings
do not cover every moment of the day. The lowest civilian health was
0.593. The highest civilian sleep debt was 20.505 hours. No one rescued
Ferrin or Sedge. Both still depended on their eel lines.

The stalls started with 292 portions. At the next three **opening**
dawns, after restocking, they held 145, 91 and 53. The mill had eight
trout and six stews on each of those mornings. Its flatbread fell
from 48 to 44 to 17. The snapshots cannot show whether the same fish
sat there all year. No stack exceeded 48 at a daily close. Completed
shifts by Nell and Ivo added 50, 40 and 22 barley and trout over the
three years. The last year had three storm days, down from six. The
earliest trace lacks the later [food ledger](../../scripts/exile-food-flow.mjs),
so it cannot assign the entire decline to specific causes.

At Lambing Hill neither Dena nor Lev finished a batch during this study.
On dawn 49 the stall already held eight rope. It had no flatbread and
only three barley. Lev needs two for a batch and six to leave in stock.
Select **Barley** in the market’s **Compare** column at Lambing Hill to
see the gap. Selling five clears this constraint without booking a shift.
The [comparison test](../../scripts/exile-market-month.test.mjs) also
covers competing uses, a second missing material and an absent worker.

This study used the [synthetic census](hf/ENSEMBLE.md#continuing-a-synthetic-study)
and three sixteen-day batches with HF 5.1.3 candidate `bad8c4a2d849`
and source manifest `b4431ede0bc4`. The study digest begins
`2995a8b9e8910d4d`. Each dawn passed a complete reload and all six
seat comparisons. The largest compressed room measured 1,705,428 bytes.
Of 288,000 local ticks, 537 exceeded 50 ms. The longest took 310.5 ms.
Timings include other work on the Mac. The study predates the swept
path checks and temporary pauses for unavailable people. It used a new
seed, weather and route rules, emergency meals and sleep changes.
It cannot isolate the effect of any one of those changes or establish
that survival and trade will continue indefinitely.

### Two flatbreads for Cinder Mine

At 08:00 on day 49 it was raining. The mine had 606 crowns, a request
for food and empty shelves. The mill had 17 flatbreads. The mine
could pay 14 crowns for two of them plus six for delivery. The
cobbler at the mill had four crowns and an empty pack. Stonemere
Keep offered that fee as well. The cobbler could reach the Keep.
The route to Cinder Mine required swimming at King’s Ford. Restoring
the starting purse alone left the same four reachable towns.

We opened the same dawn twice and tested two different actions.

* A traveller with 15 crowns at the mill bought two flatbreads for
  14. The market listed a 244 metre route to the mine and warned the
  rider to dismount in deep water. The pack held both loaves after
  a reload. We placed the traveller at the buyer without advancing
  time. The first loaf sold for 13 and the second for 11. That left
  the traveller 25 crowns and the mine two loaves. A real crossing
  takes time. The mine can change its bid before the seller arrives.
* In the other copy we placed the traveller at Bell Ferry with eight
  wood and three stone. Building Bell Bridge spent both stacks. After
  reloading, the cobbler could reach the mine and consider the job
  for six crowns. The offer moved no bread. The worker still had
  four crowns and an empty pack. The trader could choose another job.

The [market board test](../../scripts/exile-market-month.test.mjs) uses
the observed flood, selected shelves and purses in a smaller opening
fixture. It checks the public route, trade receipts and the result
of building the bridge against a forecast with only the bridge changed.

### When a refill hides an unmet request

On Road seed 461 the kitchens held four portions at dawn 81. They had
already turned someone away on day 80. At release, News showed neither
the missed request nor the refill. Opening a stall revealed the four
portions. The same pattern occurred at dawn 97.

We replayed [the released valley](https://github.com/adam0white/games/pull/1270)
from dawn 81. Each of six travellers had three barley at Greywood Camp.
Each gave the same amount to the kitchens through ordinary stall actions.
We reopened both changed worlds and left all three running until dawn 97.
All six seats stayed present. The travellers took no further action.
We counted meals and work over year six. We counted people at dawn 97.

| Barley per traveller | Alive | Of those, down | Kitchen meals | Missed stall breakfasts | Paid deliveries | Post output |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 23 | 3 | 52 | 53 | 37 | 28 |
| 1 | 27 | 5 | 57 | 45 | 38 | 44 |
| 2 | 27 | 4 | 61 | 50 | 39 | 48 |

Toll Fort missed its last six breakfasts without a gift. With one
barley per traveller, the bowyer sold the fort 22 barley in 11 trips.
The stall served breakfast every morning. With two per traveller,
the bowyer sold eight barley and the tailor sold eight more. The fort
missed breakfast on dawns 89, 90, 91 and 95. The road kitchens served
more meals across the valley even as the fort went short.

At Bell Ferry, Ivo landed no trout in the first run, ten in the second
and eight in the third. The [receipts](../../scripts/exile-market-month.mjs)
show who sold what. The [food ledger](../../scripts/exile-food-flow.mjs)
tracks what each stall had left at dawn.

In the first world someone found the pot empty on all 16 days of
year six. At 12 of the next 16 dawns, a refill cleared the warning.
At dawns 93 through 96 the kitchens received nothing, even though
the nine stalls together still held 21 to 23 portions. Each stall
[keeps four of each food](frontier/road-kitchens.js) before it can share.
The first recorded loss came at dawn 94. The table covers one seed.
It cannot tell us which person a given measure of barley helped.

**News** now keeps a missed request through the following day. After
a refill, or when three urgent stories fill the top of the page, the
request shares a recent entry with the last meal, if any. The player
sees the current reserve and can open the kitchen at a stall.
These [checks](../../scripts/exile-kitchens.test.mjs) cover empty,
restocked and full reserves. On the original dawn 81 all six players
could follow the link. Reading the news left the host snapshot unchanged.

The untouched [ordinary-clock study](hf/ENSEMBLE.md#continuing-a-synthetic-study)
used HF 5.1.3 and six 16-day batches, 576,000 ticks in all. All 96
dawns reopened identically. The trace begins `e63f99df2eed8928`.

### Should stalls share their last four portions?

Keep four of each food at the stall. We tried lowering that floor to two
for a single dawn whenever the road kitchens had refused a meal the day
before, the pot was still empty after granary overflow, and no shelf held
more than four. The cap stayed at two donations per stall. The rule
could apply again the next morning.

We kept six travellers online without commands on Road. Each pair
started from the same dawn 81 save. Seed 1 was the holdout. We required
more people alive and upright at dawns 97 and 113, with no additional
deaths or increase in missed breakfasts at any stall over the 32 days.
Both pairs first differed at dawn 93. Weather matched within each pair.

| Seed | Reserve rule | Alive at dawn 113 | Of those, down | Meals served | Missed stall breakfasts | Paid deliveries | Post output |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 461 | Keep four | 22 | 0 | 93 | 107 | 59 | 48 |
| 461 | Emergency two | 24 | 5 | 129 | 106 | 59 | 42 |
| 1 | Keep four | 21 | 4 | 104 | 112 | 13 | 54 |
| 1 | Emergency two | 22 | 4 | 124 | 98 | 22 | 52 |

The trial served more meals in both valleys. On seed 461, 19 people
were upright at the end, down from 22. The keep and marsh each missed
two more breakfasts. On seed 1, the keep missed 8 instead of 22, while
Toll Fort missed 29 instead of 26. A valley total can hide a local shortage.

To repeat the comparison, use the [ordinary clock](hf/ENSEMBLE.md#continuing-a-synthetic-study)
at `60fbc3bf` with `EXILE_STUDY_LIVES=1` and `EXILE_STUDY_FOOD=1`.
Run seven 16-day batches per seed. Branch from batch five and change
only the four-unit comparison in [the donation loop](frontier/road-kitchens.js)
under the conditions above. The seven-year trace prefixes in table order
are `15bc4574ea01b6a4`, `5c4a1a2f458778d6`, `2fdd152724a16c55` and
`151da6ea985b8fee`. These runs measure the simulation. They do not
measure server capacity or how players would respond.

## Revision 9 rules and results on 28 December

The eight posts use HF 5.1 for experience, strain, an approach to work,
a response to each request and a reserved calendar. A resident can delay
a handover or take a three-hour shift later in the day. The shift checks
its time and supplies again. A neighbour learns when to return. The
reason for an appointment and the other seats’ conversations stay private.

The six workshops use HF to compare a walk to the fields with trade and
to accept or refuse delivery work. Their last three journeys inform the
next decision. Their goods, purse, meal and actual route still constrain
it. A missed breakfast can cut carrying capacity from three to two.
A slot at a stall represents one household demand cycle. There is no
individual customer census or general health simulation. The
[22-year household handover](frontier/story/README.md) requires a
signature and leaves the shared clock alone.

### Three interventions on the ordinary clock

- At Greywood Camp on day 23 of seed 11, Senna has no money after
  breakfast. She leaves at 70 seconds, picks yarrow at 84 and returns
  at 96. The traveller can get there in 6.2 seconds. Leave the flowers
  and Senna sells two for ten crowns. Tomorrow she buys breakfast and
  carries three barley to Reed Marsh for seven. She has 13 crowns.
  Pick them first and the player keeps both. Senna earns nothing today.
  Tomorrow she misses breakfast and carries two barley instead, for six.
- On 87201 day 22, Ren has no food, no delivery and no clinic. Ren
  leaves at 37.5 seconds and reaches the barley in time to gather at 74.
  The traveller can reach it from camp in 44.35. Leave it and Ren eats
  one, stores two at 108.5 and serves one next dawn. Take it first and
  all three go into the traveller’s bag. Ren comes back empty and the
  next breakfast is missed too. Both this and Senna’s test matched
  their paired rests after the player returned to shelter.
- On the same seed, day 6, Jori takes three yarrow from the marsh to
  the mill. The player gets to Reed Marsh in 21.9 seconds and reaches
  the mill at 56.75. Jori arrives at 158. Buying zero, one or two extra
  units costs zero, six or twelve crowns. Selling them pays zero, seven
  or fourteen. The traveller ends with 15, 16 or 17 crowns. Jori gets
  20, 19 or 18. The player can change the price that an NPC receives.

### A century without intervention

These checkpoints are single years on 87201. Sixteen days allow 128
post workdays, 144 stall breakfasts and 96 workshop breakfasts. Each
workshop has at most one outward trip a day. A missed stall breakfast
records the state at dawn even if someone finds grain later that day.

| Year | Paid workshops | Post workdays | Stall misses | Workshop misses | Ordinary units sold | Stall crowns | Workshop crowns |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 6 | 123 | 0 | 4 | 249 | 4,017 | 93 |
| 10 | 6 | 93 | 4 | 39 | 163 | 5,761 | 571 |
| 25 | 5 | 75 | 6 | 46 | 120 | 5,865 | 204 |
| 50 | 6 | 26 | 11 | 41 | 111 | 5,952 | 320 |
| 100 | 6 | 58 | 9 | 52 | 109 | 5,620 | 518 |

Of 1,047 barley picked on 349 emergency walks by residents, 349 were
eaten and 698 reached the stalls. All 601 delayed shifts finished on
this run. Workshops gathered 459 goods on 190 walks. They ate six
and sold 453 for 1,580 crowns. The player still held 15 crowns at the
end. Starting funds 2,549 plus 51,672 in household receipts less 48,068
in wages equal 6,153. Lodging transferred 3,146 internally, repairs
another 750. The cash check balanced at every dawn.

Markets, consumption, residents, workshops and regrowth matched the
corresponding 1,600 rest snapshots at every dawn. The digest was
`16f50be4e9d392ed7d77f480140ba5992a3cc8a42d3c965bf1a1451f0cb6c94e`.
The Hearth traveller’s hunger meter finished at zero on the ordinary
clock, 90 after rest. Both ended at 100 health. Rest does not reproduce
every player action, need, enemy or visual effect.

Across the three diagnosis seeds in year ten, stalls missed 18 of 432
breakfasts. On the regression seeds they missed 18 too. The two groups
had 271 and 252 productive post days, 407 and 395 ordinary units sold,
142 and 113 missed workshop meals, and zero idle workshops each. All
six worlds used the ordinary clock. A six-seat control on 87201 kept
the same sales count as one seat. Road and Long winter each produced
one fall in ten years. A separate rest control that set the bridge open
after the first loads cut recalls from 31 to zero. Over ten years the
mill made 332 blankets instead of 179. Ordinary workshop sales fell
from 1,543 to 1,298.

### Why the shop shelves changed

Three diagnosis seeds ran for 100 years under each rule. The first two
numeric columns predate the HF 5.1 workdays update. The last
column includes HF 5.1 and resident food trips. Entries average one
valley in years 96–100 except where the window is labelled. A steady
stock count can hide simultaneous buying and selling.

| Observation | Before changes | New routines | New routines with HF 5.1 |
| --- | ---: | ---: | ---: |
| Goods on stalls each dawn | 1,086.31 | 776.64 | 781.31 |
| Units above 24 per item per stall | 192.65 | 1.02 | 3.16 |
| Stacks of 24+ steady for 16 dawns | 5.58 | 0 | 0 |
| Empty shelves | 25.72 | 25.70 | 25.97 |
| Longest unchanged large stack over 100 years, days | 1,589 | 21 | 25 |
| Empty trips of 96 each year | 43.6 | 33.67 | 35.47 |
| Same destination as last choice from that origin, % | 41.94 | 45.14 | 46.25 |
| Specialty goods among own loads, % | 15.12 | 13.31 | 11.30 |
| Empty packs below four crowns each year | 3.13 | 7.73 | 5.53 |
| Richest workshop’s share in years 51–100, % | 41.53 | 34.19 | 34.75 |
| Stall and workshop cash change from years 46–50 | +173.28 | −8.93 | −102.73 |
| Unfilled local tasks each year | 82 | 37.6 | 38.4 |

Pausing a batch at 18 left a large stack unchanged for 1,479 days.
Allowing frequent substitutions still left one for 955 days. The chosen
rule lets a crew change one task at the start of a season or when
supplies run short. For example, an extra bundle of wool can line a
splint. After a paid third trip a prosperous craftsperson can buy one
repair material. They pay the current ask, leave twelve for other
buyers, retain 108 crowns and never buy back their own shipment.

A private seller discounts the expected return if a stall cannot cover
two twelve-crown portions per workshop as well as the expected sale. This
changes the plan, never the posted bid. Other sellers leaving the same
bay see the earlier arrivals. The rule with no allowance for till risk
left some stalls under 24 crowns. The final three-seed groups recorded
none in the closing window. Scarcity and uneven wealth remain.
In particular workshops can run short of cash more often than before.

Over the final five years the diagnosis and late holdout groups averaged
18 paid workshops each. Across three worlds per year they missed 31 and
26.4 stall breakfasts and sold 334.6 and 388.8 ordinary units. The
second group’s largest steady stack lasted 19 days. Both used rest.
Shop routines bound recurring demand. There is no fixed total money
supply and the measured changes are not a proof of long-run equilibrium.

### The Marsh Bell

Bellfounding follows Steelmaking. Build a clinic with Infirmary, then
fund one stage a day at Reed Marsh. Other seats can continue the work.
Skipping days costs nothing. The frame takes six timber and three stone,
the bell five iron and three charcoal, the signal three rope and two
wool. The clinic keeps a single shelf outside the stall. Ordinary food
gets used first. A high flag asks for food. A low flag marks the shelf
as stocked. The ledger records who brought it, the source, the price
and the fee. No inventory belongs to the player after delivery.

The `--journey` replay starts on Hearth 87201 with the ordinary pack.
It harvests 25 patches, makes eight items or batches, learns seven
inventions and trades 45 units. It sells goods for 135 crowns, buys
for 108 including 56 for river glass at the keep, and pays three to
travel back to camp. From 15 crowns it ends with 39. The frame goes up
263.8 seconds into day one, including the 13 seconds on the return cart.
Two rests and two workdays finish the bell on day three without combat.
This known route measures feasibility under the earlier economy.

In the original replay, before timed travel, the frame went up at
250.8 seconds. Tamsin took the first order on day 22.
The stall paid Greywood Camp nine crowns and Tamsin seven. She delivered
three barley at 112 seconds. Ren served the first on day 24.

The paired experiment instead supplies only the required materials at
the outset so the earlier purchases never change prices. It follows
both research branches, walks to the marsh, builds the clinic and funds
two workdays. On day three the branches differ only in whether the
traveller rigs the signal. The control retains the rope and wool.
On 87201, a call on day 20 goes unanswered. Day 21 Jori leaves Lambing
Hill at 76 seconds. The stall pays twelve crowns for three barley and
seven for delivery. At 168 seconds the barley reaches the clinic. Ren
uses it on days 22, 23 and 25. On day 24 there is fish stew at the stall.
In the control, the clinic blocks the old path. Ren walks around the
building, picks barley on day 22, eats one and returns with two.

A request needs an empty reserve, a served breakfast and at most one
remaining portion. The stall needs 37 crowns to ring. It must retain
at least 24 after the order.
A carrier may decline. An acceptable urgent job takes priority over an
advance order. Only a full three-portion basket warrants the trip for
the reserve. One missed breakfast still qualifies for smaller loads.

| Nine paired centuries of rest, 14,400 delivery days | Without signal | Partial loads allowed | Full loads only |
| --- | ---: | ---: | ---: |
| Reed Marsh breakfasts missed | 2,590 | 1,061 | 1,419 |
| Other breakfasts missed | 4,723 | 5,178 | 4,844 |
| Total missed | 7,313 | 6,239 | 6,263 |
| Advance deliveries | 0 | 1,715 | 1,022 |
| Ren’s emergency walks | 1,047 | 307 | 558 |
| Other emergency walks | 1,854 | 1,880 | 1,958 |
| Units sold by workshops | 121,871 | 116,611 | 118,943 |

The full-load rule retains almost all the valley-wide benefit and cuts
the extra misses outside Reed Marsh from 455 to 121. It uses 693 fewer
trips. Across 3,960 calls, the 1,022 accepted orders cost 16,194 crowns
for food and 7,154 for delivery. Of 3,066 portions, 3,060 were eaten
and six remained across all nine valleys. No order exceeded the shelf
or introduced a cash discrepancy. Each seed improved in total over a
century. One seed, `0xf854991c`, missed five more breakfasts in the
first ten years. The project can shift trade away from other kitchens.
These comparisons cannot attribute any particular later shortage to a
specific delivery.

Both branches on seed 87201 also ran on the 20 Hz clock. Their 1,600
daily fingerprints each matched their own rest run. Misses dropped
from 294 to 132 at the marsh, rose from 481 to 501 elsewhere. The
clinic spent 1,885 on food and 819 on fees, serving all 351 portions.
The last 80 dawns averaged 808 goods on the stalls without the signal
and 813 with it. A single bounded parcel and the last meal stay in the
save. The public ledger never carries a contributor’s identity.

### Local cost

On Node 26.12.0, six seats, seed 87201, four warmup days then 64 measured
days, two runs before and after the HF update gave these median ranges.
The ordinary one-second group of 20 ticks cost 0.099–0.100 ms before
and 0.099–0.101 ms after. The group crossing dawn cost 0.954–0.967 ms
then 1.222–1.236 ms. A unanimous rest cost 1.080–1.084 ms then
1.485–1.532 ms. Peak raw saves grew from 41,466 to 42,150 bytes.
The trial excludes sockets, rendering, storage and Worker CPU budgets.

After ten years, three diagnosis slots plus three backups occupied
61,255 compressed characters or 349,211 without compression. The
regression group used 62,428 or 363,160. Account encoding, decoding
and local import passed. This sample has no albums, active quests or
other account games. A 400,000-character cap leaves little room for
uncompressed extras. This is no guarantee for an advanced save.

## Historical experiments

The measurements below belong to earlier builds. Replays against the
current checkout use the cases above.

## When a workshop spends its last crown

The 28 December gathering run provides a baseline for the next question
about stockpiles. It includes the kitchen, capacity and household changes
below. It predates adjustments to the daily routines.

After breakfast a workshop with an empty frame and fewer than four
crowns cannot buy even two of the cheapest goods. Its owner uses HF
to compare a posted job, a private trade and a walk for barley or yarrow.
The job pays on loading. A sale takes time and the next bid can fall.
The walk needs a return path to the same stall. The owner checks for a
second reachable patch, leaves the guaranteed starter resources alone
and takes no crops, livestock or player possessions. A field is shared
until somebody works it.

Only the previous trip supplies practice evidence. The forecast uses
current conditions for the actual walk. There is no second copy of a
resident’s history. In a paired test the same owner, weather, public
offers and stock gave a choice between five guaranteed crowns and a
possible seven. After a successful harvest the owner chose yarrow.
After a lost harvest the same owner accepted the paid job.

### A race for yarrow

On seed 7, day 20, Dov the tailor spends his last crowns on fish stew.
He sets off at 48 seconds, reaches the white flowers at 54 seconds,
picks at 56 and returns at 62. The player starts at camp and reaches
the patch by ordinary movement at 32.85 seconds. Both branches return
the player to shelter. Only one uses Gather.

| Player action | Player’s yarrow gain | Stall gains | Dov earns | Dov’s next morning |
| --- | ---: | ---: | ---: | --- |
| Leave the flowers | 0 | 2 | 6 | Buys one yarrow for five to take to the mill |
| Pick the flowers | 2 | 0 | 0 | Tries another local walk |

Both runs match their own rest controls at dawn. Players keep priority
through an active harvest, including its final tick. Skill bonuses apply
only to the player. The seller gets no advance, cannot resell on the
return leg and keeps unsold goods if the stall runs out of money.

On 87201 at day 38, the mill started empty. Keir sold three barley there
at 85 seconds. The sow reached the field and took one at 153.3 seconds.
On day 44 Lute ate one himself and brought only two. The sow stayed
away. Rest originally looked for the sow’s food before any arrivals.
The test now follows her walk in the same order as active play.

In a full 100 years on 87201, 298 gathering trips yielded 684 goods.
Carriers ate nine barley and sold the other 675 units for 2,575 crowns.
At Lambing Hill on day 1,155, Tamsin and Edric headed to different
patches. Tamsin picked first and sold two yarrow for eight. Edric’s
target was now the last patch he could reach. He left it standing.
That was the only empty return.

On the same seed at day 109, Jori bought two yarrow at the marsh.
The player could carry 0, 1 or 2 more to the mill before her. The
player reached the mill at 76.2 seconds, Jori at 167. The player
finished with 15, 21 or 25 crowns. Jori received 24, 21 or 20.

### Checks before adapting the routines

| Year-ten observation | Diagnosis | Regression |
| --- | ---: | ---: |
| Missed stall breakfasts out of 432 | 49 | 35 |
| Idle workshops out of 18 | 0 | 0 |
| Missed workshop breakfasts out of 288 | 102 | 111 |
| Ordinary units sold | 359 | 413 |
| Gathered units sold | 5 | 8 |
| Productive resident days out of 384 | 242 | 248 |

Over years 96–100 the three diagnosis worlds averaged 18 paid workshops,
49.6 missed breakfasts and 288.8 ordinary sales per year. The other
three averaged 18, 39.8 and 318.8 respectively. The counts exclude
gathered stock from ordinary sales, even if it took another journey
to find a buyer.

Seed 87201 ended with 6,435 tracked crowns. Starting money 2,549 plus
51,260 in household payments less 47,374 in wages reconciled at every
dawn. Lodging moved 2,780 internally. Across 1,600 dawns the SHA-256
digest of markets, consumption, workshops, residents and regrowth
matched on the two clocks. The digest was
`52c7cb548c07686ddc967524ded1c6297d18ab02d64d440fabbd1f16cb5c7bec`.

Holding the bridge open after the first loads on 87201 removed 31
recalls over ten years. The mill used 379 wool for blankets instead of
236. Ordinary sales went from 1,613 to 1,422. The three diagnosis slots
and their three backups used 59,051 compressed characters or 353,745
without compression. The regression group used 59,183 or 362,493.
The account limit in this local round trip was 400,000.

## Earlier trade experiment before gathering

Seed 87201, Hearth. On the starting rules, Jori the sailmaker made her
last sale on day nine and walked for 151 more days with one crown.
In the revised run she carried barley to the keep on day 23. By day
28 she had spent her last crown. The marsh missed breakfast next morning.
Its stall paid camp eight for two barley and Jori six for the journey.
She arrived at tick 171020. The kitchen served barley at dawn.

On day 30 Jori bought one yarrow for five at the marsh. The mill offered
ten. A storm had flooded the south ford. In the intervention the player
walks and swims from camp to the marsh, arriving 34.9 seconds after dawn.
Fork the save here. Change only the quantity of yarrow bought at the
marsh and resold at the mill. In all three branches the player reaches
the mill at 81.3 seconds and Jori at 184 seconds.

| Units carried | Player pays | Mill pays player | Player’s final crowns | Mill pays Jori | Final mill stock |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0 | 0 | 15 | 10 | 4 |
| 1 | 5 | 10 | 20 | 9 | 5 |
| 2 | 10 | 19 | 24 | 8 | 6 |

The player keeps the original starter yarrow in every branch. No gifts,
position edits or clock skips enter the comparison. The first seller
changes the next bid.

## Ten years on six seeds before gathering

Freeze the starting rules at `f854991c3919a2cd92de678cb6e2d443cb2eb861`.
Use 87201, 7 and 13 for diagnosis. Set aside the first three groups of
eight hex digits of that revision to check the initial kitchen design.
Retain both groups as regressions for the century changes. Use identical
seeds and 960,000 ticks per world on each side.

Count settled journeys during the 16 complete days in each year. Read
consumption, resident output and new workshop meals the following dawn.
An idle workshop has no sale or paid delivery for the entire year even
if its owner walked every day. Count a workday only for positive output.

The criteria set after diagnosis and before changing the rules were to
halve missed stall breakfasts and idle workshops, retain at least three
quarters of ordinary sales and productive days in each group, and leave
no mill above 48 wool. All six worlds passed the stock and reload checks.
Both groups passed the activity checks on 28 December 2026.

| Year-ten observation | Diagnosis before | Diagnosis after | Regression before | Regression after |
| --- | ---: | ---: | ---: | ---: |
| Missed stall breakfasts out of 432 | 108 | 37 | 87 | 37 |
| Idle workshops out of 18 | 8 | 0 | 11 | 1 |
| Missed workshop meals out of 288 | 194 | 120 | 224 | 132 |
| Independently sold units | 219 | 365 | 196 | 316 |
| Prepaid trips | 0 | 10 | 0 | 11 |
| Portions carried on prepaid trips | 0 | 27 | 0 | 21 |
| Productive resident days out of 384 | 226 | 243 | 206 | 228 |
| Final mill wool in seed order | 242, 291, 272 | 12, 12, 12 | 171, 286, 158 | 12, 12, 12 |

The remaining idle joiner on seed 2464049036, Lisbet, last sold on
day 118. On day 163 she earned six carrying two flatbreads from the
mill to the keep. On day 165 she sold two wool at the hill for thirteen.

## Why the first fix failed over a century

An early patch let an empty kitchen hire a carrier. It passed both
ten-year groups. A separate 100-year rest run then found 15 of 18
workshops idle. Every one held charcoal. Jori alone failed to unload
1,297 times. The marsh and harbour held 48 each. The harbour still
quoted a high bid. Route planning ignored the unloading limit enforced
at arrival, so carriers kept choosing full yards. All 40 outstanding
kitchen requests in the final year on 87201 had a funded, reachable
supplier. The carriers could not take new work while holding old loads.

The planner now checks space before loading and rerouting. Arrival still
checks again because other sellers can get there first. Two focused tests
reproduced the old failure. A fresh carrier loaded two for one vacancy.
A carrier with old charcoal ignored camp’s two vacancies for the full
harbour. With the fix, the first loads one and the second sells both at
camp. Stock and crowns reconcile.

The follow-up compared these approaches on the same three diagnosis
seeds using the actual rest command. Results are annual averages over
years 96–100. Activity and meals cover all three worlds. Balances are
per world. Each row after the first checks unloading capacity.

| Trial | Paid workshops / 18 | Missed breakfasts | Ordinary units | Stall crowns | Workshop crowns |
| --- | ---: | ---: | ---: | ---: | ---: |
| Kitchen hiring alone | 3 | 135.4 | 94.6 | 12,466 | 16,504 |
| Capacity with old outside payments | 18 | 56.4 | 279.4 | 34,788 | 2,660 |
| Remove outside payments | 0 | 143.6 | 0 | 2,527 | 7 |
| Redistribute existing stall funds | 17.6 | 87.6 | 223.8 | 967 | 1,568 |
| Pay for actual local work and meals | 18 | 48.2 | 267.6 | 5,882 | 1,462 |
| Also use charcoal at the shipyard | 18 | 71.2 | 297.0 | 5,642 | 2,751 |
| Instead rent beds on prosperous stops | 17.8 | 52.2 | 283.8 | 5,943 | 435 |

The closed pool moved money above 220 to stalls below 220 against the
value of local use. The shipyard trial consumed surplus charcoal above
12, one daily and two in winter. Neither delivered enough breakfasts.
Renting beds moved the share held by the richest workshop in each
valley from 64% to 45% of the combined workshop balances. It cost four
more missed stall breakfasts a year across the three valleys. The final
rules keep that tradeoff. Workshops also missed 150.4 of their own 288
meals per year across these worlds. A paid workshop can still go hungry.

## What changes hands

- A stall that missed breakfast and still has no food may prepay one
  delivery at dawn. It pays each actual ask and a fee of four plus one
  per portion. Total cost cannot exceed twelve crowns per portion. Leave
  six at source. A hungry carrier can carry two, a fed carrier three.
  The kitchen owns the load even if the bid or the till changes.
- Mill fullers leave twelve wool for trade. They use up to three surplus
  bundles daily for road shelter blankets, four in winter. This consumes
  stock without creating a cash payment or an inventory of blankets.
- Below a 650-crown operating reserve, the stall retains up to six crowns
  for serving breakfast and six prorated to actual upkeep supplied.
  Above the reserve it pays local hands four per unit gathered, capped
  at twelve and at the surplus. The dawn row records this net amount in
  `local`. These customer and labour budgets sit outside the tracked
  purses. Currency supply can change.
- After a paid arrival a carrier holding more than 108 crowns pays the
  receiving stall two for a dry bed. The receipt records `lodging`
  separately from gross earnings. A return visit, reload or stale offer
  cannot charge another night.

## A century on both clocks before gathering

| Seed 87201, year | Paid workshops | Workdays | Missed breakfasts | Ordinary units | Kitchen trips | Stall crowns | Workshop crowns |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 6 | 124 | 0 | 224 | 0 | 3,985 | 56 |
| 10 | 6 | 82 | 9 | 102 | 6 | 5,666 | 219 |
| 25 | 6 | 73 | 12 | 80 | 8 | 5,882 | 181 |
| 50 | 6 | 75 | 17 | 97 | 5 | 5,886 | 230 |
| 100 | 6 | 78 | 16 | 106 | 4 | 6,038 | 688 |

The 1,600 real rest commands and the separate 9,600,000-tick run on
87201 produced identical digests over **every dawn** of markets,
consumption, residents and workshops. The traveller’s food meter ended
at 90 after resting and zero after staying awake. Rest skips movement.
The two clocks can differ in other situations.

Opening crowns 2,549 + household payments 50,763 − wages 46,571 =
6,741 closing crowns. Rent transferred 3,084 internally. The absolute
unexplained difference summed over 1,600 dawns was zero. Total tracked
money still grew by 610 from year 50 to year 100. Nothing here proves
an indefinitely stable currency supply.

Before comparing the century alternatives we required at least 15
active workshops, under 60 missed breakfasts and at least 164 ordinary
sales per year across three worlds over the final five years. A fresh
group used seeds `0xb6e2d443`, `0xcb2eb861` and `0x20261228`.
In these rest controls, the fresh group averaged 18 active workshops,
49.8 missed breakfasts and 286.6 ordinary sales. The longest unsold
load lasted two nights across both groups. Camp listed three affordable
routes for the starting purse at each sampled season opening in those
five years. A quote does not guarantee the margin on arrival.

## Other controls before gathering

- On 87201 over ten years, starting with a bridge after the initial
  loads eliminated 31 wagon recalls. Mill blanket use rose from 216 to
  362 wool. Ordinary sales fell from 1,484 to 1,272. The bridge also
  changes prices and upkeep.
- Six seated travellers reproduced the single-seat trade totals on
  87201. This exercises the local kernel. It measures neither network
  load nor a live room’s persistence. Under the frozen rules an idle
  player fell 159 times on The Road and 255 in Long winter.
- Three solo slots and their previous-day backups took 57,295 compressed
  account body characters on the diagnosis seeds and 57,516 on the
  regression seeds. Without compression they took 355,796 and 358,669,
  against a 400,000-character limit. The frozen diagnosis group used
  56,255 compressed. This local check covers group selection, encoding,
  decoding, checksums and import. It omits albums and advanced play.
  Original version 9 files from days 1, 2, 29 and 160 re-exported
  identically, advanced one full day and loaded again.
- Each workshop can remember one optional piece of advice per household.
  Six conversations lead to twelve endings on a later day. The walk
  and the advice can happen in either order. Completing both gives one
  practice credit for the named recipe. Keeping a doorpost on the cart
  or splitting it produced a grade 1 or 2 hewing axe on seed 7. Both
  choices gave grade 1 on 87201. A better grade is possible. A third
  seat saw neither private reply nor walking dialogue in the stream test.

## Reproduce from the games root

Each line takes the shared simulation lock once. The ten-year checks
compare with frozen counts. The century command runs both clocks. The
two late activity checks use rest only. A changed route, budget or story
can change these observations. Recheck the traces before reusing them.

```sh
node lab/scripts/suite-lock.ts -- node --test scripts/exile-forage.test.mjs scripts/exile-years.test.mjs scripts/exile-workshop-stories.test.mjs scripts/exile-workshops.test.mjs scripts/exile-contract.test.mjs scripts/exile-workdays.test.mjs scripts/exile-routines.test.mjs scripts/exile-marsh-bell.test.mjs
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --check
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --holdout --check
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --century --seed=87201
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --rest --years=100 --check
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --rest --years=100 --holdout --check
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --controls
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --trace=sailor --seed=87201 --from=4 --through=8
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --trace=joiner --seed=11 --from=21 --through=24
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --forage
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --intervene
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-years.mjs --clinic
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-workdays.mjs
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-bell.mjs --journey
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-bell.mjs --years=10
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-bell.mjs --years=100
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-bell.mjs --clock --seed=87201 --years=100
```

To regenerate the frozen groups, put the same instrument beside a
temporary copy of the original rules. No install or branch switch is needed.

```sh
(
  set -eu
  d=$(mktemp -d)
  trap 'rm -rf -- "$d"' EXIT
  git archive f854991c -- package.json experiments/exile/frontier experiments/exile/hf experiments/kit | tar -x -C "$d"
  mkdir "$d/scripts"
  cp scripts/bench-exile-years.mjs scripts/exile-circulation.mjs "$d/scripts/"
  node lab/scripts/suite-lock.ts -- node "$d/scripts/bench-exile-years.mjs"
  node lab/scripts/suite-lock.ts -- node "$d/scripts/bench-exile-years.mjs" --holdout
)
```
