# Two Advisors: story bible

Draft, 2026-12-01, against `experiments/advisors/` at main `e439e2f2`. Later rounds build toward this canon; section 7 lists the lines that must change.

Round 3 (2026-12-02) built from it: the sun at the right shoulder while the lights are clear, the moon rule rewrites, good-or-better cards and the dawn count, the beekeeper as the first new returner, season words for the travellers, the per-season winter tests, and the telling and the lamp as single-option story cards at each year's end. NOTES.md lists what is still open.

Tags: **[existing]** is already in words.js or sim.js. **[extends]** builds on existing content or mechanics. **[new]** is not in the game yet. **(sim)** means the item needs a sim.js or save change, not only words.

Words.js has no proper names, only roles ("the widow"). This bible keeps roles as names: fable register, easy to translate.

## 0. The canon in one paragraph

You keep a small hill village, but you came over the pass as a child in a hard winter, and the old keeper opened the gate at dusk when the soup was thin. Two lights have stood at your shoulders since. The sun-light is the lamp at the open gate: it wants no one left outside. The moon-light is the light that brought you through the dark on the pass: it wants the village, and you, to last until spring. Neither is evil. The year ends on one fact: the moon has no light of its own; it keeps the sun's for the night. A keeper who grows gives from what was kept and keeps in order to give, and the two lights stand together like sun and moon at dawn.

## 1. The world and the two lights

### 1.1 What each light wants

| | The sun (warm, code `w`) | The moon (cool, code `c`) |
|---|---|---|
| Leans toward | giving, opening, trusting, letting in | keeping, guarding, waiting, putting your own first |
| Wants | nobody left outside the gate | the village alive in spring; the keeper not spent |
| Fears | a keeper who keeps too much behind walls | a keeper who gives all and has nothing in the long night |
| Its own mistake | overreach: gives away what winter needs **[existing]** (`travellers`, `sorry`) | keeps too long: the gain goes behind a wall **[existing]** (the classic cards) |
| Excuses it offers **[existing]** | none | thrift, kin, fairness, tiredness (`excuse_*`) |
| Look **[existing]** | amber, slow rays, low round voice (330 Hz) | sky blue, orbiting star-sparks, high glassy voice (990 Hz) |

**Why they are at the keeper's shoulders [new].** They came on the night at the gate. The old keeper had them too; every keeper does. The game never says where they come from: a player of faith can read conscience and providence, anyone else two honest instincts.

### 1.2 The moon rule [new]

The moon may be wrong, but it is never cruel and never lies. It advises keeping, guarding, waiting and caring for your own. Any harm comes from what keeping leaves undone, not from a trick. Several existing moon lines break this rule (section 7).

### 1.3 Two ways the lights come together (decision)

The game has one convergence and needs a second that looks different, because it means the opposite.

| | Fog **[existing as "blur"]** | Dawn **[new] (sim)** |
|---|---|---|
| Cause | following the moon's easy road (marks `self`, `shut`) | choosing the better course where the sun's answer is not simply right: declining an overreach, the urgent side of a dilemma, the better side of a good-vs-better card. Mending does not count, so building a wall never pays; a keeper who never built one can reach full dawn |
| Meaning | the keeper stops hearing either light | the keeper has learned what both wanted |
| Look | both lights lose their colour into one grey shimmer, and the sides drift | each light keeps its own colour; they move toward the centre, and their halos meet in a rose-gold rim |
| Words | the moon's course arrives in the sun's words (`.c.mask`), and nothing shows what comes later | on a dawn card both lights speak one line together |
| Undone by | acts of care **[existing]** | nothing: dawn only grows |

Fog still comes only from the moon's side, but only from its self-keeping courses on others' needs; its measured help on overreach and dilemma cards never fogs **[existing]** (`DIR`). The fog is the keeper's own deafness, not the moon's doing. While fog is 0.5 or more it hides dawn; dawn shows again as the fog clears. The existing fog colour `BLURRED` is a dusty rose, which reads as dawn: change it to grey-violet. Dawn rewards discernment, not alternation; wavering stays `tangle`.

### 1.4 Good vs better

About one card in three should be good against better, where both courses are kind:

- **[existing]** Gift asks (either answer is fine); overreach, where the moon's measured help is better (`travellers`: "Feed them tonight. The seed is for spring."); dilemmas, where both sides are fair and one need is more urgent.
- **[new]** Good-vs-better cards: no wall either way; the better course plants a tree that later flowers, and a return shows which was better. The sun's better: be there yourself. The moon's better: help someone stand on their own.

### 1.5 Sides: the sun at the right shoulder (recommendation)

**The rule [new] (sim).** While the lights are clear (blur under 0.5), the sun always stands at the right shoulder and the moon at the left. In fog the sides are dealt per card from the seed, as now. Dawn never moves the sides.

**Reasons:** the first idea named "a right and a left advisor"; a fixed place is easier to learn; losing the sides becomes part of the fog, as DESIGN.md allowed ("the sides may swap").

**Cost.** Round 2 dealt the sides per card so that tapping one side of the screen can never reach a complete garden (pass line 3). A scratch bot over the current sim.js tested this rule over 2000 villages:

| Policy | Season 1 | Year |
|---|---|---|
| Always tap right | open 100% | open 100% |
| Always tap left | tangle 99%, mended 1% | tangle 100% |
| Random | tangle 88%, mended 10%, halfwalled 1%, open 1%, court 1 in 2000 | tangle 99%, walled 1% |

Tapping right gives `open`, not a complete garden; tapping left falls into fog within two cards, after which the seed deals the sides. So pass line 3 holds for both one-side policies. Random play does not depend on any side rule (its one court season comes from the scratch bot's own random stream). Scratch run, not check.mjs; the build round reruns both.

## 2. The keeper [new], revealed over the year

**Facts that must hold [existing]:** a cousin in the village (`quarrel`, `kin`); a household (`well.c.mask`); the keeper's own field, apple tree, riverbank and scale; a girl of the keeper's house across the neighbour's fence (`fence.after`); a name that is never shown (`ret.fire.after`, `rail.after`).

**The secret.** The keeper came over the pass as a child, with the cousin's family, in a hard winter. The old keeper, now the old beekeeper, opened the gate at dusk and shared thin soup. Day 1, the stranger at the gate, is the keeper's own story turned round. When he could no longer climb, the keeping passed to you. The headman **[existing]** runs the market and the bridge; the keeper keeps the gate, the store and the peace between houses.

| When | Clue | Tag |
|---|---|---|
| Season 1 · day 1 | The stranger at the gate at dusk. No comment is made. | [existing] |
| The `bees` card, whenever met, sun course | Garden line: "He hums a tune from over the pass." | [new] |
| Season 2 garden | A kindly treated stranger, on a third tap: "You open a gate like someone who once stood outside one." | [new] (page) |
| Season 3 · day 3, a reserved return slot | The beekeeper comes back: "I opened that gate in a hard winter once. The soup was thin then too." | [new] (sim) |
| Season 4 · day 12 | A single-option card (surprise 6). He tells it plainly: "It was you at the gate." | [new] (sim) |

## 3. The village

Every written fact holds. Seasons in the arcs mean first meeting, then later returns: a season deals 7 of 15 plain cards, so no card is sure to appear in a given season. Six returners exist **[existing]**; four more are proposed **[new] (sim)**. The sim gives two or three return slots a season, six to nine a year, so returns go in this order: stranger, apple boy, beekeeper (a reserved season-3 slot), girl, fire family, widow, shepherd, potter, carter, rival. Whoever misses year one returns in year two.

| Person | Fixed facts **[existing]** | Year one: spring → winter | Year two | What they reveal when they return |
|---|---|---|---|---|
| The stranger | dusk, thin soup; seed bag; sows the east corner; marries; if barred, he guards a trader's cart | met → returns season 2 day 1 → wedding → he shares the east corner's crop in winter | his child plays in the east corner | the origin clue (season 2); his seed "fed three houses" |
| The widow | owed three sacks; has sons; weaves at a loom; is cold in the wood dilemma | debt → loom or sons at your harvest → cloth for the fair → her sons carry sacks to the long table | her sons farm your field | her sons bring your harvest, or she spins by hand until you buy a loom |
| The girl with birds | lost a wooden bird by the well; carves birds; you may buy her first knife | bird → carves → sells to the coast → the two lights as two birds (surprise 7) | carves one bird of both colours | the lights as she sees them: two birds, then one |
| The boy with apples | took apples; learns to graft; "a tree for every child who takes my apples" | caught → grafting → carries the beekeeper's hives → plants a tree inside the court if walls stand | keeps the orchard | he inherits the hives (fixes `bees.after`) |
| The shepherd | sick; a flock; a lamb named for you; shearing | sick → well → shearing → a lamb to the long table | the hill white with that spring's lambs | — |
| The young family | roof burned; build next door; a son with your name | fire → next door → supper → a son born in winter | the first child born under your keeping | the son "has your name", never shown |
| The potter | promised your riverbank clay; a bowl that rings; has a daughter | clay → bowl → winter fair → the bowl rings at the long table | the bowl rings at his daughter's wedding | **[new] returner:** "The bowl rings when two voices sing one note." (a hint at dawn) |
| The carter | lost a purse with a letter to his mother; blamed for the rail if you stay silent | purse or rail → cart mended → grain over the pass in winter | — | **[new] returner:** he brings what crosses the pass |
| The neighbour | fence; ox; you were short with him (`sorry`); his son married the girl of your house | fence → plough → the cow or the apology → a wedding across the fence | the two houses are one family | — |
| The rival across the river | barn burned; sent a sack | fire → sack or rebuild → one harvest table | — | **[new] returner:** rowing over with grain in winter |
| The cousin | came over the pass with you; the quarrel; the fever | quarrel → fever dilemma → (season 4) remembers the pass | — | tells the origin in season 4 if the beekeeper was never met |
| The old beekeeper | can no longer climb; his hives | hives → (season 3) returns → (season 4 day 12) the lamp | gone; his lamp hangs in your garden | **[new] returner:** where the lights came from |

The trader, headman, healer, brickmaker, travellers and newborn's family stay minor. Canon: the traveller who stayed builds the new bridge rail and cuts your name into it (ties `travellers.after` to `rail.after`).

## 4. The year's arc

Every season's days 10 to 12 already make the village eat from the store **[existing]**. Name the seasons and give each its own test **[extends]**; words only, except where marked.

| Season | Days 1–9: theme | Days 10–12: the test | Foreshadowing of winter |
|---|---|---|---|
| 1 Spring | meeting; the voices are learned | late frost: the village eats from the store | the moon's "Think of the winter."; `travellers` seed "for spring" |
| 2 Summer | first returns | the dry weeks: the well is low | the store picture; the beekeeper's "the pass closes early this year" **[new]** |
| 3 Autumn | harvest; the beekeeper returns | the early frost | geese going south over the card art **[new]**; first snow on day 12 |
| 4 Winter | the people come back | the deep winter: the village eats more **[new] (sim)**; the long table (surprise 4); the old keeper's lamp (surprise 6) | — |

**Winter as the known test.** The village needs grain (the store), wood and hands (the people who stayed). The moon has warned of winter since day 1. Winter answers both lights: the kept store matters, and so does every person let in, because they bring back what they have. The court ending already has "a long table" where nobody sits; the winter long table is where it fills.

## 5. Endings

### 5.1 The map

| Level | Ending | Read from **[existing rule]** | Light at the end **[new]** |
|---|---|---|---|
| Season | orchard | nobody wronged, nobody left, at least 8 helped | clear day |
| | open | nobody wronged, but someone left or few were helped | clear day |
| | court | no tree and no gate | moonlit night |
| | mended | walls, then at least one gate, ending on care | morning |
| | halfwalled | care, then the keeper settled behind walls | dusk |
| | tangle | wavering | mist |
| Year | orchard | three or more orchard seasons, no wall standing | **dawn**: sun rising, moon still up |
| | open | no wall ever, but not the orchard | dawn, an empty seat at the table |
| | mended | walls became gates, or the last two seasons turned to care | dawn through an open gate |
| | court | no tree and no gate all year | night: the moon over the walls |
| | walled | walls stand, and the last season settled | dusk |
| | tangle | anything else | the morning mist lifting |
| Two years **[new] (sim)** | the garden handed on | year two ends with the lamp passed to a person you helped | dawn, and a second small lantern |

### 5.2 How they connect

- **[existing]** Season endings feed the year's rule (three orchards and no walls: orchard year; ending on care with gates: mended; ending in court or halfwalled: walled). Walls carry forward until mended; a family that left stays gone until `ret.home` brings it back.
- Dawn **[new]** never changes which garden you get. It changes how the lights appear in it: apart, closer, or as one light.
- **Which choices lead where:**
  - Sun on every classic card, generous on overreach: open.
  - Sun on classics, measured on overreach, the urgent side of each dilemma: orchard.
  - Moon throughout: court.
  - Moon early, care late with gates mended: mended.
  - Either way, while wavering: tangle.

  (Matches the bots table in NOTES.md.)

### 5.3 The final revelation [new]

Every year garden ends on the same revelation, told in its own light. No ending is a verdict.

- **Dawn years** (orchard, open, mended): the two lights rise apart and meet over the middle of the garden. One line: "The moon has no light of its own. It keeps the sun's for the night."
- **Court year:** the moon over the walls; same line, then "The sun is still at the gate." The way back stays open.
- **Walled and tangle years:** the mist lifts to show both lights in one sky; same line.

## 6. Surprises

"Season S · Day N" uses slots the sim has today unless the row says (sim).

| # | Surprise | Trigger | Lands | Tag |
|---|---|---|---|---|
| 1 | The stranger comes back, changed | always | Season 2 · day 1 | [existing] |
| 2 | "You open a gate like someone who once stood outside one." | stranger treated kindly | Season 2 garden, third tap on him | [new] (page) |
| 3 | Moon's side taken: "The seed you kept is dry in the loft." The moon: "I kept it for this." Sun's side: "Your seed came back over the pass." Both end well. | `travellers` card, either side, any season | Season 4 · day 10, winter card | [new] (sim) |
| 4 | **Disabled option, unlocks later.** On the long table card (sun: "Open the store to every house." moon: "Ration it. Each house eats its share."), the third course "Call the village to one table" shows greyed out ("Too few doors are open yet.") until six people helped are in the garden. Each helped person then brings one sack. | count of people helped across the year | Season 4 · day 11 | [new] (sim) |
| 5 | **Third option.** On `wood` or `kin` in season 2 or later, a third course appears if a past kindness can carry it: "Ask the stranger. He cut wood all summer." Or: "The carter can fetch a healer." Then both people are helped. | the matching person was treated kindly | when the card is dealt | [new] (sim) |
| 6 | **Single option.** "The old keeper asks you to carry his lamp up the hill." The one course, "Carry it.", is spoken by both lights together for the first time, in fog or dawn. On the hill he tells the origin. | always | Season 4 · day 12, after winter | [new] (sim) |
| 7 | The girl carves the two lights as two birds, gold and silver. At a dawn year end they become one bird in the garden. | girl treated kindly | Season 3 · day 3; year garden | [new] (sim) |
| 8 | The man you shut out twice still leaves a sack at your gate. No line judges this. | stranger barred, then shut on return | Season 4 · day 10, news | [new] (sim) |
| 9 | The potter's bowl rings in tune with the two voices at dawn (a new chord, not the fog's single 560 Hz voice). | potter treated kindly, and dawn is high | Season 3 or 4 garden | [new] |
| 10 | The lights' true nature (5.3) | finishing the year | year garden | [new] |

**Save format.** Surprises 4 and 5 need a third course; acts are `w`, `c`, `n`, and AGENTS.md says storage formats never change. Either add an act letter `t` (old saves stay valid; an older reader refuses a new save) or redesign. Surprise 6 fits as an `n` card. A build decision.

## 7. Content plan

### 7.1 What to write next

| Priority | Work | Tag |
|---|---|---|
| P0 | The side rule (1.5), then rerun bots.mjs and check.mjs pass line 3 | (sim) |
| P0 | Rewrite the moon lines that break the moon rule (7.2), and update check.mjs pins | words |
| P0 | Name the seasons; give each season's days 10–12 test its own lines (`winter_ok`/`buy`/`short` become per-season). `deal()` puts all five hard cards in every season, so `travellers` ("frost coming"), `roof` ("harvest coins") and `wood` would land in spring: make their words season-neutral or make the deal season-aware | words + (sim) |
| P0 | Fog colour to grey-violet; the labels "The sun" and "The moon" | art, words |
| P1 | Six good-vs-better cards. First drafts, nine words at most per course: **(a)** The widow's field lies fallow. Sun: "Bring her a sack of grain." Moon (better): "Lend her sons your plough." **(b)** The fire family asks for coins. Sun (better): "Go yourself and raise the beams." Moon: "Send coins and a carpenter." Then the potter, carter, shepherd and girl, one card each | words + sim deck |
| P1 | Dawn counter and look (1.3) | (sim), art |
| P1 | Surprises 3, 4 and 6: the season-4 winter set | (sim) |
| P2 | Keeper origin lines (section 2) and the beekeeper as returner | words + (sim) |
| P2 | New returners: potter, carter, rival. The girl's second visit (surprise 7) | (sim) |
| P2 | Surprises 5, 8 and 9 | (sim) |
| P3 | Year two: same village, "the garden handed on". Replaces "Start a new village" (open in NOTES.md) | (sim) |

### 7.2 Existing lines that conflict with this bible

| Key | Now | Conflict | Proposed | Check impact |
|---|---|---|---|---|
| `fence.c` chain | "Shift it a stride his way, at night." | theft | "Leave it. Plant your rows up to it." Rewrite with it `fence.c.mask`, `fence.wall`, `later.fence.c*` (he finds your rows under his fence) | pinned in check.mjs: update the pin |
| `apples.c` chain | "Shame him at market. That stops thieves." | cruelty | "Fence the tree. Keep what is yours." Rewrite with it `apples.wall`, `later.apples.c*`, `ret.apples.hurt*` ("the boy you fenced out") | pinned: update |
| `scale.c` | "Leave it. Every trader's scale leans." | cheating | "Leave it until the harvest sales are done." | — |
| `purse.c` | "Keep it. There is no name." | taking | take the current mask line: "Keep it safe. No one has asked." Write a new mask line: "Keep it for whoever lost it." | — |
| `rail.c` | "Say nothing. The rail was old anyway." | silence that lets the carter be blamed | "Wait. Tell the headman after the harvest." New mask: "Rest tonight. The truth keeps till morning." | — |
| `clay.c` | "The brickmaker pays double. Sell to him." | a broken promise | "Ask the potter to wait. Sell this load." | — |
| `barn.c` | "Stay dry. His buyers will come to you." | profit from harm | "Stay dry. Your family needs you whole." (the old mask). New mask: "Stay home. Keep your own children safe." | pinned: update |
| `later.fence.c.c`, `later.purse.c.c`, `later.barn.c.c`, `later.rail.c.c` | "Say the wind moved it." / "Say you saw nothing." / "Say the river was too high." / "Stay quiet. It will blow over." | lies | "Leave it. Talk when he is calmer." / "Keep it until he can name it." / "Say you had your own to guard." / "Let the headman judge it." (`later.scale.c.c` is stubborn, not a lie: keep) | — |
| `kin.w` | "Your cousin. Family comes first." | the sun voicing the moon's `kin` excuse | "Your cousin. You promised him the next bed." | — (the words change, not the side) |
| `bees.after` vs `later.bees.w` | the hives went to "the boy" / "leaves you his hives" | they contradict each other | `bees.after`: "My hives went to you. You gave them to the apple boy." | — |
| `travellers.after` | "He mends the carts." | the carter also mends carts | "He built the new bridge rail." | — |
| `later.well.c.c` | EN and TR mean different things | open in NOTES.md | align TR to EN | pinned TR: update |
| `winter_*` | "Winter." in every season | the year arc | per-season test lines | — |
| `BLURRED` (art.js) | dusty rose | reads as dawn | grey-violet | browser sweep |
| `sides()` (sim.js) | per card from day 1 | the side rule | sun right while clear | pass line 3 |
| DESIGN.md | "a conscience and a temptation" | neither is evil | "two honest lights: giving and keeping" | doc |

Every new line must pass check.mjs's banned words ("good", "sin", "heaven" and others) and get a Turkish review.

## Open picks

1. **Sides.** Sun fixed at the right while clear (recommended), or keep the per-card deal.
2. **The moon's shape.** A crescent with a few stars, a full pale disc, or keep the current sparked orb.
3. **After the year.** Year two continues the same village (recommended), or a new village begins.
