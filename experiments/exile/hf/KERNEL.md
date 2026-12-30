# The actor host in Alder Valley

The solo Worker and the room authority use [host.js](host.js). A new world
opens at 08:00 on day one. Online seats share the same simulated people.
Adding a player does not duplicate a resident or a purse.

| Group | People | What carries over |
| --- | ---: | --- |
| [Posts and travelling workshops](kernel.js) | 8 + 6 | One HF run, personal time, current work, stock observations, journeys and receipts |
| [Quays and guests](ensemble.js) | 7 | One HF run, current tasks, meal and recovery decisions |
| [Road watch](ensemble-watch.js) | 6 where present | A separate run for the local opponents |
| [Current raid](ensemble-watch.js) | Varies | A separate run for the active wave |
| [Travellers](travellers.js) from 2.2 onward | 1–6 | One private HF run per seat, including unpaid time, practice and recovery |

Each group uses the full HF engine at ordinary resolution. The groups can
see the effects of one another's work through Exile. They have no automatic
access to one another's memories or private plans. Offstage relatives
and animals have no independent HF run. The player chooses their own actions.
Exile still supplies dialogue, missions, family history, routes, combat and
prices. An offer lists only opportunities the host has authored.

## Price memory

Exile 2.3 uses the read-only `appraiseExchange` projection from
`@adam0white/human-framework/experience` 5.3.0 in the browser. The [builder](build-residents.mjs)
bundles it separately. Run `node experiments/exile/hf/build-residents.mjs --published --check`
from the games root to check that file and all three simulation editions.
Changing this impression cannot change a host’s engine identity, sell
an item or enter a command into a replay.

The [notebook](../frontier/notebook.js) stores a dated board per good and
place. [Field notes](../frontier/field-notes.js) keep at most 12 recent
acquisitions per good for this traveller. Purchases come from increases
in settled units and crowns. Harvest time comes from completed work in
the traveller’s own event stream. Another player’s pick, a rejected offer
and a gift returning from escrow do not count as purchases. An inherited
household average alone cannot supply a personal receipt.

Both histories stay on this device. The [tests](../../../scripts/exile-appraisal.test.mjs)
check how a changed stall, a cancelled purchase, an unfinished harvest,
a promised load and a new generation affect the same person’s estimate.
For the player’s side see [A day of trade](../TRADE.md#a-day-of-trade).

## A lesson at Cinder Mine

The [host](host.js) starts new 2.4 valleys on HF 5.3.1. A 2.3 valley
keeps HF 5.2.0. A missing engine field identifies HF 5.1.3. A 2.2
traveller already has a private clock. Continuing that journey keeps its
original rules. [New Game+](../../../scripts/exile-hf-editions.test.mjs)
replays the original before creating the next household.

Learn the Charcoal kiln and Bloomery. Take two timber, three iron and
one charcoal to the mine. While Tam is smelting, **Pack → Craft** can
offer **Make & equip with Tam** beside the ordinary sledgehammer.
The [smith](forge.js) weighs the request, including strain, time left on
the shift and previous pressure from this traveller. The traveller needs
room to improve. Only one traveller can learn at a time. When the bench
is free another can ask, even on the same shift. Each traveller can earn
the lesson once.

The traveller pays for the hammer up front. The host checks the same
teacher and shift throughout the 36 ticks. If either leaves early, the
traveller keeps the hammer. Remaining ticks can earn ordinary practice
when the traveller is active. Only finishing together can earn guided
practice. It improves Craft for later gear. It cannot change the hammer
already in your hand.
The [paired runs](../../../scripts/exile-forge.test.mjs) include a restart
mid-lesson, an interrupted lesson and different outcomes on later gear.

## Traveller practice

A new household or room has `world.lived === 1`. Each [new adult](traveller-cast.js)
starts with competence 0.18 and no time credited. Only movement and accepted
work can earn practice. Exile asks HF to settle the time using ordinary
[offers and receipts](traveller-clock.js). HF can decline. The finished
job still stands. Exile supplies water and breaks. Rations come from the
game’s Food reserve. Hearth keeps the player fed.

| Work | What the traveller can improve |
| --- | --- |
| Walk or ride | Separate speeds on foot and in the saddle |
| Gather, fish or farm | Time to harvest on land |
| Craft or mend | Quality of gear |
| Fit a part | Construction time |
| Trade | Return from a stall order, within the original maximum |
| Feed a horse, give food or tend wounds | Health restored |
| Steer or row a moving coastal ship | Stamina spent rowing |
| Guard in a fight, or practise a river crossing in peaceful play | Stamina to block, or wetness gained in rain |

In [Rowan’s first morning](../README.md#what-changes-with-practice),
38 minutes on foot increased walking speed by 2%. Another 36 minutes in
the saddle increased riding speed by 3%. The two records give Rowan 74 of the
90 in-game minutes for Horse whisperer.

The [work budget](travellers.js) is half a game hour. On a five-minute day
it lasts 125 ticks. The six initial windows end after 125, 114, 103, 92,
81 and 70 active ticks. New 2.3 parties double these tick counts.
The windows spread the work again after a shared night. A timed
job can close the preceding window early. The host credits it only when
the goods arrive or the part fits. An instant action such as a purchase
can use only later ticks. Up to one hour of instant work per discipline
can wait for those ticks. Extra work still produces goods. A minute can
serve one discipline. Selling six items together requests the same time
as six separate sales. Overnight rest discards pending practice. The
rest preview warns the traveller before they agree.

A [cart, ferry or tow](../../../scripts/exile-transit.test.mjs) takes
ordinary time on the same clock as the settlement. Food, warmth and HF
still advance. A passenger spends no queued practice, even on the tick
of arrival. Friends keep walking, working or sailing. In a shared boat a
tow takes one traveller back and leaves the others in control. A rest
request waits for every online traveller to agree.

[Five batches of flatbread](../../../workers/exile/check-learner.mjs)
in one visit to the bench earn 43 minutes of Craft on a five-minute day
and 22 minutes on a ten-minute day. From 2.3 onward
each batch takes 36 ticks. The cook spends that time on Craft. Queued
Trade practice waits for a free tick. The [stew comparison](../../../scripts/exile-craft-clock.test.mjs)
accounts for all 60 minutes in the first hour.
The first 2.2 test build lost the last 13 minutes if you baked all five
with the menu open. The book lists pending disciplines separately from
minutes HF has credited.

A [night](../../../scripts/exile-traveller-rest.test.mjs) gives the traveller
up to eight hours for sleep. Earlier time goes to quiet rest. The preview
rounds the upper bound up to the next half hour. At 06:30 only 90 minutes
remain before dawn. The clock uses the actual duration when everyone agrees.

In a party, [adding practice after a vote](../../../scripts/exile-practice-batches.test.mjs)
withdraws that traveller’s request to rest. Only that player sees why.
A rejected job leaves the vote alone. If a connection drops during a
[cast](../../../scripts/exile-work-windows.test.mjs), the host cancels
the cast and releases the controls. Only a completed catch earns practice.

**Skills → Practice** shows minutes and a [game effect](../frontier/practice-book.js)
based on the seat’s own HF report. Energy, food, health and perceived
fatigue affect the quality of a session. The host sends no private run
to the page. Companions cannot see another player’s practice, meals
or plans. An offline player pauses while others continue. When the last
seat leaves, the valley pauses too.

A shelter provides broth for the hours you stay. It covers the gap
when your rations run short and leaves no stock for the journey.
Hearth provides food on the road as well. Without shelter meals, 21
consecutive nights in a [Road test](../../../scripts/exile-traveller-food.test.mjs)
killed the private actor while the traveller still showed 100 health.
The same traveller now wakes with one Food, can eat bread from the
original pack and earns walking practice after a reload.

**A player can always continue.** Even a healthy HF adult can die. On
[Hearth seed 26786](../../../scripts/exile-traveller-return.test.mjs) this
happens on the fourth night. After the last receipt in that window Exile
starts a new private run for the same role at the same time. The authoring
inputs keep the age, traits, values, needs, earned skills, practice times,
fitness, exertion, sleep debt and provisions. Health starts at 63%.
The new run has its own random stream. Private memories, injuries and
illnesses from the previous run end there. Exile keeps the traveller’s
story, family ties, pack and public actions. A resident who dies stays
dead. Some quests can [continue from the records](../../../scripts/exile-absence.test.mjs).

A [handover](../../../scripts/exile-travellers.test.mjs) starts another adult.
The household keeps XP, talents, goods, buildings and recipe familiarity.
The new adult starts without personal practice and can ask Tam for a
lesson. The new adult’s traits, values and fitness depend on the
valley, seat, generation and chosen successor. Two adults who share a
name can still have different lives. The 22 years in the
household book are a story interval. Signing does not run 22 years of HF,
age the shared cast or change a companion’s clock. The short teaching
scenes and households saved before 2.2 use the earlier player rules.

The [two-seat handover](../../../scripts/exile-travellers.test.mjs) tests
what happens to a favour. In a new Road party on seed 271828, neither
traveller can get spare timber. After one gives Mara barley she offers that
household two timber. The test stages stock and position to settle the
charters. At tick 501, the signing seat sees Clove at the cart and starts
with no Trail practice. The other seat still sees Mara. The carter's HF
history has stayed with the post, including the first household's standing.
After saving and reopening, Clove gives the successor two timber.

There are two updates to follow. The [stall](../frontier/economy.js)
can answer immediately from its HF experience projection. The
[host](kernel.js) queues the encounter for the shared run. It can combine
repeated encounters within a window. A change to the first offer alone
does not establish what the full run has processed.

[Work windows](../../../scripts/exile-work-windows.test.mjs),
[bulk sales](../../../scripts/exile-trade-units.test.mjs),
[river crossings](../../../scripts/exile-river-safety.test.mjs),
[paid meals](../../../scripts/exile-traveller-food.test.mjs) and
[rest and absence](../../../scripts/exile-traveller-rest.test.mjs) exercise these boundaries.

## What a traveller knows

Residents get their own local observations. A traveller learns prices by reading a stall or a quote. A dated bid in the [notebook](../frontier/notebook.js) can suggest a destination. Only the host can transfer goods or pay the current price. A party shares the stall. Each traveller keeps a separate record of purchases. Public notices can identify a shortage before anyone has visited it.

[Mara’s errand and The fifth bundle](ENSEMBLE.md) use the same HF host in a disposable solo worker. Practice can run alongside a paused household. Its inputs have no access to that household or a party.

## One shift

1. Exile knows how much food a stall can spare, whether the player has
   already taken a patch and how late a return would be. It posts possible
   jobs, personal errands and rest to the relevant resident. A morning
   report of surplus can be stale by the time someone walks to collect it.
2. HF chooses what to do. It tracks the person's body, prior experience and
   other commitments throughout the elapsed time. Exile checks a request
   again at the actual start. An accepted job occupies time. Merely
   considering a purchase spends nothing.
3. Exile settles the outcome against fresh state and gives HF a receipt.
   A failed pickup creates no goods. An interrupted job earns no output.
   A meal uses an actual pantry portion or an already paid household share.
   A stall can show its latest withdrawal by that resident today. Meals
   from the household pot and barley gathered in the field leave no such
   receipt. A worker collecting supplies has to return with them before the
   goods appear in stock or the home stall reports who supplied them.
   When a workshop books a trip, Exile fixes the public departure, route
   and expected arrival. The stall pays only for an actual handover.
4. At the next decision the person can act on a changed need, a failed
   attempt or a player's intervention. A successful visit on the last
   evening of an agreement can interrupt the matching sleep. An unopened
   menu or an unsuccessful delivery cannot. The host settles that
   interruption at the next admitted actor input.

A day takes 6,000 ticks in solo households and earlier parties, or 12,000
in new 2.3 parties. Both run at 20 Hz. The main run can deliberate privately
up to the next request, a workshop boundary or a half-hour observation.
It never grants public stock or starts a trip before the relevant tick.
People at the quays and on watch have short staggered opening observations.
Ordinary sleep advances each tick through the next dawn. `restInSteps`
lets the host yield between groups of ticks. Commands, broadcasts and saves
must wait for the final result.

### When a pantry or purse runs low

The [actor tests](../../../scripts/exile-actors.test.mjs) change the starting
conditions in two valleys. These are controlled examples of decisions the
host makes available. HF does not invent a field, a supplier or a route.

- At Reed Marsh, a clinic blocks the straight path to barley. Ren can
  walk around it. A player who starts work on the same patch before Ren
  gets there takes priority. Ren returns empty-handed and the kitchen gets
  no barley. On an uncontested trip Ren eats one measure and delivers two.
- On a trader's trip, a patch can substitute for a purchase. The tailor
  has one crown at the start of the second morning. After eating one measure
  in the field, the tailor sells the remaining two. The buyer pays for the
  two measures that actually arrived.

A workshop needs a current HF finish request for the actual basket work.
Missing that shift removes no crops, grants no food and starts no timer.
A successful harvest starts the patch's ordinary regrowth clock. Other
people can run out of time, turn back, or choose to rest instead.
A single controlled trip cannot establish whether workshops can stay
solvent over a whole year.

### When a workshop loses its quote

From 2.2 onward a workshop can try again after a price
change. It remembers its destination, the quantity and the expected
proceeds. It asks the stall where it stands for the current price of the
same lot. It needs enough money for that lot and any meal it counted on.
A possible wage at the far end cannot pay today's bill.

HF weighs the new offer against the other options. A [second booking](people-roads.js)
costs another quarter hour. The first still counts. No payment or goods
change hands until a booking succeeds. An offer rejected earlier in the
day stays off the list. Older households retain their booking rules.

The [road planner](../frontier/wayfarers.js) checks current conditions
at **both** ends when preparing a board and validating a purchase. A known
destination can still drop from the shortlist before loading. A local
price correction gives the workshop no new information from other stalls.
This differs from the player's dated price notes.

In [Senna’s two mornings](../../../docs/research/exile-2.2/senna.md),
buying back one bottle ten minutes later changes the destination of a
lesson. The [checks](../../../scripts/exile-workshop-requote.test.mjs)
cover changed prices, an empty till, the meal budget and replay.

### A roadside sale

A sale to a passing player changes that workshop's goods and purse
immediately. Before its next HF decision the seller can notice the total
for the lot. Multiple units sold between observations share one private
receipt. A rejected purchase adds nothing. The observation has no buyer ID
or relationship reward and makes no payment itself. Exile holds one pending
receipt per seller. HF applies its usual episode limit.

In a [two-seat test](../../../scripts/exile-actors.test.mjs) the joiner had
one crown and was pricing two unsold timber. The players paid twelve for
them. Before the fix the joiner kept seeking bids for the vanished pack.
After checking the stall again the joiner spent eight on two fresh timber
and booked a trip to the crossing. The new pack had the same asking price
and quantity as the original. The previous quote failed because the total
number sold had changed. The players bought the new pack for twelve using
fresh quotes. The trip stayed on the timetable and the joiner had
seventeen crowns. This is a controlled case with an opening lot.

A separate household starts at the campfire with the usual inventory.
It walks to the joiner and buys both units using the actual conversation
buttons. The household file replays both purchases and both stale repeats.
The public world and private actor state match after the replay.

### A workshop on the road

The [timetable](../frontier/road-stops.js) reserves an hour of rest for each
four hours of ordinary road travel, up to four stops. A gathering trip
uses its own field schedule. These stops divide the walk into equal legs.
They keep the original departure and arrival times. Players can see the
traveller stop, catch up and learn the remainder of the route.

[The host](people-roads.js) checks actual thirst and offers relief. At a
late stop the worker can nap. A carrier who booked before breakfast can
still buy food before leaving if the stall has a spare portion and the
carrier can afford it. That transaction cannot change an announced load
or arrival time. The new meal is separate from a meal eaten before booking.

At the stall a [matching HF finish request](kernel.js) admits an ordinary
sale. If the carrier cannot manage it, a loaded workshop can wait four
real seconds for a seated handover, unless another commitment intervenes.
If that fails, a private seller keeps the goods. A kitchen can collect its
prepaid order. Neither fallback charges a bed or repairs. The walking
lesson ends at physical arrival. Exile still moves travellers along a
published route between stops. HF controls work, care and the handover.
It does not place each foot or recalculate pace from body state.

The public sale receipt shows gross proceeds. A workshop paid to deliver a
kitchen order gets its fee when it loads the parcel. A trader selling its
own goods collects at the destination. HF receives the actual change to the
purse at each stop. A bed and repairs can reduce a sale to zero or a loss.
A later supper is a separate payment. A workshop arriving after midnight
can still eat if it can finish before the books close at 08:00. When loading
a save, Exile checks the arrival balance before that meal, then keeps the
remaining coins.

### A second chance to sleep

On Road seed 1 at dawn 49, before this change, Lev had reached 48 hours
of accumulated sleep debt. He had slept six hours that night. His seven
most recent nights all ended around 03:09. In a replay hunger let him
wake to use the toilet. He could drink and rest, but the next offer to
sleep came at 21:00.

Between 03:00 and 06:00, a tired civilian can now choose another 90
minutes in bed. The [host](ensemble-work.js) uses the same threshold
as for a longer night, more than four hours of debt. HF can choose
another activity instead. The host checks the window again at the
actual start. A sleep accepted at 05:59 can finish at 07:29. The driver
and armed groups keep their own schedules.

On 28 December we replayed Lev alone from the earlier dawn using the
HF 5.1.3 observer fork. A player bought barley at 08:00, leaving one
measure at Lambing Hill. Selling one back at 15:36 let Lev finish
supper at 16:37. With other buyers absent and weather fixed, we
measured the following outcomes.

| Supper | Return offered | Sleep, hours | Sleep pressure at dawn | Debt, hours |
| --- | --- | ---: | ---: | ---: |
| Missed | No | 6 | 0.509 | 48.000 |
| Missed | Yes | 9 | 0.274 | 47.977 |
| Eaten | Either | 8.5 | 0.327 | 47.984 |

Without supper, Lev chose sleep from 03:39 to 05:09 and again until
06:39. His health and hunger at dawn stayed the same. With eight
measures of barley available the next morning he finished baking at
10:39, half an hour earlier. All four trials consumed two measures
and produced two loaves. In a running valley other buyers can take
the grain. The [boundary test](../../../scripts/exile-ensemble.test.mjs)
covers the offer and acceptance times.

### A night on the wagon

The [wagon](../frontier/economy.js) running via the ford now stops from
18:00 to 03:00. Travellers going to Barley Mill find the driver at Toll
Fort. On the way to Lambing Hill, the stop is at Greywood Camp. The horse
covers the open legs at under 3 m/s. The usual delivery still arrives at
05:07. The booked route determines the stop even if the bridge opens that
day. Trips booked across the bridge skip this stop.

A flood can strand the wagon earlier. Offering rope leaves up to half an
hour to secure it. The 01:00 turn for home still applies. The [driver](ensemble-work.js)
can choose work, food and sleep within those windows. The seated doze
requires both an HF sleep and a stationary cart.

An early 16-day HF 5.1.3 pilot ran this actor through eight storms, four
snow days, three rainy days and one clear day. With an 18:30 stop and
a seven-hour sleep window the driver finished with 13.63 hours of sleep
debt. With the 18:00 stop and 8.5-hour opportunity the driver slept an
average of 8.05 hours, ate 32 meals and finished with 1.15 hours of debt.
The driver made 13 of 16 morning checks. Another variant with a 09:12
departure and 17:30 stop allowed only nine checks. A separate clear-weather
run on the current schedule ended at zero debt. These pilots measured
trade-offs for one actor on a fixed itinerary.

## Hosting and recovery

Use `openValley` for a fresh game and `reopen` for a trusted snapshot.
After joining the starting seats, call [`prime(w)`](kernel.js) once before exposing the
first frame. At tick zero, the posts and workshops can read the offers and
submit requests. The ordinary first tick checks the live stock before
accepting any of them. The opening changes no inventory or game time.
Priming again leaves outstanding requests untouched, even after a reload.

Revision 10 keeps a private run together with its outstanding requests and
the world it belongs to. Saving just the enumerable world loses those
requests. `snapshot` pairs the clocks. `recentCopies` may reuse the
unchanged HF portion of a snapshot for the same run and generation.
It always recopies the host's outstanding choices and receipts.

Recent copies are for trusted storage under the same owner. Send
`forSeat` to the player. It exposes public work, expected availability
and visible movement. A nearby observer may see fatigue or pain. No client
can submit an HF copy to change another person's internal state.
Revision 9 remains available for earlier game controls and the two
[isolated trials](PEOPLE.md).

### Local movement

The [household client](../frontier/household-client.js) draws a short
estimate of the local traveller's movement from the last position the
Worker accepted. It covers at most the packet in flight and one partial
step. It cannot change a market, interact, grant stamina or write a save.
Menus, hidden tabs and a lost WebGL context clear that estimate. The live
map, multiplayer and most special poses use their own existing display
paths.

The [motion benchmark](../../../scripts/bench-exile-motion.mjs) replays
seven-second walks, rides and turns at 30 and 60 Hz. It compares the
ordinary Three.js positional easing against an interpolated reference from
the same accepted movement. The delays are synthetic. They exclude the GPU,
the actual browser scheduler and HF. In the 60 Hz walking case the mean
position error was 0.221 m without the estimate and 0.119 m with it. The
mean absolute error in speed fell from 0.895 to 0.108 m/s. With occasional
111 to 260 ms replies, the mean position error fell from 0.281 to 0.125 m.
The local estimate costs a few microseconds per call on the test Mac.
Phone performance and Unity rendering need separate measurements.

### Appointments and memory

On the fourth day of the first spring, Safiye has an hour for Eid prayers
at 10:00. Tam has offered to teach the chapel bell ringers at 17:00.
These are [individual commitments](occasions.js). Only Safiye holds
the recommended norm. Missing the gathering can disappoint her according
to its personal importance. It creates no breach or make-up debt. The
valley's short crop year does not set a religious calendar.

The day before, the host tries to reserve each hour around existing work.
The public stall shows availability. After each hour settles, a friend
can hear *Blue shoes* or *Bell practice* for the rest of the day and the
next. The story depends on attendance. Other visitors cannot inspect
the appointment or hear the private memory.

## Reproduce

Run each command from the games checkout. The supper tests check actual
merchant payments and corrupt receipts. The actor tests check acceptance,
failure, replay, player aid, protected visits and a shared rest vote.
The benchmark reopens the previous snapshot before each subsequent day and
checks that the paired state and every seat's view survive the reload.

```sh
node --test scripts/exile-occasions.test.mjs
node --test scripts/exile-foraging-life.test.mjs scripts/exile-care.test.mjs scripts/exile-unavailable.test.mjs scripts/exile-handover.test.mjs
node lab/scripts/suite-lock.ts -- node scripts/exile-unavailable.test.mjs --crossing
node --test --test-name-pattern="changed workshop|both seats see" workers/exile/test/client.test.mjs
node scripts/exile-foraging-life.test.mjs --paths
node --test scripts/exile-drover.test.mjs scripts/exile-watch-poses.test.mjs
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-ensemble.mjs --proof
node lab/scripts/suite-lock.ts -- node workers/exile/check-occasions.mjs
node --test scripts/exile-supper.test.mjs scripts/exile-household-motion.test.mjs
node scripts/bench-exile-motion.mjs
node lab/scripts/suite-lock.ts -- node --test scripts/exile-actors.test.mjs
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-worker.mjs webkit
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-kernel.mjs --current 1 1 1 road tick
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-kernel.mjs --learning 1 1 1 road tick
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-kernel.mjs 1 1 1 road tick
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-kernel.mjs 1 6 11 hearth rest
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-kernel.mjs 16 6 1 road tick
EXILE_STUDY_LIVES=1 node lab/scripts/suite-lock.ts -- node scripts/bench-exile-kernel.mjs 32 6 1 road tick prime
```

The [Worker probe](../../../scripts/bench-exile-worker.mjs) takes `webkit`
or `chromium`. It uses a disposable origin and a 375 × 667 viewport.
It sends 400 single ticks and 80 echoes of the last public view. Each call
waits for the previous reply. Wall time includes message transfer. Worker
time starts on receipt and stops just before the response. The probe saves
to IndexedDB twice, starts a fresh Worker, compares the entire public view
and buys one measure of barley. It then rests through 5,600 ticks, measures
the time between progress updates including the first wait and the final
save, and verifies the dawn view in a third Worker. The sizes cover the
header and HF bodies. They exclude the move log, backups and IndexedDB
overhead. Run this separately from interactive tests. It excludes rendering.
A desktop browser cannot establish phone throughput.

The kernel benchmark arguments specify days, seats, seed, difficulty and
mode. Add `direct`
as a sixth argument to include opening deliberation in the first tick.
By default `planMs` reports that work in setup instead. The report
counts actors by group, wall and Node thread CPU time, long ticks or rest
slices, save and restore time, and byte sizes. `gzip` measures one
combined JSON image. `headerBytes` and `runGzip` measure the host header and
separately compressed body of each run in the order shown above. These
figures omit moves, per-record metadata, backups and database overhead.
`allSeatBytes` sums one public view for each player. Timings exclude rendering,
networking, storage I/O and extra host waits between rest slices.

### Room wake-up

At every dawn the benchmark also writes the same world with the
[room store](../../../workers/exile/src/store.mjs), including its normal
gzip level and block size. A fresh Node process loads the rows and verifies
the entire paired digest. The [harness](../../../scripts/exile-kernel-memory.mjs)
uses V8-serialized in-memory rows and synthetic seat keys. The commands
above keep private runs in memory. The optional market study can write one
synthetic world to a local file when `EXILE_MARKET_COPY` is set. That
file contains full private actor state. Keep it out of public artifacts.

- `room.bodyBytes` gives compressed bytes per group. `room.parts` counts
  blocks and `room.rowBytes` sums all serialized values, including the
  header, keys, expiration and block counts.
- `room.threadMs` includes synchronous row reads, decompression and restore.
  Process startup and the verification digest are outside that interval.
- `room.observedHeapPeak` is the largest used heap sampled at the endpoints
  and immediately before each V8 collection. `room.heapRetained` is the
  live heap after a forced collection with both world and rows retained.
  `heapTotalAfter` is V8's allocated heap. `externalAfter` includes native
  allocations tracked by Node, including the input and compressed blocks.
- `room.rssPeak` is the OS process high-water mark in bytes. Compare it to
  `room.rssPriorPeak` before loading. This includes Node and native code.

The local probe includes GC tracing. Cloudflare's isolate accounting, SQLite
storage, socket reconnection and simultaneous rooms need separate tests.

## Full-year measurements, December 28, 2026

These readings used the Road benchmark above at seed 1, six idle seats,
Node 26.12.0 on an Apple M4 and HF 5.1.2 build `0cb632ae5432`. They
predate the three-day weather fronts and subsequent workshop experiments.
All 27 people remained in three groups.
The benchmark advanced 96,000 ordinary ticks, equivalent to 80 minutes
of play. It checked every paired snapshot and every seat at all 16 dawns.

| Day | Tick CPU (s) | Ticks over 50 ms | Slowest tick (ms) | Stored MiB | Write CPU (ms) | Load CPU (ms) | Retained heap MiB | Sampled peak heap MiB | Peak RSS MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 3.88 | 5 | 66.7 | 0.85 | 27.0 | 41.6 | 19.08 | 28.40 | 114.67 |
| 8 | 5.44 | 2 | 84.4 | 1.33 | 41.0 | 57.8 | 22.40 | 34.79 | 135.50 |
| 14 | 6.11 | 5 | 69.6 | 1.47 | 48.0 | 59.7 | 23.98 | 38.21 | 142.72 |
| 16 | 6.28 | 5 | 82.9 | 1.48 | 47.0 | 60.2 | 23.44 | 36.66 | 137.53 |

Opening took 200 ms including 147 ms of first decisions. Ticking took
90.49 seconds of thread CPU and 92.45 seconds of wall time, excluding
storage and verification. Of the 96,000 ticks, 89 took more than 50 ms.
The slowest took 163 ms on day 5. The slowest room restore used 79.7 ms
of CPU on day 9. Peak process RSS on day 14 included a pre-load high of
78.70 MiB. V8 reported 16.29 MiB external after that load. These quantities
overlap. Measure a deployed isolate separately before sizing a server.

The WebKit 27.2 probe on the same Mac used one active seat. Loading the
Worker took 93 ms. Opening and saving the new world took another 231 ms.
For 400 single ticks the mean round trip was 1.01 ms, p95 was 2 ms and
the maximum was 33 ms. Echoing the public view averaged 0.19 ms. Saving
a changed state took 37 ms and saving it again took 1 ms. After loading
in a new Worker in 49 ms the traveller bought one barley. The header
and compressed runs then occupied 372,434 bytes.

Resting from tick 400 to dawn took 4.04 seconds including the final save.
The Worker reported progress 44 times. The p95 gap was 163 ms and the
longest was 196 ms. The final wait was 137 ms. The dawn header and runs
occupied 748,024 bytes. A fresh Worker started in 41 ms and restored the
same public world in 59 ms. Neither these timings nor the viewport size
establish performance on a physical phone.

### Why some workshops stopped

The same run had 46 arrivals over 16 days. On day 9 the cobbler gathered
two bundles of yarrow at Reed Marsh and sold both for four crowns. All six
workshops together started with 324 crowns. They took 883 in sales and
fees, paid 550 for inventory and 586 for food, and ended with 71. Each
payment came from an actual purse or till.

On the next morning Mine, Fort, Keep and Marsh had no food. The Mill had
55 portions and the Harbour had 30. Rain and flooding at 0.52 blocked
routes across the river because nobody had rebuilt the bridge. Even a
richer trader at Hill could only reach Camp, the Ferry or Mine. The
cobbler at Fort could still get to the Mill. Stock somewhere in the valley
did not guarantee that a hungry person could reach it or afford it.

A separate HF 5.1.1 test varied only the scarcity signal. The host used
the gap between the workshop's own purse and the cost of a working load
plus the cheapest available meal. The two arms had identical offers at
the opening. Scarcity changed the value of money for all six. In one
case a bowyer chose an earlier gathering trip over a nap. It left total
earnings, meals and field trips unchanged over the two days measured.
When all six started the second day penniless at seed 87201 on Hearth,
they ate only five meals in twelve workshop-days in both arms. A stronger
preference for money cannot by itself supply a paid job or an open road.

### When a workshop cannot afford breakfast

After the first day, an empty pack and fewer than four crowns open the
usual gathering offers. In a full world, the person can also look for a
patch when the cheapest meal the stall can spare costs more than their
purse. The [host](people-roads.js) checks the offer again before booking.
The posted food and price stay on the journey until the person returns.
The player can ask about it under Gathering. Another sale changes the
next price without cancelling an accepted walk.

[Fieldwork](../frontier/fieldwork.js) still leaves a reachable patch
untouched. A player already gathering has priority. The workshop needs
time to gather and a buyer with enough money and shelf space. The seller
pays for food separately. Finding a patch does not guarantee a meal.

In a controlled HF 5.1.2 comparison on December 28, 2026, two solo Hearth
worlds played day one normally. At the next dawn each empty workshop had
one crown at seed 11 or zero at seed 87201. Both branches started from
the same paired checkpoint. The only changed offer rule was the price
check. The study covered days 2 through 4, before later changes to
departure times. Every dawn reloaded the world and all the actors.

| Both worlds, 36 workshop-days | Fixed threshold | Check breakfast too |
| --- | ---: | ---: |
| Trips that gathered a crop | 16 | 20 |
| Trade income after inventory, before meals | 127 | 147 |
| Meals eaten | 22 | 24 |
| Workshop-days with no food | 19 | 17 |
| Hunger ≥ 0.95 in 432 samples | 188 | 170 |

Jori sold two bundles of yarrow at Reed Marsh for four crowns. Under the
fixed threshold she then stayed at four. With the additional offer she
returned to the regrown patch on two mornings, sold both loads and
paid eleven for fish. She had one crown left. At the Mine, Minta earned
nine more to afford a meal. Lute gathered a day later because Minta took
the first turn. Both zero-crown travellers without a spare patch remained
stuck. The till checks balanced. Barley stocks at dawn, post output and
sampled offers to the player were unchanged in these two worlds. A
separate early lunch option added no meals and was left out.

Run `node --test scripts/exile-supper.test.mjs` for the smaller controlled
cases. They include a stall restocking before and after booking, a changed
quote on reload, a player reaching the patch first and a repeated meal
request.

### Finding work beyond an empty stall

On the second morning and later, a workshop with an empty pack can
[consider](people-prospects.js) one extra destination. The person knows
where a spare meal is affordable after buying the proposed load. They can
also notice a reachable seller with enough food to fill a funded kitchen
order. They discount that lead for other empty packs heading there. Their
private forecast cannot reserve stock or a fee. HF can choose a different
offer or take a break. The traveller checks the stall again on arrival.

A paired HF 5.1.2 run used six idle seats, seed 1, Road and the three-day
weather fronts. It tested the meal and job forecasts together over 16 days
before the later field, driver and pantry changes. The current forecast
also excludes the buyer's prepaid stock from a carrier's own costs.

| Across 96 workshop-days | Existing offers | Include leads |
| --- | ---: | ---: |
| Paid journeys | 39 | 47 |
| Income after inventory, before food and other charges | 328 | 420 |
| Meals eaten | 74 | 90 |
| Workshop-days with no meal | 41 | 25 |
| Hunger ≥ 0.95 in 1,152 samples | 495 | 352 |
| Closing crowns, starting at 324 | 73 | 89 |
| Mean sampled fatigue | 0.290 | 0.325 |
| Goods produced at the eight posts | 194 | 190 |
| CPU ms per game tick | 0.848 | 0.878 |

Both ledgers balanced. On day 10 the cobbler went to the Harbour and
ate. The sailor went to Camp on a lead and found neither a sale nor a
meal that day. The cobbler earned 25 after inventory over the year,
down from 48 in the control. Different routes change the competition.

### A longer walk for a meal

A broke workshop with no paid job and no ordinary patch can try a bend
around an obstruction. They walk the same way back. An empty workshop
with very low satiety and declining health can look for barley up to
90 m away if a local meal is unavailable or unaffordable. A person can
have money and still need the walk. A nearer reserve stays untouched.
The field needs a second accessible stand, time before a commitment and
a buyer with enough crowns and shelf space. HF must accept the work and
reach its finish. One of the three measures feeds the worker at the
field. The other two still have to reach the stall.

An independent bend pilot used Hearth seed 87201, zero crowns per
workshop at dawn two and three days of play. Adding the bend changed
meals from 7 to 14, paid journeys from 9 to 13 and income after inventory
from 56 to 91. Mean sampled fatigue rose from 0.306 to 0.332. Post
output stayed at 46 units. This was an HF 5.1.2 scarcity test, before
the longer search, the shared pantry and the final clearance check.

[Field tests](../../../scripts/exile-foraging-life.test.mjs) exercise the
offer and receipt rules directly. They include a player beating someone
to the target or to the spare, ten crowns in hand but no edible stock, a change of need before loading, and an attempted second
meal from one basket. At Camp, seed 461, the sailor used to clip a tent
on tick 7374. The full host now checks the clearance of whole spans
between samples and subdivides near obstacles. Across seeds 1, 11, 258,
461 and 87201 at flood levels 0.03, 0.52 and 0.96, the old path check
admitted 36 clipped walks among 1,206 candidates. The new one admitted
none among 1,197. This static check covered all six trades from all nine
stalls with room for both crops. The optional `--paths` check calls the
same position function as the renderer on each game tick. It checks both
legs, gathering distance, depth, pace and the return to the starting point.
It measures physical access alone.

### Care, loss and recovery

The old HF 5.1.2 seed-1 year above continued into a second year. At the
opening of day 31 all six workshop traders, Varric at the Keep and two
people in the refuge had died. A separate numerical error in another
resident's sleep interpolation then stopped the simulation. That was an
early warning about the food supply and the long workdays. The later
weather, meal and route changes make this a historical comparison.

In the full host, the person first gets ordinary chances to eat, earn
and gather. [Private observations](people-care.js) can also trigger
[emergency care](relief.js) for someone down or critically ill. Food
comes from the shared kitchen. No serving means no food receipt. HF
accepts the receipt in the same step as the kitchen debit. An invalid
step leaves both unchanged. [Care tests](../../../scripts/exile-care.test.mjs)
inject that failure, then verify a single real serving and hydration.

A person who cannot participate is temporarily unavailable. A single
private step can contain both a fall and a recovery. [The host](availability.js)
commits each change at its own public tick. The room receives the current
status and the public timetable. The cause and private forecast stay in
the host. During the pause, a stale quote, an invitation to learn, or
an answer to a proposal cannot commit. A walking lesson keeps the distance
already credited. The player may still leave or give notice on a contract.
This pause neither opens a memorial record nor changes a relationship.
[Tests](../../../scripts/exile-unavailable.test.mjs) cover both edges,
a reload, sparse updates to one seat and the conversation seen by another.

On a journey, [the road clock](../frontier/road-pauses.js) holds the
current position, load, payment and lesson distance. It withdraws the
arrival estimate. Recovery waits for any rest already in progress and
respects the traveller’s next commitment. The remaining walk follows
the original bends at the original pace. A blocked ford holds the trip
until the road clears. A hold can span dawn. The clinic keeps the
original charge date and records the actual delivery day. A basket
keeps the real picking time and regrowth clock, even on a later return.

The optional `--crossing` test places the smith on an already loaded
Cinder Mine to Long Quay journey in Road seed 11. It injects a fall into
HF at tick 5,679, after 386.69 m. The public arrival at 5,840 disappears.
Dawn passes at 6,000 with both charcoal units still in the pack. The
smith stands at 6,032, finishes resting, then walks at 2.46 m/s. The
stall buys both units for 31 crowns at 6,280. The check reopens both
the valley and the fourteen actors repeatedly. It isolates the route
and starts near the destination. [Handover tests](../../../scripts/exile-handover.test.mjs)
also cover a newly flooded ford, a competing appointment, a prepaid
parcel, a lesson and a handover that would land exactly on dawn.

The [room](../../../workers/exile/src/index.mjs) ordinarily sends movement
between state updates. A new booking, a field result, a change in road
availability or a handover invalidates the published timetable. The
room also reports when someone becomes unavailable, recovers or dies.
A [host-only counter](roles.js) groups these changes into a state delta
for that tick. It never enters a save or a packet. Even when one timer
callback processes five ticks, a fall and recovery on separate ticks each
reach both seats. A defeated guard’s private condition stays hidden until
the guard returns. The [socket tests](../../../workers/exile/test/client.test.mjs)
use the real room and client with a controlled clock and local sockets.
They check the first batch of bookings, the stop, ordinary movement
frames while waiting, the resumed journey and its next rest. A second
seat independently checks three brief absences and three losses.

A death closes a role at the matching valley tick, even when the private
clock reached the event before a save. An interrupted delivery cannot
produce a sale. For a prepaid parcel the destination gets the unused
fee back, the supplier keeps the completed sale, and the lost cargo
stays off the shelves. No one can finish a lesson with a missing carrier.

Use the 32-day command under Reproduce for a fresh synthetic study.
[Group counts](../../../scripts/exile-kernel-lives.mjs) are opt-in and
never enter a public view or a play record. The observer reads the
restored actor runs after the measured save and reload. Each group
reports the gap between its private clock and the public dawn. The
low-satiety count here uses satiety below 0.1, distinct from the hunger
threshold in the earlier offer studies.
