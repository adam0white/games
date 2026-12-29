# A morning at Lambing Hill

[Mara’s errand](https://pocketpicnic.party/exile/?lesson=ride) lets you ride to the stall. [The fifth bundle](https://pocketpicnic.party/exile/?lesson=barley) takes you straight to the trade. Both run the same [morning](barley.js) in a separate household worker. The errand starts you with 20 crowns and no barley. Buy four and keep five crowns. Buy five and keep one crown, or sell the spare back and keep three.

The practice clock follows the market decisions. You can take as long as you like on the ride. The worker walks the fixed route once, so Dena and Lev have the same start whether you rode straight there or stopped to read. Oda’s withdrawal, the price of each sack and the two shifts all use the ordinary rules. The promise to Mara belongs to the tutorial. Delivering the four sacks changes your practice pack, never the camp stall or Mara’s needs.

## Try it in a campaign

Choose **Hearth** and valley **258**. Follow the road southwest from
Greywood Camp to Lambing Hill immediately. The control sprinted between
road points, leaving about four and a half seconds of live time after it
entered the market at 08:38. Opening a menu pauses solo play. Other
players can still trade in a shared valley.

1. Open **Trade → Market**. Sell the starting medicine for 22 crowns. You
   now have 37 crowns. Buy four or five barley before 09:00.
2. Close the market. At 09:00, Oda takes one barley for breakfast.
   Open **Why prices change** to see the withdrawal. With five purchases,
   **Journal → News** now says Dena and Lev need one more barley.
3. Keep the barley or sell one back. The bid is two crowns. Close the
   menu before waiting for the result. At 10:01, check the market or
   **Journal → News** for what the two shifts actually supplied.

| You bought | Cost | You sold back | Barley left at 10:01 | New rope | New flatbread |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 15 | 0 | 6 | 3 | 2 |
| 5 | 19 | 0 | 7 | 0 | 2 |
| 5 | 19 | 1 | 6 | 3 | 2 |
| 7 | 27 | 0 | 7 | 0 | 0 |

## Why taking one more matters

At opening the stall has 15 barley, 12 wool, four rope and three
flatbread. Dena twists three rope from two barley and one wool. The game
counts the straw with the grain. Lev bakes two flatbread from two barley.
They must leave six barley and two wool. Neither shift reserves stock.

On this morning, Lev finishes first in the same tick. With five purchases,
Oda's withdrawal leaves nine. Lev uses two. Dena cannot take two more
without cutting into the reserve. She leaves the wool too. The stall says
**Dena stopped. Too little barley to leave 6 in reserve. Lev supplied 2
flatbread.** A later supply of at least eight barley and three wool can
support another rope shift while the stall needs rope. Another customer
can still arrive first.

The shortcut sells exactly the deficit if one lot can cover it. A second
seller sees a new quote after a sale. The host checks the time, inputs,
remaining demand, pack, conflicting cargo, signed deliveries and price
again. A promised unit must remain eligible at the employer's stall and
separate from any load still in transit. A changed shift can invalidate
an old quote at an unchanged price.
The ordinary table still accepts an ordinary sale at a valid price.
Only the existing deal action and its acceptance or refusal enter the
play record. The local news and market can display the post's latest
direct food withdrawal that day. A meal from the pot or the field leaves
no such receipt.

When the shifts finish at different times, the stall names the first
shortage. At nine barley, Lev can finish at ten but leave Dena short
at eleven. Only the second deadline matters. At seven, the stall needs
one before Lev finishes and three in total. The
[attendance checks](../../../scripts/exile-attendance.test.mjs)
replay the two recipes independently across 936 combinations of stock,
demand and timing.

The [independent check](../../../scripts/bench-exile-ensemble.mjs) takes
ordinary player inputs on a fresh host. It follows the road via
(-40, 27), (-45, 34), (-69, 44), (-100, 55), stopping as soon as the
market is in reach. Movement stops for each interaction. It sells one
item, saves at tick 159 and reopens the same state before each purchase
sequence. It uses unit quotes, compares the equivalent lots and checks
the stock on both sides of tick 251. The optional return uses the actual
shortage button's quote. Both shifts end on tick 505. The
[playable practice](barley.js) uses its own fresh host and the four and
five branches. Neither route grants goods or changes the actors.

## Who else gets a day

[The host](KERNEL.md) shares the same people among all seats. In addition
to eight local posts and six travelling workshops, each of the following
has a body, a clock, individual needs, skills, experience and commitments
in the full HF engine.

| Who | What the valley can observe |
| --- | --- |
| Dena and Lev | A pending shift, its target time, finished stock or a missed input. Their workplace follows the settlement of Thirteen Keys. |
| Maud at South Roads and Soren at Crown Arch | One prepared berth each can add one crown to a delivery when the destination can fund it. |
| The drover | Checked lashings can earn the first consignment one extra crown. The destination reserves payment. Arrival pays the traveller. A recall returns the cargo and releases the funds. |
| Ferrin and Sedge | A person can call for help while trapped. Giving bread supplies food. Salve treats a remaining injury. From the following day a completed shift can add one iron at Cinder Mine or one rope at Bell Ferry if the stall has room. |
| Road opponents | A sleeping guard has a shorter alert range. Movement, hits and strokes cost effort. Fatigue changes pursuit, recovery and rest. A fall and a return affect that same guard. |
| The current raid wave | A separate group lasts through the regroup. A six-seat Iron raid introduces 7, 8 and 9 people. Old waves retire. |

That gives 21 people in a peaceful valley, 27 with the six road guards,
up to 36 with a nine-person raid. The engine owns one person per
embodied role. Personal story names and household succession can change
the identity a player sees at a post. A player, a relative mentioned
offstage, a numbered household and an animal add no separate person to
these groups. HF chooses among authored opportunities. Exile supplies
the stories, destinations, terrain, offers and rules for success.

The seven additional civilians can eat a packed breakfast. A later
meal can draw on local food. Guards and the drover carry provisions.
Drinking water and packed food sit outside the public inventory.
The [kitchen](../frontier/road-kitchens.js) serves a critical civilian
only from the public supply. The host commits an accepted serving once,
even if another person needs it in the same tick. It cannot reach a
sealed refuge. See [the driver controls](KERNEL.md#a-night-on-the-wagon)
for wagon stops.

### Missing supper

Ferrin and Sedge start with two small rations a day. If health falls
below 0.62, a trapped worker can replace the second with a catch from
the drain. They spend 90 minutes there instead of 30 minutes eating
from a pack. Look for the cork and the hand on the line. A guide can
interrupt them. A catch feeds that person only. It uses no stall stock
and adds no fish to a pack. The drain can support one such meal each
day. The game does not simulate a population of eels.

Maud and Soren take ordinary surplus food first. When food is scarce
and their health falls below 0.62, each can spend 90 minutes working
for supper. At South Roads the crew needs rope to mend a net. At
Crown Arch it needs salve to dress a wound. The port must still have
more than four units at handover. The [handover tests](../../../scripts/exile-refuge.test.mjs)
buy the fifth unit first. The crew receives nothing and no meal arrives.
Dena and Lev can draw down local food to the last unit in an emergency.
When sleep debt exceeds four hours the ordinary night offer grows from
seven to eight and a half hours. The driver follows the wagon schedule.

Two synthetic stress checks in seed 1 started the affected workers at
0.45 health. These used isolated actor clocks in the HF 5.1.3 readout
candidate, build `7f88c558cd9b`, without normal dawn production or
emergency kitchens. They test the rules under pressure separately
from the [whole valley](../ALMANAC.md#full-actors-on-the-ordinary-clock).

| Test | Earlier rule | Intervention |
| --- | --- | --- |
| Two trapped workers | Both down by day eight and dead by day ten | Both active after fifteen days. Each took fifteen catches. Neither ate a third meal. |
| Dena, Lev, Maud and Soren, twelve days starting with 24 h of sleep debt | Two down and both port workers dead | All four active. The port crews received seven rope and six salve. The households ate twelve portions from the stall. |

The second check combined sleep and food changes. It began with 16
units of each local port good and no port food. Lambing Hill had five
flatbreads, two meals and two fish. A store of 36 flatbreads at the
mill replenished up to two a day, with five as the limit at the Hill.
The result cannot isolate the effect of sleep.

### An empty post

When a person goes down, their public activity reads **Resting**.
This pauses speech, work and combat until a standing event. The game
reveals no medical cause. The two ferry crews keep their original
appointments. A cancelled wagon returns private parcels directly
to the senders, including any who have left the room. A reload after
the return cannot repeat it. Only a death closes the route.

A fall in combat can still end in a return. A confirmed death leaves
the guard absent and cancels any unfinished stroke. A lost miner or
keeper leaves an empty refuge. There is no rescue credit. The bells
still open the archive. Both island hearings can continue using Maud’s
customs roll and Soren’s signed log. A stale spoken offer cannot charge
the household, and signing on paper can return the bond only once.
The [actor checks](../../../scripts/exile-civilian-care.test.mjs)
distinguish a private clock looking ahead from an observed death. The
[player checks](../../../scripts/exile-attendance.test.mjs) exercise
the resulting controls in the same world.

## Meeting someone on the road

A worker can leave their stall to fetch supplies. Walk up and talk to
them on either leg of the trip. They can tell you what they need and
what they actually collected. A worker returning without the goods
says so. Track the agreement to find the **home** stall. Only that
stall can receive its contracted goods when the worker gets back.
You can still give notice remotely from the journal. If someone
instead visits you to ask for help, you can hand over that gift there.

The [paired timber check](../../../scripts/exile-ensemble.test.mjs) sets
Bell Ferry to zero timber and Greywood Camp to seven in Hearth valley
87201. It puts the traveller at the Camp loading point. At tick 235,
six timber remain. Ivo is near enough to talk. He tests a board with
his heel. The Camp stall has one timber to spare above its reserve of
five. Buy that timber for six crowns or leave it there.

At tick 251 Ivo is walking home. On one path he carries timber and says
where he will drop it. On the other he walks back empty-handed. The
Camp stall has five timber in both cases. At 10:00 Bell Ferry gains one
timber only if Ivo carried it there. The ferry's market report and Ivo's
own reply agree. Talking on the road never moves the stall.

## The final night

An ordinary conversation with a sleeper shows the next time to try.
The journal and a nearby tracked goal show it too. The time marks the
end of an accepted sleep. A later nap is possible. On the last day of a
signed delivery, a personal invitation or the Thirteen Keys hearing,
the host can interrupt sleep for the specific expiring choice.
An unanswered call, stale reply, missing bundle or remote notice cannot
wake someone. A receipt has no speaking animation.

In the final-night check, start Hearth seed 1. Help Mara with the cart.
Walk to Lambing Hill, choose the high farms and contribute bread. Rest
three times and stay by the barn until 03:12 on the fourth night. Dena,
Lev and Oda are asleep. Hear Dena's account and spend three timber on the
shed. Give Lev two barley for seed trays. Cast **your own household's**
vote for the road south. Oda takes the vote. No one casts a vote on her
behalf. Stale signatures fail. The check reloads after the calls and
compares each wake-up through the next 200 ticks. On both continuations,
Dena and Lev woke at tick 22817, 03:16. Oda woke at tick 22876, 03:30.
The barn kept the three completed jobs. The families took the road south.

## Other controlled outcomes

The following fixtures place a traveller at a test position. Some supply
goods or a protected target. They check the effects of an action separately
from the time it takes to reach the place.

- At South Roads the first delivery earned seven crowns and the second
  six. The wagon reserved twelve for the first load and eleven for the
  second. A stale second request spent nothing.
- After the two rescues, Ferrin delivered iron at tick 6505 and Sedge
  delivered rope at tick 6594. The two-seat overnight and awake branches
  reached the same dawn markets, wagon, ports, consumption, halls and
  additional actor checkpoint.
- In the Road fixture guard e3 stayed asleep with the traveller six
  metres away. Closing to two metres raised the alarm at tick 3831.
  The first attack began at 3885. Effort slowed the guard and prompted
  a pause at 4009. The guard fell at 4247 and returned at 10247.

## Breaks on the road

Full workshops plan an hour off the road for every four hours of a
long trip, up to four stops. During a stop the figure sits, a nap can
close conversation and a walking lesson earns no distance. A traveller
who stays with the group can finish the lesson at the door. The list
and the pinned goal show the scheduled restart or the expected wake
time. The road and the published arrival time stay fixed.

Putting each stop at an equal fraction of the route sometimes put the
resting person in the river. The [handover checks](../../../scripts/exile-handover.test.mjs)
compare that rule with stops on dry banks. The five opening valleys
are 1, 11, 42, 258 and 87201. Each workshop considers routes from all
nine origins. These are candidate journeys. A person would choose at
most one a day. Of 3,246 possible stops, 114 were wet under the first
rule. The revised walk put all of them on dry, unobstructed ground.
The highest measured speed was 3.70 m/s. The positions survive reload
without saving a second copy of the path.

An extended check used 45 seeds in four conditions. It tried the
opening roads, high water at 0.52 and 0.96 with a bridge, and the slower
walking pace of a workshop that loaded before breakfast. Equal spacing
put 2,958 of 129,504 stops in water. Moving the rests along the route
left all of them on dry ground. No stop was obstructed. The fastest leg
was 3.912 m/s.

```sh
EXILE_FORD_SWEEP=1 node lab/scripts/suite-lock.ts -- \
  node --test --test-name-pattern='breaks on ford' scripts/exile-handover.test.mjs
```

Sales require a matching finish from that person's HF activity. A
carrier who still has a load but cannot finish gets one extra handover
at the stall, four seconds of play later. A prior commitment takes
precedence. The stall can spend its money before that second offer.
The lesson has already ended. No money or goods move during the wait.

| Public receipt | Settlement |
| --- | --- |
| `late` | The carrier tried again. A private sale uses the new bid, stock and till. A prepaid order pays nothing more. |
| `missed` | The seller keeps the entire private lot. No sale, lodging charge or repair. |
| `collected` | Kitchen staff collect the food they already paid for at the door. No second fee, lodging charge or repair. Clinic food stays out of resale. |

The tests force failed handovers through a controlled availability
callback. They check a buyer running out of cash, a protected
commitment, a reload during the wait and a repeated settlement.
In the day 21 clinic case the stall paid 12 crowns to Lambing Hill
and seven to Jori. The clinic received its three barley exactly once,
with identical results if the player rested. These cases test the
accounting and the visible outcome. They do not estimate how often
the full engine makes someone unavailable.

## A call from Reed Marsh

The [Bell study](../../../scripts/bench-exile-ensemble.mjs) follows one
traveller in Hearth valley 87201. It supplies the construction materials
listed in [the project fixture](../../../scripts/bench-exile-bell.mjs).
The traveller researches both branches, walks to Reed Marsh, builds the
clinic and finishes the signal over three days. The study changes food
availability without editing anyone's appetite, job or position.

Each test opens day four with two barley at Reed Marsh and no other
food there. The first covers breakfast, leaving one. Ren calls for
three portions. The high flag means the clinic is asking for help.
Watch for a name and price before counting on a delivery.

| Other stalls before dawn | What happens |
| --- | --- |
| Their actual stock | No one takes the order. |
| At most two of each good, then seven barley at each stall | No one takes the order. The supplier must keep six. |
| The same limits, then fourteen barley | No one takes the order. Jori starts at Reed Marsh and cannot supply it from elsewhere. |
| The same fourteen barley, after emptying every stall's food shelf at 15:35 the previous day | Edric takes the order at 08:45. |

The last comparison changes the entire preceding evening. It does
not isolate one person's hunger. Edric takes three barley from Lambing
Hill. Reed Marsh pays twelve crowns to the stall and seven to Edric.
At 20:04 he puts the three portions directly in the clinic. His receipt
shows seven earned. His purse and the Marsh stall's barley count stay
unchanged on arrival. Both the host and HF register the same outcome.

Withholding only Edric's finish signal at the door and again at the
retry lets the clinic collect its food at 20:24. Reopening the save
mid-delay gives the same private clocks, stock and payment. This is a
forced interruption. The original trip finishes on time.

One tick before day five, empty the Marsh stall again and give the
traveller one barley. Sell it for five crowns and the clinic keeps all
three portions. Keep it and Ren uses one from the reserve. The same
number of people eat in both cases. The morning report distinguishes
which stock fed them.

The study prints a digest covering the valley, the traveller's public
view, private adapter state and complete HF bodies at the decisions.
It leaves out the package labels. During the 5.1.2 update, a separate
comparison on a frozen checkout replaced only the HF engine. All 24
checkpoints matched 5.1.1, including the unanswered request, the paid
route and the forced delay. Changing the workshop schedules in the game
itself changed where Jori was by the fourth morning.

## A valley through the seasons

An unattended Road room in valley 1 had eight consecutive storms, three
rainy days and four snowy days after the clear opening. The same test in
1,024 valleys found the cause. Adjacent one-digit dates often gave the
same sky. Adding a digit usually changed it. Sheep at pasture and
workshop departure times had the same dependence on decimal digits.

The first morning remains clear and the first forecast stays the same.
From day three a new weather front gets an independent strength and
weather reading. The strongest of the last three determines the sky.
Winter turns rain into snow. A long storm can still close the ford.
The rule needs at most three samples to give either forecast.

The [weather check](../../../scripts/exile-weather.test.mjs) follows
seeds 1 through 1,024 for 64 days each. It counts 11,585 storm days in
64,512 days after the opening, or 18.0%. The table includes storms cut
short at the end of a sample.

| Observation | Earlier rule | Three-day fronts |
| --- | ---: | ---: |
| Valleys with one sky throughout days 2–9 | 829 | 31 |
| Mean storm length in days | 8.22 | 2.38 |
| 95th percentile in days | 28 | 5 |
| Same sky on days 8 and 9 | 1,011 | 678 |
| Same sky on days 9 and 10 | 284 | 672 |

A separate comparison tried independent daily readings and two-day
and four-day fronts with the same seeds. The mean storms lasted 1.22,
1.82 and 2.96 days respectively. Three days let a storm disrupt a
journey while keeping the two-day almanac useful. The first traveller
to ring the survey bell now updates a companion's open Camp page. The
[control check](../../../scripts/exile-controls.test.mjs) reads the two
dates rendered each morning, rests both travellers and reopens the save
through all four seasons.

Each workshop keeps its first two departures. Later departures vary by
up to four real seconds around that workshop's second morning, within
the existing 45–82 second window. In 256 valleys the average daily shift
was 1.77 seconds going into day nine and 1.81 going into day ten. The
opening time is an opportunity to leave. Someone still has to take a
job. The [routine checks](../../../scripts/exile-routines.test.mjs) cover
the published time, the loaded cart and its first step. They compare the
HUD and appointment clock at all 6,000 ticks, including midnight.

Grazing animals choose when to move and where to turn separately.
The checks compare the same flock before and after a mid-stride reload.
When sampling 512 individual sheep on one dry spot, 234 and 250 changed
pace across the same two adjacent four-second intervals. The earlier
counts were 10 and 232. A nearby deer still flees a visitor. Oda's lamb
keeps its own approach to the traveller.

## Reproduce

From the games checkout, serialize one batch for these demonstrations.

```sh
node lab/scripts/suite-lock.ts -- bash -ec '
  node scripts/bench-exile-ensemble.mjs --hill
  node scripts/bench-exile-ensemble.mjs --vote
  node scripts/bench-exile-ensemble.mjs --bell
  node scripts/bench-exile-ensemble.mjs --proof
  node scripts/bench-exile-ensemble.mjs --difficulty=road --seats=6 --days=2
  node --test --test-concurrency=1 scripts/exile-{attendance,ensemble,watch-poses,market-month,handover,controls,routines,weather,refuge,civilian-care,field-paths}.test.mjs
'
```

The final timing run counts 6,000 ordinary calls per day. It measures the
additional groups inside the total tick time. It reports a combined JSON
estimate and a separate gzip estimate for the additional groups. Use the
[room benchmark](KERNEL.md) for the actual storage layout.

On 28 December, the local Node 26 runs took 301 and 162 ms respectively
to plan the opening for six idle seats on the Road in valley 1. No one
issued commands. The 27 simulated people included the 13 additional
actors. These timings exclude rendering, networking and durable storage.
Both the host rules and HF changed between runs.

| HF | Day | Total wall ms | Peak tick ms | Ticks over 50 ms | Additional actors ms | Their peak ms | Combined gzip bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5.1.0 | 1 | 5,975 | 155 | 12 | 2,213 | 39 | 730,586 |
| 5.1.0 | 2 | 6,149 | 159 | 17 | 2,262 | 32 | 885,442 |
| 5.1.2 | 1 | 3,735 | 66 | 4 | 1,551 | 27 | 726,959 |
| 5.1.2 | 2 | 4,038 | 109 | 5 | 1,724 | 31 | 878,835 |

To pair the full room benchmark with the earlier control, keep the
JSON lines in a temporary file and give the same file to the observer.
No second HF run is needed.

```sh
node lab/scripts/suite-lock.ts -- bash -ec '
  f=$(mktemp)
  trap "rm -f -- \"$f\"" EXIT
  node scripts/bench-exile-kernel.mjs 16 6 1 road tick > "$f"
  node scripts/exile-market-month.mjs "$f"
'
```

Each game year has sixteen days. Compare the shelves one tick before
each dawn, when both rules have already settled trade. Revision 9 loads
the next shipments immediately at dawn. Revision 10 waits for a
decision. A dawn-only shelf comparison would mix those effects.
The earlier control uses the room's weather for this comparison.
Ordinary revision 9 study worlds retain their recorded weather and
departure times so the original routes can still be checked.
The [observer](../../../scripts/exile-market-month.mjs) checks the cash
balance against the household receipts and wages at the following dawn.
It counts the breakfasts each stall serves. A workshop's meal mark
records carrying capacity at loading. Revision 9 counts the opening
home meal. Revision 10 lets a workshop buy food from the first day.
A trader may still buy breakfast before leaving, eat grain in the
field or pay for supper. None changes the load already booked.
A supper bill counts only a purchase after a completed trip that day. The
barley prices use first-unit asks from stalls with stock. Listed route
margins use the idle traveller's location and budget before travel.
A fallen traveller would have to get up to act on a quote.

The study also compares each workshop's trading ledger and purse at
successive closes. A kitchen pays the supplier for food and the workshop
for delivery at loading. A trip still on the road at dawn carries its
meal mark and fee forward. The observer counts both once, on the day
the workshop loaded up. It counts the food delivered only on arrival.
If the carrier dies on the way, the kitchen gets back just the fee.
Gross receipts less refunds and the change in trade earnings give the
cost of the workshop's own stock purchases.
Subtracting purse growth from that change gives personal spending.
After recorded repairs and beds, the rest pays for food. This inference
assumes idle players. It measures cash flow. A bundle
still in the pack is inventory, and it has no cash value in this table.

### Continuing a synthetic study

The benchmark normally keeps no copy on disk. Set `EXILE_MARKET_COPY`
to a fresh local file to keep the last dawn. It contains the private
simulation for these synthetic people. Use only copies you made on this
host. Do not upload them or use a player's save. Each batch below
takes the suite lock once. The second opens the first copy and checks
it against the first report, then advances sixteen **more** days.

```sh
study=$(mktemp -d)
EXILE_STUDY_LIVES=1 EXILE_MARKET_COPY="$study/a.gz" node lab/scripts/suite-lock.ts -- \
  node scripts/bench-exile-kernel.mjs 16 6 1 road tick > "$study/a.log"

EXILE_MARKET_INPUT="$study/a.gz" EXILE_MARKET_PREVIOUS="$study/a.log" \
  EXILE_STUDY_LIVES=1 EXILE_MARKET_COPY="$study/b.gz" node lab/scripts/suite-lock.ts -- \
  node scripts/bench-exile-kernel.mjs 16 6 1 road tick > "$study/b.log"

node lab/scripts/suite-lock.ts -- node scripts/exile-market-month.mjs \
  "$study/a.log" "$study/b.log"
node scripts/exile-market-month.mjs --years "$study/a.log" "$study/b.log"
node scripts/exile-market-roads.mjs "$study/b.gz" "$study/a.log" "$study/b.log"
rm -f -- "$study/a.gz" "$study/b.gz" "$study/a.log" "$study/b.log"
rmdir -- "$study"
```

Give the [observer](../../../scripts/exile-market-month.mjs) every log
in order. A wrong seed, missing dawn, duplicated batch or changed build
fails the comparison. The trace digest covers each day's paired state
digest and public observations. It excludes timings and memory samples.
The breakdown tracks each workshop's longest spell without a paid stop,
gross receipts, meals and days ending with cargo. The daily rows
identify the goods still on board and any unfinished journey. Each stall
reports its food, physical stock and till.

The optional `--years` report reads the same files without advancing
another world. It checks every trader's daily purse against sales,
purchases and spending, then totals the physical stock at all nine
stalls. It reports the last settled balances, workshops without a paid
stop, timing and storage for each sixteen-day span. A partial final
year lists the number of days observed. Use the same game source for
all batches. The observer checks the HF engine and weather settings,
but it cannot identify all changes to the game's rules.

Set `EXILE_STUDY_LIVES=1` on a synthetic run to include the [daily
census](../../../scripts/exile-kernel-lives.mjs). The `--years` report
then gives the number of observed dawns and the last observed headcount.
Day one closes **at dawn on day two**. Each role lists the first dawn
in the study that showed a loss. HF can read ahead to a pending action,
so use the reported maximum lead in minutes when interpreting that date.
The census cannot determine the exact tick of a death.

One living person at one sampled dawn contributes one reading.
Hunger counts satiety below 0.1. Critical counts the [emergency
condition](relief.js), including anyone down. The counts can overlap.
The lowest health and greatest sleep debt refer to living people across
the sampled dawns in that year. The kitchen ledger lists cumulative
supplies and servings, remaining stock and the most recent day someone
needed food from an empty kitchen. A missing census stays missing.
With no census the output omits `lives`.

For an ordinary tick run, set `EXILE_STUDY_FOOD=1` to trace what leaves
each stall at dawn. This gives the [food observer](../../../scripts/exile-food-flow.mjs)
the last pre-dawn stocks. It applies the same market rules to disposable
copies with flood losses suppressed, with the actual weather and with
the road kitchens collecting. The daily arrays list barley, flatbread,
trout and fish stew in that order. The study digest and ordinary
outputs exclude the optional observations.

In `--years`, `food` reports the first and final dawn, harvest, portions
used for breakfast and local work, storm losses, kitchen collections and
wagon loading. The wagon moves food between stalls. It does not destroy
it. `daytime` is the signed change between each opening and close. It
includes trade, consumption, field deliveries and the wagon’s arrival.
An actor can settle work on the boundary tick. `boundaryAbsolute`
adds the size of any differences between the isolated replay and the
real morning without letting opposite changes cancel. `surplus` lists
goods with at least twelve on the shelf at every observed close.
Persistent stock alone does not establish waste.

Use the [road check](../../../scripts/exile-market-roads.mjs) on the
same copy. It reads each workshop's available destinations and offers,
then prices the board with a bridge or a restored starting purse, one
at a time. It neither advances the clock nor books a journey. An offer
shows what was possible. It cannot tell us who would have taken it.

### Checking an HF update

Keep the game source fixed and change only the two compiled HF modules.
Start each study at tick zero. Give each side its own saved dawn and its
own complete logs. This example compares two sixteen-day studies.

```sh
node scripts/exile-market-month.mjs --compare "$study/before.gz" "$study/before.log" \
  --with "$study/after.gz" "$study/after.log"
```

The command reports the HF package and build, elapsed simulation time
and thread CPU time for each side. It rejects a different setup or span.
For each day it checks the serialized valley digest, market receipts,
actor counts, arrivals, fieldwork and the byte lengths of seat views.
It compares the final host metadata and original HF bodies byte for byte.
An engine label can change the paired digest even if all these checks
pass. No private contents appear in the report. A mismatch exits with
status 1. A match establishes equality at the sampled boundaries only.
Keep changes to gameplay, history or weather in separate studies.
