# Sky Kitchen

Catch falling ingredients on a tray, cook them, ring up the guest at a cartoon cash register, and spend coins to grow a food cart into a five-star restaurant. Live at `/kitchen/`.

## Loop

1. A guest walks up. Their order is on the ticket at the bottom left ("3 potatoes", "2 strawberries, 1 banana").
2. Catch: drag the tray (finger, mouse or arrow keys). Catching anything the ticket does not ask for sticks to the tray while play goes on (since 2026-12-14): carry it to the bin at the left edge (free, half a second), tap **Toss** (coins), or **Start over**; a second wrong one tips the tray. The setting "Wrong catch: stop and ask" brings back the old card: **Catch again** (start the catch over, free) or **Pay N to toss it** (keep going).
3. Cook, by recipe: chop (swipe across), fry (hold, let go in the green), microwave (tap to stop the needle in the green), blend (tap fast).
4. Serve: the total is keyed in digit by digit. Tap the register once: the guest's bills and coins flutter into their slots in the drawer, coins fly to the counter, and it closes itself. The register: the drawer springs open with a coin ding and the coins fly to the counter; tap again to close it (clunk).
5. After the day's guests, the day card shows coins and tips. **Restaurant** opens the shop.

Progression: eleven ranks. Food cart, diner, bistro, restaurant, fine dining, five stars, then five ranks above the clouds (Rooftop Garden, Balloon Galley, Cloud Kitchen, Starlight Room, The Top Table), shown as moons after the five stars. Each rank above five stars adds a catch twist (`TWISTS` in `sim.js`: wind, gusts, fast drops, triples, all) and one more building level. Each rank needs some buildings at a level and costs coins. Buildings: tray (wider), knife (faster chop), stove, microwave, blender (each unlocks dishes and widens the green), tables (more guests per day), decor (bigger tips). Higher ranks bring longer orders, faster falls and junk (fish bones, crushed cans, broken plates).

The first day is a tutorial: the coach line plus a pointing finger shows the catch, the chop swipe and the register taps. The kit drag hint also shows on a fresh save.

## Looks (for the owner to pick)

Players pick the look with the **Style** button on the menu and pause cards (the owner, 2026-11-27: "give the players more options ... set a
default, then check how many players changed it and to what"). Default `diner`. The order is diner, storybook, diorama, comic, toon,
night, clay. A `?look=<id>` link also picks one. The pick sticks on that device (key `kitchen-look`).

Telemetry for every setting, through `kit/settings.js`: the event `setting {id, value, from, def}` for look, tool, sound, music and lang. Every run's start
record also carries `look`, `tool`, `sound` and `music`, so share of play per style can be counted as well as changes.
Round 1 looks: `diner` (default), `toon`, `night`, `clay`. The owner called the cartoon "not bad but there's better", so round 2 adds three
art directions, each a full-screen shader pass over the 3D render (`post` in `LOOKS`, the `post` block in art.js):

- `storybook`: watercolour. A Kuwahara filter turns surfaces into flat painted patches, brown ink lines come from depth and
  colour edges, and paper grain and a warm vignette sit on top.
- `diorama`: a toy model. Tilt-shift blur at the very top and bottom (the band where food falls stays sharp), bright paint,
  strong sun.
- `comic`: three tones, halftone dots in the shadows, thick ink lines from depth.

Cost: one extra full-screen pass. Desktop WebKit holds 72 fps on all of them; CI's software GL drops from about 11 to 5-8 fps.

## Difficulty (bots.mjs)

`node bots.mjs` plays 60 catches per stage with a "new" and a "good" bot. Clean = share of catches with no extra. Cart: about 0.92. Diner: about 0.9. Bistro: 0.7. Restaurant: about 0.33. Fine dining and five stars: about 0.2. Tuning lives in `TUNE` in `sim.js`. These numbers are the first guess; the owner's play sets the real curve.

## The line (from the Diner, rank 1)

Guests no longer come one at a time. Two are waiting by the tables when the doors open, and more arrive every `max(15, 26 - 1.1 x rank)` s while a spot is free (2 to 4 spots, from the Tables building). Each has a patience bar (`max(62, 95 - 3 x rank)` s; rude 0.7x, picky 0.85x) that drains the whole time, also while you cook for someone else. Out of patience, they walk out, and the day-end ledger counts them.

Between guests the camera shows the room. Tap a chip (dish, price, mood, patience) to call that guest to the counter. Space or Enter calls the most impatient guest, and after 2.5 s that guest comes up on their own. While you cook, the chips shrink to the top right. Rules and a whole-day simulation (`simulateLine`) live in `sim.js`. `bots.mjs` checks that a good cook keeps everyone at the Diner and that a slow cook at the top loses guests. Hook: `kitchenCall(i)`. Nothing new is saved.

## Looking around (focus views)

While guests wait (the pick phase), the ◀ ▶ buttons on the screen edges, a swipe, or the arrow keys walk the camera through
five views: Dining room, The line, Counter, Front door, Kitchen. Tapping a guest in any view calls them to the counter. Once the
player looks around, the auto-call is off for that pick, so a guest is never pulled while the player is looking; patience still
drains. The right wall now has a doorway (guests used to walk through the wall). Lab event: `focus {view}`.

## Moods and the Manners Wheel (from the Bistro, rank 2)

Nana's rule: "Feed everyone. Throw food? Spin first. THEN feed." From the Bistro on, some guests arrive with a mood (rude, picky, sneaky; up to 1 a day at rank 2, 3 at the top). Moods come from their own seeded stream, so the day's dishes do not change. Missions that need a mood force one onto a guest.

- Rude: no tip, and a dish under three stars comes back in your face. Picky: no tip unless three stars. Sneaky: pays half and runs.
- Burnt food is thrown by anyone.
- The Wheel button (bottom right, at order time) opens 11 actions: kick out, slap, fridge, pan, microwave, cook it, lock out, trash can, rob, hire, fist fight. Most send the guest off in a slapstick stunt and bring them back sorted: a moody guest tips 1.25x, a calm one tips nothing. After food in the face the Wheel opens again ("payback"); "Let it go" skips it.
- Rob takes 0.6 of the dish price and the guest leaves unfed. Hire adds paid staff (wage `8 + 6 x rank` at day end). Winning a fist fight (tap race, 3 s) makes the guest work one free shift. Up to 2 staff; each adds 15% to tips.
- A beaten guest works the rest of that day and all of the next, then goes home. On that next day they rebel 40% of the time: win the rematch or they quit. Fights need `10 + 1.2 x rank` taps, capped at 16.
- Staff are stored in `kitchen-staff` (array of {look, kind, name}). Do not rename it.
- Test hooks: `kitchenWheel(id)`, `kitchenFight(win)`, `kitchenMood(m)`, `kitchenThrow()`.

## Code

- `sim.js`: rules, no DOM (recipes, ranks, buildings, catch step, cook scoring, bills).
- `art.js`: three.js scene, camera views per phase, looks, register, guests.
- `main.js`: phases, input, screens, sound, lab events. Check hooks: `kitchenState()`, `kitchenMusic()`, `kitchenAlive()`; `?recipe=<id>` forces a dish after the tutorial.
- Save key `kitchen-save`, music `kitchen-music`, look `kitchen-look`, hint `kitchen:hint`, story `kitchen-story`, tool skins `kitchen-tools` ({own, use}). Do not rename them.
- Tool skins (shop, bottom): chef knife, chopsticks, spatula, cleaver, a fish, machete, golden knife. Cosmetic, each with its own cut sound. The knife building no longer tightens chop par; it widens the edge (`knifeReach`) and steadies sliding food (`knifeCalm`).

## Sources and licences

- Kenney Food Kit, Furniture Kit and Mini Characters (kenney.nl), CC0. See `models/KENNEY-LICENSE.txt`.
- three.js r187 (MIT), vendored minified in `vendor/r187/` (see Load size).
- Sounds and music are made in the browser by the kit (`kit/audio.js`, `kit/music.js`). Nothing was bought.

## Load size (2026-11-30)

Before a public launch, measured on an emulated mid phone (1.6 Mbps, 150 ms, 4x CPU): the page moved 4.65 MB and took
27 s to an enabled Play button on a first visit, and made about 150 revalidation requests on a repeat visit. Three changes:

- **three.js minified.** `vendor/r187/` holds three.js r187's `build/three.core.js`, `build/three.module.js` and the
  addons `GLTFLoader.js`, `SkeletonUtils.js`, `BufferGeometryUtils.js`, the same files this game used, each put
  through `esbuild --minify --legal-comments=inline --format=esm --target=esnext` (esbuild 0.28.2; no syntax lowered).
  Brotli on the wire: about 420 KB before, 180 KB after. A scene with a skinned guest mid-walk, food, furniture, shadows
  and tone mapping rendered pixel-identical with the old and new files in Chromium and WebKit. A newer three.js goes in
  a new folder (`vendor/r<n>/`), never over these files: the folder is served as immutable.
- **Models gzipped.** The host does not compress `model/gltf-binary`, and the models gzip to a fifth (4.05 MB to
  0.81 MB). Each `.glb` has a `.glb.gz` beside it; `art.js` fetches that and unzips it with `DecompressionStream`, and
  falls back to the plain `.glb` where that API is missing (Safari before 16.4) or the copy is not gzip.
- **Long cache.** `_headers` serves `vendor/r187/` and `models/` as immutable for a year. Model addresses carry
  `?v=MODELS`, a hash of every model and texture. After any change under `models/`, run
  `node experiments/kitchen/pack-models.mjs` (it rewrites the `.gz` copies and `MODELS`);
  `scripts/kitchen-models.test.mjs` fails when either is stale. Pages and the game's own modules keep the default
  `max-age=0, must-revalidate`.

## Rush rebuild (started 2026-11-28, following `docs/playable-first.md`)

Built by the strongest available model in the lab thread; reviewers on other model families. No person has played any of this yet unless a line below says so.

### What recorded play shows (26 to 28 November, phone, 42 runs, about 250 minutes)

- A day lasts about 1.4 minutes at the median and serves 2 to 5 guests for about 30 coins. Players start the next day about 15 to 20 seconds later, so they do come back.
- Nothing can beat the player. A day cannot be lost. 49 guests arrived in the line on 27 November and none walked out (patience 86 s or more against about 20 s a guest).
- "Catch again" is free and was tapped 13 times on 27 November.
- Rob was 8 of 21 wheel uses, also on calm guests. It pays 0.6 of the price in about 5 seconds against about 1.25 of the price in about 25 seconds for cooking, and it costs nothing.
- Eight wheel actions do the same thing. The rank needs fix the build order.

### Target, as things the player decides

Owner's recorded asks: several orders at once and choosing which guests to serve; more variety and faster play; harder; better progress and missions; funny actions.

| Ask | What the player decides | What the game must do for it to matter | Build before the rebuild | Live after slice 4 |
|---|---|---|---|---|
| choose which guests to serve | whose food to catch, and who to give up on | more guests than one cook can serve, patience that runs out, pay that differs by guest and by how long they waited | no pressure: nobody walks out, so order never matters | Rush: guests walk out and pay differs, but no adaptive serving rule beats every fixed plan (gate parked) |
| several orders at once | take one order or two together | a joined catch is quicker per guest but harder, and both guests keep waiting | one guest at a time | Rush: three seated at once, one shared sky; every pair of falling things is a side to pick |
| harder | how much risk to take | a shift that can go badly, with a visible target | a day cannot be lost | Rush: three strikes shut the doors; three coin targets a rank; Lunch rush is the riskier night |
| faster play | nothing; this is pace | under 15 s from call to catch to cook to pay for a simple dish | about 20 to 30 s, with about 6 s of fixed waits | Rush: about 12 s a guest for a good scripted cook; Lunch rush is 90 s of one-step dishes |
| funny actions | which wheel action, and when | each action does something different and has a price | 8 of 11 identical; Rob dominates | Rush: eleven effects, eleven prices, three turns a shift; Cook it! may be too strong, Lock out may be dead |
| progress and missions | what to build first, which shift to attempt | builds that change the measured result in different ways | build order fixed by rank needs | Two nights with their own stars; thirteen missions, one a shift, paid outside the stars; in a Rush only Tray and Decor change the result; Tables does nothing |

### The first situation: one Rush shift (slice 1, 2026-11-28)

A Rush is one shift on a clock, started from the menu ("Rush hour") on any save past the tutorial. The ordinary day is unchanged and stays the first button. Rules live in `shift.js` (no DOM); the page and the scripted players in `measure.mjs` use the same calls. Rush progress is in its own key, `kitchen-rush`; `kitchen-save` keeps its shape and only receives coins.

- Doors are open 120 seconds. Three seats. Every seated guest's food falls in one shared sky.
- Food falls two things at a time, one each side of the middle, each farther out than a tray left in the middle can reach. So every pair is a side to pick. Each thing is something a different seated guest lacks, or sometimes a thing nobody ordered.
- A ring round a falling thing has the colour of the guest it would go to (the guest who lacks it and has the least patience). Things nobody ordered have no ring.
- The tray holds 3 plus the Tray level. One more pushes the oldest thing of another guest off. Catching a thing nobody ordered knocks the newest thing off and costs one buzz.
- When one guest's food is all on the tray, that dish is cooked at once with the usual steps. The sky waits; the other guests' patience does not.
- Tip falls with the wait. A walkout is a strike and clears the buzz. Three strikes shut the doors early. A guest who finds no seat leaves and costs one buzz.
- Buzz: each guest served adds a step (up to five); each step adds 12% to pay.
- Stars: three coin targets per rank. The save receives a quarter of the shift's coins ("your share"), so a Rush pays about what the same minutes of ordinary days pay.

### Measured (scripted players, 40 seeds, Bistro rank, coins a shift)

`node experiments/kitchen/measure.mjs order 40 --tier=2`. "Good" reacts in 0.25 s and cooks at 0.93 quality; "new" reacts in 0.45 s, cooks 45% slower at 0.74.

| Player | Good cook | Walkouts | New cook | Walkouts |
|---|---|---|---|---|
| tray never moves (middle) | 0, doors shut early every time | 4.4 | 0 | 4.4 |
| tray parked at one side | 227 | 1.7 | 164 | 2.3 |
| no plan: catch anything ringed | 362 | 0.47 | 223 | 1.05 |
| most impatient guest first | 349 | 0.10 | 219 | 0.70 |
| best payer first | 294 | 1.23 | 216 | 1.40 |
| nearest to done first | 370 | 0.30 | 226 | 0.82 |
| mixed rule (save who can be saved, then best coins a second) | 352 | 0.47 | 224 | 1.10 |

What this shows, and what it does not:

- Picking a side matters: a still tray earns nothing and a parked tray earns about 60% of a played one.
- Which guest to build for changes walkouts by a factor of four to twelve, and "best payer first" loses about 20% for a good cook. It changes coins among the three sensible plans by under 6%, which is inside the spread between seeds (about 300 to 410). So the plan is a real choice for keeping guests, and close to flat for coins.
- Not shown: a rule that reads the whole table and beats the best simple rule by a clear margin. The mixed rule does not. Until one does, do not claim the Rush has deep ordering strategy.
- The measurement can fail: with the tray holding everything (`--off`), "best payer first" rises from 294 to 349 and walkouts halve, and "no plan" becomes the best plan (378). The tray limit is what makes chasing the best payer cost something.
- The model was checked against the page. Ten dishes timed in a phone-size browser came within 1.2 s of `cookSecs`. A browser script at the good cook's pace took 405 (most impatient first, touch) and 271 (no plan, new cook's pace) on one seed at the Bistro; a tray left in the middle served nobody and the doors shut early with no page error.
- No person has played a Rush.

### Tried and dropped

- Calling one guest to the counter and choosing the order. "Most impatient first" beat every other order (125 against 118 first come and 106 best payer), so it was one right answer.
- A shared sky that drops one thing at a time. "No plan" won (161 against 128 to 145), so there was nothing to decide.
- Pairs that fall anywhere 1.0 to 1.15 apart. A tray that never left the middle caught about one of each pair and earned three stars in the browser. Pairs now straddle the tray's reach.
- A fourth and fifth seat from the Tables build. More seats lowered takings (good cook 329, 339, 309 for 3, 4, 5 seats on ten seeds; new cook 225, 218, 199) and shut the doors early in 40 to 90% of shifts at five seats, because a refusal costs one buzz and a walkout costs a strike. Seats are three at every rank until a seat is worth having (`node experiments/kitchen/measure.mjs seats`).
- The first model of cooking time added 4 s a guest for walking, ordering and paying, which a Rush does not have. It put a good cook at 235 where the page gave 390, so the first star targets were far too low. Check the model against the page before setting any target from it.

### Open

- Star targets are set from the model (one star near a new cook's lower quartile, three near a good cook's upper quartile). A person's first shifts will show whether they are right.
- Corrected 2026-11-28: an earlier line here said a new cook's doors shut early in 75 to 93% of shifts from the Fine rank up. That was measured before the arrival-timing fix in the slice 1 review. Rerun on 30 seeds after it: no rank shuts early for either cook, and a new cook takes 0.4 to 1.1 strikes a shift.
- The wheel opens in a Rush since slice 2 (below). No person has used it there yet.
- Guests are tickets at the top of the screen, not people in the room.
- The Rush is not in the browser phone check; `bots.mjs` asserts its rules (idle serves nobody, a played shift ends).

### Review of slice 1

One adversarial code review on another model family found nine things; seven were confirmed and fixed before merge: the end card could say "shut early" when the third walkout came after the bell; the third guest arrived with the opening two; things in the air hung still when the room emptied; a thing nobody ordered was drawn twice on a clatter; the tray kept showing a dish's food for a moment after it left; ring materials leaked on quit; a damaged `kitchen-rush` record could break the menu. Not fixed: the wheel and Rob are not reachable in a Rush (planned next).

### Slice 2: the wheel inside a Rush (2026-11-28)

Recorded play showed Rob taken 30 times and nothing else on the wheel more than a handful, with no walkouts to make any of it matter. In a Rush every wheel action now has one effect and one price, the price is printed on its button, and a shift has three turns (`RUSH.nerve`). Tap a guest's ticket (or press 1, 2, 3) to open it. The sky holds still while the sheet is open and patience keeps running, so reading is not free.

| Action | Effect | Price |
|---|---|---|
| Kick out | the guest leaves | no pay, one step of buzz, no strike |
| Slap | patience full again | half their tip |
| Fridge | no patience lost for 25 s | a turn |
| Pan | junk in the air is gone and none falls for 15 s | a turn |
| Microwave | a moody guest turns calm | a turn; tip is half as much again |
| Cook it! | served the moment their food is caught | no tip, no buzz |
| Lock out | nobody arrives for 18 s | the guests who would have come |
| Trash can | their order becomes the smallest dish | the price of the bigger dish |
| Rob | 60% of their price now | a strike, the buzz, nine seconds off everyone watching |
| Hire | tray holds two more for the shift | that guest's pay; once a shift |
| Fight | win the tap fight: double pay | lose: they leave and it is a strike |

Measured with `measure.mjs wheel 60 --tier=4 --who=greedy` and the same with `--off` (60 seeds, rank 4, a catcher with no plan, coins a shift against never opening the wheel, up to three uses; rerun on the merged code):

| Action | New cook, timed (never 353, strikes 1.08) | Good cook, timed (never 632) | New cook, at random | Good cook, at random |
|---|---|---|---|---|
| Kick out | +1, strikes 0.55 | +5 | -5 | -61 |
| Slap | +47, strikes 0.15 | +24 | -4 | -19 |
| Fridge | +24, strikes 0.25 | +14 | +26 | -32 |
| Pan | +4 | +36 | +29 | +16 |
| Microwave | +16 | +7 | +11 | +6 |
| Cook it! | +63 | +61 | +79 | +9 |
| Lock out | -2 | -16 | +11, strikes 0.32 | -117 |
| Trash can | +6 | +7 | +34 | +48 |
| Rob | +14 | +9 | -241, shut early always | -511, shut early always |
| Hire | +20 | -1 | +7 | -4 |
| Fight | -8, strikes 1.68, shut early 17% | +49, strikes 0.67 | +37, strikes 1.78 | +14 |

With the careful plan (most impatient first, `--who=impatient`) a good cook takes 676 without the wheel and the gains shrink: Cook it! +30, Microwave +21, Pan +16, Fight -1, Hire -27, Lock out -31, the rest within 5. A new cook on that plan: Cook it! +51, Microwave +23, Fight +17 (strikes 0.37 to 1.25), Pan +12.

The scripted fight first cost no catching time and showed +38 to +46 everywhere. Modelled as on the page (nothing is caught for the 3.5 s of the fight, and it counts only if the guest is still seated) it is a gamble: +49 for a good cook who is losing guests anyway, and for a new cook -8 with the scripted trigger, +37 at random and +17 on the careful plan, so the new cook's trigger is wrong and the sign is not known.

Reading. The moment matters for Kick out, Slap and Rob, and for Fridge with a good cook: each is worth using when timed and costs coins at random, and Rob at random is ruinous, which is the price recorded play said it lacked. Fight pays a player who wins fights and has time to spare, and it is the one that can close the doors. Cook it! is the best single action for a careless catcher of either skill, even with no tip and no buzz. Lock out helps nobody the scripts can find except a new cook at random. Trash can and Pan are better at random than with the scripted trigger, so their triggers are wrong.

Decision: all eleven stay. Several scripted triggers did worse than random use (Trash can, Fridge, Pan, Lock out at first), which says the trigger was wrong, not that the action is flat. Per the stop rule, Cook it! and Lock out get one retune each after a person's shifts can be read: Cook it! may be too good, Lock out may be dead.

Not shown: that a person finds the sheet, reads eleven buttons under pressure, or chooses differently from one shift to the next. The gate from the design reviews (an adaptive rule that beats every fixed plan) is still unmet.

### Cold first play (2026-11-28, slice 1 build)

Seven phone screenshots of a Rush went to a reviewer on another model family with no other information. It read the mode, the clock, the tickets, the rings and the end card correctly. Six findings, all addressed the same day in the stop-adding pass and rechecked by playing a first-ever Rush in a browser and recording every hint and message:

1. Control: nothing on the first Rush screen said to drag the tray. Fixed: the first two shifts open with "Drag the tray under a ringed thing" (mouse and keys wording on a desktop); the rules line comes after the first catch. (The reviewer's screenshots came from a browser without touch, so its remark about the menu text was not checked on a phone.)
2. Control: nothing said what to do at the cooking step. Fixed: each cooking step shows its one-line hint for the first two shifts.
3. Cost: nothing said what caused a strike. Fixed: a walkout, a robbery and a lost fight each say "Strike n of 3".
4. Cost: it could not tell what a wrong catch costs. Fixed: the wrong catch says it costs one buzz, and says so when it also knocked something off the tray.
5. Progress: shift takings and the wallet share looked like one number. Changed: the end card's row reads "Your share (a quarter)". The next star's target was already the second number beside the coins.
6. It could not tell what the diamond and the eyes mean. Fixed: the first time each kind of guest arrives, one line says what it does.

Not rechecked by a cold reader yet. The first screen still stacks the banner, the hint and the tickets in the top half.

### Review of slice 2

A browser script at phone size ran the edges: pause with the sheet open, a lost fight through the real tap fight, a third strike from a lost fight, the shift ending and the guest walking out during a fight, the guest walking out under an open sheet, Cook it! followed to its serve (price alone, buzz unchanged), and the sheet at 320 by 568 in Turkish. It found two faults, both fixed: on a small phone the tap that opened the sheet also pressed the button that appeared under the finger (the sheet now opens on click and ignores presses for a quarter second); and Escape paused the game instead of closing the sheet.

One adversarial code review on another model family gave nine findings. Fixed: Pan could still send junk when one guest was left; Trash can after a won fight lost the double pay; Cook it! raised the best-buzz record; the fridge timer stopped under a measuring switch; the scripted fight cost no catching time; the test hook could act on the wrong guest or skip the fight. Two were already fixed by the edge run.

One cold read of the sheet on a third family (three screenshots, no context) read ten of eleven buttons correctly. Fixed from it: the turns left are now a labelled count that says each action uses one; a disabled button says why; Cook it! and Fight say what the player has to do. Left for the next stop-adding pass: mark which actions touch one guest and which the whole room.

Open after this slice: a tray parked at one side still takes 227 at the Bistro, above the one-star target of 180, so doing one thing and stopping earns a star; cells of +1 to +7 in the table are probably inside seed noise (no paired spread was printed); a wheel use in a Rush also counts toward the ordinary day's wheel missions (left in on purpose, not measured); only one action type a shift was measured, never a mix (for example a won fight then Rob on the same guest); a shaking ticket (low patience) is a moving target for a finger.

### The adaptive-rule gate: parked after three trials (2026-11-28)

The design reviews set a gate: some rule that reads the room should beat every fixed plan for whose dish to build. Three rules have now been tried with `measure.mjs order` (60 seeds, ranks 2, 4 and 7, both cooks): `mixed` (slice 1), `slack` (earliest deadline among guests who can still be saved) and `worth` (coins a second of work left, switching to most impatient when the buzz or the strikes are high).

| Coins a shift | Rank 2 good | Rank 2 new | Rank 4 good | Rank 4 new | Rank 7 good | Rank 7 new |
|---|---|---|---|---|---|---|
| most impatient | 357 | 211 | 676 | 388 | 1156 | 650 |
| no plan | 355 | 225 | 632 | 353 | 1073 | 596 |
| best payer | 305 | 222 | 621 | 383 | 1147 | 627 |
| mixed | 343 | 225 | 584 | 380 | 1106 | 623 |
| slack | 344 | 217 | 647 | 369 | 1172 | 652 |
| worth | 334 | 223 | 598 | 394 | 1129 | 642 |

No adaptive rule beats "most impatient" by more than 2% anywhere, and each loses to it somewhere. Having a plan matters from rank 4 up (7 to 10% over no plan); which sensible plan matters little. Per the stop rule this question is parked until a person's shift can be read. What would reopen it: a recorded shift where the person lets a guest go on purpose, or a seat rule that makes refusing a guest cheaper than losing one.

### A still tray and a parked tray at every rank (2026-11-28)

The slice 1 check ran a still tray at three ranks. Run at all eleven, it took 202 to 584 coins at the top four ranks and sometimes a star: from rank 7 a gust slides the whole sky sideways and carried one side of every pair onto the tray. Gusts are now off in a Rush, a still tray takes nothing at any rank, and `bots.mjs` asserts it for every rank on three seeds. Targets at the top four ranks were rechecked and stand.

A tray parked at one side with a good cook behind it still averages 0.7 to 1.1 stars at every rank (for example 209 coins against a one-star target of 180 at rank 2). Left as it is: the first star is set near a new cook's lower quartile, and catching one side of every pair while cooking well is about that good. Open for the owner if one star should demand more.

### Slice 3: nights (2026-11-28)

Row served: progress and missions ("which shift to attempt"), and the owner's asks for variety and faster play. This is not a fourth trial of the parked serving-order question: the choice is made on the menu, before the shift.

**What shipped.** From the Diner (rank 1) the menu has a second start button, Lunch rush. It is a Rush with one rule changed: only the quickest third of the menu, every dish at one set price (the average price of the whole menu at that rank), 90 seconds, guests arrive 1.67 times as often and wait 0.62 times as long. It keeps its own best and stars for each rank (`kitchen-rush.nights.lunch`; the Rush hour record keeps its place and shape). "Rush again" repeats the night just played. `rec` start and end events carry `night`.

**Measured** (`node measure.mjs nights 60 --tier=N`, scripted cooks, coins a shift and coins a minute):

| Rank | Cook | Rush hour | Lunch rush | Rush strikes | Lunch strikes | Lunch shut early |
|---|---|---|---|---|---|---|
| 1 | new | 248 (102/min) | 201 (110/min) | 0.6 | 1.7 | 5% |
| 1 | good | 332 (140/min) | 299 (166/min) | 0.0 | 0.4 | 0% |
| 2 | new | 225 (86/min) | 196 (107/min) | 1.2 | 2.4 | 18% |
| 2 | good | 357 (141/min) | 313 (166/min) | 0.1 | 1.0 | 2% |
| 4 | new | 353 (134/min) | 345 (180/min) | 1.1 | 2.4 | 10% |
| 4 | good | 676 (263/min) | 559 (297/min) | 0.1 | 0.6 | 0% |
| 7 | new | 629 (226/min) | 615 (321/min) | 0.9 | 1.8 | 5% |
| 7 | good | 1160 (449/min) | 1075 (571/min) | 0.0 | 0.3 | 0% |
| 10 | new | 829 (298/min) | 772 (399/min) | 0.5 | 1.2 | 2% |
| 10 | good | 1518 (580/min) | 1347 (722/min) | 0.0 | 0.1 | 0% |

Reading: the shape is the same at every rank. Rush hour takes more a shift, Lunch rush takes 10 to 40% more a minute and has two to three times the walkouts. Neither is better on both counts. Rank 2 is the worst case for a beginner: Lunch is shut early in 18% of shifts, and in 30% with the tray two levels down. Whether a person feels the trade as a choice is not known.

**Did it pass?** No line was recorded before the first nights run; the session record has none. The comparison actually used was coins a minute (the `<` mark in `measure.mjs nights`), under which Lunch is best for every player and the big-dish night was best for none. Stated as coins a shift, the line would be: the night pays most a shift for at least one of the four players (new or good cook, tray low or built) and not for all four. Lunch did not meet it. Rush hour pays more a shift for every player at nearly every rank (the one exception is the new cook with a low tray at rank 2, 188 against 182). Lunch is kept as variety with a measured trade (more a minute, more walkouts, half the time), not as the better night for some player. Lunch also had two tunings (1.7 times pay, then the set price), which is the one retune the stop rules allow.

**In the real page** (browser players at the Fine rank, final rules, five seeds each; targets 260, 410 and 560): Lunch rush took 386, 527, 640, 524 and 587 coins at a good pace and 221, 486, 497, 298 and 495 at a beginner's pace. Rush hour on seed 4242 took 559 and 544. A browser player that only chases the lowest wanted thing took 35, 74 and 149 on Lunch, and once 679. Lunch is hard for a careless player. Only the Fine rank was played in the browser.

**The step 6 checks on Lunch** (`measure.mjs order 30 --night=lunch`, `measure.mjs wheel 40 --night=lunch`, with and without `--off`):

- A still tray takes nothing at every rank (bots). A parked tray (moved once, then left) takes 195, 192, 332, 608 and 720 for the good cook at ranks 1, 2, 4, 7 and 10, which is one star each time and never two. For the new cook it is under one star at ranks 1, 2, 4 and 10 and one star at rank 7. Same open finding as Rush hour.
- The wheel: no action changes Lunch by more than it changes Rush hour. Cook it! is again the strong one for a new cook (+80 at rank 4, +168 at rank 10). Rob at random still shuts the kitchen. Trash has lost its price on Lunch, because the smaller dish pays the same set price; used at random it gains a new cook 16, 36 and 54 coins at ranks 1, 4 and 10 (4 to 10%) and a good cook nothing at rank 4. Left as it is and recorded; it joins Cook it! and Lock out for the retune after a person's shifts.
- Bots run every action at random on both nights and assert the shift ends. (Correction, slice 4: this line was written in slice 3 but the edit that added the Lunch half had matched nothing, so only Rush hour was asserted until slice 4.)

**First-time and early taps** (real page, 390 by 844): a save at rank 1 or above that has never played a Rush sees only the Rush hour button; Lunch appears after one Rush hour, so the first shift still gets the drag hint. A tap on either button while the models are still loading starts that night when loading ends (about six seconds later in the test).

**Tried and dropped in this slice**

- *A fourth and fifth seat with a crowd bonus* (pay +10, 15 or 20% for each guest seated beyond three when a dish goes to the stove). One trial, pass line written first: a good cook gains at least 4% at four seats and a new cook does not gain. It failed: the new cook gained more than the good cook at every strength (rank 4, +15%: new 388 to 420 to 428, good 676 to 677 to 709), because a slow cook has the fuller room. It was an upgrade for everyone, so not a choice. Seats stay at three. A blind outside answer to the same question proposed spare seats as an offer the player taps to accept; that is a serving choice and waits with the parked gate.
- *Banquet night* (the biggest third of the menu). At its first tuning it paid most for every player; after one retune (no bonus, normal patience) it was within 5% of Rush hour for every player and best for none. Removed.
- *Critics' night* (three stars pays double, less pays half). The scripted new cook never cooks three stars (quality 0.74), so it measured as a night for good cooks only (rank 4: new 164, good 825). Browser players earned three stars on it at both paces. Recorded play settles it: 82 of 97 recorded dishes were three stars, chopping scored 0.9 or more 94% of the time, frying 69%. For people it would be close to double pay for everyone. A second form (double pay only while the guest's bar is still green) made no serving plan better than "most impatient first" (rank 4 good cook: 1072 against 1025 for a plan built for the rule), because a good cook serves nearly everyone in the green. Removed. It could return if a person's Rush shifts show cooking quality falling under time pressure.
- *Lunch at 1.7 times pay.* It beat Rush hour on both counts at ranks 1 and 2 (rank 1 new cook: 312 against 220 a shift), because at low ranks the quick dishes are most of the menu. Replaced by the set price, which gives the same shape at every rank.

**Open after slice 3**

- The scripted new cook's quality (0.74) is too low against recorded play (85% three-star dishes). It lowers that cook's tips, so the one-star targets on both nights are probably easy for a real beginner. Targets are not refitted until a person's Rush shifts can be read.
- In a Rush only Tray and Decor change the result. Knife, Stove, Microwave and Blender change nothing there, and Tables does nothing. "What to build first" is still not a Rush decision.
- No missions inside a shift yet.
- No person has played either night.
- The page steps a shift on render frames and chops with `Math.random()`, while `measure.mjs` uses a fixed step. The same seed is the same guests, not the same shift, on page and script.

### Review of slice 3

One adversarial code review of the diff by another model. Fixed: a second tab's newer record was overwritten by a whole-record write (records are now merged, keeping the higher best and stars); the measuring script could run a night that is not open at that rank (now refused); a start that waited for loading could fire after the player left the menu and came back; the tray kept its position from the last shift; "Again" after a seeded start replayed the saved pick, not the night just played; the end card named the other night. Obsolete: a finding about ticket and rob prices under the 1.7 pay multiplier, removed with the multiplier. Left: the page and script stepping difference above. A second outside review read the set price, the record merge and the menu-visit guard as finally written. Nothing blocked. Checked and rejected: that a second tab can still erase a best (the write rereads storage and merges in one step). Left and recorded: the play count can be one short when two tabs each finish a shift; a hand-damaged record holding a huge best is kept; fight then trash and trash then fight differ by one coin on a rich guest; and two faults older than this slice, a Play tap followed by a Restaurant tap during loading, and the Rush buttons failing without a message when the 3D view cannot start. Not reviewed by an outside reader: the look of the menu and Lunch screens.


### Slice 4: missions inside a shift (2026-11-28)

Row served: progress and missions. A mission is one goal shown when a shift starts and checked at the bell. Every mission also needs one star, so a tray that does nothing completes none. The reward sits outside the star count (a stamp, and coins added after the stars are counted), so no star target moves.

**Pass line, written before the first run.** Each candidate is measured with `node measure.mjs missions 60` for a new and a good cook, on both nights, at the lowest rank where the night opens and at rank 10, with three plans on the same seeds: one that ignores the mission, one built for it, and a parked tray. A mission ships only if all of these hold in most of the eight cells (at least six):

1. the ignoring plan completes it in under 30% of shifts;
2. the built plan completes it at least 20 points more often than the ignoring plan;
3. with the built plan the good cook completes it at least as often as the new cook;
4. a still tray and a parked tray complete it in under 5% of shifts;
5. no wheel action used at random completes it more often than the built plan.

If the built plan takes no fewer coins than the ignoring plan, the mission is called a bonus, not a trade, and that is written next to its numbers. One retune a mission, then it is removed. Excluded before the trial: anything that leans on cooking quality (the scripted beginner's quality is known wrong) and anything that reduces to serving one guest first (the parked question).

**First run** (`node measure.mjs missions 60`, seventeen candidates). Thirteen passed and four failed:

- *Nobody walks out.* The good cook completes it while ignoring it in 67 to 98% of shifts. Failed line 1. Removed.
- *Catch nothing unwanted.* No plan built for it did better than ignoring it. Failed line 2. Removed.
- *Fill the buzz.* The same: 40 against 43%, 85 against 75%. Failed line 2. Removed.
- *Four served in the first forty seconds.* Ignoring it completes it in 65 to 93% of shifts on Lunch and at low ranks, and a parked tray in 63% at one cell. Failed lines 1 and 4. Removed.

**One retune** for two of the thirteen: *use the Microwave* is offered from the Bistro (rank 2), because it needs a moody guest and there are none before; *turn nobody away* is offered from the Bistro, because below it the room is rarely full and ignoring it completed it in 60 to 75% of Rush hours.

**Second run, what ships** (share of shifts completed; coins against the ignoring plan; eight cells each):

| Mission | Ignoring it | Built plan, new cook | Built plan, good cook | Coins against ignoring | Best random action |
|---|---|---|---|---|---|
| Use the Pan | 0% | 93 to 100% | 100% | -51 to +20 | 0% |
| Use Slap | 0% | 88 to 97% | 100% | -28 to +11 | 0% |
| Use the Fridge | 0% | 90 to 93% | 98 to 100% | -20 to +18 | 0% |
| Use Trash | 0% | 83 to 93% | 97 to 100% | -68 to +15 | 0% |
| Use Hire | 0% | 80 to 97% | 98 to 100% | -59 to +69 | 0% |
| Use Kick out | 0% | 83 to 95% | 100% | -67 to +17 | 0% |
| Use Cook it! | 0% | 87 to 95% | 98 to 100% | -35 to +46 | 0% |
| Use Lock out | 0% | 85 to 97% | 97 to 100% | -34 to +110 | 0% |
| Use the Microwave | 0% | 83 to 98% | 98 to 100% | -26 to +51 | 0% |
| Three different actions | 0% | 88 to 98% | 100% | -65 to +34 | 0% |
| Turn nobody away | 0 to 2% | 17 to 77% | 90 to 100% | -18 to +133 | 83% |
| Win a fist fight | 0% | 50 to 65% | 80 to 88% | -41 to +75 | 0% |
| Use Rob | 0% | 85 to 88% | 100% | -66 to +30 | 0% |

Reading, plainly:

- The twelve wheel missions pass lines 1, 2, 4 and 5 by construction: a plan that never opens the wheel cannot complete them. The lines could not fail for them, so their pass says little. What the numbers do show is line 3 (the good cook completes each more often, because of the one-star floor) and the cost: Rob, Kick out, Lock out and Cook it! cost coins in most cells (trades); the Fridge and the Microwave almost never do (bonuses that teach the action).
- *Turn nobody away* is the one mission whose lines could fail, and it passed: nobody completes it by accident, a new cook completes it in 17 to 77% of shifts and a good cook in 90 to 100%. The random-action figure is high because locking the door or kicking someone out at random are the two routes to it.
- A finding outside the missions: Lock out used whenever the room is full gains a good cook 87 coins a Rush hour and 120 a Lunch at rank 10. Slice 2 measured Lock out as dead with a different trigger. The action was fine and the trigger was wrong, the same fault as in slice 2. Lock out leaves the "may be dead" list; it may now be strong, and gets its one retune after a person's shifts.
- Their purpose is the recorded fact from before the rebuild: one action was taken thirty times and the others almost never. Whether a person enjoys being sent to the other ten is not known.

**In the page.** From the fourth Rush a shift shows one mission: a line at the start, a chip under the tickets (a target, then a tick, or struck out once it cannot be done), and a line on the end card with the coins. The mission is the next one not yet done, in a fixed order from plain to costly, one step along each shift so a hard one is not offered twice running. It pays a fifth of the one-star target (50 coins at the Fine rank), added after the stars are counted, and only with one star. Done missions are kept in `kitchen-rush.done` and merged across tabs like the bests. `rec` start and end carry the mission, whether it was done, whether its condition held without the star, and the actions used. The hook is `kitchenRush(seed, night, mission)`.

**Real page** (390 by 844 English, 320 by 568 Turkish): the menu's pick after three plays is Use the Pan; the chip sits under the tickets at both sizes and is not cut; banging the pan ticks it; the end card shows "+50" with a star and "needs one star" without one, and still fits; a kept mission shows green until broken; three turns spent elsewhere strikes it out; pause and Menu clear the chip and do not count the shift; a damaged record (text, a huge number, an unknown id) is read safely; under three plays no mission is shown. No page errors.

**Review of slice 4.** One adversarial code review and one cold read of six screenshots, by two other models.

- Fixed from the code review: the Microwave mission could meet no moody guest in a whole shift (now the second plain guest onward is moody if none has come; the row above is measured with that); the chip covered "Keep cooking" on the pause screen of a small phone (hidden while paused); "three different actions" stayed open after two turns on one action (now struck out); a second tab's plays and done missions were not read before a mission was chosen (now merged at the start of a shift); the test hook accepted an inherited property name as a mission.
- Fixed from the cold read: the reader understood the mission, the star it also needs and the 50 coins, but not where the Pan is, so the start line now says "(tap a ticket)"; the chip now shows a hollow star while the mission holds but the star is still owed, and the coins once both are met; the start banner sits a line lower so the chip does not cover it.
- Checked and rejected: that merging can erase a done mission (the merge keeps the higher count and is one synchronous step).
- Left and recorded: the count of times a mission was done can be one short when two tabs each finish it (only "done at least once" is used); two tabs that each add coins to the wallet overwrite each other, which is older than the rebuild; the cold reader could not tell what the red dot on Lunch rush means or how the two nights differ from the menu alone; the end card does not say why the doors shut early.

**Open after slice 4**

- No person has played a shift with a mission.
- There is no reward for a full card beyond the count. Two blind outside answers both proposed a cosmetic (a tray or knife skin) for stamps.
- Both blind answers proposed missions with a follow-through (freeze a guest and serve them before they thaw; win a fight, then serve three without a walkout). None was built; they are the next candidates if the plain ones feel like chores.
- Trash on Lunch, Cook it! and now Lock out wait for one retune each after a person's shifts.

### Slice 5: guests as people in the room (2026-11-28)

Until now a guest in a Rush was a ticket. This slice draws each guest in the line as a person standing in front of the
counter, under the tray, with a ring over their head in their ticket's colour (the same ring that marks their food in
the sky). It changes no rule: `shift.js` and `sim.js` are not touched.

**Pass line, written before the trial** (a staging test with three still people came first, to learn whether people fit
in the catching view at all; nothing else was built or measured before this line):

1. From one 320 by 568 screenshot with three guests, an outside reader who has not seen the game matches every person
   to their ticket, on two different screenshots.
2. At 320 by 568, 390 by 844 and 1280 by 720 no ring or head is drawn over the tray, and each waiting person's eyes are
   on screen.
3. With people on, the median frame time on the real page is within 15% of people off, same seed, same machine.
4. `node bots.mjs` prints the same as before, and the rule files have no diff.
5. While catching, the number of people equals the length of the line once arrivals have walked in; it is zero on the
   menu, on the end card and after pause then Menu; the renderer's geometry and texture counts do not grow from the
   first shift to the third.

**What was built.** Each guest in a Rush or Lunch line is a person standing in front of the counter, under the tray,
facing the camera, with a ring over their head in the colour of their ticket and of their food in the sky. Tickets stay
the control; people are not tappable. A wheel action plays its stunt from the ordinary day on that person (slap, fridge,
pan, microwave, trash, kick out, rob, hire) with the shift still running: no camera cut and no hold. A guest whose food
is cooking waits at the pass and leaves happy when served. The ticket rail is now one column per seat, so ticket order
and people order agree. Setting on the pause card: Guests shown (default) or tickets only, stored as `kitchen-people`
and sent with each shift's start record. Rules, pay and bots are unchanged.

**Results against the pass line.**

1. Passed. Two outside readers each matched three of three people to tickets on both screenshots, one of which had
   tickets in a different order from the people (taken before the rail was put in seat order).
2. Passed on both phones (no ring over the tray in any sample across three shifts each). **Failed at 1280 by 720:**
   about 0.3 world units show under the tray there, so only hair and rings show and no eyes. A ring was also drawn over
   the tray line in 111 to 135 samples a shift, because the lift was worked out while the camera was still moving; it
   now waits for the camera to settle, and the last wide walk had none in three shifts. Two retunes (people at 0.66 and at 0.5 of phone height) did not fix it; stopped under
   the stop rule and kept 0.66. Fixed later the same day by moving the camera, not the person: see "Wide screens,
   third attempt" below.
3. Median frame time 16.7 ms and 95th percentile 16.7 to 16.8 ms with people on and off. The test page is capped at
   60 frames a second, so this shows no drop on this machine and nothing about a slow phone.
4. Passed.
5. Passed after a fix. Texture count grew every shift (79, 101, 116) because each cloned guest owns a bone texture that
   was never freed; this leak was older than the slice and also ran in ordinary days. Freed on removal: the count is now
   level across three shifts (72, 73, 73 and 74, 75, 75). Models are zero on the menu, the end card and after quitting.

**Outside code review (two reviewers), fixed:** a stunt that spawns sparks kept spawning every paused frame; stunts
outlived a removed guest; the setting turned off in another tab stranded models; two wall-clock timers ran through a
pause (now on the game clock); a second wheel action on a guest mid-show lost its show (the next one now waits; a
third replaces it); a floor ring stayed
when a model failed to load. Exercised through the real page after the fixes: pause during a Pan hop (spark count 14 and
14 two seconds apart), Guests switched off and on from the pause card (models 3, 0, 3), a second action on a guest
mid-show, quit during a Fridge stunt (models and sparks zero), and Fridge, Kick out and Pan in an ordinary day (the day
carries on). Changed but not exercised: the setting changed in another tab, and a model that fails to load.
**Not fixed:** turning Guests off and on again while a dish is cooking does not bring back
the guest waiting at the pass (the ticket and the pay are unaffected).

**Dropped or changed on the way.** Full-size people (hid the counter and the tray on phones); floor rings as the only
marker (the floor is off screen on phones, so the ring moved over the head); the lying-down spin for Cook it! and Lock
out (it read as a knockout; now a head shake); tickets drawn over the pause card at 320 by 568 (rail hidden when not
playing).

**Not shown.** No person has played with the people on. Whether they make the choice of guest feel more like a choice
is the open question for the owner.

**Wide screens, third attempt (same day).** The first two retunes shrank the person. The cause was the camera: the
catching view puts the tray a fifth of the way up whatever the screen, and a short screen shows almost nothing under
it. Stepping the camera back alone changed nothing (the fifth stays a fifth). What worked: on any screen wider than 0.6
of its height (landscape, tablets, desktop windows), with Guests shown, the catching camera steps back by a fifth and
aims lower so the tray sits near the middle, and guests are lifted until their shoulders show. Tall phones are
untouched. Line 2 of the pass line now passes at the sizes staged: faces show at 1280 by 720, 1920 by 1080, 1024 by
768, 844 by 390, 768 by 1024, 800 by 900 and 600 by 900. Full walks at 1280 by 720, 844 by 390, 768 by 1024 and 320 by
568: no ring over the tray in three shifts each, all nine wheel actions accepted, models zero after quit, no errors.

Also checked on a wide screen: the tray is back at its ordinary height in an ordinary day after a Rush is quit, after
Guests is switched off, and when a Rush starts with Guests off; switching Guests on mid-shift moves the camera and
lifts the guests; pause during a stunt keeps the spark count flat. Turning a phone mid-shift, both ways, rebuilds the
guests at the right height (they walk in again). That walk also found a page error older than this slice: quitting an
ordinary day while a guest was still walking in. Fixed.

Cost, for the owner to judge: on a wide screen a Rush with Guests shown has a tray and food about a fifth smaller than
an ordinary day, and food now starts at the top edge of the screen, so in the middle fifth of the width it is behind
the tickets for roughly the first third of its fall (an estimate from the layout, not measured; bots cannot see it).
Tickets only gives the old view. A guest walking in passes close to the camera on a wide screen and fills a corner for
a moment.

### Slice 6: a reward for the mission card (2026-11-28)

Slice 4 left the card with a count and nothing else. Two blind outside answers there both proposed a cosmetic for
stamps. The reward is a tray, because the tray is on screen in every catch: an enamel tray at six missions and a golden
tray for every mission open at the player's rank. Once earned a tray is kept (stored in its own key, `kitchen-tray`),
so a rank that opens a new mission does not take it back. It pays nothing and changes no rule.

**Pass line, written before the build** (only lines that could fail are counted):

1. Reachable: a scripted player who plays for each shift's mission fills the card within 40 shifts in every one of 30
   runs, for a new and a good cook, on both nights, at ranks 0, 2 and 10 (`node measure.mjs card 30`).
2. From a 320 by 568 catch screenshot, an outside reader who is shown the three trays' names picks which tray is in
   use, in two looks.
3. The end card's new-tray line is not cut at 320 by 568 in Turkish, beside the mission lines.
4. On each tray, food on the tray and the orange and yellow seat rings read as clearly as on wood (outside read).

Not counted, because it cannot fail: a tray that does nothing earns no stamps (already asserted in bots).

**Results.**

1. Reachable: **pass.** Median 11 to 20 shifts to a full card; the worst run was 32 (rank 10, new cook, Rush hour,
   where "turn nobody away" falls last in 23 of 30 runs). No run was stuck. Eleven missions are open at ranks 0 and
   1, thirteen from rank 2.
2. Naming the tray in use: **miss for wood.** Shuffled 320 by 568 shots under neutral file names (three trays,
   Sunny diner and Toon), one shot an ask, two outside readers. Enamel 2 of 2 and golden 4 of 4, each "very sure".
   Wood was named right in 1 of 4 reads of the same two shots, and called golden in the other three: wood is a warm
   amber, and a reader who sees one shot cannot compare. A player sees the tray change. Left as a miss. One retune
   of the golden tray (dark floor, bright rim) was tried and taken back: readers still said yellow food blends into
   it, and it looked less like a prize. The retune did not touch wood, so it could not have moved the wood reads;
   the two rounds differed only in which reader saw which wood shot.
3. End card at 320 by 568 in Turkish: **pass.** "Yeni tepsi: Emaye" at the sixth stamp and "Yeni tepsi: Altın" at
   the thirteenth, neither cut, each under the mission line and the count. Walked through the real page: the tray is
   owned and in use on the end card, still there after a reload; a failed mission earns nothing; junk in storage
   falls back to wood.
4. Food and rings on each tray: **part.** Rings were named right in all ten reads. On teal, "the food stands out".
   On golden, both readers said a yellow item blends into the tray; one said the same of a lemon on wood. Golden is
   no better than wood here and may be a little worse for yellow food.

The first golden (metal 0.8) rendered dark olive in Sunny diner, because the scene has no sky to reflect. It is now a
plain bright yellow that glows a little. Found by looking at the shot, not by any check.

Not shown: nobody has earned a tray by playing. No shot had a yellow seat ring beside the golden tray, the pair most
likely to fail line 4. The golden walk used the pan mission as the last stamp; the slap mission, which ended ✗ in an
earlier walk, was then played to its end card through the real page and stamped ("✓ Use Slap +50"), so that ✗ was the
walk and not the game.

The shop's Trays box, walked at 320 by 568 in Turkish and English with one, two and three trays owned: no label is
cut ("13 görevin hepsi", "All 13 missions"), a locked tray does nothing when tapped, an owned one is put in use, the
list does not jump, and the box is absent before the first Rush.

**Outside review of the wide-screen change, after it merged.** That change merged before its outside code review and
outside read came back. They found four faults, all fixed here:

- Turning the phone while a dish cooked deleted the guest waiting at the pass. Guests are still rebuilt on a turn,
  but the one whose food is on the board is rebuilt too and walks to the pass. This also fixes the same loss when
  Guests is switched off and on while cooking. Seated guests still walk in again from the door after a turn.
- The camera stepped back even when no guest model had loaded. It now steps back when the first guest stands there.
- On a screen between 0.62 and about 1.18 wide for its height the step back changed the aim but not the distance.
  Both now use one number. Pass line for this trial: faces show at every size staged before, and the outer guests
  are not cut at 768 by 1024. Staged at thirteen sizes, six of them wide: pass. A tablet now shows whole guests.
- A window resized on the menu did not remember which side of the line it was on. It is sampled on every resize.

The advisor's question found one more before it shipped: the lower edge of the two-edge switch (0.56) sat under a
16:9 phone held upright (0.5625), so a phone turned and turned back would have stayed in the wide class. The edges
are now 0.575 and 0.63. Staged 320 by 568, 360 by 640 and 390 by 660 arriving from landscape: faces show.

Checks on this tree: bots ok; phone check on Chromium and WebKit; full walks at 320 by 568, 1280 by 720 and 768 by
1024 with no errors, no halo over the tray and no models left after quitting; a turn mid-cook leaves four people
(three seated, one at the pass).

Left from the outside read: on a wide screen a guest's ring can overlap a neighbour's falling food ring; on a tablet
the tickets sit over the kitchen sign and the pan and register are off screen while catching.

**Outside code review of this slice, before it merged.** Eight findings, all fixed: a second tab could write an
earned tray away (the store now merges with what is saved); stamps from before trays existed did not count until the
next Rush (counted when the page loads; walked: six old stamps give the enamel tray at once); a tray skin replaced
the Toon outline (seen back in a shot); a guest rebuilt at the pass stayed counted when its model failed; a tray
given by the game was recorded as a setting the player chose; the setting and the run record used two names (both
`trayskin` now); the end card played its sound twice with a new tray; and, older than this slice, a guest walking
to a seat in an ordinary day arrived on the menu after quitting. Not rechecked by a walk: the second tab, the failed
model, and the sound. Guests switched off and back on while cooking is fixed by the same code as the turn, but only
the turn was walked, and neither was played on to the serve.

### Stop adding: the whole Rush journey read cold (2026-11-28)

**Play records first.** One run by a person on the day the Rush work shipped: 43 seconds of an ordinary day on a
desktop, before the first Rush slice was live. No person has played a Rush, so every retune that waits on a person's
shift still waits.

**Pass line, written before the shots were read.** From nine shots of one sitting, in order (menu, Rush start, catch,
a ticket's sheet, chopping, after a serve, end card, shop, shop at the trays), each of two outside readers, on a
phone (390 by 844) and a wide screen (1280 by 720), can say: what to do on the catch screen; what the ticket sheet
is for; what the mission was and whether it was done; how to change the tray. Anything they call broken is ranked by
how many of the four reads name it.

**Result: pass on all four questions in all four reads.** Ranked complaints:

| named in | complaint | done |
|---|---|---|
| 4 of 4 | knives and trays are hard to find under the shop's list, which is cut by the footer | a row at the top of the list jumps to each box; on a screen under 640 px tall the whole card scrolls and the two buttons share a row (the list was a strip 124 px tall at 320 by 568) |
| 4 of 4 | ingredient icons on tickets are small and pale | missing ingredients drawn stronger (opacity .38 to .62, less grey) |
| 4 of 4 | nothing on the Rush screens shows how to move the tray or aim the knife | not changed: the ordinary day teaches both before Rush hour opens; the shots started from a save past that |
| 3 of 4 | the menu's privacy line names a tick box that is not on that screen | not changed here: the line and the box are the shared kit's; the box is on the pause card |
| 3 of 4 | the mission line covers the tray or the sign when a shift starts | not changed |
| 2 of 4 | "Chop!" and the fading stars overlap the kitchen sign; rings overlap halos on wide | not changed |

**Re-read of the fixed screens** (320 by 568, both readers, new shots): both said they would tap the Trays row to
change the tray and read the three trays and what the locked ones need. Both now named most ticket ingredients
(potatoes, cabbage, turnips or onions); one thin sandwich ingredient was still not named, and both still called the
icons tiny. Not tested: telling a caught ingredient from a missing one, since the shot had none caught yet.

Checks: bots ok; phone check on Chromium and WebKit; the shop walk in two languages; the journey walk at 320 by 568
(English and Turkish), 390 by 844 and 1280 by 720 with no errors.

The scripts behind this file's claims are now in `walks/`.

Outside code review of this pass, read before merging: four findings. Fixed: the footer's two buttons wrap on a
screen narrower than they are; keyboard focus follows a jump. Not fixed: resizing across 640 px of height while
scrolled loses the place in the shop; buying the last level a rank needs moves that card to the end of the list
(older than this pass).

### The owner played two Rush shifts (2026-11-28): what the records say, and the first fixes

**Records.** One Rush hour and one Lunch rush, on a phone, at rank 1, the first and second Rush shifts on that save. Both
ended on three stars (427 and 400 coins against three-star lines of 385 and 300), 14 and 15 served, one walkout in all,
three guests turned away at Lunch. No wheel action was used in either. Missions start at the fourth shift, so none was
seen. So: the star lines set from the scripted player are too low for a person at rank 1, the wheel was not needed, and
the two nights played alike. One fry in the Rush hour was lifted after a tenth of a second, pressed again a tenth later,
and scored 0.35: the lift had ended the dish.

**The owner's asks, and what changed here.**

| ask | change |
|---|---|
| the register visit in a Rush feels redundant | a Rush dish no longer swings the camera to the register side: the pay floats up at the stove and the sky is back about 0.7 s sooner (the wait after a cooking step is 0.55 s, was 1.0 s; the plate pause is gone) |
| dim the ring of the second one when catching the first makes it redundant | rings are claimed lowest first by the most urgent guest who lacks the ingredient; one more than anybody lacks is a spare and its ring is faint and smaller |
| blink the urgent orders | under 30% patience a ticket blinks red, its guest's halo blinks and the rings on its food pulse (was a pulse on the ticket under 20%) |
| catch two that land almost together | an item can be scooped for 0.07 of the lane's height under the tray top (`TUNE.catchBand`), about 0.1 s at Rush speed; applies to the ordinary day too |
| the fry meter should be more prominent, at the top | every cooking meter sits at the top, wider, under the tickets in a Rush; the banner drops under it while it shows |
| do not end the fry at once when undercooked | lifting before the green starts 0.3 s of grace; pressing again keeps cooking; left alone it ends as before. Lifting in or past the green ends at once, as before |
| catching needs more speed, growing with the story, 1.5x in a Rush | a Pace setting (`kitchen-pace`): calm is the old speed; lively (default) is 1.1x on an ordinary day plus 0.03 a story beat seen up to 1.5x, and 1.5x in a Rush; wild adds 0.35. In a Rush only the fall is faster, not how often things drop, so the star lines do not inflate. Recorded at every run start as `pace` |

**Checked.** `bots.mjs`: a tray that never moves takes nothing at pace 1.5 and 1.85 at every rank on both nights; the
band scoops a late tray, not a later one, and an 83 ms frame does not tunnel. Through the real page at 390 by 844 and at
320 by 568 in Turkish (`walks/fixes.mjs`): press again inside the grace keeps cooking, left alone it ends; an urgent
ticket alternates two colours; a spare ring was seen; plate to sky 0.15 s; no page errors. Shots looked at.

**Not done here.** The star lines are still the old ones, so a Rush is still too easy; they are retuned with the ladder
(next). The scripted player has not been re-timed at the faster fall. No person has played this build.

**Outside code review of these fixes (before merge).** Ten findings. Fixed: a second finger or key still holding the pan
no longer starts the grace, and a pause counts as a lift; a ring now shows the guest who would really get the item (two
of one thing falling level share a claim, and only what can still be caught claims); an urgent halo comes back on when
its guest stops waiting; the meter no longer paints over the pause card; `body.nerve` is cleared on quit. Older faults
fixed in passing: the card after an unwanted catch ran on a wall-clock timer that a pause could swallow, leaving an
ordinary day stuck; it is on the game clock now. Not fixed, written down: a Pace change made in the pause card applies
from the next shift, not the next pair; an unwanted item caught as the last guest walks out can be counted as missed;
a rude guest's splat can land on the end card.


### One Rush, a ladder of shifts (2026-11-28)

The owner, after two Rush shifts: both nights look good but differ little; make it one continuous Rush with
progressively harder missions that open with the story. Two outside designers, asked blind, both proposed the same
shape: one two-minute format, about twelve rungs, clear the rung's goal to move up, gated by rank.

**Pass line (written after the calibration below and before the page was built).**
1. A still tray earns nothing and clears no shift, at any rank, at pace 1.5 and 1.85.
2. A sharp scripted cook, without the wheel, gets three stars on some shifts and misses them on others: between 15% and
   85% of shifts on both nights at ranks 0 to 4. The old lines failed this: the owner took three stars on both first tries.
3. A new scripted cook gets one star on at least 75% of shifts and three on at most 10%.
4. A new cook who means to do each mission clears every shift within six tries. Nothing blocks for good.
5. A save from before the ladder (two plays, stars on both nights, no rung) loads, starts at shift 1 and keeps its
   bests, stars, stamps and trays.

**Calibration.** The owner's two shifts (rank 1, pace 1): 427 coins in a Rush hour and 400 in a Lunch rush. The old
"good" scripted cook's middle half was 281 to 379 and 267 to 336, so both sat above it: the player model was too weak,
and "three stars is a good cook's average" was too low. A `sharp` cook was added to `measure.mjs` (reacts in 0.18 s,
cooks in 0.75 of the time); its middle half at pace 1 is 360 to 421 and 345 to 432. The 427 sits a little above it.
Two shifts from one person, both from before the faster fall: nothing here is fitted tighter than a quartile.

**Star lines** (`node measure.mjs lines 60`, at pace 1.5, the default): one star is 0.88 of a new cook's lower quarter,
three stars a sharp cook's average, two a little past half way. At rank 1 a Rush hour went from 190/295/385 to
195/315/415 and a Lunch rush from 150/225/300 to 165/335/470. The lines are measured at the default pace only: on Calm
(pace 1) three stars is harder, which is not measured.

**The ladder** (`shift.js` `LADDER`). Twelve shifts. A shift is a night (Rush hour or Lunch rush), a mission and the
stars needed to move up. The Rush button plays the next shift not yet cleared; a row of pips under it replays a cleared
one. Lunch is no longer a separate button: it is shifts 4, 6, 8, 10 and 12.

| shift | night | mission | stars | opens at rank |
|---|---|---|---|---|
| 1 | rush | none (so the first hint is alone on the screen) | 1 | 0 |
| 2 | rush | pan | 1 | 0 |
| 3 | rush | slap | 2 | 0 |
| 4 | lunch | fridge | 1 | 1 |
| 5 | rush | swap the order (trash) | 2 | 1 |
| 6 | lunch | hire | 2 | 1 |
| 7 | rush | microwave | 2 | 2 |
| 8 | lunch | kick out | 2 | 2 |
| 9 | rush | make them cook | 3 | 2 |
| 10 | lunch | lock the door | 2 | 3 |
| 11 | rush | three different actions | 3 | 3 |
| 12 | lunch | win a fist fight | 3 | 3 |

Past the last open shift the button plays an open shift: a Rush hour with the next mission not yet done, as before, so
the two missions not on the ladder (turn nobody away, rob) still come round and the golden tray's "all" is unchanged.
A stuck player is let through: every two failed tries the stars needed drop by one, and after four the mission is
waived. Measured (`node measure.mjs ladder 60`, a player who uses the mission's action the first time it is allowed):
a good cook clears a two-star shift first try on 60 to 90% of shifts and a three-star shift on about 10%; a sharp cook
28 to 57% on the three-star shifts; a new cook clears the one-star shifts first try and the others once eased.
"Turn nobody away" was tried as shift 7 and dropped: a sharp cook held it on 18 to 55% of shifts, which is luck in who
arrives, not skill.

**What a rung does not do yet.** No new rules: every shift is one of the two existing nights. The consults' rule ideas
(a marked guest who pays double if served first, a standby guest who takes a walkout's seat, a precision cooking bonus,
double pay in the last twenty seconds) each need their own measurement and are not built.

**Recording.** `start` and `end` carry `rung` (1 to 12, 0 for an open shift), `need`, and `end` adds `cleared` and
`rungUp`. `kitchen-rush` gains `rung`, `fails` and `rungs`; nothing is renamed, and two tabs merge by the larger value.

**Checked.** `bots.mjs` asserts the pass line. Through the real page (`walks/ladder.mjs`) at 390 by 844, at 320 by 568
in Turkish and as a first-ever Rush: an old-shaped save starts at shift 1 with seven pips (six open, one locked) and
keeps its bests and stars; shift 1 shows the drag hint alone on a first Rush; clearing it offers shift 2 with the pan
mission; the pan mission clears shift 2; the locked pip says which rank opens it; a cleared pip replays its shift; no
page errors. Shots looked at; at 320 wide the banner wrapped over the sign and the end card grew past the screen, both
fixed and re-shot. Phone check passes in both browsers.

**Not checked.** No person has played the ladder. Shifts 3 to 12 were not played through the page, only by the scripted
cooks. The walk's own player (it follows the lowest wanted item) took 278 to 388 coins at rank 1, one or two stars.

**Outside reviews of the ladder (before merge).** An adversarial code review (ten findings) and a cold read of the
screens (nine). Fixed: what it takes to move up is fixed when the shift starts, so a save merged from another tab
mid-shift cannot change it; "Again" after a replayed shift is decided by a flag set at the start, not by comparing
rungs afterwards; a replayed shift's chip says "Stars" and counts to three instead of promising to move up; the chip is
green only when the mission and the stars are both met, and its completion sound plays once; past the last open shift
the end button says "Open shift", which is what it starts; the test hook no longer stores a shift when it refuses; the
locked pip names the shift number and says the restaurant must reach the rank. Not fixed, written down: a tab still
running the build from before the ladder writes `kitchen-rush` without the new fields and so resets the ladder (the
old stars and stamps survive); two tabs failing the same shift at once count one failure; a stale menu in a second tab
shows the shift number from before the other tab's clear; a stale tab can write an older `kitchen-save` (older fault).
From the cold read, not fixed: nothing on the menu says Day and Shift are two modes; the coin target in the bar
(0/195) is the only sign of what earns a star; the pip stars are small; at 320 wide the end card's Menu button sits at
the screen's bottom edge.

### More in the shop: Rush gear, folded lines (2026-11-28)

The owner asked for more to buy, and for a shop that stays readable as it grows: fold the finished lines and
hide what is fully locked.

**Rush gear.** Six one-time buys in `shift.js` (`GEAR`), kept under a new key `kitchen-gear` (`{own: [ids]}`, merged
by union on write, so two tabs cannot lose a purchase). `kitchen-save` is untouched. Gear changes Rush shifts only;
the ordinary day does not read it.

| Gear | Cost | Opens at | Rule |
|---|---|---|---|
| Counter bell | 80 | rank 0 | one more wheel action per shift |
| Cushions | 120 | rank 1 | guests wait 10% longer |
| Tip jar | 160 | rank 1 | each buzz step pays 15% more |
| Stopwatch | 200 | rank 2 | the shift runs 6 seconds longer |
| Deep tray | 250 | rank 2 | the tray holds one more |
| Neon sign | 320 | rank 3 | 27% of guests are rich |

Measured with `node measure.mjs gear 60`: all six together are worth 15 to 20% more takings to the good and sharp
scripted cooks (sharp cook's stars at rank 4 Rush: 2.37 without, 2.78 with). The first sizes tried (10 seconds, 30%
rich, 25% buzz) were worth 27 to 32% and made three stars near certain, so they were cut. The bell and the deep
tray measure as about zero because the scripted cooks fire wheel actions rarely and seldom fill the tray; their worth
to a person is unmeasured. The star lines were set without gear, so gear makes every line a little easier. That is the
intent: it is the thing coins buy once the buildings are done.

**Shop order.** Buildings now sit in three groups. Open: can be built or raised now, drawn as cards as before.
Parked: built, and either finished or waiting for a rank; one closed list ("Built and waiting (n)") that opens on
a tap and stays as the player left it while the page lives. Far: never built and not buildable at this rank; not
drawn, only counted in one line ("N more open at higher ranks"), together with gear and knives more than one rank
away. The Rush gear box appears once the player has played a Rush shift or owns gear.

**Checked.** Bots assert the gear rules (unknown ids ignored, an idle cook still earns 0, all gear worth 5 to 14%
to a sharp cook). `walks/gear.mjs` at 390×844 in English at rank 1 and at 320×568 in Turkish at rank 3: groups,
counts, buying the bell (coins 400 to 320, stored, the next Rush shows 🎡4), no page errors; shots looked at.

**Not checked.** No person has bought gear. Only the bell was bought through the page; the other five are checked
by rules and scripted cooks only. Gear at Calm pace is unmeasured. A tab left open from before this change does not
know about gear and plays a Rush without it.

**Outside reviews of the shop (before merge).** An adversarial code review (six findings) and a cold read of the
shop shots. Fixed: a purchase now reads the stored coins and gear first, so a tab left open cannot buy the same
piece twice or spend coins another tab already spent; the gear is written and read back before any coins are taken,
so a failed write costs nothing; gear bought in another tab appears in an open shop; the first Lunch hint reads the
shift's real length (96 seconds with the stopwatch). From the cold read: the folded list is now "Already built" and
each row says "Next level: needs … rank" or "Top level"; an upgrade card says "Level 2 → 3"; the bell names the wheel.
Not fixed: a save write that fails after the gear write gives the piece for free; a stale tab that writes
`kitchen-save` for another reason (sound, a day's takings) can still restore spent coins, as before this change; the
rank panel's big faded button sits above the card the player should press; the 320-wide Turkish rank panel takes half
the screen. The gear assert band is now 5 to 14% on the bots' fixed shifts (measured 9%); putting the rejected sizes
back fails the exact-rule asserts before it reaches the band. Also walked: a first-ever shop (no gear box, three
folded, six counted) and a top-rank shop with everything built and all gear owned (no open cards, seven folded).

### One difficulty gradient (2026-11-28)

The owner asked that everything difficulty touches (the fry meter's green and its heat, how fast food falls, how
slow the tray is, how forgiving and how slow the knife is) sit on one scaling gradient, not linear but logarithmic:
too easy at the start, comfortably hard soon, harder and harder after, with a Rush still multiplying. And that the
principle be reusable in other games.

**The curve** is `experiments/kit/curve.js`, two functions any game can use. `grade(progress, half)` is
`ln(1 + progress / half)`: 0 at the start, steep early, no ceiling. `toward(start, limit, D, rate)` moves one scalar
from an easy start toward a limit it never reaches. So a limit is a promise in human units that holds at any
progress. Test: `scripts/kit-curve.test.mjs`.

**In this game** (`sim.js`). One input: `hardness(save)` (rank and days at that rank), with `half` 6, about rank 4.
Before, three inputs fed difficulty (hardness for the catch, bare rank for the bands, story count for the day's
speed) and two caps stopped the catch from hardening after rank 6. Now: `gradeOf(save, pace)` is D, and
`fallSpeed`, `fallEvery`, `fryBand`, `fryRate`, `microBand`, `microSpeed`, `knifeReach`, `knifeSlow` and `trayEase`
read it. A Rush and the Pace setting multiply rates (`PACES`): catch rates by 1.5 in a Rush (as before), the pan's
heat and the dial by 1.2. Wild: 1.25 and 1.1 by day, 1.85 and 1.35 in a Rush. Calm: no multipliers, and progress
counts half. A tutorial catch still ignores all of it. Stove, microwave and knife levels still widen the windows,
by less than before (0.012, 0.015 and 0.001 a level), so that buying them is felt as relief but the gradient wins.

**Pass line (written before the page was changed).** Every scalar is easier at rank 0 than before or the same,
harder at each rank than the one below, hardens more over ranks 0 to 2 than over ranks 8 to 10, is still hardening
past the top rank, and never passes these floors at the Wild pace in a Rush: food takes at least 0.55 s to cross the
sky; the fry window is at least 140 ms with a full stove and at least 150 ms in the worst state a save can reach
(rank 3, first stove); the dial window at least 110 ms; the tray is never more than 45 ms behind the finger; a
knife strike never takes more than 1.4 times its 0.21 s. `bots.mjs` asserts all of it.

**In human units** (`node measure.mjs feel`, Lively, three days into the rank, the stove and microwave a save of
that rank must have). "hit" is the chance a release lands in the fry window when a person's timing is off by
100 ms (normal error).

| Rank | Fall, day / Rush (s) | Gap between items by day, between forks in a Rush (s) | Fry window, day / Rush (ms) | hit, day / Rush | Dial window, day / Rush (ms) | Strike (ms) | Tray lag (ms) |
|---|---|---|---|---|---|---|---|
| 0 | 2.26 / 1.51 | 0.88 / 0.95 | 421 / 351 | 0.97 / 0.93 | 253 / 211 | 224 | 24 |
| 1 | 1.95 / 1.30 | 0.77 / 0.90 | 341 / 284 | 0.92 / 0.85 | 213 / 177 | 237 | 26 |
| 2 | 1.79 / 1.19 | 0.70 / 0.87 | 291 / 243 | 0.86 / 0.78 | 190 / 158 | 246 | 28 |
| 3 | 1.68 / 1.12 | 0.66 / 0.85 | 257 / 214 | 0.81 / 0.72 | 175 / 146 | 252 | 29 |
| 4 | 1.61 / 1.07 | 0.62 / 0.83 | 277 / 231 | 0.84 / 0.76 | 201 / 167 | 257 | 30 |
| 6 | 1.46 / 0.97 | 0.58 / 0.81 | 308 / 256 | 0.88 / 0.81 | 185 / 154 | 264 | 32 |
| 8 | 1.35 / 0.90 | 0.55 / 0.79 | 284 / 237 | 0.85 / 0.77 | 226 / 188 | 269 | 33 |
| 10 | 1.25 / 0.84 | 0.53 / 0.78 | 288 / 240 | 0.86 / 0.78 | 234 / 195 | 272 | 34 |

The fry and dial columns rise at ranks 4 to 6 and 8 because those ranks require a better stove or microwave; at a
fixed level every column only falls. Before this change a Rush at rank 1 fell in 1.6 s and the fry window was
393 ms with no Rush multiplier; the catch stopped hardening at rank 6 (1.02 s).

**Star lines.** Re-measured with `node measure.mjs lines 60` and written to `TARGETS` and `NIGHT_TARGETS`. They moved
little (rank 1 Rush 195/315/415 to 200/315/410; top rank 650/1485/2170 to 610/1545/2310): the scripted cooks react
fast, so a faster sky feeds them more. The ladder asserts pass on the new lines. All gear together is still worth
15 to 20% (`measure.mjs gear`); the bots' fixed thirty shifts now read 19%, so that band is 5 to 25%.

**What the scripted cooks cannot see.** They take a cook step's quality from a fixed skill number, so the fry,
dial and knife columns above are arithmetic and a timing model, not play. Tray lag and strike time live in the
page only. A person has not played the gradient.

**Decisions.** Tray lag has a small range (22 to 42 ms) because on a finger-following tray lag reads as broken
input and works against catching two near-simultaneous items. Chop slide, chop cuts, blender taps, guest patience
and arrivals still step by rank; they were not in the owner's list and are left for a later pass. `kitchen-pace`
values are unchanged. `start` records carry `grade`.

**Checked.** `bots.mjs`; `npm test` (110); phone check in both browsers; `walks/journey.mjs`, `edge-day.mjs`,
`ladder.mjs` with no page errors; `walks/grade.mjs` reads D 0.18 at rank 0 and 1.03 at rank 6 (0.64 on Calm) and
the cook step's own numbers from the page (fry band 0.171 and heat 0.555 at rank 6; knife strike 1.07 times at rank
0, 1.26 at rank 6).

**Outside review of the gradient (before merge).** Eight findings. Fixed: `hardness` could step back on a promotion
(days at a rank were worth up to 4, a rank 1.6) and froze at the top rank; it is now a rank's 1.6, days at the rank
climbing to exactly 1.6, plus 0.02 for every day ever played, and bots assert every promotion and the top rank. The
pace is fixed when a day or a Rush begins, so changing it in the pause card no longer splits one shift across two
profiles. The dial's limit was raised (band 0.11, speed 1.05) so its worst reachable window is over 110 ms, asserted.
A Rush multiplies at every pace, Calm included (1.25 and 1.1). A Rush's sky drops forks on its own timer, which the
first table wrongly showed as the catch gap; the fork timer is now on the gradient too (1.0 s nearing 0.7) and the
table shows it. A tutorial sits at the start of the gradient whatever the save says. Star lines measured again after
these. Kept, as decisions: a rank that demands a better stove or microwave gives a breather (the window widens at
that rank); knife and tray follow the gradient only, a Rush does not multiply them; the scalars follow a power law
toward a limit (the logarithm is in the progress), because each needs a floor a hand can still meet. Not fixed:
Rush shifts played do not advance the gradient, only days and ranks do; the scripted cooks still take cook quality
from a fixed skill.

### Looks pass 1: a cold art critique, and the first fixes (2026-11-28)

Eight shots of one sitting (`walks/journey.mjs`) went to an outside model as an art director with no context. Twenty
ranked defects came back. The top ones: a banner ("Chop!", "Shift 1") printed straight over the restaurant sign;
order tickets with the smallest type on screen; the sign and awning as the strongest band in the frame while food
falls past them; the reward stars and coins floating over the awning in near the same colour; a wood tray that reads
as a brown rail; the menu with three controls that all look like "start"; eleven equal-weight actions on the sheet;
mixed icon families.

**Fixed here.** Banners sit on a dark plate, so they read over anything. The end card's "Shift cleared" and the next
shift are two lines. A rank price the player cannot afford yet stays legible.

**Open, in order.** Ticket ingredients larger; reward pop on a dark badge by the guest; tray interior visible; one
start control on the menu (a taste call: variants for the owner); action sheet grouped; one icon family. The
critique's bold idea, a hot-air-balloon diner framing, is a candidate look.

### Looks pass 2: tickets and the reward (2026-11-28)

**Pass line, written before the change.** On a Rush ticket an ingredient of a three-item dish draws at 26 px or more
(was 19) and of a four-item dish at 21 px or more. Three tickets fit a 320 px wide screen in Turkish with no clipping.
A caught ingredient is still told from a missing one at a glance. The reward for a served dish (stars and coins)
reads on the brightest look: light text on a dark badge, opaque for at least half its life. The ticket rail's bottom
edge moves down by no more than 14 px, so the catch lane keeps its room. Checked in all seven looks, at 390 by 844
in English and 320 by 568 in Turkish, in two browser engines.

**What changed.** A ticket is 98 px wide (88 px on a 320 px screen; was 70). Ingredients draw at 27 px for up to three
items, 21 px for four in one row, 24 px on two rows for five. Stars and coins for a served dish are one dark badge
with a gold edge, solid for the first 72% of 1.25 s. The banner and the mission chip both sit under the rail's
measured bottom edge, so taller tickets cannot run into them.

**Checked.** `walks/looks.mjs` measures the rail in each of the seven looks: three tickets inside the screen at 390 px
(28 to 362) and at 320 px in Turkish (8 to 312), no ingredient outside its ticket, the staged badge opaque at 0.6 s.
The rail's bottom edge is 167 px with a five-item ticket (the old five-item ticket wrapped too; about 12 px lower
now). Three looks ran in the second engine. One real serve in `walks/journey.mjs` showed the badge over the wall.
The badge and the banner in the looks walk are staged with the page's own classes, not produced by play.

**Seen and not fixed.** On a 320 px Turkish screen the Rush counters run under the pause button. The tray interior
is still a brown rail from the play camera.

**Outside cold read of pass 2.** A second outside model saw one mid-play shot and one after-serve shot of each build,
unlabeled. It picked the new build: tickets easier to scan, the reward legible at arm's length (the old one "blends
into the cabinets"). Its worst remaining defects in the new build: a ticket can hide food that is still at the top of
its fall; several ingredient icons look alike at phone size; a caught ingredient has a coloured fill but no check mark.

### The Rush multiplier on the gradient (2026-11-28)

The owner, after reading the gradient table: the Rush multiplier is another scalar, so it belongs on the gradient
too. Until now a Rush multiplied fall speed by a fixed figure per pace (1.5 at Lively) and cook rates by another
(1.2), at every rank.

**Pass line, written before the change.** The multiplier grows with the same D as everything else and nears a limit.
At the owner's own state (rank 1, a few days in, Lively) it stays within 1.45 to 1.55, so the Rush he called fun does
not change under him. It is lower for a brand-new cook and higher at the top. At every pace and every D a Rush is
still faster than a day in both catch and cook. At the worst reachable state (top rank, many days, Wild, Rush, least
equipment the rank allows) food is still on screen below the ticket rail for at least 0.45 s on a 320 by 568 phone,
the fry window is at least 150 ms and the dial window at least 110 ms. The multiplier is fixed when a shift starts.
Star lines are measured again at Lively; Calm and Wild are measured too or named as unmeasured.

**What changed.** Each pace now gives a Rush a start and a limit instead of one figure: Calm 1.15 to 1.35 for the
catch (1.05 to 1.15 for the cook), Lively 1.3 to 1.7 (1.1 to 1.3), Wild 1.5 to 1.85 (1.2 to 1.35). The multiplier
moves from start toward limit as `toward(start, limit, D, 2)`: half way by about rank 1, most of the way by rank 4.
`sim.rushOf(pace, D)`; the page fixes it at the start of a shift and writes it to the run record as `x`.

| Lively, 3 days into the rank | rank 0 | 1 | 2 | 4 | 6 | 10 |
|---|---|---|---|---|---|---|
| Rush multiplier (catch) | 1.42 | 1.51 | 1.57 | 1.62 | 1.65 | 1.67 |
| Rush fall, seconds | 1.59 | 1.29 | 1.14 | 0.99 | 0.89 | 0.75 |
| Rush fry window, ms | 363 | 282 | 236 | 220 | 241 | 224 |
| Rush dial window, ms | 218 | 176 | 154 | 159 | 145 | 182 |

Before, at a fixed 1.5: rank 0 fell in 1.51 s and rank 10 in 0.84 s. The first Rush a save can open (day 2, the tutorial done) runs at 1.35.

**Against the pass line.** Rank 1 Lively: 1.51 (an assert holds it within 1.45 to 1.55). Faster than a day and
rising at every pace and D, under its limit (asserts on a grid). Worst reachable (top rank, a thousand days played,
Wild Rush, the fastest fork): food is in view under the tickets for 0.47 s on a 320 by 568 phone; the assert fails
at 0.420 s when Wild's limit is set to 2.1, so it does bite. At rank 3 for a thousand days with the first stove and
microwave, Wild Rush: fry window 170 ms, dial 122 ms. Wild's first limit, 1.9, failed the old 0.55 s crossing floor;
1.85 and 1.35 are the old fixed Wild figures, so Wild never runs faster than it already did, and is milder before
the top ranks.

**Lifetime days are a logarithm now.** The outside review played a save to day 1000 and broke the floors: the
lifetime term in `hardness` was linear (0.02 a day), worth twelve ranks by day 1000. It is `0.4 * log1p(days / 10)`
now: 1.0 at day 100, 1.8 at day 1000. Promotion still never steps back and the top rank still hardens.

**The tickets and the fall.** The in-view figure needed a measurement: how much of the lane the ticket rail covers.
`walks/looks.mjs` now reports it. After looks pass 2 a five-item ticket covered 24% of the lane on a 320 by 568
phone (5% at 390 by 844). On screens under 620 px tall the ingredients now draw at 22, 20 and 16 px in one row, the
rail ends at 140 px and 85% of the lane is in view, more than before pass 2.

**Star lines, measured again** (`measure.mjs lines 60`). They rose at the top ranks (rank 10 three stars 2310 to
2545): scripted cooks earn more in the faster Rush. Forks come at the same rate, so the gain is not more food; the
cause was not traced. For these cooks the multiplier is not purely "harder"; a person's catching error is not in the
model. The cook-time model now uses the Rush's own cook multiplier (it used a fixed 1.2). Stars by pace, 40 shifts each, Rush hour:

| rank | cook | Calm | Lively | Wild |
|---|---|---|---|---|
| 1 | new / good / sharp | 1.18 / 1.77 / 2.20 | 1.15 / 2.10 / 2.25 | 1.27 / 2.13 / 2.15 |
| 5 | new / good / sharp | 0.82 / 1.38 / 2.27 | 0.88 / 1.68 / 2.52 | 0.97 / 1.88 / 2.55 |
| 10 | new / good / sharp | 0.88 / 1.48 / 1.95 | 0.85 / 1.77 / 2.40 | 0.88 / 1.80 / 2.48 |

The lines are set at Lively. A Calm cook sees less food, so a good cook at Calm earns fewer stars
(1.48 against 1.77 at rank 10); a new cook's stars are about the same at every pace. Some ladder shifts need two
stars, so Calm is the harder pace to climb on for a middling cook.
Not changed here: lines per pace.

**Outside review.** Nine findings; fixed: the cook-time model's fixed multiplier, floors tested at too few days, Wild's cook limit over its old figure, tickets not redrawn on resize, and three wrong sentences here. Not fixed: no check ties the page's cook rate to the multiplier (a walk would have to cook in a Rush and read the rate).

**Unchecked.** No person has played a scaled Rush. Lunch rush lines were measured, the other nights' rules ride on
the same tables. The compact tickets were checked in one look at 320 by 568.

### Relief gear: upgrades that subtract from the gradient (2026-11-28)

The owner: at higher levels, unlock upgrades that divide or subtract a scalar to ease players.

**Pass line, written before the change.** Two pieces of Rush gear open at ranks 5 and 6. Each moves one group of
scalars back by a fixed 2.4 of hardness, which is one and a half ranks: the ceiling fan the fall speed, the oven
mitts the fry and dial windows. With a piece owned the scalar is exactly what a save one and a half ranks earlier
has, never easier, and it still hardens with every rank and day after. Neither piece costs time: the fan does not
slow the forks, the mitts do not slow the pan. Scripted cooks see the fan (their catch is the real one) and it must
not lower their takings by more than 3%; they do not see the mitts (cook quality is a fixed skill), so the mitts are
arithmetic only. The `kitchen-save` shape does not change; both pieces live in `kitchen-gear`.

**What happened to that pass line.** Two designs failed before the third held, and both failures are findings.

1. *Subtract 2.4 from hardness.* It does what the line says, and it is worth nothing where it opens: the curve is
   a logarithm, so one and a half ranks back from rank 8 is a 3% slower fall. Subtracting from the input fades
   exactly where relief is wanted.
2. *Divide the fall speed by 1.12.* Scripted cooks then earned 8 to 20% less at ranks 8 and 10. A slower fall is a
   longer wait for each ingredient, so fall speed is throughput as well as difficulty. This also explains why the
   star lines rose when the Rush multiplier grew.
3. *Shipped.* The **ceiling fan** (rank 5, 450 coins) divides the roll for unwanted food on the forks by 1.5 (rank
   10: 40% to 27% a side). A fork never holds two unwanted things and a lone guest's fork always holds one, so the
   share that falls moves less than the roll: about 32% to 23% at rank 10. It costs no time. The **oven mitts** (rank 6, 600 coins) make the fry and dial windows a fifth
   wider about their middle; the pan and dial run no slower. The windows keep narrowing with hardness underneath. The roll for unwanted food stops at 40% from hardness 11 (about rank 7) with or without the fan, so with the fan it stops at 27%.

**Measured** (600 paired seeds a cell, Lively, ranks 5, 8, 10, Rush hour and Lunch rush, new and sharp cooks): the
fan is worth +4.7 to +8.8% of takings to a new cook and +0.5 to +4.5% to a sharp one, each within about 2.5 points;
no cell is negative. A first run of 80 shifts a cell was too noisy to say this (it showed one cell at -2.1%, and the
outside review found -4.2% in another cell on other seeds). All eight pieces together are worth 17 to 24% at ranks 6
to 10 (13 to 20% without the two new ones). The check on gear at rank 4 counts only gear a rank 4 save can own.

**Mitts through the page** (`walks/mitts.mjs`): a rank 6 Rush played to the first fry reads a window of 0.504 to
0.736 without the mitts and 0.481 to 0.759 with them, 1.2 times as wide about the same middle. The meter draws and
the judge reads the same field.

**Outside review (eight findings).** Fixed: the check on gear at rank 4 had been commented out by a `//` on its own
line; the fan check used the code's own divisor and now uses plain numbers; buying gear from a stale tab wrote an
old day and old coins back (the purchase now takes the whole stored save first); the `gear` measure equipped gear a
rank could not own; the Turkish mitts line now names the green; the notes gave the roll as the share. Answered by
measuring: the 3% loss (noise at 80 shifts). Kept: the roll stops at hardness 11, now said above.

**Unchecked.** The dial with mitts through the page (the same one line of code as the fry, not walked). Prices are a
guess against rank 5 and 6 takings (about 600 to 1500 a shift). No person has played with either piece. The kit's
`relief` eases the hardness; these pieces divide the value instead, because easing a logarithmic hardness fades at
high ranks (design 1 above).

Shop, through the page: at rank 6 both cards show in English and Turkish at 390 and 320 wide with no clipped text, and buying the fan took 450 coins and wrote it to `kitchen-gear`.


### Tray lag gets a visible cause (2026-11-28)

The owner's ruling: added input lag is allowed only with a visible cause, such as a heavier tray or a line in help
(`docs/design/principles.md`).

**Pass line, written before the change.** The lag itself does not change (`trayEase`, the same numbers). The tray
already leaned with its speed; it now leans with how far it is behind the finger, so the lean is the lag drawn: for
the same finger speed a tray at the hard end of the gradient leans about 1.9 times as far as at the start (45 / 24).
The lean is 0 at rest, 0 when the finger holds the tray against the edge of the screen, back under 0.02 rad within
half a second of the finger stopping, and never more than 0.25 rad. It is a drawing only: catching reads the same
tray position as before. The pause card says the cause in one line, in English and Turkish. The page reports the
lean so a walk can check all of this.

Correction to the lag figures above: 22 to 42 ms is 1 / rate. Stepped once a frame at 60 a second the tray runs
about 14 to 34 ms behind (principle 9 in the shared principles).

**Raised to the stated range (owner, 2026-11-28: "Raise").** The page now steps the tray with the kit's `trail`,
which settles exactly 1 / rate behind a steadily moving finger at any frame rate. So the tray is 22 ms behind at
the start of the gradient and nears 42 ms, on a 60 Hz and a 120 Hz phone alike; before, a faster screen had more
lag than a slower one. `trayEase` and its numbers are unchanged, the "light" setting still gives the day-one 22 ms
at any rank, and the lean draws the larger gap (it is about 1.3 to 1.5 times what it was at 60 frames a second,
still capped at 0.25 rad). Not played by a person.

**Built.** `sim.trayLean(gap)` gives the lean (1.8 rad for each lane unit behind, at most 0.25); the page takes the
gap from the finger's place held inside the screen edge, so a tray against the edge does not lean. The follow step
is the kit's `follow`. The pause card has the line and a new setting, **Tray: heavy / light** (`kitchen-traylag`,
default heavy; the tracker item asked for it). Light keeps the tray at its first-day rate at any rank, so a player
who dislikes the added lag can turn it off. The first-day lag (about 15 ms at 60 frames a second) stays, and with
Light the tray is in a different place at high ranks than with Heavy, which is the point of the setting. Play records carry `lag`.

**Measured through the page** (`walks/tilt.mjs`, a 0.6 s sweep across half the lane): lean at rest 0; during the
sweep 0.042 rad at the start of the gradient and 0.076 rad at rank 10 (1.81 times; the pass line's 1.9 is 45 / 24 in continuous time, and stepped once a frame at 60 a second the limit is nearer 2.3); under 0.001 rad half a second after the finger stops; 0 held against the edge; with Tray: light
at rank 10, 0.042 rad, the same as day one.

**Unchecked.** Whether a person reads the lean as weight, or reads the lag as broken, needs a person on a phone.
At slow finger speeds the lean is two to four degrees, which may be too little to notice. The pause card is the
only place the line appears. The pause card scrolls at 320 by 568 (it did before this change).

**Outside review (eight findings).** Fixed: a lean could be left over on the menu, a card or a result (it is now
set to 0 outside the catch); the drawn lean trailed the gap (its easing is two and a half times quicker, so the
sweep ratio now reads 1.77); the help line read as if Light had no lag at all and, in Turkish, as if the tray rose;
the walk had no assertions (it now fails on each pass-line item, switches the setting through the pause card and
checks the menu); the 1.9 figure. Not fixed: a failed storage write leaves Heavy on while the record says Light,
and two paused tabs can show different labels (both are the shared settings kit's behaviour).

### A check mark on caught ingredients (2026-11-28)

From the outside cold read of the tickets: a caught ingredient had a coloured fill and nothing else, which reads as
a highlight, not as done. **Pass line, written before the change.** Each caught ingredient on a ticket carries a
green check mark at its lower right, readable at 320 wide and on short phones; an ingredient not yet caught has
none; the icons keep their sizes and the tickets keep their widths (the looks walk's numbers do not move).

**Checked through the page** at 390 by 844 and 320 by 568: two caught ingredients each carry the mark, nine uncaught
ones carry none, and the icon boxes are the sizes they were (27 and 24 px; 22 and 16 px on the short phone). The
looks walk's rail numbers at 320 wide are unchanged (three chips, 8 to 312, bottom 140, 85% of the lane in view).
No outside read for this change alone; it goes into the next cold read of the tickets.

### The menu's start controls in two lanes (2026-11-28)

The menu showed a Day button, a Shift button and a row of numbered pips with nothing saying how they relate. Four
layouts went to the owner on one sheet (today, two lanes, one button with a switch, two tiles); two lanes is the
recommendation and is built here as the default while the pick is open. **Pass line, written before the change.**
The menu has two labelled lanes, Story and Rush hour. The Rush label says which shift is next and out of how many.
The Rush button is as wide as the Day button and a different colour. The pips stay under it and still do what they
did (replay a cleared shift, say what opens a locked one) but are smaller, so they read as progress. Nothing about
what a button starts changes. The card fits 320 by 568 in English and Turkish without the Day button leaving the
screen.

**Checked through the page** at 390 by 844 in English and 320 by 568 in Turkish, at rank 1 (shift 1) and rank 5
(shift 5, four cleared): the Rush label reads "Rush hour · shift 5 of 12"; the Day button is 199 px wide and the
Rush button 199 to 228 px; at 320 by 568 the Day button sits at 131 to 182 px and the Restaurant button ends at 404
px; the card is not wider than the screen; the ladder walk still starts a shift from the button and reads a locked pip's line (it does not replay from a pip).
**Unchecked.** The owner has not picked; this is the recommended layout, not a decision. No outside cold read yet.

**Outside cold read** (three unlabeled screenshots, old and new): the reader took the new layout as faster to
understand, because the labels say there are two modes and what the numbered row belongs to. Its defects: the pip
row runs off the side at 320 wide with nothing showing it scrolls (as before this change); cleared shifts in the
fixture looked disabled (the fixture had stars on shifts the save had not reached, which a real save cannot have);
the button's stars are what the shift needs while a pip's are what was earned, and nothing says so; the Turkish
mission line "Çöpe kullan" did not parse (fixed: "… hamlesini kullan"). Not fixed: the scroll cue and the two
meanings of the stars.

### A wildcard look: Balloon festival (2026-11-28)

The looks critique's bold idea was a hot-air-balloon framing. It ships as an eighth choice of the Style setting, not
as the default. **Pass line, written before the change.** Style has a new value, Balloon festival: a sunset sky
with hot-air balloons drifting among the sky gardens. The balloons are behind the play (never in front of falling
food, tickets or the tray) and are not drawn in any other look. The default look and the other six render as they
did. The tickets, banner and reward badge pass the looks walk in the new look at 390 and 320 wide.

**Built and checked.** `LOOKS.balloon` in `art.js` with five balloons 8 to 12 units behind the play, drawn only when
the look asks (`balloons`). The looks walk in the new look and in the default at 390 by 844 and 320 by 568 gives
the same rail, banner and reward numbers in both (three chips, icons 27 and 24 px, 95% and 85% of the lane in
view), and the shots show the balloons behind the sign and the tickets. **Unchecked.** No outside read. Not walked
in WebKit beyond the phone check's load. The sunset sky is strong near the top; whether it is too much is the
owner's eye.

### Menu round 2: a cog, the balance, Shop, and styles earned by rank (2026-11-28)

The owner picked the two-lane menu and asked for: settings under a cog at the top, the balance shown better, the
shop called Shop, and some styles locked behind progress. **Pass line, written before the change.**
- The menu card has a coin pill at its top left and a cog at its top right. Style, language, sound and music are
  hidden until the cog is tapped, and tapping it again hides them. The lab's recording notice stays in view.
- The button, the shop's title and the end-of-day button read Shop (Dükkân), not Restaurant.
- Styles open by rank: Sunny diner, Watercolour and Cartoon from the start; Toy diorama at rank 1, Comic at 2,
  Night market at 3, Clay at 4, Balloon festival at 5. The Style button steps through open styles only, and a line
  under it names the next style and the rank that opens it. A style a player already has selected is not taken
  away. Ranks never go down, so an opened style stays open.
- The rank sits beside the balance instead of on a line of its own under the Shop button.
- The card fits 320 by 568 in Turkish with the Day and Rush buttons and the Shop button on screen.

**Result.** `walks/cog.mjs` asserts every line above at 390 by 844 in English and 320 by 568 in Turkish and prints
`cog: ok`. Day, Rush and Shop buttons end at 226, 333 and 448 px of 568 with settings closed. The message for a locked
shift moved from the rank line to its own line under the shift row. Not checked: no person has used the cog; the
style ranks are a first guess; WebKit ran the phone check only, not this walk. A style chosen with `?look=` or kept
from before is usable below its rank by design.

**Outside review at PR open (eight findings).** Fixed: at 320 wide the open settings pushed the cog off screen (the
top bar now sticks to the top, and focus moves to the Style button); "Every style is open" could show while a style
was still locked, and a kept style dropped out of the cycle after one tap (the line now goes by rank, and styles the
visit arrived with stay in the cycle); a style changed while the view loaded was not applied; "Next style" read as
what the next tap picks (reworded); the coin pill had no spoken label; the locked-shift line appeared and filled in
one step; the open cog's glyph had low contrast; Turkish "Dükkânı aç" started a day, not the shop (now "Günü
başlat"). The record switch is now also behind the cog, so it can be turned off before a first run. Not fixed: the
rank is cut with an ellipsis when a long Turkish rank name meets a large balance at 320 wide; the star on the Rush
button still reads as earned rather than needed.

### Menu: a steady load and an animated cog (2026-11-28)

The owner: the menu's buttons jump while the page loads, and the settings should animate open and closed.
Measured first: the static card paints with a Play button only (376 px tall), then the script fills in the day, the
Rush lane, the shift row and the Shop button and the card grows to 521 px. The card sits at the bottom of the
screen, so every control moves up by 145 px. On a phone the gap between the two is the script's download.
**Pass line, written before the change.**
- From the first frame the card is visible until 3 s after load, no menu control changes position or size
  (a frame-by-frame log of their boxes has one entry while visible).
- The card fades in once the script has filled it. If the script fails, the card still appears after a few seconds.
- Tapping the cog grows the settings over about a quarter second and the card moves with it, with intermediate
  heights on the way; tapping again shrinks it. Closed settings cannot be focused. Reduced motion skips the animation.

**Result.** The card stays unseen until the script has filled it, then fades in over 0.18 s; `walks/cog.mjs` logs the
boxes of seven menu controls each frame and asserts one entry while the card is visible (main before this change
logged two, 145 px apart). The settings open through a grid row that grows from 0 to its full height in about
0.26 s where the browser can animate grid rows (it snaps on older ones) (heights logged per frame: 0, 37, 72, 103, 129, 150 ... 194 px), the cog turns a quarter turn, and closed
settings are `inert`. Outside review: the unseen card now uses `visibility`, so it takes no taps or focus; the fallback moved to 12 s; focus returns to the cog on close. Not checked: a person on a slow phone connection; the 12 s fallback.

### Owner notes of 2026-11-29: menu, shop, cutting board, Rush length and start

The owner: a Rush shift is too long and could start harder than the story; the shop's scrolling middle is too
narrow; small things such as a radish vanish under the cutting board; the menu should not move when settings open.
**Pass lines, written before each change.**
- Menu: opening or closing settings moves no menu button (frame by frame, Day, Rush, Shop and the balance keep
  their position). The settings appear as a panel from the cog and fit on screen at 320 by 568. A tap outside closes it.
- Shop: at 390 by 844 the scrolling list is at least 30% taller than before (375 px) with the same items.
- Board: every ingredient's lowest point is on or above the board's top when laid out to chop, and every bit that
  settles on the board rests on it. The check must also show the old placement failing.
- Rush: a shift lasts 90 s (Lunch 70 s), the Lively Rush multiplier starts at 1.45 (was 1.3), and the star lines are
  re-measured so the bots' spread checks still hold.

**Results.** Menu: `walks/cog.mjs` logs the four controls each frame while the panel scales in and asserts one
position; the panel fits at 320 by 568 in Turkish. Shop: the list is 505 px at 390 by 844 (was 375, +35%); the rank
box is tighter, the two foot buttons share a row, and on phones the shop card is 12 px from the edges. Board: the
board's top is 2.1 cm above where every ingredient was laid, so all of them sat partly inside it and a radish, the
flattest, all but vanished; pieces are now seated by their lowest point, and a bit landing on the board is raised
onto it. `walks/board.mjs` asserts the old placement sank every ingredient and the new one seats all of them, then
plays a Rush and checks pieces and settled bits. Rush: new star lines from `node measure.mjs lines` (rank 0 one star
110, was 145); rank 1 Lively Rush multiplier 1.60 (was 1.50). Not checked: how a person feels the shorter,
faster shift.

**Outside review (Opus, eight findings).** Fixed: cut slices had stopped flying (spawned under their new rest height,
so they landed on the first frame; the board walk now asserts slices fly); a tap outside the settings panel also
pressed what it landed on (now used up, as a popover does; the walk taps Shop through it and stays on the menu);
Escape did not close the panel and focus could wander behind it (Escape closes, focus moves into the panel, and
focus leaving by keyboard closes it); the shop's rank button was 38 px tall (now 44); settled bits hovered up to a
centimetre (precise boxes, rest offset 3 mm); the knife and the aim plane were still at the old board height (both
follow the measured top). Not fixed: a Rush best score earned on 120 s shifts stays as the best to beat; pieces that
slide past the board's ends at high ranks hang beside it, as before this change.

## Owner note of 2026-11-29: a Rush where you switch freely (a setting to try)
The owner: Rush could differ more, "letting you switch between collecting and cutting and cooking arbitrarily,
making that the challenge", unsure. Built as a setting, **Rush: switch freely** (key `kitchen-juggle`, values
`one` and `juggle`, default `one`), fixed when a shift starts and sent with the shift's record, so it can be tried
and compared without changing the default.

Rules in the switch-freely mode: going to the stove is the player's choice (a Cook button when a guest's food is
all on the tray; nothing happens by itself). At any live station a Sky button leaves the dish where it is; the sky,
frozen while you were at the stove, falls again from where it stopped; a Back button returns to the same station.
The guest at the counter keeps waiting while you are away, and their tip is set when the dish is served, not when
it starts. Food already frying keeps frying while you are away (the Back button fills as it heats: green in the
band, amber past it, red once it is burnt), and it is judged when you return if it reached the green. One dish at a time.

**Pass lines, written before the change.**
- Default mode: `node bots.mjs` still ends `rush: ok` with the same numbers, and no switch button ever shows.
- Switch-freely mode: a walk starts a fry, goes to the sky, catches at least one item there, returns to the same
  dish, serves it, and the shift can still end. The sky does not move while the player is at a station.
- A tap on the switch button during the microwave step does not stop the needle; one during the chop step does not
  strike.
- The doors can close while a dish is left, and the shift ends only after that dish is served.
- A fry left on the heat reaches the burn zone with the button red, and is judged on return.

**Results.** `node bots.mjs`: the default mode is unchanged (`rush: ok`); new checks show the sky frozen while the
cook is at a station and falling while away, the counter guest's patience draining and the tip set at the serve, a
guest who serves themselves while a dish is left not taking the dish's place, and a shift whose doors closed ending
only after the left dish is served. Making the sky run at the stove fails the frozen-sky check. `walks/juggle.mjs`
(English and Turkish, 390 by 844) turns the setting on from the menu, sees that nothing goes to the stove by itself,
leaves a fry and a chop step three times without finishing them, sees the sky fall and items caught while away,
returns to the same station and dish each time, and leaves a fry until the button turns green and then red, after
which the fry is judged on return. A lifted key or finger while away no longer starts the fry's grace timer (it
would have served the fry raw a moment after the return). Not checked: the microwave and blender stations in this
mode, and how it feels to a person. Juggle shifts use the same targets and ladder as one dish at a time.

**Outside review (Opus, eight findings, all fixed).** A thumb or key that went down in the sky and lifted after Back
started the fry's grace and served it under the band (a lift now judges only a pan that was held); a pause while away
did the same (no grace while away, and Back clears it); the switch button stayed drawn over the pause card, the menu
and later days (hidden off the play screen and when a Rush is cleared); time away counted against the chop and
blender timers (the clock is moved on by the time away); red on the button came before the fry was actually burnt
(now green, amber past the band, red past 0.95, where it is judged burnt); a fridged guest at the counter lost
patience (the fridge time is used first); a tap on a guest while away did nothing silently (it now says to go back
to the dish first: the wheel is for a cook with no dish at the counter); a Rush started from the test hook while away
left the old dish in the scene.

## Owner notes of 2026-11-29 afternoon: loading button, rank needs, picking a shift, the switching setting
The owner: the greyed Play button while loading should show that things are loading; pressing the Bistro rank-up
before its needs are met should highlight what is missing; a Rush shift number should not start the shift, only the
Rush button; "switch freely" adds nice difficulty but can confuse unless explained, so it stays an option.

**Pass lines.** While the guest models load, Play reads "Loading N%" with N rising, full colour, moving stripes,
and nothing on the menu card moves when it turns into Play. Pressing an unready rank lights up every missing
building (and the coins when short) and buys nothing. Pressing a shift number leaves the menu as it is, marks the
number and puts that shift on the Rush button; the Rush button then plays it. The switching setting has a line
under it in the menu and the pause card saying what it does.

**Results.** `walks/menu3.mjs` holds the guest models back and reads "Loading 93%" in full colour with stripes, then
the ready label; a Diner with 40 coins pressing "Become a Bistro" lights Tray, Microwave and Tables and the coins,
and stays a Diner; tapping shift 1 under "Shift 3" changes the button to "Shift 1", starts nothing, and Rush then
plays shift 1; the pause card shows the setting's line. `walks/cog.mjs` still finds the card frozen while loading,
in English and Turkish, at 390 by 844 and 320 by 568 (the Play button now has one width in both states). Not
checked: how the progress reads on a slow phone network (it counts model files, not bytes).

**Outside review (Opus, four findings, all fixed).** Keyboard focus fell to the page after picking a shift number
(it now stays on the number); with every shift cleared there was no way back to the open shift (a second tap on
the picked number undoes it); the rank button and the picked number said nothing to a screen reader (the button is
described by the next-step line, which now reads what is still needed after a press and is announced; numbers carry
aria-pressed); a pick outlived a Story day (it lasts one visit to the menu).

## Tester note of 2026-11-27 (t1, note #275): the wheel on phones, exploring, picking the dish

The tester played a build from before the Rush rebuild (2026-11-27). They said that the action wheel is not part of mobile play, that the
kitchen is "not explorable like I said it should be", that they want to pick the dish they make, and that they want to explore their own
kitchen in a third-person view. No earlier note from this tester about Sky Kitchen is in the notes database, so "like I said" points at
something the lab has no record of; it is not reconstructed here.

**Reproduced on 2026-11-29, current main, WebKit at iPhone 13 size.**
- From a Bistro save (rank 2, `MOOD_FROM`), the pink Wheel button shows when a guest orders. It stays up for about 1.6 s of game time on a calm guest and 3.2 s on a moody one, then the catch starts by itself.
- Before the Bistro it never shows.
- In a Rush, a tap on a guest's ticket opens it (since 2026-11-28, after the tester's build).
- Nothing here is specific to phones. The likely causes are not yet having the Bistro rank, or the short window. Not changed in this run: the owner is reworking this game today, and the window's length is part of the order flow.

### Left as a proposal (2026-11-29)
- **Walk your own kitchen in third person.** The room already has five focus views (dining room, the line, counter, front door, kitchen) and guest models. The slice would be:
  - a chef model the player steers with the kit's stick between those spots, with a follow camera;
  - each spot works like a station: the counter calls a guest, the stove cooks, the shop is the pass.
  - It changes what the game is, so it needs the owner's word before it is built.
- **Pick the dish.** Today the guest's order picks the dish. Two forms that keep the order loop:
  - a "chef's special" on the menu card that the player sets before a day, which guests order more often;
  - in a Rush, choosing which guest's ticket to cook first. The ticket tap already does part of this.
- **The Wheel window.** Keep the Wheel button up until the player starts the catch (a Catch button beside it) rather than for 1.6 s. Or show it locked, with "Bistro", before rank 2, so players know it exists.

## Audit pass (2026-12-01): wording, saved data, records, headers

Pass line: three read-only reviews (bugs, cheating and trust, English and Turkish wording); fix what holds up, with a check for each.

- **Wording.** Both languages have the same keys and placeholders (checked by script). Fixed: "Three strikes!" (a robbery or a lost fight is a strike too), rank names in Turkish ("{stars} rütbesi gerek", "Bu rütbede en iyi"), "Move up to {rank}" (was "Become a The Top Table"), Turkish microwave was "Fırın" (oven), two fruit bowls with one Turkish name, coins called "jeton" once, the keyboard line now lists chop, blend and ring up, "a ticket is full" instead of "a dish is ready" in the switch-freely lines, one Turkish word for a wheel action ("hamle"), "Gök" for sky everywhere, and a dozen smaller Turkish grammar fixes.
- **Still open, wording.** Story scenes, missions and daily specials (`story/*.json`) are English only, so a Turkish player reads them in English. Screen-reader labels in `index.html` are English only. 🔥 is not named anywhere.
- **Saved story.** `kitchen-story` was adopted with only `seen` checked. A hand-edited or broken value stopped a day from starting (`wantedDishes` and `count` threw) and its text reached `innerHTML`. Now `story.clean()` keeps only well-formed parts, and `banner()` builds its text with `textContent`. Check: `bots.mjs` "story save cleaned".
- **Play records.** Any run driven by a `window.kitchen*` test hook, `?seed=` or `?recipe=` now carries `tampered: 1` in `rec.start`, and the first hook call sends a `hook` event. The record endpoint authenticates nothing, so lab counts stay untrusted for decisions: count distinct players over days, not raw records.
- **`?recipe=`** used `in`, so `?recipe=toString` passed; now `Object.hasOwn`.
- **Headers.** `/kitchen/*` now sends a Content-Security-Policy, nosniff and a Referrer-Policy. Tested by injecting the policy into the live page in Chromium and WebKit: no violations through load and the first day; a stricter control policy did report violations, so the test can fail.
- **Story in Turkish.** `story/tr.json` holds the Turkish for every scene, mission, choice and daily special (44 beats, 9 specials, lines at most 90 characters). The saved story keeps English and ids; `beatText`, `storyMissionText` and `spText` in main.js pick the language when the text is drawn, so a language switch changes it all and old saves need nothing. A finished special's banner now shows the dish name instead of its id. Check: `walks/storytr.mjs` with `LOC=tr-TR`.
- **Bugs fixed** (from the bug review; each traced in code):
  - A pause (Esc, app switch) during a fist fight or the Manners Wheel left the overlay over the pause card, and fist taps counted while the fight clock was stopped. Now pause hides both, taps and Wheel picks are ignored while paused, and Resume brings them back. Check: `walks/pausefight.mjs` (fails with the fix removed).
  - The register could pay a coin twice when the page was hidden while coins flew (the fallback timer paid the rest, then the coins landed). Each coin now adds at most what is still owed.
  - Tables level 3 and 5 seated one guest fewer than level 2 and 4 (`% 2`). Now any second table adds one guest and more tables never seat fewer. Follow-up the same day: every Tables level past the first now adds one guest a day, so the shop's "More guests" is true at every level. Guests a day by rank and Tables level 1 to 6: Food cart 3 to 8, Bistro 4 to 9, Fine dining 5 to 10, Rooftop Garden 6 to 11. Days get longer as tables are bought (about 30 s a guest in the bot runs, so a full Rooftop day is about 5.5 minutes). Watch day length and drop-off in the records; the earlier rule (+1 at even levels) was a `% 2` slip, not a tuned value.
  - A key held while the window lost focus stayed held (tray drift, a fry that never ended). Keys now clear on blur and pause.
  - With two fingers on the pan, lifting the second one judged the fry while the first still held. Active pointers are now counted.
  - A pause during a run of story toasts dropped the rest for good. The next toast now waits out the pause.
  - The pause card in a Rush said "Coins you have taken stay", but a quit Rush pays nothing. It now says the shift's coins are paid only when a shift ends on its own.
  - Every potato fry made five new stick shapes and never freed them. They now share one.
- **Not fixed:** a fast double-tap on a story card's OK could land on the next card's choice (plausible, not reproduced).
- **Wheel shown locked (2026-12-01, bead lab-l4a).** A tester at rank 0 reported the Wheel missing from mobile play; it opens at the Bistro (`sim.MOOD_FROM`), and the same device used it 22 times in 9 runs once there (n = 1 device). Before the Bistro the Wheel button now shows grey with "🔒 Bistro" while a guest orders (not on the very first guest); a tap explains when it opens, opens nothing, and records a `wheelLocked` event. Check: `walks/wheellock.mjs`. For readers of the lab data: a Story "day" finish cannot be lost, so its finish rate is not comparable with Lantern reaching dawn.
- **Rush review, round 2 (2026-12-01).** A fuzz of `shift.js` (600 shifts, ranks 0 to 10, both nights, switch freely on and off, random actions) kept every rules invariant, so the fixes are in the page around it:
  - The 0.9 s after a fist fight left the Cook button, Q and other tickets live: a dish could start, the camera jumped to the sky, and the fight win was lost (ladder shift 12 not credited). `swapState` and `openActs` now wait on `rush.hold`, which covers the sheet, the fight and that beat.
  - `readRush` dropped `seen.juggle`, so the switch-freely tip came back after every reload.
  - A moody guest who was turned away used up the Microwave mission's forced mood (about 1 shift in 300 at ranks 2 and 4 had no moody guest seated). Only seated moody guests count now.
  - Quitting at the microwave left it lit on the menu and into the next shift.
  - The lock-out mission chip kept 🎯 after the doors closed for good; it now shows lost.
- **First-session and accessibility pass (2026-12-01).** From a fresh-save review at 390 and 320 px, en and tr, keyboard only and reduced motion:
  - Keyboard players were stuck on the first story card: the play-screen key handler ate Enter and Space. While the card is up, those keys now press its button, and focus moves to that button when the card opens. Checked: Enter closes it, Escape then focuses Resume.
  - The Chop button cut wherever the knife hung (1 cut, 3 misses on day 1). While the pieces stand still it now cuts the uncut piece nearest the knife; once they slide (Diner on), aiming stays the player's job, and two misses in a row say to tap the piece. On touch the banner now gives the same instruction as the coach. Checked at 320: four taps finish the dish.
  - A fresh menu showed the Rush heading with no button; the heading now hides with it.
  - The mission chip puts its count first, wraps to two lines and keeps clear of the ticket; at under 360 px the Chop button shrinks to 84 px so it clears the ticket.
  - Screen readers: the coach line is a polite live region, the story card is a labelled dialog, the banner (a repeat of the coach) is hidden, and every aria-label in index.html follows the language (`aria*` words). Screens move focus to their main button.
  - Reduced motion: no camera shake, no white flash, CSS animations and transitions end at once.
  - Shop build and jump buttons are 44 px tall; small orange text (story speaker, "for" tags) is darker for contrast.
  - Left for the owner: white text on the orange main buttons is about 2.6:1 (needs 3:1). Darkening `--accent` changes the game's look, so it is a taste call.
- **First-day polish (2026-12-01).** From the same review: on desktop a first-time player sees the keys line under Play (it was only inside the closed settings); the shop marks the one building to buy first (➜ and a gold ring) so three prices do not compete; the pause card hides the Rush rows until a Rush has been played and the heavy-tray rows until the first rank-up. Checked in a walk: keys line shown on a fresh desktop menu and gone after day 1, pause on day 1 shows no Rush or tray rows, the shop marks Tray at rank 0.
- **Regression review of the accessibility pass (2026-12-01).** A second review found four problems in it, all fixed:
  - The blanket reduced-motion rule jumped every floater (coins, strikes, refusals) and the splat to their invisible end. Now only pops, shakes and pulses stop, and floaters and the splat fade in place. Checked: floater opacity 0.14, 1, 1 under reduced motion, where it was 0, 0, 0.
  - A held Enter picked a story choice on the next card unseen (the new focus let the browser's own key click land). Repeats never press a card or screen button now, and story buttons ignore presses in the first 300 ms after a card opens. Checked: the choice stays unpicked.
  - The banner was hidden from screen readers but carries messages the coach never says (fight result, doors closed, mission done). It is a polite live region now.
  - The chop-miss line now fits the input (tap the piece, or move the knife first) and stays quiet during the first tutorial chop. The menu Play button takes focus once it finishes loading.
- **Main button contrast (2026-12-01).** White on the accent orange was 2.6:1. The main buttons now use #ff6122: the same hue, lightness down from 64% to 57%, the smallest step that reaches 3:1 (large-text AA; the buttons are 21 px bold). The story card's OK grew to 19 px so it counts as large text. Titles and other accent uses keep #ff7a45. Still under 3:1: white on the amber Rush button (#ffb347).
- **Rush button contrast (2026-12-01).** White on the amber Rush button was 1.8:1; its text is now ink (about 9:1), the amber stays.

## 2026-12-01: tester t1's ideas for normal days, and Spanish (notes #291, #298)

**#291, answering #278 ("which should we build first?", "Something else"), in my words:**
1. A rare visit (about 4% a shift) from a famous chef who tastes your food. A heartbeat on screen and its sound, because you are nervous. The cooking is much harder, with only one retry, and if the chef is not satisfied they take half your money.
2. For normal guests: a microwave, pan or blender result that is not on the green gets thrown back in your face, and the guest pays half or less.
3. Robbers (about 3% a shift) who come into the shop. If they succeed they take half your money. The player gets choices for dealing with them ("I will leave that up to you").

**#298, answering #288 (the Turkish story):** the tester usually plays in English and asks for a Spanish option, as more common than Turkish. The Turkish lines therefore still have no tester review.

Built since (PR 672, below): the famous chef, thrown-back dishes and robbers. Still a proposal:
- **Spanish.** `kit/i18n.js` takes any language table, so a third language is a new `es` table for `words.js` (about 30 KB) and the story (`story/`, the Turkish is `tr.json`, 13 KB), plus a language button that can cycle through three (`kit/lang.js` assumes two today). The lab already collects requests for other languages through `langAsk`.

## Tester note of 2026-12-01 (t1, note #291, answering #278): famous chefs, strict guests, robbers

Asked what to build first, the tester asked for three things:
- a rare visit from a celebrity chef who tastes your food, with a visible heartbeat and its sound, a much harder dish, only one re-catch, and half your money taken if they are not satisfied, at a 4% chance;
- ordinary guests who throw the food in your face and pay half or less when the microwave, pan or blender is not stopped right on the green;
- robbers at a 3% chance who take half your money if they succeed, with a choice of how to deal with them.

t1 directs the games, so all three are built, in Story days only (not the Rush, not the first-day tutorial).

- **Famous chef** (`sim.CRITIC`, `rareGuests`). Each guest after the first who has no mood has a 4% chance to be one. The chefs are invented (Chef Blaze Marlowe, Chef Rosa Thunder, Chef Kenji Stormpot, Chef Vivi Saucier). The tester named a real chef; the repository and the site are public, so no real person is in the game. The chef's name is on the ticket and the line chip shows ⭐. In the line the chef's patience does not drain, so they cannot be dodged by leaving them to walk out. While the chef is in, a heart beats at the right edge, the screen's edge pulses red, and a low lub-dub plays (sound on) with a short buzz. It beats faster during the catch and the cooking. Reduced motion keeps the heart and drops the pulse. The catch is harder (+2.5 on the catch's hardness), the fry and microwave windows narrower (+2.5 on the grade), and the blender needs 4 more taps. Catch again works once; after that the extra card's button says Give up. Pleased means three stars and nothing burnt: the chef pays 3x price and tip. Anything less, or giving up: the chef takes half your coins (rounded down) and pays nothing. Our own addition: the 3x pay, so the visit has an upside as well as a risk.
- **Strict guests** (a setting, `kitchen-strict`, default `on`, per the owner's options-as-settings rule). With it on, a dish whose pan, microwave or blender step scored under 1 comes back in your face, and the guest pays half the price, no tip. From the Bistro the payback Wheel then opens as for any thrown dish. The blender has no green; its "green" is filling the jug within its par time. The setting is a button on the menu settings and the pause card ("Guests: strict" / "Guests: kind"). Every day's start record carries `strict`, and changes are `setting` events. Watch how many players turn it off.
- **Robbers** (`sim.ROBBER`, from the Diner). Each guest after the first has a 3% chance to bring a robber in before them, at most one a day. A card offers three choices. 🥊 Fight (the fist-fight tap race): win, and they drop 10 + 6 × rank coins; lose, and they take half your coins. 💰 Hand over the till: they take only today's takings so far. 🚨 Hit the alarm: half the time they run, otherwise they take half. Keyboard: the focused button takes Enter, and 1, 2, 3 pick. The heart beats while the card is up. The day-end ledger shows "Robbers took" and "Famous chef took" as their own rows. "Robbed" stays the Wheel's rob.
- Lab events: `critic {step: in|won|lost}`, `robber {step: in|gave|alarm|alarmFailed|fightWon|fightLost}`, and `thrown` now carries `strict`. Test hooks: `kitchenCritic()`, `kitchenRobber()` (both mark the run tampered), `kitchenRareState()`.
- Found by the walk and fixed: `g.q` starts with the catch's score, so the strict rule first compared each cook step with the wrong score. Cook steps now go into `g.cooked` as [kind, score] pairs. A famous chef's dish could also roll Golden (operator precedence); it no longer can.

**Checked.** `node bots.mjs`: "rare visitors" runs 4,000 seeded days at the Restaurant. Famous chefs are 3.6% of guests without a mood, robbers 2.8% of guests (capped at one a day). Dishes and moods are unchanged, the first guest is never one, there are no robbers at the food cart, and it checks the pleased and strict rules. `walks/rare.mjs` at 390×844 in Chromium, eggs only, every fry lifted early:
- strict on: the dish comes back and pays 5 instead of 10;
- the robber card comes up, hides under the pause card and returns on Resume; handing over the till takes exactly the takings;
- `ROB=fight`: winning the fight adds coins and takes none;
- the famous chef: the heart is on, a raw egg takes exactly half the coins held at that moment, and the heart stops;
- `GIVEUP=1`: after one Catch again the extra card's button says Give up, and Give up takes half;
- the robber card by keyboard: Enter on the focused "Hand over the till" works;
- `LOC=tr-TR` at 320×640: Turkish text fits, and the heart clears the banner;
- `STRICT=off`: the same raw egg is not thrown.
Phone check (`kit/check/phone.mjs kitchen`) passes on WebKit and Chromium, with `kitchen-strict` seeded and read back.

**Not verified.** No person has played any of this. The heartbeat sound and buzz have not been heard on a real phone. The 3x reward, the robber's reward and the alarm's 50% are first guesses. Days get harder overall with strict guests on, and no coins-a-day measure was rerun for that. The walk's failures were its own, each found from the full output it now prints on FAIL. A story-mission reward landed mid-visit, so the walk compared against stale coins. The story's daily special sometimes swaps the chef's dish for a chop-only one, so there was no fry to press. The walk now compares against the coins held at the verdict, and chops slowly when the dish has no fry. That chop branch has not come up in a run yet. After the fixes, 14 of 15 runs passed; the one failure was the chop-only dish, before the slow-chop fix. Not walked: the alarm choice, the chef's pleased path (3x pay), a famous chef at rank 2 and up with the Wheel, and quitting during a robbery (the code clears the card and the robber model). With strict guests on, "Hand over the till" is often tiny next to half your coins (5 against 102 in the walk), so it is nearly always the right pick; open tuning. Read against `docs/design/principles.md`: every chance and cost is shown on the card or the coach line before it applies (tests 1 and 4). The numbers are first guesses, not tuned with `curve.js`.

### Left as a proposal (2026-12-01)
- A famous chef with their own look (a tall white hat, a gold name plate) instead of an ordinary guest model, and a short tasting scene before the verdict.
- Famous chefs and robbers inside a Rush shift (the shift's rules live in `shift.js`).
- Robbers in the line: the robber walks in with the other guests, and Lock out from the Wheel keeps them out.

## Review sweep, 2026-12-02: the economy calls (lab-9xb1)

An outside review of the game found six places where coins or progress did not match what the player sees. The owner's standing rule for small decisions is to take the review's recommended option; each one below is that option.

- **Tidy day.** "A day with no extra ingredients" paid on a day that served nobody. It now needs at least one guest served (`story.js`, `dayEnd` carries `served`).
- **"Fridge, then feed" missions.** Three Wheel missions (fridge, lock out, pan) said "then feed" but paid on the Wheel action alone. A goal with `then: "serve"` is now armed by the action on a guest with the asked mood and pays when that same guest is served (`story.js`; guests are named by day and place in line). In a Rush these missions no longer finish, since a Rush has no per-guest serve.
- **Tray at the edge.** The drawn tray could slide further out than the catch counts it, so food it visibly touched was missed. The drawn tray now stops where the catch stops (`trayEdge` in `main.js`).
- **Blender.** The fill drained to zero between slow taps, so a slow tapper could never finish. A third of each tap now stays.
- **Staff.** Hired staff could not be let go and took a wage every day. The shop lists hired staff with the wage and a Let go button; the hire line shows the wage. Free-shift staff are not listed. Recorded as a `staff` event with `kind: 'fired'`.
- **Rank-8 Rush targets.** The measuring fixture gave rank 8 a level-9 tray, which rank 8 cannot buy. `saveAt` now keeps every building inside the rank's cap and throws if not. Rank 8 targets measured again with `node measure.mjs lines 60`: Rush [465, 1120, 1655] to [450, 1115, 1660], Lunch [460, 1170, 1750] to [440, 1150, 1730]. Other ranks also drift by a few coins from changes since the last calibration; they are left as they were.

**Pass.** `node bots.mjs` all ok, with new checks that the action alone does not pay, serving another guest does not pay, serving that guest does, and a day that fed nobody is not tidy. `npm test` 287 pass, 0 fail. New walk `walks/staff.mjs` (en and tr): the shop lists the hired cook with 26/day, Let go removes them, and the free-shift cook stays saved.

**Not verified.** No person has played these. The tray edge and blender changes were not walked in a browser.

## 2026-12-05: "All options" (tester t1, note #312, answering #305)

Asked which idea to build first (famous chef with a heartbeat, robbers, dishes thrown back off the green, or our own idea of a rival chef across the street who steals your guests), the tester answered "All options". The first three are live since PR 672 (above). The rival chef is not built.

### Left as a proposal (2026-12-05): a rival chef across the street

The tester wants it; this run did not build it, because it changes who comes to the counter, and that is a seeded draw. A first design:
- From the Diner, a rival stall opens across the street on some Story days (shown on the day card). While it is open, a guest whose patience falls below a third walks across the street instead of leaving, and the rival's queue on screen grows.
- Ways to answer it: a "Fresh!" shout from the Wheel that pulls the nearest waiting guest back, a lower price for a day, or beating the rival's daily count for a bonus at day end.
- Rule for players' days: the rival's chance must come from its own seed stream (for example the day seed mixed with a fixed salt), or from a dated switch, so days already played do not change (`AGENTS.md`, Consistency for players). Guests and dishes keep their current draws.
- Measure it with `node bots.mjs` and `measure.mjs` against coins a day before tuning, as for the famous chef.

## 2026-12-14: full treatment round, slice 1: a wrong catch no longer stops play

Why. Play records 2026-11-29 to 12-14 (22 runs, 8 ids, 35.7 min): "Catch again" was the most tapped button in the game (36 taps;
"Pay to toss" 3). One rank-3 dish needed 4 then 5 restarts. Three blind mid-game playtests (model players from saves at ranks 2, 4 and 7,
stepped time, `walks/playtest.mjs`) each named the card chain as the worst moment. No person has played the new rule yet.

Rule. A wrong catch sticks to the tray (`c.stuck`); the order cannot finish while it is there. Three ways out: hold the tray at the bin
edge (`BIN_SIDE = -1`, left) for `SHAKE = 0.5` s, free; **Toss** (T), `payCost` coins, at once; **Start over** (R). A second wrong catch
while one is stuck tips the tray: the order restarts. Famous-chef visits keep the card and their one-retry rule. Setting `extra`
(`kitchen-extra`): `live` (default) or `card`. Records: event `extra {how}` with `shake`, `pay`, `tipped`, `over`, `cardPay`, `cardOver`.

Measured (`node measure.mjs extra 400`, new hand, seconds per catch, median / p90):

| rank | card, catch again | card, pay | live, bin | live, pay |
|---|---|---|---|---|
| 2 | 17.9 / 58.3 | 8.4 / 15.9 | 6.9 / 12.8 | 6.2 / 11.0 |
| 4 | 26.2 / 88.1 | – | 7.0 / 17.8 | 5.7 / 12.2 |
| 6 | 34.3 / 167.6 | – | 7.8 / 21.3 | 6.0 / 14.1 |
| 8 | 34.5 / 198 | – | 8.6 / 22.2 | 6.4 / 18.5 |

Pass lines. Stated honestly: they were formed before the final run but not written here before the first trial. (1) Free way out p90 at most
half of catch-again p90 at every rank: met. (2) Paying at least 1 s faster than the bin at ranks 3 to 6, so the coins buy something: met.
(3) Coins spent by a player who always pays no more than 20% above the card: missed by a point at ranks 6 and 8 (+21%); left, since the
free way out now exists. `--off` makes every live row equal its card row (checked).

Tried and dropped. Shaking it off at either edge with a 0.3 s hold: the free way cost no time, so paying was never worth it. A line of
explanation under the setting: no permanent explaining text. Live rule during famous-chef visits: their one-retry rule is the point of the visit.

Review of this slice (another model, adversarial, 10 findings; 8 fixed here). Fixed: a right or middle click on Toss or Start over
did the action; the two buttons sat above the pause card; flying food survived Quit into the next run; reduced motion still rocked the
stuck thing; the first-three-times coach line could be used up unseen when two wrong things landed in one frame; the tip did not count
as a wrong catch in the records; run records did not carry the `extra` setting; the day card left out toss fees. Left: two tabs
overwriting each other's save (older fault, in the bug sweep); the bin can touch the top of a five-row ticket at 320 px.

Slice 2, same round: what the four playtests agreed on.
- Story day card: rows now sum to the change in the wallet. New rows: tossed wrong catches, "Rewards and specials" (mission rewards,
  specials, a won fight: whatever no other row names), and "Today". Checked on a day with a hired cook: 126 + 46 − 32 + 120 = +260,
  wallet 310 to 570. The Rush end card is not itemised yet.
- Shop: cards keep their places for one visit (a purchase used to re-sort them under the finger); the rank box shows
  "Buildings B + rank F = T · N more coins to go" (`sim.rankCost`); the dead rank button scrolls to the next purchase and its text no
  longer says "1000" beside "Save 888 more".
- Wheel: a line above the ring says what a prank does to this guest (moody: tip up a quarter; calm: no tip). Rob shows its coins,
  Hire its daily wage; Rob, Hire and Fight are tinted because the line is not true of them. Names fit their circles (two lines). The
  opening spin is 0.3 s, the same as the tap guard, so no tap is swallowed while it still moves.
  Not done: the eight pranks still differ only in animation.
- Pause card: settings sit in a fixed two-column grid, so a label change no longer moves the next button. "Guests: strict/kind" is now
  "Judging: ...", "Guests: shown/tickets only" is "Guest figures: ...".
Screens checked at rest at 390x844 (English) and 320x568 (Turkish): shop, Wheel, pause card, day card.

Checks. `bots.mjs` block "live extras" (mutation: letting the order finish while stuck fails it). `walks/live.mjs` drives the real page at
390x844 and 320x568 (Turkish): sticks, buttons clear the ticket and are 44 px, bin, Toss, tip, R, pause, the card setting. The walk has
one known flake ("second wrong catch never came", about 1 run in 5: the falling stream gave no second wrong item in time).
Under 360 px the two buttons show icons only.

## 2026-12-14: lunch races (rival days), a Story day you can win or lose

Why. A depth review said Story days hold no real decision: the day cannot be lost, and who to call next does not matter because the
game calls the right guest by itself. The line and its walkouts were already there; nothing was at stake in the order of calls.

Rule (`rival.js`, pure). Every third Story day from the Bistro, three guests arrive with a flag that runs down from the moment they
join the line (59 s at ranks 2 and 3, 67 s above; first 64 and 72, see the third review below). The flag stops at the plate. Plate their dish before it runs out: a point and half the dish price as a bonus.
Late, or they walk out, or they are robbed or hired away: the point goes to the Copper Pot across the street; a late guest still eats
and pays. Most points wins the day: a prize of 20 + 10 per rank, and a win/loss/streak count in `kitchen-rival`. Losing costs nothing
but the bonus. The game's own call (closest to walking out) ignores flags on purpose: the choice is the player's.
Setting `rival` (menu cog): on (default) or off. Records: `rival {won, how}` per flagged guest, `rivalDay {mine, theirs, won, prize, lost}`.
Flagged guests are chosen by place in the day from their own seed stream, so no other seeded draw moves.

Pass lines, written before the browser trial (`node rival-measure.mjs 2000 --check`; service times as bots.mjs: new hand 42 s, good 29 s):
- a new hand who calls flagged guests first wins 40 to 70% of rival days at every rank: met, 54 to 59% (first model: 44 to 64%).
- a new hand who never chooses wins under 10%: met, 1 to 6%. So the choice decides the day.
- choosing costs something: flag-first loses more ordinary guests than the default at every rank (for example 2.72 against 2.34 at rank 4): met.
A good hand who calls flags first wins 95 to 99%: the race is about choosing, and is easy for a fast cook. Not tuned further.

Tried and dropped. One flag time of 72 s at every rank: at the Bistro (four or five guests, three flagged) a new hand won 81%.
A first version of the marking loop stopped at two guests (it re-read a shrinking list); found in the browser trial when the score
never passed 2, fixed, and every number above was measured after the fix.

Checked in the page at 390x844 (English) and 320x568 (Turkish) from a rank-2 save: score chip, flag bars on the line cards, the day
card row and line; the day card still sums to the wallet (76 + 30 + 62 + 110 = +278). The scripted follower cooks far faster than a
person, so its 3 to 0 says nothing about balance. No person has played a lunch race.
Not done: no flag over the guest figure in the room (only on the line cards and the chip); Rush has no rival.
## 2026-12-14: bug sweep from a code review

A static review by another model listed fourteen findings and five number mismatches. Each was checked in the code first; all
nineteen held. Rules in `shift.js` and `story.js` got a failing check in `bots.mjs` (block "review fixes") before the fix, and a
mutation run reverted each new rule once to confirm its check fails. A throwaway page probe (not kept) checked four browser fixes
and failed on the old code: the golden knife style change (threw `b.clone is not a function`), the sound toggle (wrote old coins
back), the storage reload on the menu, and staff settlement on quit and reload. The other page fixes (Wheel button and line after
a pause, the action sheet, seeded chopping and alarm, the plate, reduced motion, the fight commit, the clock, the gauge, the golden
banner, the replay goal) were traced by reading only; the phone check and `walks/live.mjs` pass but do not exercise them.

Fixed:
- A Rush shift that served nobody earns no star and no mission; the HUD uses the same rule (`sh.starsOf`).
- A guest in a Rush fist fight does not walk out during it (`e.fighting`), and the fight's result is applied the moment it ends.
  The robber fight's coins also move at that moment, so a quit or pause in the next 0.9 s cannot undo or delay them.
- Staff wages and owed shifts are settled once a day worked, also when the day is left by Menu or by a reload (new key
  `kitchen-staffdue`, set when a day starts with staff or someone is hired). Decision: Play then Menu with staff on the books
  costs a day's wages and an owed shift even with nobody served. The alternative is to set the mark at the first payment.
- Saved open story missions take their current goal and mood (`story.reopen`). A Wheel mission for a moody guest counts only on
  one ("Too fussy?" paid for Cook it! on anyone). An armed then-feed mission is dropped on load and at the start of a day.
- Missions today's cards open get their mood and dish in today's plan.
- After a pause the Wheel button comes back if the order still offers it, and the waiting line shows again (also after the extra card).
- The Rush action sheet updates its buttons as the shift moves.
- Chopping boards (piece angle, so hit width, and slide phase) and the robber alarm draw from their own streams of the day seed;
  pieces slide on station time. Existing streams are untouched.
- The golden knife no longer breaks style changes (cloned `baseMats` were plain JSON).
- A plate left by quitting during register cleanup is removed.
- Under reduced motion, urgent rings and halos are steady.
- A setting toggle (sound) writes only its own field, and a tab on the menu or in the shop takes in a save another tab wrote.
- Words: a big spender "pays more than double" (the rule is 2.2x; changing the rule would move every measured Rush target).
- The Rush clock rounds up. The pan gauge shows the heat it is judged at after Back. A step strict guests will send back is not
  called "Perfect!" and a strict throw shows no "Triple pay" banner (the pay is unchanged). A cleared shift picked again shows
  and records three stars, as it is played.

Left:
- Finding 1 in full: a tab in the middle of a day or a Rush still writes its whole save at the next payment, over what another tab
  did meanwhile. Only the menu and shop take the other tab's save in. A real fix needs merged writes across tabs.
- The rebel fight and the ordinary day's Wheel fight still settle 0.9 s after they end; neither costs coins, so a quit there only
  skips a staff loss or a mood change.
- With zero served and coins over a target, the Rush end card's "next star" line and the HUD's coins/next readout can disagree
  with the stars shown.
- Saved story goals are brought up to date only when a day begins: an old save that plays a Rush first keeps the old goal there.
- A tab that loads while another tab is mid-day with staff settles that day early; the other tab's later save overwrites it.

After the sweep (same day): wages are owed from the first guest who pays, not from the moment the day opens, so Play then Menu with nobody served costs nothing.

Third review (another model, on lunch races and the merge; ten findings). Fixed:
- A dish plated with a second left lost its flag on the walk to the register (the point was given when the register opened). The flag now stops at the plate.
- A day of famous chefs and a robber could flag fewer than three guests and record a 0:0 loss. Fewer than three flags: no race that day.
- A cook hired after the day's first payment was never owed wages if the day was then left. A join after a payment marks the day as owed.
- A day played to the end with nobody paying charged wages while quitting it did not. Rule now: wages are owed for a day in which a guest paid.
- The score chip stayed on the menu and shop after quitting mid-order. Every screen change redraws it.
- The measuring model was wrong in four ways, all found by the reviewer: it used the rank's base guest count (rank 4: 5 guests; the real day has 8, because tables add guests), blank guests (moods shorten patience), a 1.5 s call delay (the page waits 2.5 s) and it let the flag-first cook call a flag that had already run out. `rival-measure.mjs` now builds each day with `sim.dayPlan` and `sim.rareGuests` at the tables the rank needs, and `simulateRivalDay` follows the page. With the true model and the flag stopping at the plate the old times gave a new hand 64 to 72%, so the times came down 5 s (59 and 67). The walkout figures the first model printed were about half the real ones.
Left, filed as a bead: two tabs open on the same save can still disagree about wages, a fired cook and the race streak (the older two-tab fault).

Closing blind playtest of the merged build (one model, Bistro save, 173 steps: two Story days, a race, a Rush, the shop to the next rank). Both day cards summed to the wallet change (95 to 442; 227 to 301) and the rank cost matched (432 - 320 = 112). The race was understood without help and ended 2 : 1. Fixed from it: "toss it for coins" read as earning coins (now "pay to toss it", and the bin is named as free and at the left edge); the flag bonus floated up unlabelled ("Race bonus +5" now); the flag ran while the Wheel was open. Not fixed, filed: the eight white pranks do the same thing in Story so the Wheel has one note, not a line per action (the Rush sheet has a line each, and "Cook it!" differs between the two); Hire shows no benefit in Story; Rush counters "···" and "🍽 0/6" are unexplained; the Rush end card's mission reward sits outside its sum; three story cards in a row hide the race banner; camera arrows draw over the Pause card; the tester never found how to carry a wrong catch to the bin with the helper hand on.

## 2026-12-15: a load that cannot finish says so
A cloud test browser sat at "Loading 0%" for two minutes, three times. Reproduced on the live site two ways: WebGL off (the renderer throws, the error was only logged) and model requests that never answer (no timeout). Now: a line under Play says what failed with a Try again button (reload); no new piece for 12 s shows "Still loading: N of M pieces" and clears itself if loading goes on; each model request is dropped after 25 s; record `loadFail {kind: nogl|error|slow, done, total}` so the next report says which case it was. Checked in headless Chromium against this build: WebGL off shows the WebGL line, hanging models show the count line at 12 s, a normal load shows nothing. Not built: a game without WebGL (it is a 3D game). Which case the cloud browser hit is not known; the record will say.

## 2026-12-16 blind playtest

Sky Kitchen now tries WebGL2 on the actual game canvas before the start card appears. A browser with only WebGL1 gets the English/Turkish graphics help and a link to Games. A failed 3D start gets its own wording. Losing the context pauses play, keeps the run in memory, and leaves saved progress in place. The graphics notice stays up until the player acknowledges recovery.

The recording pill in the shared kit is fixed to the viewport. The Kitchen card had 18 px below it in the default layout, which crosses the pill's space. The menu now ends above the pill, using its measured height plus 16 px and the bottom safe area. It remeasures when the pill expands or wraps.

The home-page capability test is `canDraw3D`, described in Cinderhill's notes. Check `getContext('webgl2')` on a fresh canvas and require a non-lost context. A throw is a failed check.

Browser check for the lead. At 360 × 640, load `/kitchen/?lang=en` and `?lang=tr` with an init script that returns null from `HTMLCanvasElement.prototype.getContext` for `webgl2` only. Run with `WebGL2RenderingContext` hidden and present. Check the help, language button, Tab order, Games link and absence of the menu throughout load. Restore normal graphics and reload. Check the short and expanded recording notice in both languages on a fresh and returning save. Compare the bottom of `#menu .card` with the top of `.lab-notice-b` while the card is fully visible. Scroll a tall menu and check its final controls clear the pill. Start Story, get `WEBGL_lose_context` from the context of `#c`, and call `loseContext()`. Check the notice and stopped play, then call `restoreContext()` after the loss event. Check Continue and Keep cooking return to the same shift. Compare the saved progress before loss, after recovery and after reload.
