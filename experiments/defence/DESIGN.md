# Body Defense campaign design (round 3, 2026-12-02)

Rows marked *(builder's)* are provisional: the owner has not spoken on them. The round 1 and 2 design is kept below
and still describes the cells, the collector and the gut lining.

## The owner's words (2026-12-02, after playing)

"Body defence, I'm glad we have somewhat of a tower defense game now. Explain what things do. Improve/extend gameplay.
Add variety, levels, things to do in between, story and scale. I like it, this should be build up to be a very nice and
long tower defense game, get advantages and disadvantages of existing games to build better informed."

What his play showed (two runs, a phone): he opened a pool of every kind on all eight spots, grew five times, called
every wave early, steered the collector with taps, lost ten of 22 tissue in wave 4 and the run in wave 6 of 8 to plain
bacteria and viruses. Nothing on screen had told him what a kind is for, what growing gives, what the signal costs or
what a called wave brings. A scripted player built from that record (`spread` in bots.mjs) reproduces it on the round 2
rules: 0 wins in 30 seeds, wave 6.3 reached, 66 protein carried home (his: 63), tissue 20 to 11 in wave 4.

## Target table

| His word | What the player decides or learns | Round 2 | This round |
|---|---|---|---|
| Explain what things do | Before spending: what this kind does, what it is good and weak against, what growing gives against opening another, what the signal burns. Before a wave: what comes and where. After a loss: what leaked, where, and what stops it | Nothing | A card above the field for whatever is chosen (a moving picture, one line, good against, weak against, real numbers); a first tap on a kind previews it with its ring, the second buys; the signal shows its zone and the tissue cells it will burn; the next wave's kinds, counts and gaps are drawn at the gaps and in the tray; hold on anything to inspect it; the end card names the leak and the answer; a field guide fills as things are met *(builder's)* |
| Improve/extend gameplay | More decisions than "which kind where": a branch at the second growth, order along a path (mark before you bind), a cell that makes its neighbours faster, a rhythm to time the signal against | 3 kinds, 2 grows, 1 signal | Branches from site 2, the helper cell from site 3, capsules that need a mark first, the breath *(builder's)* |
| Variety | New cells, pathogens and site rules, each with a counter that can be found on the screen | 3 cells, 3 pathogens, 1 map | 4 cells, 6 branches, 5 pathogens, 3 maps, 2 site rules |
| Levels | A campaign of sites, each a different map and rule, difficulty reading one gradient | 1 | 3 built of 6 planned for the tissue rung |
| Things to do in between | A place between sites with choices that carry forward and can be undone | None | The marrow: one remembered trait (two later), free to change before any site; three marks per site for three different ways of holding it *(builder's)* |
| Story | Someone to care about, told in a few lines | None | One child's day; the oldest memory cell speaks two lines before a site and one after *(builder's)* |
| Scale | Sites build to an organ, organs to a body; a held site keeps itself and feeds the next | A locked label | Marks on a held site send protein to the next site (drawn as the supply line on the map); the organ rung is shown locked with what it will be *(builder's)* |
| Long | Hours across sittings, new things arriving steadily | 7 minutes | About 30 to 40 minutes for a first pass of three sites, more for all nine marks. Not hours yet |

## Campaign plan *(builder's)*

Three rungs of the owner's ladder are planned as play: tissue, organ, body. Only the tissue rung has sites this round.

| # | Site | Map | Arrives here | Its counter | Third mark |
|---|---|---|---|---|---|
| 1 | Gut lining | Two paths that cross (the round 2 map) | Eaters, rushers, markers; bacteria, viruses, the fungus; the signal from wave 3 | Round 2's | Lean: held with five pools or fewer |
| 2 | Airway | One long path with three bends | The **breath** (pathogens surge on the in-breath and stall on the out-breath, a 12 s rhythm drawn on the path); **capsules** (a slick coat: rushers slide off and eaters cannot grip until a marker's puff strips it); **branches** at the second growth | Markers upstream of the cells that kill; signal on the in-breath | Calm: held with at most 1 tissue lost to inflammation |
| 3 | Skin (a scraped knee) | Three gaps that close one by one as the wound knits (after waves 3 and 6) | **Clusters** (a clump that a rusher's burst breaks into three small ones; an eater digests it whole); the **helper** cell (no attack: pools inside its ring act faster, with no burn) | Eaters for clusters; a helper where rings overlap; build for the gap that stays open | Clean: held with no tissue cell scarred |
| 4 | Gum | One path with two bends, a film patch over each (the second forms after wave 3) | **Film**: what walks under a standing patch cannot be touched and mends itself | An Eater pool in reach of the patch peels it; nothing else does | Bare: film stood for at most 30 s of the waves |
| 5 | Eye | planned | Almost no tissue to burn: the signal is nearly forbidden | planned | |
| 6 | Tonsil | planned | The rung's exam: every kind, and the first look at the organ | planned | |
| | **Organ rung** (locked, explained on the map) | The lymph node: the three or more held sites are its inlets | A held site keeps itself; you teach new cells from what the sites learned | | |
| | **Body rung** (named only) | | | | |

Difficulty: one gradient (`GRADE` in sim.js, kit `gradient`), read at `site.base + wave`. Site 1 starts at 0, sites 2
and 3 at 1 (planned 3 and 5; see "As built"), and late steps are small; what
makes a later site harder is its rule and its new pathogen, not the scalar (principle 1). Site 1 is now the teaching
site: the spread plan must be able to hold it.

Marks: every site has three. **Held** (won). **Whole** (won with at least 60% of the tissue). The third is the site's
own (table above). A run that used the second chance (below) earns Held only. No mark needs a wave called early.

### Branches (from site 2; on site 1 the second growth is branch A, as in round 2)

| Kind | A | B |
|---|---|---|
| Eater | **Pair**: a second eater | **Glutton**: one eater that digests twice as fast, does not rest, and stops the fungus in its grip instead of being dragged |
| Rushers | **Swarm**: six cells, fast regrowth | **Net**: four cells; each one that binds leaves a net for 3 s that halves the speed of pathogens in it |
| Markers | **Rapid**: a puff every 0.8 s | **Cloud**: a puff every 1.1 s that also tags everything within 28 units of its target; tags last 5 s |

## Between sites: the marrow *(builder's)*

The map shows the child's outline with the sites on it and the supply line between them. Under it, the marrow: a row
of traits, one slot (a second at five marks). Pick before any site; change freely; nothing is spent.

| Trait | Effect | Opens |
|---|---|---|
| Quick marrow | Rushers regrow 25% faster | Site 1 held |
| Patient eaters | Eaters rest half as long after a meal | Site 1 held |
| Keen markers | A tag lasts 5 s (3 s) | Site 1 held |
| Cool head | A signal burns 40% less tissue | Site 2 held |
| Deep pockets | The collector carries 4 (3) | Four marks |

Supply: each mark on the site before sends +1 starting protein (at most +3). Nothing else carries: protein, pools and
in-run memory start fresh at every site. The baseline (no trait, no supply) must hold every site.

## Story (Round 7)

Mira spends one day moving from the market to school, the mulberry tree, dinner and bed. Five opening cards show Mira
and the plum, introduce the oldest cell in her bone marrow and the memory the player directs, then show the vessel at
the end of each path and what a leak costs. The last opening card moves into the gut lining.

| Place | Before play | After a hold |
|---|---|---|
| Gut lining | Germs from the plum have two paths and leave protein the collector can bring home. | The first attackers leave something useful. Mira's classmate draws a breath. |
| Airway | A sneeze brings coated germs. Mira's breath changes their speed. | The cells find places to work through the breathing cycle. School lets out. |
| Scraped knee | A branch breaks. The scrape has three openings that close from the edges. | The cells hold the remaining opening as the edges draw closer. A tooth moves at dinner. |
| Gum | Mira loses her tooth. Germs shelter under a thin film an Eater can peel. | The gum holds. Mira puts the tooth in a cup beside her bed. |
| Eye | A speck gets into her eye. Tears can change a germ's path. A Marker can keep it on its route. | The cells hold both paths and Mira can leave her eye alone. |

A loss gets one short card that gives the player time to try again. The final hold continues into Mira falling asleep.
Her knee still needs time to heal. The player keeps the day's memory for her cells. Both languages follow the same
sequence. Story cards can be skipped or turned off. Story on the map and in the field guide can replay the opening.

The field guide adds a short memory of Mira's day to selected cells and germs after the player meets them. It uses the
guide's existing discovery state and adds no unlocks or campaign fields of its own.

## Wildcard: a second chance

When a site is lost, the end card offers "Try wave N again": the run goes back to the moment that wave began (pools,
protein, tissue as they were). A run that used it can earn Held, not the other two marks, and the card says so before
the tap. Setting `retry` (on, off), default on. Why: the genre's known complaint that a late loss costs the whole
level; here a first-time loss in wave 6 costs one wave.

## What was taken from the blind design, and what was not

A second model designed from the premise and the play digest alone. Shared core: preview before spending, a campaign in
three tiers, marks that feed the next tier, short narration by a cell, traits picked between levels.
Taken: its breathing rule for the airway (mine was a plain speed rule), an armoured pathogen that needs a tag first, and
flashing the tissue a signal will burn. Not taken: eighteen levels named up front (three are built; the rest are a plan);
permanent memory tiers earned by kills (a grind that replaces placement); a pathogen that wipes learned memory (it
punishes the one thing that visibly grows); a cell that banks protein (the collector's job); a hold to guard the wave
call (he calls on purpose: show him what it brings instead); a 0.75x pace.

## Genre lessons used (written generically)

One new idea per site with its counter shown in its first wave; every cell a role and a blind spot; branching growth
that changes the drawing; the whole board on one screen; inspect anything for real numbers; a wave preview; calling
early is optional and never needed for a mark; between-level upgrades are few, sidegrade-shaped and free to change; the
map and a guide carry story and biology, never a text wall; no streaks, timers or pressure.

## First slice and pass lines (written before building; bands that can fail)

Sim lines run in Node over seeds 1..N (bots.mjs, check.mjs). Page lines run in a headless browser (walks/).

- **L0. Old runs.** Two real `defence:run:v1` saves made by the round 2 code (fixtures/round2-lock.json) load, continue
  under the round 2 rules and end exactly as they did there; seven bots x ten seeds give the round 2 results bit for
  bit under `classic`. Known bad: the new wave table in place of the old must break it.
- **L1. Do nothing loses every site, every seed. Tap one thing** (open one pool, never touch again) loses every site
  and earns no mark.
- **L2. The spread plan** (his play) on site 1: wins 40 to 85%, keeps at least 20 points less tissue than the sensible
  plan, earns neither Whole nor Lean. On site 2 without growing it wins at most 25%.
- **L3. The sensible plan** wins at least 90% on each site with no trait and no supply.
- **L4. Sites differ.** Site 1's plan carried to sites 2 and 3 keeps at least 10 points less tissue than each site's own plan.
- **L5. Every kind has a job on site 2 and 3**: the site's plan with one kind swapped away keeps at least 5 points less.
- **L6. Branches are a band.** For each kind, on sites 2 and 3: A against B on the same seeds differ by at most 15
  points of tissue, each beats the plan that stops at one growth, and for at least one kind the better branch differs
  between the two sites or the two are within 5.
- **L7. Capsules.** Site 2's plan with markers moved downstream of the rushers keeps at least 10 points less.
- **L8. Clusters and the helper.** Site 3's plan with its eaters swapped for rushers keeps at least 5 points less; with
  the helper swapped for a fourth attacking pool it keeps 0 to 12 points less (the helper pays, in a band).
- **L9. Traits are a band.** On each site each trait keeps 0 to 12 points more tissue than no trait; no trait is best
  on all three sites by more than 3 points.
- **L10. Supply is a band.** Three marks of supply add at most 12 points of tissue; without it L3 still holds.
- **L11. Marks.** On each site: Held, Whole and the third mark are each earned by some scripted plan on at least 30% of
  seeds; the spread plan earns only Held; no plan calls a wave early to earn one.
- **L12. Second chance.** A retried wave starts from exactly the state saved at that wave's start; a retried run cannot
  earn Whole or the third mark. Do nothing with a second chance still loses.
- **L13. Campaign save.** New key `defence:campaign:v1`; a broken or other-version value is refused and play starts
  fresh; a held site, its marks and the chosen trait survive a reload; `defence:run:v1` is never written with a new
  shape.
- **L14. The round 2 lines** 1, 3, 6, 7, 8, 9, 10, 11, 12 still hold on site 1. Lines 2, 4, 4b and 5 are measured and
  reported; if softening site 1 for L2 moves them, they are restated on site 2 (where the difficulty now sits) and the
  move is written in NOTES.md.
- **P1 (page). First minute.** Fresh storage: Play goes straight into site 1; the story lines never cover a niche; a
  first tap on a kind shows its card and ring and spends nothing; the second tap buys.
- **P2 (page). Inspect never eats a steer.** A hold on a pathogen shows its card and the collector's resting spot is
  where the finger is.
- **P3 (page). Layout.** No scroll in play and nothing outside the screen at 320x568, 390x844, 768x1024, 1280x720 and
  844x390, English and Turkish, with the card open.
- **P4 (page). The loss card** names what leaked and one answer; the win card shows the marks; the map shows the next
  site open after a win and the trait row.

## 0.3.3 as built (2026-12-03; bands, tables and dropped tries in NOTES.md)

The airway is winnable by the person who lost it. No new place, drill or wildcard. Source: a cold player who filled
seven spots with no Eater, met the fungus at wave 7 with no spot free and 76 protein unspent, and lost the second
chance on the same board.

- **Threats before the first build.** Each place opens with a card (after the two story lines, while the first wave
  waits): every pathogen it sends, the wave that first brings it and the pool that answers it, and "Fungus: only an
  Eater stops it. Keep a spot for one." (`explain.brief`). It is a card in play, not a screen before play: the kit's
  phone check needs Play to start play. During each calm the wave chips show the next wave and, on a dashed "then"
  plate, every kind the wave after it brings that the next one does not (`explain.ahead`). The status line names a
  threat that has no answer yet and the wave it comes in; the glowing spot's card says which kind it asks for and why.
- **Change or sell a pool** (`sim.js`: `sell`, `swap`). A sale gives back half of what the pool cost (opening and
  growths), rounded down. A change costs what the same pool of the new kind would, less that refund; size and branch
  stay. Both at any time, both always two taps (the first says the price). A spot's signal wait outlives a sale. A
  change does not count as a pool opened (Lean); a sale and a new pool does. A run begun under rounds 1 and 2 has
  neither. On a full board with a threat in sight and no pool of its answering kind, the screen names the pool to
  change and the price (`explain.change`). With every pool full and 10 protein or more the status line says what the
  protein is for.
- **A second chance can be re-planned.** It begins 20 s before its wave (it was 8), and a card repeats what the loss
  card said to change.
- **Signal taught by doing.** On the gut, from the wave the signal opens, as soon as two pathogens stand in a pool's
  ring: the pool is ringed, the card says what a signal does and that it costs tissue (the number on the button), and
  the game stands still until the signal is given, 20 s at most, once per run (`explain.guide`). The button's small
  line is the price in tissue, or "first is free".
- **Loss cards that can be acted on.** Every line is chosen from the board the run ended on (`explain.advise`,
  `explain.doable`): never "grow" what is full, never "open" with no spot free; then it says which kind to change a
  pool to, or to signal. The breakdown sums to the tissue lost (`explain.losses`). A fungus that came through with no
  Eater standing is named first.
- **The marked growth.** Where the second growth is a choice, the screen marks one and says why (`explain.branchFor`):
  the Cloud when a wave still to come brings eight or more capsules or viruses, the Glutton when a fungus is to come.
- **Economy.** First aid lives on the gut only. On the airway and the knee the collector's ring is 250 (the whole
  path), so income is earned, not given, and nothing a band rests on differs between "aid on" and "aid off". The
  airway's waves are the 0.3.2 ones; the knee's waves 5 to 9 are about a fifth larger.
- **Broken items.** KNOWN keeps clear of the pause button and of the wave legend; a pool that cannot be afforded says
  what it costs and how much is missing; the pause card opens the field guide and Back returns to the paused run.
- **Plain words** (both languages): the count on a taken cell and why a scar costs 4 tissue (said once, when the first
  cell is taken and when the first scars), the collector's ring, the gut's win line, the marrow's title, what the
  marks send ahead.
- **Saves.** Keys and formats are unchanged. A run may now carry `cool` (the signal wait of a sold pool's spot), an
  optional field; saves of 0.3.2, 0.3.1, 0.3.0 and round 2 load (fixtures/).

Fix round (2026-12-03, before the merge; the table is in NOTES.md): calling a wave early takes two presses. The build
bar has four fixed places (Eater, Rushers, Markers, Helper). The calm a second chance adds feeds nothing. A second
chance is not offered when that wave would begin below the place's `floor` (sites.js): the place's start is. The
knee's opening card and a line one wave ahead say which gap closes. The top bar counts the tissue signals have burned.

## 0.3.2 as built (2026-12-02; ledger, tables and dropped tries in NOTES.md)

The step from place 1 to place 2. No new place and no new system.

- **The airway and the knee pay a newcomer.** The collector's ring is 170 on both (it was 110), and the collector
  carries as in `col [1.4, 3, 20]`. On the airway the board names a resting spot from which every tissue cell is inside
  the ring; a ghost ring shows it once, at wave 0 of a place never played. First aid counts growths on the airway only:
  in waves 1 to 4, ten seconds with nothing affordable (a pool while a spot is free, else the cheapest growth) tops
  protein up to that price. Airway waves 6 to 8 each carry one more of each kind, so the place still asks for a plan.
- **Nothing is fed while the first wave waits** for the first pool. The first wave comes at least 12 s after that pool.
- **Advice before the loss.** The pre-wave chip of a kind no pool can stop on its path is ringed, next to the existing
  warning card; the breath line says what the breath is for.
- **Own tissue.** A place says its tissue at its start ("Airway: 22 cells") and under the tissue bar ("of 22").
- **The signal.** The button reads "Signal" with "hold" beneath (or "hold · first is free"), fills while held and fires
  when full at 0.8 s. A short tap says "Hold the button to signal". On the gut from wave 4, three pathogens inside a
  pool's ring bring the lesson card (before: four, which a newcomer could miss until wave 8).
- **Taps.** A tap on open ground with a card or a panel open only closes it. With nothing open it moves the ring, and
  the ring is drawn travelling to the new spot. The top card pushes the wave chips down; it never covers them.
- **A taken cell** shows seconds until it scars, and dashed lines to the eater pools that reach it. Its card says the
  time, the cost, and whether an eater reaches it (or which spot would).
- **Win card:** "Choose from the marrow" when a trait is new or a slot is empty.
- **Storage.** No key or format changed. The campaign is re-read and joined (marks, best, plays, guide only add) at
  every write; one this build cannot read is never written over without a second, warned tap. An old tab's round 2 run
  is only cleared by the page that continued it. A second chance never starts below 0 protein, also from a checkpoint an
  older build stored. A pool order with a spot that is not a whole number is refused.

## 0.3.1 as built (2026-12-02; ledger, tables and dropped tries in NOTES.md)

- **The gut is the teaching place.** Wave 1 waits for the first pool, one spot beats, the collector gathers on its
  own, the marrow tops protein up to 4 when nothing is affordable for 8 s in waves 1 to 3, the first signal is taught
  in the level and burns nothing. It has 32 tissue and gentle late waves. A cold bot holds it on 90% of seeds. Its
  depth lines moved to the airway and the knee; on the gut eaters alone still hold, and never signalling is best.
- **Marrow traits are trades.** Quick marrow: rushers regrow 25% faster, eaters rest 30% longer. Patient eaters: half
  the rest, rushers regrow 15% slower. Keen markers: tags last 5 s, puffs come 18% less often. Cool head: 40% less
  burn, signalled cells work 30% faster, not 100%. Deep pockets: 3 more protein at the start and bigger
  loads, the collector walks 10% slower. Runs continued from rounds 1 and 2 keep the old traits without a cost.
- **A signal is right on the airway.** Its last wave ends with a surge. Never signalling keeps 53% against 74%, and
  one signal on the last wave still earns Whole and Calm. On the gut and the knee a signal still costs more than it
  saves (open).
- **Calling on top of a wave.** From the airway on, once a wave has all walked in, the next can be called for 4
  protein. The status line names it as a risk. No plan needs it for a mark.
- **Net and helper.** A net's slow multiplies with a tag (a quarter speed). The helper adds nothing to a pool that is
  signalled.
- **Not built this round:** place 4 and the 15-place mechanic schedule (D1), the one-wave drill (D2), the wildcard
  behind a setting (D3), sent-ahead protein as something visible (C6).

## As built: where the build left this plan (2026-12-02; numbers and reasons in NOTES.md)

- **Difficulty bases** are 0, 1, 1 (not 0, 3, 5): at 3 and 5 every plan lost the knee by wave 3. Later sites are harder
  by their rule, their new pathogen and denser late waves, not by the scalar.
- **L4 is dropped.** Spot numbers do not carry between maps, so "site 1's plan on site 2" measured nothing.
- **L2, site 2** is restated: the spread plan wins at most 25% without growth, and with growth keeps at least 10 points
  more. **L9** is restated to -10 to +12 points per trait (a fixed plan with a trait can keep a little less: the plan's
  order was searched without it). **L10** is restated to -3 to +12. **L11's** early-call clause is restated: calling
  every wave early adds at most 5 points. These are moved lines, not met ones.
- **Patient eaters** rest half as long (not "do not rest": that kept 14 points more on the knee, outside L9).
- **The third mark on the knee (Clean)** needs eaters by the two tissue cells nearest the vessel; the plan that keeps the
  most tissue does not earn it. The `clean` bot is the evidence that it can be earned.
- **Names**: cards use plain names (bacteria, virus, fungus, eater); scientific names of cells are only in the field
  guide. Setting `names` (on, off) hides the names on cards.
- **A wave-1 loss has no second chance** (there is no calm before it to return to); the card offers Play again.
- **The wave preview** is drawn at the gaps during every calm (kinds and counts), not in the tray.

---

# Round 1 and 2 design: the first slice (2026-11-30)

Source: the owner's own idea, catalogued in `docs/ideas/pkm-scan-2026-11-30.md` as B1 (Body Defence), B2 (small to
big) and G7 (unbuilt mechanics), and the owner's 2024 prototype (read for intent only; it ended on an unfixed error and
none of its code is used). His plan: a ladder of levels from molecule to biosphere, started in the middle; you win a
level by automating it, finding an optimum or beating a set difficulty, and how well you did carries up the ladder.
His own design for the tissue level: pools where immune cells shelter and sally out, one slow collector cell that
follows the pointer and carries protein drops home (it replaced fiddly click targets), cells that die when they bind
a pathogen, upgradable pools with a visible range.

His standing taste (same catalogue): thoughtful, not twitchy; deep inside, simple outside; no win by bored clicking;
show, don't name; slow, embodied actions over instant ones; rules and visuals agree (an enemy that loses health looks
smaller); no scroll on a phone; key numbers always visible; more speed.

## Tone and care

Biology that is plausible and drawn kindly: round cells, soft colours, no blood, no gore, no fear. No health advice
and no medical claims. Cells and pathogens are not named on the play screen; they are shown. Words such as
"macrophage" appear only in an optional "what you saw" line after the run.

## The slice: one rung, the gut lining

One level, eight waves, one clear win, about 5 to 10 minutes.

**The field** (portrait, one screen, no scroll). Top: the gut's open side, where pathogens arrive through two gaps in
the lining. Two paths wind down through the tissue to a vessel along the bottom; they pass close at the middle. Beside
the paths: eight **niches** (fixed spots, big targets) where a pool can be opened, and four **tissue cells** that feed
you protein while healthy. Near the bottom centre: **home**, where protein is stored.

**Protein.** The only currency. Drops appear where a pathogen is cleared and, slowly, beside each healthy tissue cell.
A drop shrinks as it fades (30 s). Drops count only when carried home.

**The collector.** One slow cell that drifts after your finger (touch or hold anywhere that is not a niche). It picks
up drops it touches, carries up to three (you see them on it), and unloads at home. It is the only way protein comes
in. Where to send it, and when, is the main moment-to-moment choice: the front pays more and is far away.
Round 2: the spot you set is a resting spot. The collector goes home on its own when it carries three, and picks up
drops within 40 units of its resting spot by itself, so a player re-aims every few seconds instead of every half second.

**Pools.** Tap a niche to open a pool of one of three kinds; tap a pool to grow it (twice). Each pool shows its range
as a ring that widens when it grows (round 2: bright for the chosen pool, faint for the others only while a niche is chosen).
- *Eaters* (macrophage-like): one or two big slow cells that sally out, hold a pathogen and digest it (it shrinks in
  their grip), then return. They never die. They also clean infected tissue cells. Slow, sure, few.
- *Rushers* (neutrophil-like): small fast cells that dash at the nearest pathogen and die when they bind it, in one
  burst. The pool slowly grows new ones. Strong against crowds of bacteria, weak against the big fungus.
- *Marker cells* (B-cell-like): stay in the pool and send out antibody puffs that stick to pathogens: a marked
  pathogen moves at half speed and takes half again as much damage. Puffs clear free virus particles outright.
  Round 2: only puffs can catch a free virus particle (eaters and rushers cannot), so markers have a job no other
  kind does.

**Pathogens.**
- *Bacteria*: rods that walk the path. The workhorse.
- *Viruses*: tiny fast particles. One that passes a healthy tissue cell slips inside and hides, where nothing can
  reach it. The cell swells and turns, stops making protein, and every few seconds lets out a new particle onto the
  path. This is **node infection** (G7): the cell stays taken until an eater cleans it.
- *Fungus* (from wave 7): one big slow blob. Rushers barely scratch it; it needs eaters and markers together (G7's
  boss that needs several cell types). Round 2: an eater that holds it is dragged along at half speed instead of
  stopping it (health 220, was 300; costs 3 on reaching the vessel, was 5).

**Cytokine signal** (G7), from wave 3. Tap a pool, then hold its signal button (it fills over 0.7 s; letting go early
cancels). For 12 s every pool near it runs hot: cells move and act faster, rushers regrow faster, and the swelling
holds pathogens back. The cost is **inflammation**:
while a zone burns, your own tissue loses health, and the collector wades through it at half speed. One signal per
pool every 20 s. A hot zone at the right moment turns a wave; a hot zone always is a slow burn of your own body.

**Memory** (G7). Each kind of pathogen cleared in this run teaches your cells: damage against that kind rises
(1 + 0.6 × kills / (kills + 8), so about 1.3× after 8 and 1.45× after 24). Shown, not named: a pathogen your cells
know wears a bright outline, and three small marks in the top bar fill as memory builds.

**Tissue health.** One number, 22 at the start (30 in the first draft; lowered in tuning, see NOTES.md), shown in the top bar and as the lining's colour. A pathogen that
reaches the vessel costs 1 (fungus 3). Inflammation costs while it burns. At 0 the run is lost.

**Teaching by showing.** On the first screen a bacterium already waits at the gap, the niches pulse, and you hold
enough protein for one pool. The first wave comes after 15 s whether you act or not. Wave 1 is five bacteria on one path
only, at 0.4 health and 3.4 s apart (round 2), so a first pool of any kind holds it alone; wave 3 sends viruses down the other path past a tissue cell so the hiding is seen; wave 7's fungus walks past
rushers that bounce off. The first-time hand points at a niche; there is no text wall.

**The end.** Win: all eight waves cleared with tissue left. The result card shows what you kept (tissue %, cells
spent, protein gathered, inflammation caused, which pathogens your cells learned, time), a "what you saw" line that
names the cells, and the ladder (molecule … biosphere) with this rung lit and the next rung, the organ, drawn locked
and labelled "not built yet". Nothing behind the lock is invented. Loss: the same card with the wave reached.

**Choices stick.** Leaving saves the run where it is (`defence:run:v1`); coming back continues. Starting over is a
separate menu button.

## Words, look, kit

English and Turkish through `kit/i18n.js`. Drawn on a canvas in code (`art.js`). Sound and motion for every action
through `kit/audio.js` and `kit/fx.js`. Settings through `kit/settings.js`: hints on/off, speed 1× or 1.4× (he asked
for more speed; 1× is the recorded default). First-time hand through `kit/hint.js`. Lab records through
`lab('defence')` and `kit/home.js`. Difficulty scalars (pathogen health and speed per wave) read one gradient from
`kit/curve.js`; memory uses `share` from `kit/econ.js`; the collector's drift uses `follow` from `kit/feel.js`.

## Pass lines (written before tuning)

Bots in Node drive `sim.js` with a player's inputs only (open, grow, signal, aim the collector), at most one decision a
second, and pay the collector's travel time. Every bot except do-nothing uses the same competent collector.
Seeds 1 to N: bots.mjs takes N (40 for the table in NOTES.md), check.mjs defaults to 30.

1. **Do nothing loses**: the idle bot loses every seed.
1b. **Relaxed steering** (round 2): the sensible plan re-aiming the collector only every 2.5 s wins at least 80%.
2. **Random placement loses most seeds**: random kind, random niche, random timing (same collector): wins at most 30%.
3. **A sensible mixed plan wins**: wins at least 90%.
4. **Depth**: each single-kind bot (same niches and spending as the mixed plan, one kind only) wins at least 30
   points fewer than the mixed plan, and keeps at least 15 points less tissue on average.
4b. **Every kind has a job** (round 2): the sensible plan with any one kind swapped for another (six swaps, plus
   markers to rushers without signalling) keeps at least 5 points less tissue and wins no more.
5. **Binding death matters** (round 2 form): deathless rushers would add at least 15 points of tissue to the sensible
   plan. With `--mutate=nobind` this line fails. (The first form, "line 4 fails with deathless rushers", stopped
   being true once only markers catch viruses: rushers alone lose either way.)
6. **Inflammation is a real cost**: a bot that signals whenever it can keeps at least 5 points less tissue than the
   sensible plan, which signals only for a crowd or the fungus. With `--mutate=noinflame` this line fails.
   Added in tuning: the sensible plan also keeps at least 5 points more tissue than the same plan never signalling,
   so the signal is a choice and not only a trap.
7. **Memory pays**: the sensible plan keeps at least 3 points more tissue with memory than without, on the same
   seeds. With `--mutate=nomemory` this line fails.
8. **Node infection bites and can be answered**: a plan without eaters (round 2: eaters swapped for rushers, which lasts the whole run) spends at least twice the infected-cell
   seconds of the mixed plan; a hidden virus is never hit.
9. **The collector matters**: the mixed plan with an idle collector wins at most 10%.
10. **Run length**: the sensible plan's run lasts 5 to 10 minutes at 1× (an estimate from sim ticks; a person also
    spends time choosing, which the bot does not).
11. **First choice inside 20 s**: a pool is affordable at second 0 and the first wave starts at second 15 (by
    construction in the sim; the browser check reads the time of the first build).
12. **Gradient**: `gradient.problems()` is empty out to wave 8 at both speeds.
13. **Save**: versioned key `defence:run:v1`; a run saved mid-wave and restored finishes exactly like one that was
    never saved; an unversioned or other-version save is refused.
14. **Layout**: no scroll and no overlap at 320x568, 390x844, 768x1024 and 1280x720, in Chromium and in Playwright
    WebKit with iPhone emulation, English and Turkish.
15. **Feedback**: every action (open, grow, signal, refused tap, pick-up, unload, wave, win, loss, menu buttons) is
    answered with a sound and a motion (the `fx` log in the page state shows each).
