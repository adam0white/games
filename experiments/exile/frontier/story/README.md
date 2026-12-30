# The Flood Year

The player owns a household. The room owns the valley. A player's laws change their benefits and their later cases. They never tear down a shared bridge, change somebody else's family, or spend the market's stock.

Mara has already hauled the wreck ashore. The guild allows one salvage claim. Barley sends three
sacks to the camp stall and four to the player. Repairing the cart gives free travel back to
Greywood from another known place. Both choices point to Nell at the mill. The king’s case points
to Safiye at the toll fort and gives an extra way to prove the order. Other campaigns stay open.
Mara’s two personal visits remember this claim. Ivo remembers whether the player has already seen
the dents in the bell. See `scripts/exile-story.test.mjs`.

Use `index.js` for household state and `notch.js` for conversations in a running world. It combines the treaty and inquest with optional household stories. Both the client and the room use the same modules. Keep `createStory({seed, difficulty, household})` with the player. `household` is the room's zero-based seat (0–5). Supply the player’s current `site`, `day` (from 1), `difficulty`, `bag`, `stats`, `visited`, `finds` and `activeContract: !!player.pact` alongside the world's `season`, `built` and `tech`.

| Player action | Host behaviour |
| --- | --- |
| Talk | Check proximity. Call `conversation(world, player, npc, ctx, topicId)`. Offer every topic, including Home at the camp. Read the selected choice’s cost, reward and reason if disabled. |
| Choose | Send only the speaker and opaque choice ID. On the authority, check proximity again, then call `decide(world, player, npc, choiceId, ctx)`. On success apply its cost, reward and XP exactly once alongside the story mutation. Show the reply and play any signal. A stale turn, changed cost, wrong speaker or unmet condition leaves the story unchanged. |
| Track a goal | Call `entries(world, player, ctx)`. A null speaker means investigate the named landmark. Show `findClue(site)` when the player investigates. |
| Check a relationship | Read `family(story).people`. Each person's hint explains the next visit or useful job. Their work can earn help at an ordinary assembly case. Courtship gives no extra benefit. |
| Change generation | Use the Home transfer only after all three charters. Close delivery agreements, assembly cases and any letter you chose to carry before signing. A separate signature advances the family chronicle 22 years. `cast(story)` and `campaigns(story)` return the current people and crises. The shared clock stays put. Keep the last 24 events and six transfers. |

A post keeps its ID. Each holder has a separate `identity` and visual `seed`. Use both identity and role when caching a model. The first eight generations have 64 distinct neighbours with two personal visits each. After that, the pool of seven successor stories per post cycles. The current generation keeps its own relationships. The household can remember a relative’s post beyond that generation. A new child cannot court the holder of a family post. Names are disjoint across the six household seats, even when their generations differ.

`family(story).years` counts household years since exile. The six most recent transfers record the ages of outgoing adults at handover. Household time advances only on transfer. A room’s day, guest speakers, public works and market never jump forward. A traveller can read a letter from an older relative, friend or witness through Home. A reply at home completes it. Carrying the note instead adds a journal entry for the new holder of the post. Offering work or materials settles the errand once. The household keeps the response until the next handover.

In a lived valley, the new holder can teach any adult successor at the post named in a carried
letter. The lesson replaces the inherited rank until the next handover. It settles the errand
without the item or XP. The offer shows both ranks before and after the change. A matching
rank or a target already at three gives no offer. Keep the signed nomination intact and use
`benefits(story)` for the current ranks. See `scripts/exile-letter-lesson.test.mjs`.

Call `validHousehold(story, player)` when a room or file opens. It checks adulthood, the minimum days for separate visits and each partner’s answer. It reconstructs each retained marriage in order. A tenant starts a new family line. That change cannot erase a kinship restriction on an earlier generation. The check also ties a letter to the preceding generation, pledges and commissions to the player’s work counters, and numbered tools to the six discoveries and household seat. Private visits change with the season, the public works on that map and the friends who actually helped.

Each of seven successor eras brings a different set of pressures. A commission offers a longer route through one charter. The first offer records the relevant counter. Later catches, harvests, craft or personal trades provide evidence. An ordinary commission needs one observation. Long winter and Iron oath require two. A player can hire help, or carry an account without supporting evidence. Verified accounts earn a concession on the chosen charter. The crew covers its cost or pays three crowns if the charter was already free. The seven eras then cycle.

The assembly counts work, so the player can stop at any time. One gather (including a catch), craft, active trade or new build spends one shift. Subtract passive sales. A missed pledge costs one vote unless the player covers the next crew's meal. All four votes appoint an adviser. Losing every vote ends that appointment.

After helping Mara, ask the shepherd about **Jays**. The shepherd describes two forked oaks and how to guard a forgotten acorn. Supply `context.orchard` with counts of `guarded` acorns, `saplings` and `trees` across the two groves. The advice reflects the room’s growth. Reading it changes no counters and adds no journal entry.

Run `node --test scripts/exile-story.test.mjs` from the games root. The quiet route pays for all three charters from an empty bag. Other controls cover refusal, two-way consent, replays, altered prices, a missed signal, a missed deadline, an inherited tool set and voluntary succession. The Long winter authority test in `scripts/exile-treaty.test.mjs` earns six charters across two generations through ordinary movement, hot meals, travel skills, rest and purchases. It uses the initial pack and the actual market. The seeded interleaving test in `scripts/exile-story.test.mjs` exercises all nine charter outcomes across all four difficulty settings. It checks each resulting household against the restore rules and keeps the saved story below 10 kB in those runs.

## When a witness is unavailable

The shared clock governs attendance. An HF step can know that someone falls
and later stands before the valley presents either instant. The public view
shows that someone is resting only during that interval. A closed post
requires a confirmed death. See [availability](../../hf/availability.js)
and the [post clock](../../hf/people-care.js).

The three main charters and the opening claim can proceed from
[written accounts](records.js) at the original desks. The authority
checks position again and marks the terms as a record. A stale conversation
cannot sign those terms. A record cannot propose marriage, sell goods or
consent to Varric’s compact. Personal invitations and pending wages cannot
turn into new obligations. The assembly accepts completed work at home.
A household may close unfinished work without losing support.

A surviving spouse can still offer the keys to the future adult child both
parents already nominated. The death cancels the pending confirmation.
The survivor reviews again. Changing the name ends this joint offer.
The letter stays in the book and the deceased parent keeps their recorded
age. A closed Long Table agreement keeps benefits already promised to the
current holder. It cannot pay a buyout or promise another generation of work.

A transfer remembers the last occupied generation for each closed post.
Otherwise a new name would appear in the memorial every 22 years. A trusted
restore checks those posts and any surviving marriage against the shared
HF clock. Each seat keeps its own letters and family history.

The [absence tests](../../../../scripts/exile-absence.test.mjs) use actual
HF lifecycle inputs. The [household tests](../../../../scripts/exile-story.test.mjs)
cover approval, refusal, a second transfer and claims after a loss.

## The dry shelf

In an HF 5.2 household, finish any opening claim. Choose the wet sack in the
shepherd’s Personal conversation or follow The dry shelf in the Journal.
After a death, use the barn book at Lambing Hill. Reading starts no clock.
Tying the thread starts one test for this household, including future heirs.
No charter, treaty or handover requires the test.

| When | Household choice |
| --- | --- |
| Next day | Lift the seed onto slats for one uncommitted timber. A built levee supplies the board. Gleaner allows one more day. |
| Any day after tying the thread | Hang the fleece for free instead. The lambs get the seed. This remains open after the seed spoils. |
| From the dawn after either choice | Use the blanket once when wet or cold. It clears wetness and restores 100 warmth. |
| With slats and no levee | Send the frame to Barley Mill or Reed Marsh instead. The household can recall it for the blanket before use. A later levee leaves the blanket available. |

At a stormy dawn without a levee, `dawnMarkets` checks the chosen stall
after breakfast. One frame prevents the actual loss of one or two barley.
An empty stall uses no frame. Earlier orders go first, with ties by seat.
The stall keeps its barley. Only the owner gets the story entry. Ask the
shepherd about the flood mark that day or the next. No inventory gets a
second copy. `story.shelf` holds at most eight fields.

Run `node --test scripts/exile-shelf.test.mjs` for branches, attendance, contested
stock, succession and restore. Run `node workers/exile/check-shelf.mjs chromium`
and repeat with `webkit` for the ride, touch controls, three dawns, file export,
strict replay and a changed input.

## The second key

An HF 5.2 household can read the toll book after any crown verdict. Only an
explicit answer starts the story. The journal can track it at any stage.
A dead witness leaves a book at the original desk. A traveller must wait
for a living witness to return. Each step can wait for a later generation.

| Holder | Choice |
| --- | --- |
| First | Recommend who should hold a spare key. The next holder can disagree. |
| Later | Build a chest at Barley Mill for two timber and one iron. A measured flood notch at King’s Ford or River keeper saves one timber. |
| Later still | Review a deed at Bell Ferry. Sign separately or change the terms. An unsigned draft lapses at handover. |

The deed binds this household and its heirs. At each pickup of finished
bread, keep both keys to choose whether to give one flatbread, or let the
ferry families send it each time. A full kitchen leaves every loaf with the
owner. Only the overnight wheel can produce the next batch. No deed changes
the gate, the queue, the clock or another household’s share.

The mill checks the order against the current lot, household, kitchen stock
and cumulative deposits. A transfer earns the same Care practice as a gift
at a stall. The private receipt holds the latest pickup and a running total.
Later servings count all food in the pool. A receipt identifies no guest.

Run `node --test scripts/exile-second-key.test.mjs` for the three verdicts,
later heirs, the mill, two-seat updates, changed orders and cold restores.

## Count again

In new HF 5.2 households, attending Tam’s chapel invitation leaves a drawing in
the family book. A duck on the door inspires a low bell pull. The twelve on the
beam inspire a folding sign. The sketch passes with the keys. It leaves the
household’s choice of a keepsake open.

In the second generation, at Cinder Mine, the smith offers to fit the family’s
boat for one rope or one timber. Passengers can stop a crossing. Back at Bell
Ferry the ferryman describes Marit’s first use of the signal. A second signed
transfer carries the fitting into the mill fire. The third generation can call
Marit’s boat while she is alongside at Bell Ferry. At Reed Marsh, one flatbread
pays for her help carrying the grain home with the workers.

An Assembly pledge, a signed job or a marked load reserves its own goods.
The smith and Marit can take only what remains.

The household can decline at each step. The original routes and rescues stay
open. A paper cannot call a boat or take food. The two marks belong to the
family’s six most recent transfers. Shared boats and markets stay unchanged.
Run `node --test scripts/exile-ducks.test.mjs` for both signals and the controls.

## The Long Table

Visit a neighbour on two days and finish their errand. The Long table topic lets two adults
open a place together. Declining closes just that offer. Any of the eight neighbours can offer,
including friends who ruled out courtship. The old holder returns at handover. The new hand can
veto the original terms. Neither person can sell the player’s share.

| Decision after supper | Household consequence |
| --- | --- |
| Let the other holder buy the share | Six crowns once. The new hand works alone. |
| Renew with consent | One rank for this generation. The next generation keeps the skill. |
| Work a trial shift together | Give up the buyout. Complete one new task, two in Long winter or Iron oath. Earn both ranks for this generation. A passive sale cannot count. |
| Leave or move on without signing | Release the share. No debt or payment. |

An heir who renews or finishes a trial can offer the share at the next hearing over a disputed
lease. The claimant and holder must agree. A separate signature permanently transfers the share
and its benefits. Both families can then cover the watch fee. A day change, a new house or tower,
or a different household invalidates the signature. Six transfers retain the objects, names and
decisions. Use `family(s).table` to find the current topic at home or at the holder’s post.

The story tests exercise all sixteen original agreements. The two-household control in
`scripts/exile-treaty.test.mjs` checks the changed sale price, a passive trade, the difference
between the two players’ bids and the inherited account after a cold restore.

## The Last Notch

After a transfer in a full HF valley, **Mill door** appears at the chest. Bring seven
barley to a staffed village post to make the same choice there. A stall can sell the
barley to anyone. The preview shows that stall’s price before and after the gift.
The road kitchens keep all seven portions for emergencies. Their count covers the
whole valley. It cannot tell a donor who ate their grain.

Only one gift passes through the family book. The host protects a marked load and
accepted work, verifies the quote again, and debits the pack once. The shared market
records one aid mark per sack. The kitchens add seven to stock and gifts together.
The personal receipt stays in the donor’s story.

On a later day, the donor can ask the current holder of that post about the
drawing. A home gift belongs to the Greywood post. **After dark** uses a current
local barley quote or the change in the kitchens’ total meals served. A closed
post leaves its receipt at home. If the donor bakes, one flatbread from the
regular recipe goes to the local stall and one to the pack. Teaching the count
uses one timber. The dated barley price belongs only to the donor.

Use `notchPractice(result)` on the host’s accepted result to identify `bake`
or `tally`. A gift, opening the topic, a rejected action or a later transfer
returns `null`. The account price book never supplies or receives these facts.

At the next handover the donor can leave a signed count, a child's words or
neither. The handover clears the private tally price. The next holder can use
a note at **Thirty places** on the hill if they opened the reserve. This spends
two flatbreads or one timber. Either regular choice stays available. A filed
record cannot witness the new choice.

Run `node --test scripts/exile-notch.test.mjs`. The browser check at
`workers/exile/check-notch.mjs` reads the local source in a fresh Playwright context.

## The Fifteenth Bowl

An heir can read a copy at home when the writer’s post has closed. A closed toll
office cannot take new evidence. Only a serving steward can sign the terms.
File the papers at home without payment. An island crossing already under way can
still supply a copy. Only a previously accepted unsigned action in a solo replay
can use the earlier directions. The authority still verifies the quoted ID, date,
speaker, consent and full replay.

After one transfer and one coastal agreement, in either order, an heir can take a petition from
the household chest. Customs stopped the cook’s pay over an extra meal on the Tern’s bill.
The earlier household’s letter identifies the relief book. Its charter and the original salvage
claim give the cuts and the mark on the receipt. The signed coastal agreement tells the player
where the cook filed the other halves. Walk from the pier to the station to copy them.

At the toll fort, find the matching slip. A mistake costs nothing. The worker who missed supper
decides whether to give a name. The clerk always accepts an account signed by post alone.
At Stonemere, inspect the terms before signing. Each benefit adds one rank up to three.

| Verdict | Paid once | Effect |
| --- | --- | --- |
| End the levy | None | Improve bids for goods at valley stalls. |
| Hire a second hand | Three crowns, six in Long winter or Iron oath. Subtract one for the cart or case. | Reduce material costs for equipment. |
| Keep a public kitchen | Two measures of barley, four in Long winter or Iron oath. Subtract one for the grain. | Recover more health at rest. |

Putting the case away or handing over the household cancels an unsigned draft. A signed
resolution stays in the chest. Each successor decides whether to renew the benefit for their
generation. No further fees or XP apply. One private record in `player.story.bowl` keeps
the evidence and surviving terms even when an older letter or agreement leaves its book.
The cook leaves a different note at the original station for each verdict. The folded note
uses the name on the old bill and keeps the witness out of it.

Run `node --test scripts/exile-bowl.test.mjs`. A traveller starts with the usual pack, earns
three charters, sails the five islands and hands over the household. The heir returns to the
priory and follows the paper trail to the keep. The controls compare the actual iron bid,
bow recipe and recovery from equal injuries under all three verdicts. They also check private
room snapshots and updates, nine further transfers, all nine laws and all three landing clues.

## The split tally

A household that has settled one charter can take an inquiry at camp. The market and the cart supply the
evidence. The household copies both halves of a tally, files a finding and chooses between a public account,
a fee paid out of the stall’s till and one unit donated to the stall. Each household can settle once per day.

Call `noteMarket(world, site, key, delta, cause)` after a real change in stock. Use the signed change
from the stall’s perspective. Call `noteWagon(world)` after loading and again after settlement, before
clearing the private consignments. A parcel returned to its sender never reaches the public shelves.
The board keeps one mark per cause, ten at most. A household retains its copy through a turnover.
Marks contain no player identifiers.

`validInquest(world)` checks both records on restore. Run `node --test scripts/exile-inquest.test.mjs`
for an actual charter, a sale and a settlement through a checkpoint. The crossing controls cover private
parcels delivered or returned before dawn.

An `order` is a daily commission. An `agreement` is a resident’s signed delivery. A commission
takes three units every third day and two otherwise. A resident pays for the quantity in the offer,
even after dawn or a change in stock. Record it on the delivery day. Leave the name, terms, escrow
and price off the board. The till balance and public stock still change. The tests compare the marks
after a cold save, a companion’s view and an incremental room update.

Both jobs count incoming goods. A purchase at this stall today does not qualify until the next day.
Use `deliveryStock` for the quantity that counts. Counteroffers use pressure and grievance at the
time of the reply. `scripts/exile-contract.test.mjs` compares the same conversation with and without
a fresh reading of Mara’s experience and checks retention of an unpaid purse through a failed delivery.

## Thirteen Keys

After the opening, a player can start a four-day campaign at Lambing Hill. The clock starts with
the first commitment. The vote opens on the fourth day. Dawn on the fifth settles it. A household’s
choice of crew points to a useful job. It can still help another crew and vote for any viable outcome.
When the vote closes, `treaty.js` supplies the room’s outcome to the personal missions. Oda has her
pen back. Mara knows where her mother went. An offer made for tenants in the barn cannot spend
the player’s supplies after the move. The household can hear the new offer at the same price.

| Settlement | The families’ terms | Market production after each dawn |
| --- | --- | --- |
| High farms | A meal for the crew, tenancy, a dry workshop | Two barley at the hill. One in winter without a granary. |
| Floating street | A meal, a safe berth, raised seed beds | Two trout at Long Quay |
| Two shores | A meal, tenancy, a safe berth, regular passage | One barley at the hill and one trout at Long Quay |
| Road south | The families have paid work downriver | One rope at camp |

Production stops at 48 units per stall. A storm on an unprotected quay consumes a rope to keep
the nets out. Without rope the crews stay ashore. A household that listens to both Dena and Lev
can register their offer of labour for the crossing.

During construction, a storm can hide the waterline at Long Quay. At Bell Ferry, two timber
or one rope will secure a berth or repair a lost mark. A public boat works only for the initial
mooring. A new levee lets a crew measure again after a washout. Rope and chain moorings hold.
The [storm checks](../../../../scripts/exile-treaty.test.mjs) follow each route through the vote.

One vote per household. Changes replace the last vote until dawn. Signatures and paid work survive
a disconnect. If nobody votes or the tally is tied, the families choose among the tied viable plans.
They prefer their separate homes linked by ferry. Seven households prefer land and six prefer water.
The road is their last choice. Dena and Lev each give a different account afterward.

Call `treatyDawn(world)` after normal market production. Publish any returned signal.
`settlement(world)` supplies building counts, the two guest speakers, outcome and actual stock changes.
`validTreaty(world)` checks the work, participants and ballot on restore. Keep the guests separate
from the recurring household cast.

Each receipt carries the generation that did the work. The family can read a past signer's
name from its own book. Companions see that an earlier household did it. The public receipt
carries no family history. Work based on a quay visit or an existing building requires that
evidence when the room next opens. Check a survey against the day of work, so a later storm
preserves the old mark and requires a repair.

Use `treatyView(world, viewer)` before computing a room update. A household sees its own
membership record and every crew’s public plan. A companion’s conversations, letter and
individual ballot stay out of the update. The room counts the actual ballots. The display
uses the supplied totals. A small group can still infer a vote from a change in the totals.
Never restore the display copy as the authority.

Run `node --test scripts/exile-treaty.test.mjs`. The authority tests use movement intents, fresh
supplies and actual lodging. A solo traveller can reach four endings from one fourth-day checkpoint.
Two travellers can sign conflicting votes, leave, reconnect and hear different accounts.

Run `node --test scripts/exile-crossroads.test.mjs` for a six-household season. It compares
each traveller’s journal, conversations, work terms and receipts with the room after full
and incremental updates. One household changes hands while a neighbour reads the account.
The heir keeps the family’s copy of a donation and settles it after the public vote. This
control exercises the room commands and wire format locally. It does not open a live socket.

## The Last Sounding

Fourteen people went missing with the Tern. Maud has a list and a pair of boots. Soren has the
wreck. A traveller can take one account at each of five landings, in any order. At South Roads
or Crown Arch the traveller can then relay the three stations’ calls and settle who keeps watch.
The stroke counts appear on the page. A missed call allows a retry. Maud or Soren can lead.
The school is always available without supplies.

| Agreement | Who pays | Household benefit |
| --- | --- | --- |
| The pilots’ school | Pilots teach a relief crew | The wind dial recommends a heading and warns of an unsafe course. |
| Five open kitchens | Two working signals or pledges from both the growers and the pilot cover the first meal. Otherwise supply barley. | The first coastal commission delivered each day earns one extra flatbread. |
| A working passage | A deposit or the keeper’s order with a signed log or weights covers the bond. Otherwise pay in crowns. | Imported cargo costs one crown less at coastal stalls. |

Maud returns the deposit once if the household signs for the school or the kitchens.
Keep the shared signals in `world.signals` and the private inquiry in `player.straits`. Start them
at `[]` and `null`. Check that the traveller stands near the island goal before accepting a
choice. Read `seaVisit(world, player, site)` and send the chosen ID to `seaChoose(world, player,
site, id)`. A successful choice changes the private inquiry. Charge the cost, grant the reward
and XP, and append any returned `signal` in the same turn. A signal works for all crews. Two
households cannot both pay to install it. `seaGoal` identifies the next suggested landing.
`seaLife` supplies the active terms. `validStraits` checks each traveller on restore, including
the landings behind an account or repair. Keep the repairing household’s mark through renewals.

An unfinished inquiry passes to the next adult heir. A signed agreement lasts until a later
generation completes a fresh survey and signs again. At renewal Maud brings a different problem
for each agreement. The nine possible handovers describe who takes the late shift, who eats
and who pays for a boat that carries no cargo. The keeper, pilot and public signals follow
the shared calendar.

Run `node --test scripts/exile-straits.test.mjs`. The controls cover all 120 landing orders, all
six calls, a conflicting repair, quotes from different hearings at the same price, refunds, twelve
renewals, all nine handovers, invalid checkpoints and dry approaches to the five stations.

The two-voyage control in `scripts/exile-treaty.test.mjs` begins at the camp with the usual pack
and uses only play commands and movement. A traveller earns three charters, walks to Long Quay,
repairs a signal and buys an import at the reduced price. The heir takes over a reserved crate,
changes the agreement on a second circuit and delivers it. Two deliveries that day earn one
extra loaf. A third after dawn earns another. A cold restore checks the old cargo and the
new household before either receives payment.
