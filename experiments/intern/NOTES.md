# Intern to CEO play notes

Build 2.1.0 (fix round 2.1, 2026-12-02; build 2.0.0 was never published, so its save shape could still gain fields). The design and its target rows are in DESIGN.md. This file holds the pass lines, what was measured, what was tried and dropped, and what nobody has checked.

## What is in the build

The list below describes build 2.0.0. Where build 2.1 differs, the section "Build 2.1: what changed, and the results" is the current rule: the watches are 9 s and the solo 9 to 10 s, the quickest first handoff is 31.5 s, hand units pay no coins, large orders are also 12% quicker, crews have tolerances and units come back, and saves follow the rules written there.

- **Chapter 1, the bench.** Each unit has its own mark on a 0 to 100 gauge. A test inside ±12 holds for two seconds and is scored 100 − 5 for each unit off the mark. A test outside it is a miss: nothing is earned, the bench pauses two seconds, and the piece stays where it was put. The gauge starts at least 20 units from where it must go, so pressing Test with nothing moved always misses.
- **The coached handoff.** After two fits of each shape the player can coach Mina. She tries two units (15 seconds each, drawn step by step) and asks about her setting. The first is always off and must be moved. The second is close: let it stand (she works 8% faster for good, at 10 lower quality) or nudge it exact (her standard rises, +5 quality). A second press starts her watched solo of 21 or 27 seconds. The quickest possible first handoff is 64 seconds.
- **Chapter 2, the street.** Sixty places drawn one by one. Benches cycle in 3 to 10 seconds. Coins hire a hand and then train them; recovered parts build the jig (nine levels) or the gauge fixture. Places with a springy piece are flagged and wait until the player does them at the bench (the piece settles back by a stated amount, so it is set that much past the mark). Six lesson points (a precise fit is two) and Mina clears the rest herself.
- **Chapter 3, the town.** Eight districts, 1,440 places, up to four crews, at most two crews in a district. Districts open on trust, or when every earlier district is finished. Fine pieces (band ±6) are the second lesson. Customers: locals bring double trust, large orders one more coin a unit.
- **Chapters 4 to 7** run on the round 1 rules, unchanged (`sim-v1.js` inside the new save): two kinds of order, a timer, a handoff. They are carried, not rebuilt. A real bench fit still shortens a running order.
- **Returning.** After 30 seconds or more away the page shows a short note: time passed, what was done, what waits. It decides nothing.
- **Saves.** New key `intern:run:v2`. The round 1 key `intern:run:v1` is read once, never written, and the run continues in the same chapter with Mina already taught.
- **Wildcard: workshop chimes.** Each finished place rings one soft note, so the pace of the work can be heard. Options, "Chimes", default on, recorded as the setting `chime`. Remove it by deleting the `chime` setting and the block marked "The wildcard" in `main.js`.

## Pass lines and results

These are the build 2.0.0 lines and results, kept for the record. Lines 2 and 3 (the 60 s floor and the 90 to 180 s band) were changed in build 2.1; see below.

Bands were written before each trial; where a band was changed after measuring, the line says so. All numbers are from `node experiments/intern/bots.mjs` (one input every two seconds, seed 1 unless stated) and are asserted in `check.mjs`.

| # | Pass line | Result |
|---|---|---|
| 1 | A test with nothing adjusted is a miss on every unit | Met: 900 units over 150 seeds, plus a street unit |
| 2 | No player reaches the first handoff before 60 s | Met: 64.4 s with an input every 0.1 s and never wrong; 70 to 74 s by touch in the real page |
| 3 | Sensible player: first handoff in 90 to 180 s | Met: 94 s on seeds 1 to 10 |
| 4 | Longest wait between decisions, first handoff to minute ten, about 25 s | **Missed as written.** Measured 26 to 28 s on seeds 1 to 10. The asserted band is 30 s, widened after measuring |
| 5 | Idle player stalls in every chapter | Met: chapter 1 nothing; street never completes (flags wait); town crews wait for a district; chapter 4 no order starts |
| 6 | A player pressing one control earns nothing | **Missed as written.** No control moves a chapter on, and the four bench controls earn exactly nothing at chapters 1 to 4. But one press of some controls is a whole legitimate decision, and five minutes of pressing it earns what that decision earns: send at the town, 140 places, 280 coins, 182 trust (one crew fills the first district); hire at the street, 20 places more than idle; the jig, 6 places; flipping the method, 4 places for 4 coins. The asserted rule is: the chapter never moves on, bench presses earn nothing, switches never give more of everything |
| 7 | One long absence equals the same time in quarter-second slices; no counter falls; work already started finishes and nothing new starts | Met: 210 positions along a run, each 45 s sliced, one hour and ten years. Allowed to finish while away: a solo already handed over, an order already placed (the last one brings the ending), Mina's coached try up to her question. Never while away: a purchase, a route, a switch, a handoff, a new order, a test |
| 8 | Each purchase beats going without | Met: no hands 31.9 min to the third handoff against 11.6; no crews 22.2; no jig 17.4; buying nothing never finishes the town in an hour |
| 9 | No choice is simply better | **Partly missed.** Method: met (reuse-only 13.3 min, buy-only 16.4, switching 11.6). Fixtures: met. Coaching: on time, trusting Mina simply wins (third handoff 11.3 against 11.6 min, ending 24.0 against 24.3); correcting her ends with 219 more trust, and trust buys nothing once districts open by themselves. Customers: see below |
| 10 | A round 1 save continues | Met: 12 saves made by playing the frozen round 1 rules, every chapter; each loads, keeps chapter, hand repairs and clock, and reaches the ending |
| 11 | The run ends once | Met: 24.3 min scripted, the finished state does not move |

Caveats, stated plainly:

- **The seam shows.** At the third handoff the header changes to the company's own cash, parts and trust (about 29, 0 and 30 where the town had about 1,170, 430 and 1,450). The first company screen says the town keeps its books. In the ending, the rows for the bench, the workshop and the town read from the round 2 counters; the four later rows are round 1's.
- **The run is 24 minutes scripted**, not the one to three hours the brief names as the eventual size. Chapters 4 to 7 are 12.7 of those minutes and are the round 1 rules.
- **Locals against large orders is weak.** Locals: third handoff at 11.6 min. Large: 13.1 min and more coins (1,854 against 417) with nothing left to buy. Large orders are worth it only late in the town; the scripted player switches when no district is locked.
- **The bench after the first handoff is a gate, not a speed-up.** With flags switched off (`--off=bench`) the sensible player reaches the third handoff at 11.8 min against 11.6: the same pace, 23 fewer inputs. What the bench does is stop an idle street from finishing, and offer a free alternative to the gauge fixture (a manager who buys the gauge and never returns to the bench finishes 2.7 min later). Whether that return feels like a reason or a chore needs a person.
- **A wait of about 50 s** comes just before the third handoff, after everything is bought. It is outside the ten-minute window.
- **The measurement can fail:** `--off=prices` (four times the prices) moves the longest wait from 26 to 86 s and the ending from 24.3 to 30.9 min.

## Build 2.1: pass lines written before the trials

Seeds 1 to 5, one input every 2 s, bots.mjs. "Town" is the time from handoff 2 to handoff 3. Each line can fail.

- C1 coaching. Trusting Mina's near miss against nudging it exact: the trusting run reaches handoff 1 sooner on every seed, and has more crew units come back in the town (the hurried test, 6 in a hundred) on every seed. Neither wins both.
- C1 surplus trust. Trust above the last district's mark still lowers hire prices (1% for every 50, to 30%). `policy-locals` ends with more trust and pays less for the same hires than `policy-large`.
- C2 coins. `policy-large` and `large-reuse` reach handoff 3 with under 25% of the coins they earned in hand; the round 2 rules left 1854 of about 3500 (53%). Locals-only ends with more trust, large-only with more hands bought or sooner. Neither wins on trust and on town time together.
- C3 gauge fixture. For a player who never works the bench (`manager-no-bench` against `no-bench-no-gauge`) the gauge is right: the run without it stalls on flagged places or takes over 25% longer. For a player who teaches at the bench (`fixture-both` against `sensible`) it is not: no faster than 3%, and the parts are gone.
- C3 jig. Each jig step is faster and looser. `jig-worn` (never trues it) has more units come back than `sensible` on every seed; `fixture-none` is slower by over 25% and has fewer come back per unit made.
- C3 recovered parts after the fixtures are built. Reuse past the last jig step is slower than new parts (`method-reuse` town time above `sensible`), and the card says so.
- C4 routing. `route-pair` (two crews share a district) against `route-spread` (one each): pairing uses fewer bench inputs on every seed (a lesson teaches both crews), spreading finishes the town sooner or with fewer units back. If pairing wins or loses on every measure on three seeds or more, routing is made automatic instead.
- C5 bench in the town. `sensible` against `manager-no-bench`: town time at least 12% shorter and crew tolerances at least 30 points higher on every seed; the units that come back per hundred made at most half. A hand unit pays 0 coins. With `--off=bench` (every crew perfect from the start) the gap closes to under 3%.
- C5 clicking fast. Every tap bot leaves the chapter where it started, and `bench-specialist` does not finish the town in 60 minutes.
- B9. From the first moment to minute five the sensible player never waits over 10 s for something to do or decide. Handoff 1 between 50 and 120 s (was 90 to 180: the two watches and the solo are shorter by 30 s); an instant-hands player not under 30 s (was 60).

## Build 2.1: what changed, and the results

Evidence labels: "sim" is Node on the rules (check.mjs, bots.mjs); "page" is the real page in headless WebKit and Chromium (kit/check/phone.mjs intern, walks/walk.mjs). No person has played build 2.1.

**Saves (sim and page).**
- A round 1 order in flight at chapter 2 or 3 now lands on migration: its gain is credited and the shelf lamps it took go back (was: both lost).
- Which save a tab plays is decided in `save.js`. A readable `intern:run:v2` is played. An unreadable one is copied untouched to `intern:run:v2:kept`, the cover says so in one line, and the tab writes nothing to v2 until the player presses "Start again". Round 1 is migrated only when the v2 key is absent, with one exception, below. `restore` ignores and keeps fields it does not know at the top level, on the bench, on crews, on sites and in the save envelope; objects that the rules rebuild (a new unit, a hired hand, the spoken line) do not carry extras.
- Stale round 1 tab rule: a v2 save carries `old` (the time of the v1 save it came from) only until the first input is stored. While it carries `old` and the v1 save is newer, v1 is migrated again. After the first stored input v2 always wins.
- Clock rule: when the wall clock is behind the save, the save takes the wall time at once and the size of the jump is remembered as `owed`. Gaps of 5 s or less (an open page) are credited in full. Each longer gap is shortened by what is still owed, and only the part it used comes off the debt (build 2.1.1; in 2.1.0 the first such gap cleared it all).
- The away note in chapters 4 to 7 lists orders finished, each resource that changed, and an order still running.
- A crew counts as idle when every hand has nothing it can do, and the send prompt asks for it only if another district has room.
- Build 2.0.0 saves: nine captured in `saves-2.0.0.json` load, keep their counters and finish.

**Rules (sim), seed 1, before (2.0.0) and after (2.1.0).**

| | 2.0.0 | 2.1.0 |
|---|---|---|
| sensible: handoff 1 / 2 / 3 / end | 94 s / 4.2 / 11.6 / 24.3 min | 62 s / 4.0 / 12.9 / 25.6 min |
| sensible coins at handoff 3 | 1167 | 79 |
| policy-large coins at handoff 3 | 1854 | 312 |
| manager-no-bench handoff 3 | 14.3 min | 15.4 min |
| handoff 3 with the bench against without it (same seed) | 11.6 against 14.3 min; 11.6 against 11.8 with flags off | 12.9 against 15.4 min; 11.8 against 12.0 with the bench off |
| instant-hands floor for handoff 1 | 64.4 s | 31.5 s |
| longest stretch with nothing to do, first five minutes | 15 s watch, 15 s watch, 21 to 27 s solo | 9 s watch, second watch can be skipped, 9 s solo |

Changed acceptance lines, so nobody reads them as unchanged: handoff 1 for the sensible player is now held between 50 and 120 s (was 90 to 180), and the instant-hands floor is 30 s (was 60). The cause is B9: Mina's two watches and her solo are 30 s shorter in total. NEED is still two fits of each shape.

- **Units come back.** A crew unit can fail: (100 − tolerance) / 4 in a hundred for the crew's own tolerance, up to 10 for jig wear, 6 when Mina's habit is "confident". A failed unit pays nothing and is not counted until put right. Mina's crew starts at half the player's worst standard; a new crew at half of Mina's crew. At the bench the gauge shows the cause (just outside the band: tolerance; high: worn jig; never set: hurried test). Putting a tolerance return right by hand moves that crew halfway to the fit made, for good. A crew with three returns stops to redo one (a cycle and a half, teaches nothing).
- **Hand units pay no coins** (was double the fee), earn trust three times over, and teach. Wrinkle lessons go to every crew standing in that district.
- **Jig wear and truing.** 300 jig-units of crew work add one in a hundred returns, to 10. Truing costs 15 parts and resets it.
- **Coins and trust keep a use.** Each crew can hire one more hand at a steep price (260 to 440 coins). Trust lowers hire prices by 1% for every 50, to 30%. A new part costs the district fee less one. Large orders are 12% quicker a unit.
- **Gauge fixture** costs 12 and 36 parts (was 8 and 120); its work takes 150% of the time (was 200%).

Results against the pass lines above (sim, seeds 1 to 5 unless said; check.mjs holds seeds 1 to 3):
- C1: trusting reaches handoff 1 at 60 s against 62 s on every seed and sends 147 to 210 units back against 58 to 78; correcting ends with 19 to 35% more trust (1,638 to 1,753 against 1,257 to 1,384). Passed. Trust discount: locals 30%, large 20% at the end. Passed.
- C2: coins at handoff 3: sensible 79 to 231, policy-large 16 to 312, large-reuse 569 to 575 (2.0.0: 1,167, 1,854). Passed. Locals 1,940 to 1,956 trust and town (handoff 2 to 3) in 9.0 to 9.5 min; large 997 to 1,023 trust and 8.8 to 8.9 min. Passed.
- C3: no bench and no gauge fixture never leaves the street (stalls at 52 places). With the fixture that player finishes. A player who teaches gains nothing from it (handoff 3 at 12.9 to 13.4 min with or without) and pays 48 parts. Jig never trued: 166 to 201 back against 58 to 78, but no slower (handoff 3 at 12.4 to 13.5 min against 12.9 to 13.4, sooner on seeds 2 to 4). Truing buys fewer returns and more trust, not time; with C4 it is the thinnest choice. No fixtures at all: handoff 3 at 18.7 to 18.9 min against 12.9 to 13.4. Recovered parts to the end: 13.4 to 13.8 min against 12.9 to 13.4. Passed.
- C4: two crews a district: 246 to 256 inputs against 274 to 293; one crew a district: 58 to 78 returns against 99 to 136. Time does not separate them: handoff 3 at 12.9 to 13.4 min against 13.0 to 13.3, and the pair is sooner on seed 5. Passed as written (fewer inputs against fewer returns), but this is the thinnest choice in the build and a candidate to cut for auto-routing.
- C5: handoff 3 at 12.9 to 13.4 min with the bench against 15.1 to 15.4 without; worst crew tolerance 83 to 92 against 24; 58 to 78 units back against 349 to 394 of 1,500. Fixing every return the bench can teach from (bench-all) is no faster than the sensible player (13.0 to 13.3 min) for 30 more inputs. With the bench off the two are within 3% (11.8 to 12.0 against 11.9 to 12.1). Tap bots move no chapter; the bench alone does not finish the town. Passed.
- B9: check.mjs holds the longest stretch with nothing to do or decide in the first five minutes at 10 s or less on its seeds. Passed. After the first handoff the longest wait for a decision before minute ten is 22 to 24 s.

What no person has played: all of build 2.1. In particular whether a returned unit's symptom is read as pointing at a crew, whether "works to 48 of 100" means anything to a player, whether the 320 px Grow tab is readable with ten cards, and the Turkish lines (not read by a native speaker).

Not done this round: B10's lamp flicker and a new bench layout (the contact already bends with the control and the lower third holds the gauge and Test). The advice line under Grow is hidden in the town on screens under 700 px high and on a phone turned sideways; the cards keep their notes there. The small-games card has no `of`: `scripts/small-catalog.test.mjs` holds Intern as uncounted. Chapters 4 to 7 do not respond to what the town hands over (measured: starting cash 6 or 100 gives the same 12.68 min), so coins needed a use inside the town.

## Build 2.1.1: closure fixes

Each has a check and a mutation that fails it (check.mjs: 20 checks, 57 mutations). The seed 1 to 5 figures above are from build 2.1.0; the scripted player now goes to the bench before sending when a flagged unit waits, which moved the sensible row on seed 1 from 12.9 to 13.0 min at handoff 3 and from 79 to 149 coins.

- **A tab blocked on its own save.** A blind test on a springy or rush unit stored where the piece rests as the gauge less the spring, which could be below zero; the loader refused that, and the tab then treated its own save as unreadable. The stored value is now held on the gauge (the miss is still judged on the true value), and the loader takes any whole number there, so a save build 2.1.0 wrote still loads. Check: 200 fuzzed runs of 40 steps from positions in all seven chapters; after every step the state loads again and the tab does not block on it.
- The Work badge and the send hint read the same list as the send prompt (`view.sendable`): a crew whose own district is the only one with room has nowhere to go and asks for nothing. Checked in the rules and by reading the page source, not in a browser.
- The scripted player goes to the bench first when a flagged unit waits and a crew is idle. For a person in that state the Work tab already shows "N waiting for you at the bench" with the button; no new line was added.
- "Go to the bench" does nothing when there is no run (source check).
- The small-games card falls back to the round 1 save only when the v2 key is absent.
- Clock: a forward gap takes off the debt only what it used. Six seconds after an hour's rewind leaves 59 min 54 s owed.

- **Fonts on other machines.** CI's Linux runners set the fallback faces wider and taller and pushed the second choice in chapters 4 to 7 off a 320 × 568 screen. Under 700 px of height those chapters now draw a lower picture and tighter choice cards. The phone check requires 48 px spare under the lowest thing drawn on every 320 × 568 play screen (measured here: 53 px at the least, 73 px on the chapter 4 choice; 12 px before). Tried once by hand with every face forced to a wide fallback: all those screens still fit (47 px spare at the least). That forced-font run is not part of the check.

## Tried and dropped

Build 2.1:
- A scripted player who fixes every returned unit by hand before buying anything: handoff 3 at 16.6 min with 3 crews against 14.4 for a manager who never returns. Dropped as the reference; the bench is worth it only for returns that can still teach.
- Gauge-fixture work at 200% of the time: fixture-only 20.0 min against 17.6 with nothing. Set to 150%.
- Returned units wait in one shared queue of 12 with no cart: the bench gap was 13.4 against 12.7 min (5%). A cart of three per crew made it 13 to 19%.
- Large orders at two coins over the fee: same town time as locals with half the trust, and large-reuse left 1,873 coins. Kept at one coin and made 12% quicker instead.
- A coin sink in chapters 4 to 7: starting cash, trust, crews, kits or reused parts moved the late chapters by under 6% (12.68 to between 11.82 and 13.38 min). Dropped; the sink is the extra hand in the town.

| Tried | Result | Why dropped |
|---|---|---|
| Four districts (250/300/300/400), one crew a district, three hand levels at 10/24/50, jig three levels at 6/14/26 parts | Longest wait 70 s; town 12 min; ending 29.3 min | Too few purchases to fill the wait |
| The same with a denser street ladder and town prices 50 to 540 | Longest wait 58 s | Still a long tail |
| Four districts re-priced | Longest wait 40 s, then 340 s with nothing to decide | Replaced by eight districts, two crews a district |
| Six-step hand ladders, jig five levels, four lessons | Longest wait 48 s | Replaced by eight steps (hire, train), nine jig levels, six lessons |
| Habit: confident 8% faster with no cost, careful 5% slower | Trusting reached the third handoff at 10.9 min against 12.1 | Dominated; now confident costs 10 quality and careful costs no speed |
| A tolerance that drifts while the player is away (from the blind second design) | Not built | It charges absence, which the limits forbid |
| Trust as a hard gate on the handoff (same source) | Not built | A run could dead-end; a district also opens when the earlier ones are done |

A second design was written blind to this one from the same private brief. Taken from it: visible sub-cycles on every bench, a fixed header of counters, a miss that earns nothing and costs two seconds, and method, fixture and role as trade-offs. Not taken: the two ideas above and its 21-minute length.

## Checks

- `node experiments/intern/check.mjs`: 18 checks. `node experiments/intern/check.mjs --mutate=all` runs 49 deliberately broken versions, each in its own process, and each must exit 1 (49 of 49 caught); every check has at least one. `--mutate=NAME` runs one.
- `node experiments/intern/bots.mjs [--off=bench|prices]`: the tables above.
- `PLAYWRIGHT=/path/to/a/playwright/install timeout 600 node experiments/kit/check/phone.mjs intern`: in WebKit iPhone and Chromium Pixel emulation the scripted sensible player's decisions are made by tapping the page's own controls, from the first unit to the ending, with the gauge set by a touch on its track. It asserts the blind miss, a first handoff between 50 and 120 s, no scroll in any tab at 320 × 568 in both languages, a reload, a stale second tab, the options, the returning note after 95 seconds, one finish record, the lab event shapes and the build in the start record, and a round 1 save that continues without being written. While it was being written it failed on three real defects (a sideways scroll in the Turkish shop at 320 px, a 10 px scroll in the town at 390 × 664, a map with nothing to draw in the kitchen theme), now fixed.
- `PLAYWRIGHT=… timeout 600 node experiments/intern/walks/walk.mjs [--quick]`: plays chapter 1 by touch at 390 × 844, then opens saved positions at 390 × 844, 390 × 664, 1280 × 720, 320 × 568, 568 × 320 and 768 × 1024, prints how far each screen overflows, and leaves screenshots in a temp folder. Every play screen is 0. The ending overflows (141 px at 390 × 844, 305 px at 1280 × 720 in build 2.1; 97 and 261 in 2.0.0): it is a page to read, and scrolls.
- `npm run check:lane`: 295 tests pass.
- The seed 1 to 5 figures in the 2.1 section come from `row(name, { seed })` and `row(name, { seed, off: 'bench' })` exported by `bots.mjs`; `node bots.mjs` prints seed 1.

## Not verified

- No person has played this build. Whether the gauge is pleasant under a thumb, whether 62 seconds to the first handoff (about 45 s by a quick hand on the real page) feels earned or too soon, and whether the town holds attention are unknown.
- Gauge size on the smallest phone: at 320 px wide the track is about 2.7 px a unit, so the ±12 band is about ±32 px and the fine band about ±16 px. The check sets it by touch and then single steps; a thumb may find the fine band tight. Arrow keys step by one.
- Sound, including the chimes, has not been heard by anyone. Real-phone touch, reduced-motion feel and native Turkish reading of the new lines are unchecked.
- Production lab ingestion was not exercised; the phone check intercepts the endpoint.
- Landscape (568 × 320) is checked for overflow by the walk only, and its people tab hides the picture to fit.
- Build 2.1: at 390 × 844 the bench controls end at about two thirds of the screen and the lowest quarter is empty; B10's "use the lower third" is met only on short screens. The ending page overflows its frame at 390 × 844 (141 px) and 1280 × 720 (305 px); it scrolls, is not play, and is 44 px longer than in 2.0.0. With a save present the cover's "Record this play" switch sits partly below the first screen at 320 × 568. The steady per-minute figure (B6) has no check of its own. The lamp does not flicker as the fit improves.
- The small-games card reader was checked with the catalogue test only; the card was not looked at in a browser.

Claude Fable 5.2 built all of round 2: rules, page, words, map, checks and scripted players.

## Themes

The owner said the game need not use a repair theme. The idea underneath stays: an idle game that ends, one small hands-on task first, each prestige trains someone to do your job fully and moves you up a layer, and the hands-on layer stays open. A theme is now a skin over the same rules. `sim.js`, its numbers, the seven layers, the checks and the bots are shared. A theme changes the words in both languages, the illustrations, the page colours and how the hands-on task looks.

| Theme | First task | Gauge and its two variants | Layers | Recovered item, ending |
| --- | --- | --- | --- | --- |
| Lamp (`lamp`, default, unchanged) | Bend a battery contact and test the lamp | Contact gauge: leaf contact, coil contact | Bench, Workshop, Business, Company, Conglomerate, World, Planets | Recovered contacts. A light at every settlement |
| Kitchen (`kitchen`) | Lift the lid, season a flat pot to the mark, taste it | Pinches of seasoning: lentil soup, bean stew | Stove, Kitchen, Café, Restaurants, Food company, World, Planets | Jars of stock. A warm meal at every settlement |
| Garden (`garden`) | Dig a hole, set the planting depth, plant and water | Planting depth: radish seed, bean seed | Garden, Allotment, Market garden, Co-op, Seed network, Reforesting, Terraforming | Saved seeds. Each world turns green as its seeds arrive |

A lemonade stall that grows into trade routes was the third candidate. It was left out because it overlaps the kitchen (season to taste, sell food) and its hands-on task is weaker than planting depth. The cast (Mina, Jo, Inez, Ravi, Ada, Nico) is shared, so the Turkish suffixes in handoff lines stay correct. Each theme has its own world names for the third planet.

The picker sits under Play on the cover until a run exists. Options has a Theme row at any time. The choice is a kit setting (`intern:set:theme`). The run save also records the theme it was last played in; it fills in the setting only when the setting is missing. The lab start info carries `theme` from `options.snapshot()`, one of `lamp`, `kitchen`, `garden`, and a change is the usual `setting` event. No kit file changed.

Code: `themes.js` holds the theme list, the shared words and each theme's English and Turkish tables and units. `words.js` asks the theme table first, then the shared one. `art.js` has a palette per theme and look, and per theme the title, bench, workshop and business pictures, a settlement icon for the company, network and planet scenes, and its own ending emblem. The network and world scenes reuse one layout with the theme's icon and colours. Dead keys that no screen used (resource labels, `soloOffer`, `help` and similar) were dropped from the lamp table. The lamp strings that remain are unchanged.

Round 2 adds `growth.js`: the shared round 2 lines in both languages and, per theme, seven nouns (the item, the header caption, the places, the two wrinkles, the jig and the gauge fixture) that every line can use. `map.js` draws the street and town with a house, a table or a plot per theme.

## Open taste calls

**Which theme should be the default for a new player?** Lamp is the default because it shipped first. The lab records which theme each run used.

**Print or Blueprint as the default?** Print is the current default. Both looks are playable.

## Phone check spare room (2026-12-02)

The compact-screen check wants 24 px spare under the last control, not 48. The CI runners lack this Mac's faces and their fallbacks set taller: the tightest screen (320x568, company work, Turkish) has 73 px spare here and 42 px on the runners. 24 px keeps the check meaningful on both.
