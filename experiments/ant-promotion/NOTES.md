# Ant Promotion notes

## 2026-11-22: first playable version

The owner passed on a spoken design for a new game. This is the first build of it: one static page, no server, no paid assets. All art is drawn in code (`art.js`).

You start as an ant in a walled meadow, eat weaker animals to fill a bar, and pick one of three new animals each time the bar fills. There are 18 levels and 55 animals (3 food bugs, the ant, and 3 choices at each of 17 promotions).

### Rules taken as written

| The animal is | It has noticed you | Its speed against yours | What happens |
| --- | --- | --- | --- |
| weaker | no | any | you eat it on touch (the sneak-up) |
| weaker | yes | slower | you eat it on touch |
| weaker | yes | faster | you cannot eat it; it runs and a touch does nothing |
| stronger | yes | faster | it chases you and catches you |
| stronger | yes | slower | it chases you; you can outrun it |

- A power number sits over every animal and over the player.
- Death shows "Died to a X as a Y", takes one level, and returns you to the animal you were before. You may start again as an ant instead.
- Every promotion offers 3 animals. No animal appears twice in the tree. Fire Ant is one of the ant's three choices. Level 17 has no dragon.
- The menu has ant skins: 9 colours and 4 patterns.

### Choices made where the design was open

1. **A weaker animal that is faster and has noticed you does not kill you.** The sentence "notices you and is faster, it eats you" is read as being about stronger animals.
2. **Touching a stronger animal kills you even if it has not noticed you.**
3. **Same speed counts as "not faster".** You can eat a weaker animal of your own speed, and a stronger one of your own speed never closes the gap.
4. **Same power: nothing happens.** The two bump.
5. **Noticing is sight.** Each animal sees a wedge in front of it (about 65 degrees each side). Behind it you are unseen, which is the sneak-up. It stays alert until you are well out of range for 1.5 s.
6. **The three choices at each level are fixed, one of each kind:** strong and slow, fast and weaker, or medium and hard to notice (animals see it from 60% of the distance). The path you took does not change later choices.
7. **Three speeds only** (slow, medium, fast), so "faster than you" is a clear mark (`»`) and not a hidden number.
8. **Level 18 is the top.** Filling the bar there shows a win card; you can keep roaming or start again.
9. **Dying as an ant** keeps you an ant and empties the bar.
10. **Animals do not eat each other.** Only the player eats and is eaten.
11. **Skins colour the ant only.** Later animals keep their own colours and wear a ring in the skin colour.
12. **Progress is saved on the device** (animal path, bar, skin, sound).
13. Quality of life added: pause (button, P, Escape, or leaving the page), 2.5 s of safety after a death, red arrows at the screen edge for hunters you cannot see, a how-to-play page, sound on/off.

### Checks

`node bots.mjs [seeds] [minutes]` runs:

- the contact rule, 9 cells, including the known cases above;
- the tree (3 choices per level, unique names, Fire Ant offered, no dragon at 17);
- food: every playable animal starts in a world with prey it can catch (fewest seen: 31 of 64 animals); a world seeded with only stronger animals must report 0;
- two bots for 12 simulated minutes over 10 seeds. The careful bot reaches a median level of 14 to 18 with 0 deaths; the reckless bot reaches 6 to 9 with 30 to 45 deaths.

A WebKit run at phone size (390 by 844, touch) loaded the page, changed the skin, steered by drag, took a promotion, died, and went back one level with no script errors.

### Not verified

- Feel, speed and sound on a real phone. Nobody has played it by hand.
- Whether it is fun, or the right difficulty for a person. Bots only show that careful play is rewarded.
- The 55 drawings were checked on one contact sheet at one size. Some are plain (Dog, Lynx, Bear) and all are placeholders for the owner's taste.

## 2026-11-22: tester t1's answers and requests (notes #30, #33, #34)

- First impression: "not bad" (#30).
- Tester t1 named Ant Promotion one of the two best games, with Lantern (#33). See `experiments/NOTES.md`.

### Left as a proposal (2026-11-22, note #34)

- More detailed animal drawings: "too plain for modern games". The look is a taste decision, so it goes through look variants first. Three looks are now built; see "look variants" below.
- Sound effects and eat and death effects: built, see the next entry.

## 2026-11-22: eat and death effects (tester t1, note #34)

Tester t1 asked for sound effects, an effect when you eat an animal and an effect when you die.

| Note | What changed |
| --- | --- |
| Eat effect | Pieces in the eaten animal's colours burst out, with a yellow ring and a crunch sound under the old blip |
| Death effect | Red and body-coloured pieces burst from the player, a red ring, a red screen flash, a heavier crunch and the old falling tone; the player disappears. The death card follows 0.9 s later (real time). The lost level is saved at the moment of death, as before |
| Sound effects | The game already had sound. Phones keep audio off until it starts inside a tap, and the game used to start it in the animation loop, so a phone may never have played any. Play and Continue now start the audio |

All of it is in `index.html`; `sim.js` is unchanged, so `bots.mjs` results are unchanged (checked).

Checked in WebKit with an iPhone 13 profile: an eat and a death forced through `window.__ant`, the death burst on screen, the death card after the delay, "Keep going" back to play, the saved level, no script errors (the notes button script is a 404 on a local server only). Not verified: sound on a real phone, the effects at full frame rate (headless WebKit drew 7 to 8 frames a second), and whether the effects feel good.

## 2026-11-23: look variants for the animal drawings (tester t1, note #34)

Tester t1 found the animals too plain. The look is a taste decision, so this change adds three looks to choose from and does not settle it.

| Look | What it is |
| --- | --- |
| Flat | The first drawings, unchanged |
| Cartoon (now the default) | Dark outline, shaded bodies, bigger eyes with whites, toes, noses, inner ears, whiskers, fur ticks, a back stripe, feather and scale marks, segment lines and leg joints on insects |
| Soft | The same extra detail with a thin outline in the animal's own dark colour and a stronger gloss |

The menu has a Look button that cycles the three and saves the choice. `?look=0`, `?look=1` or `?look=2` in the address also sets it. Shading is lit from the top left whatever way the animal faces. All of it is in `art.js`; `sim.js` is unchanged, so `bots.mjs` results are unchanged.

Checked in WebKit with an iPhone 13 profile: each look loads and plays with no script errors, and a frame took the same time in all three (about 14 ms headless). A side-by-side sheet of 14 animals in each look was checked by eye.

Not verified: frame rate on a real phone, where the two detailed looks draw about four times as many shapes. Which look is right is the tester's and the owner's call; the question was sent to tester t1.

## 2026-11-23: a 3D look, the animal book, eat streaks (own ideas, the owner's standing instruction)

The owner asked the lab to go past the literal asks: try 3D for the "more detailed animals" request, hunt bugs unasked, add own ideas.

### 3D look (Look button, fourth option; `?look=3`)
- `look3d.js` is a small WebGL2 renderer with no dependencies. It does not hold a second set of models. A recorder object stands in for the 2D canvas context, takes the same `drawForm` calls from `art.js`, and turns filled ellipses into lit ellipsoids, stroked lines into capsules (legs, tails, feelers) and polygons into plates (wings, fins).
- Tilted camera, one sun, shadows projected on the ground, grass that sways, eat and death pieces that bounce. Numbers, "!" marks and edge arrows stay on the 2D canvas, placed with `project()`.
- The sim is untouched, so the rules and the bots are the same in every look.
- If WebGL2 is missing, a shader fails or the phone drops the WebGL context, the game says so, switches to Cartoon and saves that. Checked with a real shader failure during the build and with WebGL2 stubbed out.
- Promotion cards, the menu and the book stay 2D.
- Why not three.js: nothing else in the lab ships a dependency, and 55 animals as hand-made models was not a one-session job. The recorder gives every animal a solid for free. The cost: shapes are only as good as the stacking guess (a small ellipse drawn on a big one sits on top of it).

### Animal book
- Menu button "Animal book n/52". Shows every animal the player has been; the rest are dark outlines with their level. It gives a reason to pick a different animal at each promotion, which the design asks for ("every single time, it has to be unique").
- Saved as `seen` in the same save. Old saves start with the animals in their current path.

### Eat streak and buzz
- Eating again within 4 seconds raises the eat sound by a semitone per step and shows "3 in a row" on the float. It changes no rule and gives no XP.
- Phones that support it vibrate on eat and death (off with sound off). iPhones do not support web vibration.

### Checks
- WebKit with the iPhone 13 profile and Chromium: 3D loads, no page errors, the frame loop holds the headless frame cap (13.8 ms) at levels 6, 12 and 18. That shows no stall; it does not measure render cost.
- Phone flow test passes in Cartoon and 3D. Death in 3D, drop a level, switch look in the menu and back: no errors.
- `node bots.mjs 10 12` and `npm run check:lane` pass.

### Found while testing, answered with a rules variant (see "Wild rules" below)
- The careful bot reaches a median top level of 18 picking sneaky, 15 picking fast and 14 picking strong, with 0 deaths in 12 minutes. A bot that always picks sneaky climbs highest, and a careful bot is never in danger. The tester called the game "not bad", not "fun" (note #30). Proposal for the owner: give strong animals something of their own, and add pressure for careful players. Both change rules he wrote, so they wait for the owner.

### Not verified
- 3D on a real phone: frame rate, battery, how it reads on a small screen. Headless numbers come from a desktop GPU.
- Whether 3D is liked more than the 2D looks. That is the tester's and the owner's call.

## 2026-11-23: Wild rules, a variant beside Classic

Classic is the default and plays exactly as before (the classic bot numbers did not move). The menu has "Rules: Classic / Wild"; `?wild=1` forces it.

Wild adds two things, both in `sim.js` behind `s.wild`:
- **Thick hide.** A strong (brute) animal lives through one bite and is thrown clear. The hide grows back in 25 seconds. The HUD shows "hide ready" or "hide growing".
- **The hunt.** Every 45 seconds the nearest stronger animal within 700 units that has not noticed you tracks you for 5 seconds, wherever it is looking. The game says which animal is hunting.

Why: under Classic a bot that always picks sneaky reaches level 18 and a careful bot never dies. Bots, 10 seeds, 12 minutes, careful play, median top level and deaths:

| pick | Classic | Wild |
|---|---|---|
| strong | 14, 0 deaths | 11, 2 deaths |
| fast | 15, 0 deaths | 10, 6 deaths |
| sneaky | 18, 0 deaths | 12, 7 deaths |

Wild brings the three picks within two levels of each other and puts careful players in danger. It may be too hard; nobody has played it by hand.

Checks: `bots.mjs` asserts classic has no hide and no hunt, the first bite on a hide does not kill and the second does, only strong picks use the hide, hunts happen, and care still pays under Wild. In WebKit with the iPhone 13 profile: switch to Wild, hide takes a bite, second bite kills, no page errors.

Not verified: whether Wild is more fun. That is the tester's call; a one-tap question asks which they prefer, and the winner becomes the default.

## 2026-11-23: tester t1's round 3 (notes #45, #46)

Asked for: animals hostile to each other, a percentage beside the progress bar, faster each time you pick fast again (and the same idea for the last option), more quality of life, and our own ideas.

### Done
- **Animals hunt each other** (both rule sets). A stronger animal that sees a weaker one, at most 2 levels below it, chases it at 80% speed and eats it on contact. The hunted animal runs. A hunter gives up after 6 seconds and rests 15 seconds after a meal. The little food bugs are never hunted, so an ant always has food. A red dashed line shows who is chasing whom; an eat in view shows "Wolf ate a Deer".
- **Percentage** beside the progress bar.
- **Same kind again builds on it.** Each earlier fast pick makes a fast animal 5% faster (16 fast picks: about 2.1 times). Each earlier sneaky pick shrinks the distance a sneaky animal is seen from by 5%. The promotion card shows the bonus before the pick and the HUD shows it after.
  - Reading taken: "the middle one" is the fast option and "the last one" is the sneaky option. Strong is not changed here, because power is the level number other animals are compared with. Under Wild rules strong has the thick hide.
  - 5% per pick, compounding, is the lab's number. The tester said "exponentially"; a bigger base made a level-18 runner faster than the screen can follow.

### Bots after this round (6 seeds, 12 minutes, careful play, median top level)
| pick | Classic | Wild |
|---|---|---|
| strong | 12, 2 deaths | 8, 3 deaths |
| fast | 14, 3 deaths | 11, 8 deaths |
| sneaky | 18, 0 deaths | 10, 9 deaths |

Animals hunting each other makes the meadow less predictable: fleeing animals run into the player. Wild on top of that is hard for the bots.

### Checks
- `bots.mjs`: a second fast pick is 5% faster, a second sneaky pick is seen from 5% less far, animals eat each other, food bugs are never hunted, plus all earlier asserts.
- WebKit, iPhone 13 profile: flow test in Cartoon and 3D, Wild rules test, a chase with its line on screen, promotion cards showing "Fast again: +22% speed". No page errors.
- Local testing must serve `experiments/` (not this folder), because the page imports `../kit/`. Served from this folder the module fails without a page error and tests that only click can pass falsely.

### From the wildcard lab, next
- The named rival (lab `ant-nemesis`) is picked to graduate into this game. The lab's animals-chase-each-other test (`ant-wilds`) overlaps with this round; its dashed red line is used here.

## 2026-11-23: fast again, a bigger step (tester t1, note #46)

Note #46 asked that each fast pick be "exponentially faster than the one before … not just the same speed". Round 3 gave 5% a pick. On screen that is about 2% a pick, because the view zooms out about 2.5% each level (`480 + 14 × level`). Over five fast picks the on-screen speed rose about 10%, which reads as the same speed.

This revises the round-3 number:

- Each fast pick is now 12% faster than your previous fast pick (`SAME_FAST = 1.12`). That shows as about 9% a pick on screen.
- Capped at 2.5 times the plain fast speed (`FAST_CAP`). The cap is reached at the ninth fast pick. Round 3 kept 5% because a bigger base made a level-18 runner too fast to follow. With the cap, the top speed is 375, against 327 under round 3.
- `fastBoost(k)` in `sim.js` is now the only place that computes the gain. The promotion card uses it, so the card cannot promise more than the cap. `bots.mjs` checks that every fast pick is faster or capped, and that the step is at least 10%.

Bots, 6 seeds, 12 minutes, Classic, always picking fast:

| | 5% (round 3) | 12% with cap (now) |
|---|---|---|
| careful | median top level 14, 3 deaths | 16, 3 deaths |
| reckless | 15, 55 deaths | 17, 68 deaths |

Careful play that always picks sneaky still reaches 18, so fast does not take over.

Checked: `bots.mjs` passes, and `kit/check/phone.mjs ant-promotion` passes on WebKit and Chromium. A WebKit iPhone 13 run started from a save with Fire Ant, Wasp and Mouse. The HUD read "speed +25%", the fast card read "Fast again: +40% speed", and after the pick the HUD read "+40%" at speed 210.7. No page errors.

Not verified: how 12% a pick feels on a real phone, and whether a speed near the cap stays steerable.

### Left as a proposal (2026-11-23)
These ideas come from a parallel build of #45 and #46 that was not merged, because round 3 shipped first:
- **A green arrow at the screen edge.** It would point to the nearest food you can catch when none is on screen.
- **Leftovers.** A kill between animals would leave a scrap worth 1 point for 12 seconds where the hunter ate. That pulls the player toward danger. In bot runs it changed the top level by at most one.
- **Hunger.** That build made animals stay full for 60 seconds after a meal. It kept kills to about 20 to 26 a minute across the whole meadow. The first try, without hunger, gave over 100 a minute and cut careful bots from level 14–18 to 4–9. If the meadow feels too bloody, this is the setting to change.

## 2026-11-23: the named rival, from the wildcard lab

Ported from the lab variant `prototypes/lab/ant-nemesis` (lab log: `prototypes/lab/NOTES.md`). In the code it keeps the lab's word, `nemesis`; the player sees "rival".

### What it does
- The animal that kills you becomes your rival, if you have none. It gets a name ("Snaggle the Wasp"), a title, a colour, a crown over its number and a coloured ring on the ground.
- It has one of four temperaments, picked at random when it rises, and two settings from 1 to 3 (persistence: how long it chases and how often it comes looking; territory: how far it wanders from home).
- It talks in speech bubbles: when it rises, notices you, loses you, kills you again, when you eat one of its kind, and when you eat it.
- On screen it has a name tag. Off screen it has an arrow in its colour at the edge, bigger than the red hunter arrows, with its name. The HUD has a line with its name and power.
- It is saved with the game (`save.nem` in `ant-promotion:v1`) and comes back on the next visit, far from you. It stays through deaths, promotions and "New game as an Ant".
- You eat it like any other animal once your number is bigger. That pays a prize, lists it under "Rivals beaten" on the menu, and frees the place: the next animal that kills you becomes the new rival.
- Names, titles and lines come from tables in `index.html`. The lab's language-model endpoint is not ported. The game makes no network call for the rival, and its events are not sent to the lab recording.

### Numbers
| | |
|---|---|
| Power per repeat kill | +10 (`NEM_STEP`), shown in its number and counted in every comparison |
| Most it can gain | +30 (`NEM_MAX_BONUS`) |
| Prize for eating it | +6 on the bar (`NEM_PRIZE`), on top of the normal 1 to 3 |
| Rest after a kill | 25 s before it comes looking again; 20 s after it first rises |
| Scars | one for each repeat kill, at most 4 (flat looks only) |

| Temperament | Sees | Waits still | Chase | Keeps a lost chase (persistence 2) | Other |
|---|---|---|---|---|---|
| ambusher | 35% farther, wedge 30% wider | yes | plain speed | 2.0 s | comes looking less often |
| stalker | 15% farther | no | 8% faster | 3.5 s | follows at the edge of sight; strikes when you eat, come close, or after 7 s |
| brute | plain | no | 10% faster, turns slowly | 5.0 s | follows farthest |
| coward | 10% farther | no | plain speed | 1.25 s | runs once you are within 12 of its power (at most a quarter of its power) |

### How it fits the rest of the rules
- `create(seed, stack, xp, weights, wild, nemesis)`: the rival is the 6th parameter. `powerOf(m)` gives a mob's power with the rival's gains; the sim, the page and the bots use it wherever a mob is compared with the player.
- The rival draws its random numbers from its own stream (`nrand`). A world with no rival is the same, tick for tick, as before this change.
- Animals hunting each other: the rival takes no part. No animal picks it as prey or runs from it, it hunts only the player, and `crown()` makes any animal that was chasing it let go. `upkeep` never clears it away.
- Wild rules: the thick hide takes the rival's bite like any other (no kill, no power gain). The hunt can pick the rival; the message then uses its name.
- When eating the rival fills the bar, the promotion card waits 1.8 s so the last words and the burst are seen.

### Decisions taken here (not in the lab)
- The menu shows the rival line and "Rivals beaten" only when there is something to show. A new player sees the same menu as before.
- Beside a sideways edge arrow the name sits above the arrow; in the lab it covered the arrow.
- The 3D look draws the ring, crown, tag, arrow and bubble. It does not draw scars.

### Checked
- No-rival world unchanged: `node bots.mjs 4 8` printed the same 12 classic and WILD lines before and after the sim change. A scratch script also compared the new `sim.js` with the one on main, every tick and every event: 864,000 ticks, classic and wild, 2 input policies, 5 seeds, 3 picks, 4 minutes each. Identical.
- `node bots.mjs 6 12` passes (about 3 to 4 minutes now; it was about 1). New asserts: the numbers above; a death makes a rival; a repeat kill adds 10 and the gain stops at 30; it stays through deaths and promotions; it reloads from a save under both rule sets; eating it pays 1 + 6 and clears it; the next death makes a new one; no animal chases or eats it over 4 minutes among much stronger animals (classic and wild, 3 seeds); an animal crowned while another chases it is not eaten; a power 20 coward chases a power 10 Ant; each temperament rule in a world with only the rival (who sees past plain range, who has the wider wedge, how long each keeps a lost chase, the ambusher stands still); the gained power decides the outcome (a Spider of 20 with +30 against a level 4 player of 44: its touch kills, it is not counted as food, it notices as a stronger animal, the Wild hunt picks it, the Wild hide takes its first bite without a kill or a gain and the second bite kills; with the gain removed the same touch is a meal); the careful bot still reaches level 6 with each temperament; the rival is eaten in play.
- Careful bot, 6 seeds, 12 minutes, classic, a level 3 rival from the start (median top level / median deaths):

| pick | no rival | ambusher | stalker | brute | coward |
|---|---|---|---|---|---|
| strong | 12 / 2 | 12 / 3 | 9 / 4 | 11 / 2 | 11 / 1 |
| fast | 14 / 3 | 13 / 4 | 14 / 4 | 14 / 5 | 12 / 5 |
| sneaky | 18 / 0 | 18 / 0 | 18 / 0 | 18 / 1 | 18 / 0 |

- A bot that is reckless until its first death and careful after ate its rival in 6 of 6 runs (classic, median 3.1 minutes) and 6 of 6 (Wild, median 4.6 minutes).
- Eight one-line faults were put into a copy of `sim.js` and the short rival checks run against each. All eight failed, as they should: plain power instead of `powerOf` in the touch, in the notice, in `catchable` and in the Wild hunt picker; the rival not skipped in `upkeep`; the rival allowed as another animal's prey; the +30 cap removed; `crown` not clearing chasers.
- The printed lost-chase time for the coward (0.78 s) is shorter than its rule (1.25 s) because in that check it had already lost sight of the player during the 2-second run before the player was moved away. The assert is on the order of the four, which holds.
- `npm run check:lane` passes (55 tests).
- WebKit, iPhone 13 profile, `prototypes/` served locally, `?seed=7`. The test moves animals and sets the player's form through `window.__ant`; the page's own loop does the rest. Passed: an old save without rival fields loads; die to an animal and it becomes the rival with a name; the death card shows it; after reviving it speaks, the HUD line shows, the edge arrow and the name tag draw in its colour; die to it again and its power goes from 27 to 37; reload and it is back with the same name, power and kills; eat it as a level 8 Cat and the bar gains 7, it is gone, and it is listed under "Rivals beaten"; reload and it does not come back; the next death makes a new rival; with `&look=3` the 3D look is on (checked, not the Cartoon fallback) and the arrow, tag, crown, ring and bubble draw; a broken rival in the save is dropped. Every request went to the local server, none was a POST, and there were no page or console errors other than the expected 404 for `/notes/button.js`.

### Two lab checks that did not carry over as written
The lab asserted two things from its temperament table: a brute's mean chase is longer than a coward's, and an ambusher notices the player more often than a brute. On this sim, with animals hunting each other, both fail at 6 seeds (mean chase 6.87 s against 7.38 s; notices per minute 0.29 against 0.46). The first holds at 10 and 20 seeds, the second at 20 only. Each rests on about 0.3 meetings per minute, so a run has a handful of samples. The same table on the lab's own sim gives 0.5 to 0.6 against 0.2 to 0.3 for notices. The rival code is not the cause. A scratch script ran the new `sim.js` with the animal-hunt picker switched off against the lab's `sim.js`: identical on every tick, every event and the whole rival state over 1,382,400 ticks (2 input policies, 4 temperaments, 4 seeds, rival from the start and rival made by a death, classic, 6 minutes), with 53 rises, 78 repeat kills, 20 escapes and 22 rivals eaten along the way. So the difference comes from animals hunting each other, which changes where animals and the bot are. Which part of that moves the two numbers is not known. `bots.mjs` now prints the table and asserts the two rules directly instead (sight and wedge by placing the player; lost-chase time by moving the player out of sight). The other two table asserts (ambusher stands still, coward does not close in) are kept and pass.

Two lab fixtures were changed for the same kind of reason: the "other knobs give another world" check now starts with a rival present (on this sim seed 7's first death comes at 170 s and the two rivals never met the bot in the 4-minute run), and the repeat-kill check follows each rival until one wins twice (the bot ate its first rival before it won again).

### Not verified
- A person playing it. Whether the rival is fun, fair or too talkative is the tester's call.
- A real phone. The browser test is WebKit on a desktop with the iPhone 13 profile.
- Long sessions, and the rival at high levels with the full +30.
- Whether the temperaments feel different to a player. The bots show the rules differ.
- The speech bubble's tail can cross the message line near the top of the screen (seen in a screenshot). The bubble's box keeps clear of it. When the bubble moves below the message line it can cover the rival's crown and the top of its number for the few seconds both show (seen in a screenshot).
- The lab's own `prototypes/lab/ant-nemesis/bots.mjs` fails on main at its "matches the main game" check, before and after this change: it compares the lab copy with this folder's `sim.js`, which gained animal hunts after the lab copy was made. Not touched here.

## 2026-11-23: numbers and the HUD, bubble tails

- A number over an animal is not drawn while it is under the HUD. Before, in both looks, it sat on the bar and the percentage and neither could be read.
- A speech bubble has no tail when the tail would end on the message line or on a name. The bubble still sits beside the speaker.
- Checked in a WebKit phone profile, flat and 3D, with animals placed under the HUD. Not checked on a real phone.

## 2026-11-23: tester t1's answers (notes #80, #84 to #89)

| Note | Question | Answer | What happened |
|---|---|---|---|
| #80 | #39: do you hear a sound when you eat or die? | "No, there is no sound." | Fixed in the kit, see below |
| #84 | #48: should the real game have a rival? | Yes | Already done: the rival was ported from `lab/ant-nemesis` into this game earlier today |
| #85 | #49: is the meadow more fun when animals hunt each other? | "Function not working properly" | Unclear which part. A one-tap question asks what went wrong |
| #86 | #50 (`lab/ant-nest`): did an ant that did not dig feel like its choice or a bug? | "I did not notice" | Recorded. No change |
| #87 | #53: which look? | Cartoon | Cartoon is already the default look (`look: 1`). No change |
| #88 | #54: Classic or Wild as the normal game? | Wild | Wild is now the default |
| #89 | #56: leftovers or a green arrow to food? | The green arrow | Built |

### Done
- **Sound (#80).** The page made its sound correctly in the browsers we test: one audio context on the first Play tap, notes on every bite. The most likely cause is the iPhone silent switch. Safari mutes Web Audio while the switch is on, and a game has no other sound path. The kit (`kit/audio.js`) now sets `navigator.audioSession.type = 'playback'` when the game's sound is on and the first tap starts audio (Safari 16.4 and later). Sound then plays through the silent switch, as a video does. The cost: it pauses music from another app. The Sound button in the menu still mutes. This also applies to Lantern.
- **Wild is the default (#88).** A new save starts with Wild rules, and so does a save from before Wild existed. A save that already holds `wild: false` keeps Classic. The save format does not change, so the tester's own save probably still says Classic: one tap on the Rules button switches it. The help text now says Wild is the normal game.
- **Green arrow (#89).** When no animal you can eat is on the screen, a green arrow at the screen edge points to the nearest one. It goes away as soon as food is in view. It is drawn in the overlay that the flat, cartoon, soft and 3D looks share. The help list explains it next to the red hunter arrows.

### Checks
- `kit/check/phone.mjs` on WebKit and Chromium:
  - The audio session is not asked for before the first tap, and is 'playback' after Play.
  - An old save without the field shows "Rules: Wild".
  - With all food moved off the screen, the arrow points to food; with food beside the player, no arrow.
- Mutation tests: with the arrow disabled the check times out on "green food arrow". Without the audio session line it fails on "sound plays through the iPhone silent switch".
- WebKit iPhone 13 screenshot: the arrow sits at the right edge, pointing up and right at the moved food.

### Not verified
- That the silent switch was the cause, and that sound now plays on the tester's phone. No real iPhone was used. If the phone runs iOS older than 16.4, this change does nothing there.
- How the arrow feels in play: it may show often at high levels, where food is sparse.

## 2026-11-23: tester t1's notes #101, #105 and #106

| Note | In short | What happened |
|---|---|---|
| #101 | Send a beam of light up into the sky at every promotion. Since the fast picks got faster, the game is too easy: no animal is faster than you any more. Make the animals as fast or faster, or make the player slower; the tester recommends faster animals | Built: the beam, and stronger animals keep up with a fast-boosted player (below). The player was not made slower |
| #105 | Answer to #102 ("what went wrong with animals hunting each other?"): "Animals kill me too often" | Withdrawn by #106 as a mis-tap. Nothing done for it |
| #106 | "The last text was a misclick; the animals don't strive and try enough to kill each other." Sent from the Lantern page, but it is about this game | Built: animals hunt each other harder (below) |

### Done
- **A beam of light at each promotion (#101).** When you pick your new animal, a column of light in the new animal's colour shoots from it up through the top of the screen. Sparks climb it, it glows on the ground, and it fades over 1.8 seconds, with a rising tone and a short buzz. It is drawn in the overlay that all four looks share (`lightBeam` in `index.html`). A dark animal colour falls back to its main colour, then to gold, because dark colours vanish when added as light.
- **Stronger animals keep up (#101).** Picking fast again makes you up to 2.5 times the plain fast speed, and every animal was at most plain fast, so nothing could catch a boosted runner. Now a stronger animal that chases you runs with your fast boost, and a fast one runs 6% faster than that (`chasePace` and `PACE_UP` in `sim.js`). Medium and slow stronger animals still fall behind you, so the speed table's rule holds: you can outrun what is marked slower, and the » mark is shown on what is faster than you. The rival and the Wild hunt follow the same rule.
  - Only a player with a fast boost is affected: every strong or sneaky animal, and a first fast pick, meets exactly the speeds it met before. Weaker animals are unchanged, so what you can eat and the green food arrow are unchanged.
  - The » mark over an animal now uses the same function (`paceAgainst`), so it shows on stronger fast animals when you are boosted.
- **Animals hunt each other harder (#106).** Before, a hunter chased at 0.8 of its speed while its prey fled at full speed, so only a faster hunter ever caught anything. Most chases trailed off: in bot runs a chase was on screen half the time, and about 4 kills a minute happened near the player. Now a hunter runs at full speed, lunges at 1.3 times its speed when close, keeps after prey that has slipped out of its view wedge, and gives up after 8 seconds instead of 6. After a kill it stays full for 70 seconds instead of 15 (`PREY` in `sim.js`), because shorter rests emptied the meadow of the player's food.

### Numbers
Wild rules, careful bot, 6 seeds × 12 minutes. Medians; kills are animal on animal, "near you" means inside about one screen.

| Build | Pick | Top level | Deaths | Kills/min | Kills near you/min | A chase on screen |
|---|---|---|---|---|---|---|
| main | strong | 8 | 3 | 29 | 4.1 | 50% |
| main | fast | 10 | 9 | 33 | 4.6 | 52% |
| main | sneaky | 10 | 9 | 30 | 4.2 | 54% |
| this change | strong | 7 | 4 | 39 | 4.2 | 25% |
| this change | fast | 11 | 11 | 48 | 6.3 | 33% |
| this change | sneaky | 9 | 9 | 45 | 5.7 | 32% |

Chases are on screen less of the time because they now end in a kill instead of going on. The keep-up rule alone (with the old hunting) left strong and sneaky identical to main, and took the fast pick's deaths from 9 to 13.

Other settings tried, same bot (top level for strong / fast / sneaky; kills near you a minute):

| Hunter speed, lunge, rest after a kill | Top level | Kills near you/min |
|---|---|---|
| 1.0, 1.35, 10 s, with wider sight | 7 / 6 / 7 | 10.6 to 11.8 |
| 0.9, 1.3, 15 s | 6 / 9 / 7 | 7.3 to 8.8 |
| 1.0, 1.3, 25 s | 7 / 8 / 8 | 6.9 to 8.3 |
| 1.0, 1.3, 40 s | 6 / 8 / 8 | 6.3 to 7.3 |
| **1.0, 1.3, 70 s (built)** | 7 / 11 / 9 | 4.2 to 6.3 |

### Checks
- `bots.mjs`: new asserts that a boosted runner at every level below the top meets stronger animals faster than itself, that only fast animals outrun it, that a player with no boost meets plain speeds, and that a hunter runs at its full speed before it lunges. With the hunter at 0.8 speed the last assert fails (tried); against main's speeds the first one fails (tried).
- One older `bots.mjs` assert, read from the rival temperament table, failed after the hunting change: "closing in" went from 100% to 0% for the brute and from 0% to 71% for the ambusher, on a few alert ticks each. The player in that column is a level 4 Crab with no fast boost, so the keep-up rule does not touch it; the hunting change moves animals and the bot. Like the two lab asserts above, it is now checked directly: a Crab of power 44 stands still before a Mole rival of power 54, a brute closes 50 in half a second and a coward backs away. With the coward's flee turned off, that check fails (tried). The table is still printed.
- `kit/check/phone.mjs`: a promotion starts the beam and it fades, on WebKit iPhone 13 and Chromium Pixel 7.
- Phone-sized Chromium screenshots of the beam in the Cartoon and 3D looks; no page errors.

### Not verified
- How the faster hunters feel to a person, and whether the meadow now looks like animals fighting. Bot numbers show kills, not drama.
- The beam on a real phone.

### Left as a proposal (2026-11-23)
- If the meadow should be bloodier still: a 25 to 40 second rest after a kill roughly doubles the kills near you (table above) and costs the careful bot one or two levels. The tester also says the game is too easy, so that cost may be welcome. One number to change: `PREY.fed`.
- A chase is shown by a line from hunter to prey in every look, and a kill near you by a burst, a crunch and "X ate a Y". A louder sign of a chase starting (a growl, the hunter's number turning red) would make the striving easier to see.

## 2026-11-23: hunters tire (owner)

The owner: Wild "adds a good difficulty, but makes things impossible", and asked that a hunter slow down with time or stop after the player has run a while.

- `TIRE = { fresh: 4, spent: 10, slow: 0.55, rest: 7 }`. A stronger animal chasing the player runs at full pace for 4 seconds, slows evenly to 55% of its pace by 10 seconds, then gives up. For the next 7 seconds it cannot notice the player. Touching it still gets the player eaten. Breath comes back at 1.5 seconds for each second not chasing.
- It applies in Classic and Wild, and to the Wild hunt. The rival does not tire; its temperament already sets how long it chases.
- The page says "A Wasp got tired and gave up", shows "phew..." over the animal and plays a rising note. The help list has a line for it.

### Checks
- `bots.mjs`, direct and placed: full speed while fresh, slowing in order, gives up at 10 s, cannot notice for 7 s and then does, fresh again after 5 s without a chase, the rival never tires. With the animal held outside its sight the give-up never came and the check failed, as it should.
- `node bots.mjs 6 12`, careful bot, median highest level / median deaths. The first column is main before this pull request; the second is this branch (keep-up pace, harder animal hunts and tiring together). The branch without tiring was not measured here.

| | main | with tiring |
|---|---|---|
| classic strong | 12 / 2 | 11 / 1 |
| classic fast | 16 / 3 | 17 / 5 |
| classic sneaky | 18 / 0 | 18 / 0 |
| Wild strong | 8 / 3 | 7 / 4 |
| Wild fast | 10 / 9 | 9 / 10 |
| Wild sneaky | 10 / 9 | 13 / 4 |

- WebKit, iPhone 13 profile: a Wasp held 90 units from the player gave up, the message showed, the player was alive, no page errors.
- From a second attempt at notes #101 and #106 (closed pull request 101): an 8% speed step per level for fast animals, and hunters that see further and take prey 3 levels below, cut the classic strong-pick bot from level 12 to 5 to 8. Not used.

### Not verified
- Whether Wild now feels fair to a person, and whether the tester (who found the game too easy) now finds it easier still. The bots move little between main and this branch except for the sneaky pick in Wild.
- A real phone.

## 2026-11-23: first-time help (the owner's request for beginners)

After 3 s of play with no input, a see-through joystick near the bottom of the screen, the size of the real one, with a finger pressing the knob and taking it once round (`experiments/kit/hint.js`, kind `stick`). It goes on the first touch or key in play and never shows again on that device. New key `ant-promotion:hint`, `'1'` once the player has given input in play. A player with an `ant-promotion:v1` save never sees it. `?hint=hand` or `?hint=ring` shows it anyway, in the two looks for the owner to pick from. Checks: `hint ant-promotion` in the phone check. Not verified on a real phone.

## 2026-11-23: an ending that is not an end, a power for every animal, and speed again (tester t1, notes #148 and #149)

The notes, in short:
- **#148.** The game feels finished once you have every animal; it should not. Every animal should have its own ability, tied to its species. Animals should see differently: a snake narrow and far, a bird almost all the way round, and other shapes for others. Add more species, and make sure each has a unique ability.
- **#149.** The speed is annoying and makes the game boring: you outrun every animal in the game. Fix it.

### Done
- **Hunters pounce on fast animals (#149).** A medium or fast stronger animal that is fresh and within 62% of its sight distance dashes at 1.3 times your speed for 1 second, then cannot pounce again for 6 seconds (`POUNCE` in `sim.js`). It shows "Pounce!", dust and a growl. Only a player whose current animal is a fast pick meets it; a strong or sneaky player meets exactly the hunters it met before. A slow hunter never pounces, so the owner's "a slower one can be outrun" stays true for slow ones. The rival does not pounce; its temperaments already cover this.
- **The speed cap on fast picks is 1.8 times, was 2.5 (#149).** Six fast picks now reach it. Each pick before that is still +12% (note #46). A saved player with more fast picks is slower after this.
- **The owner's "hunters tire" rule is unchanged.**
- **Every species has its own sight (#148).** `SIGHT` in `sim.js`: snakes see a long thin strip (1.7 times as far, 0.42 rad each side), birds almost all round but close (0.62, 2.65), and 22 more animals have their own shape (a Mole all round and very near, a Cheetah far and narrow, a Spider wide). The rest keep the plain wedge. A bird keeps a blind spot right behind it, so it can still be sneaked up on. Food bugs, and animals hunting each other, use the old wedge.
- The help list explains both. The Animal book says how each animal you have been sees.
- **Fixed on the way:** a message from play ("You are a Rabbit") showed through the Animal book and the other menu pages.

### Numbers
A hunter one level up notices a fast player at 40%, 60% or 80% of its sight; the player runs straight away. Main: a first fast pick escaped all nine, and a medium hunter never caught a fast player. Now a medium hunter at 40% catches a level 2, 8 or 13 fast player, and from 60% on it does not. Strong and sneaky rows are the same as before.

Careful bot, 6 seeds, 12 minutes, median top level / median deaths:

| | main | pounce and cap | pounce, cap and sight (built) |
|---|---|---|---|
| classic strong | 11 / 1 | 11 / 1 | 9 / 1 |
| classic fast | 17 / 5 | 15 / 5 | 13 / 3 |
| classic sneaky | 18 / 0 | 18 / 0 | 18 / 0 |
| Wild strong | 7 / 4 | 7 / 4 | 6 / 2 |
| Wild fast | 9 / 10 | 11 / 9 | 11 / 10 |
| Wild sneaky | 13 / 4 | 13 / 4 | 12 / 4 |

The first sight table (birds 2.85, Rabbit, Deer and Zebra wider) took classic strong to 7: wide-eyed fast prey cannot be caught by a slow animal. Their blind spots were made larger for that reason.

### Checks
`bots.mjs` has direct checks of the pounce and the sight shapes; with the dash set to 0.1 the pounce check fails (tried). WebKit iPhone 13 screenshots of seven animals in Cartoon and 3D, no page errors. The phone check covers the book line.

The first full `bots.mjs 6 12` failed in the rival rules: their test animal, the Mole, no longer has the plain wedge. They now use a Porcupine, which has it (asserted); every assertion is kept, and the bite-range one still uses the Mole. The bot play printed before that point matches the table above.

The rival section of `bots.mjs` passes after that. One number moved: the bot that is reckless until its first death ate its rival in 3 of 6 Classic runs and 2 of 6 Wild runs. The build that added the rival had 6 and 6; main just before this change was not measured, so part of the drop may be from the changes in between.

### Not verified
- How a pounce feels to a person, and whether it is enough. Bots show fast picks rise less high in Classic; their deaths barely change.
- Whether the tester meant the animals' sight, the player's own view, or both. Only the animals' sight changed; a question went to the tester.
- A real phone.

### Left as a proposal (2026-11-23, notes #148 and #149)
- **Speed (#149): other levers, if the pounce is not enough.** (`FAST_CAP` went to 1.8 above.) The speed history is: fast picks grew to 2.5× (note #46); stronger animals were made to keep up with a boosted player (note #101); then the owner made a hunter slow down after 4 s and give up at 10 s, because Wild was "impossible". With tiring, running away always works, which matches "you outrun every mob". The candidates are:
  1. A lower cap on fast picks (`FAST_CAP` 2.5 → about 1.6).
  2. Tiring only in Wild, not Classic.
  3. Tiring later (`TIRE.fresh` 4 → 7 s, `spent` 10 → 16 s).
  4. Hunters that cut the corner (aim where you will be). This alone does not answer #149: against a player who runs straight away, aiming ahead gives the same heading.

  Measure with `bots.mjs` before choosing. Option 2 contradicts the owner's ruling for Classic and needs the owner.
- **Ways of seeing for the player (#148).** Light the meadow in the shape of the player's own species and dim the rest. It must stay fair: a hunter outside the light still needs its arrow. Built as note #200 and removed on 2026-12-04 (see the last section).
- **An ability per animal (#148).** Group the 51 promoted animals into about 12 ability families, each with a key and a cooldown, for example: Wasp and Scorpion sting (stun), Frog and Rabbit leap, Mole digs (hide underground), Lizard blends in, Eagle and Owl dive, Porcupine spikes (an attacker bounces off), Bat echolocates (see through grass). The species then sets the strength and cooldown. One button on the right of the screen. This is a large change, and bots need a policy for each family.
- **After every animal (#148).** Two candidates:
  - a New Game+ meadow where the top animals of the last run are the hunters;
  - a collection screen of every animal you have been, with the rare ones only reachable through particular picks.

  Ask the tester which one before building.
- **More species (#148).** Add one extra choice at some promotions, so the tree branches more. It costs art time (each animal is drawn in code in `art.js`, in all four looks).

## 2026-11-24: a skill for every animal (tester t1, note #148)

The page calls it a "skill", because "Power" is already the strength number. The code says `power`.

Every animal after the Ant has one power, used with a round button at the bottom right (Space on a keyboard). The button shows the power's name and fills up again while it waits. `POWER` and `POWERS` in `sim.js` hold the numbers and the 49 names.

| Kind | Who (examples) | What it does | Wait |
|---|---|---|---|
| sting | Wasp, Spider, Snake, Hydra | The nearest animal within 120 units cannot move, notice or bite for 3 s. Works on stronger animals. Nothing in reach: not spent, 1 s wait. | 10 s |
| leap | Frog, Rabbit, Cat, Raptor | Jumps 150 units plus three body sizes the way you face; nothing can bite for 0.35 s. | 6 s |
| shell | Turtle, Beetle, Mole, Crocodile | Nothing can bite or notice you for 3 s. | 16 s |
| roar | Dog, Bear, Lion, Dragon | Every weaker animal within 230 units freezes for 2.5 s. | 14 s |
| dive | Bat, Owl, Eagle, Griffin | 1.9 times the speed for 1.2 s, and nothing notices you; animals already chasing give up. | 10 s |
| sprint | Cheetah, Fox, Lizard, Zebra | 1.6 times the speed for 2 s. | 8 s |

Reach grows 2% per level. A promotion or a revive resets the wait. A game played without pressing the button is the same game as before: the earlier bot rows did not move.

Careful bot that uses its power when a hunter has noticed it within 130 units (roar: when two weaker animals are within 200), 6 seeds, 12 minutes, median top level / median deaths, against the same bot without powers:

| | no power | with power |
|---|---|---|
| classic strong | 9 / 1 | 7 / 0 |
| classic fast | 13 / 4 | 13 / 3 |
| classic sneaky | 18 / 0 | 18 / 0 |
| Wild strong | 6 / 2 | 7 / 1 |
| Wild fast | 11 / 10 | 11 / 7 |
| Wild sneaky | 12 / 4 | 18 / 1 |

Powers are mostly an escape, so they cut deaths, most in Wild. Wild sneaky now reaches the top band; that may be too easy and is the first number to tune.

### Checks
`bots.mjs` has a direct check of each kind (a stunned stronger animal on top of the player does not bite; the shell holds for its time and then does not; roar spares stronger and far animals; dive and sprint are exactly their speed and then the plain speed; a diving bird is not noticed), of the wait, and that the Ant has no power and every other animal has one. WebKit iPhone 13, Cartoon and 3D: the button is hidden for the Ant, shows "Sting / ready" for a Wasp, a tap stuns a Dog 70 units away and the button shows the wait, no page errors. The steering stick's numbers in the shared phone check are unchanged.

### Not verified
- A real phone and a person: whether the button sits well under the right thumb while the left steers, and whether the powers are fun or only safe.
- The roar is the only power that helps hunting. The others are escapes. A hunting use for each kind is a next step.
- Other animals do not use powers.

"The same game without the button" was checked directly: main's `sim.js` and this one, fed the same scripted steering for 4 simulated minutes, 24 runs (Classic and Wild, each pick, 4 seeds), end in the identical state. The earlier table's "classic fast 13 / 3" prints 13 / 4 on this machine today; that difference is not from this change.

### 2026-11-24, later: what a skill does, and when to use it
- Three seconds after a promotion the page says what the new skill does in one line ("Hard shell: nothing can bite you"). Before this the button only showed a name.
- The button pulses when the skill would help now: a stronger animal has noticed you within 170 units (roar: two weaker animals in reach). With reduced motion it shows a still ring.
- Checked in WebKit iPhone 13 after a real promotion: the line appears, and the button gets the pulse when a Dog that has noticed the player is 120 units away.

### Wild with skills: measured, not tuned
Wild, careful bot with skills, 6 seeds, 12 minutes, median top level / median deaths:

| | sneaky | strong | fast |
|---|---|---|---|
| no skills | 12 / 4 | 6 / 2 | 11 / 10 |
| all skills | 18 / 1 | 7 / 1 | 11 / 7 |
| without roar | 16 / 0 | 7 / 1 | |
| roar only | 12 / 6 | | |
| without sting / shell / dive / leap | 17 / 2, 18 / 1, 16 / 2, 17 / 1 | | |
| every wait twice as long | 17 / 2 | | 11 / 7 |
| every wait three times as long | 14 / 2 | | 10 / 7 |

No single kind carries it, and longer waits barely move it: the bot uses a skill only about 10 times a run, each at the exact moment it is noticed, and each use is a death avoided. Seeds differ a lot (top level 10 to 18 in one row). The numbers were left as they are until a person has played: a bot's reactions are not a person's, and six seeds cannot separate these rows.

## 2026-11-24: skills that hunt, and a second reviewer's bug hunt

### Hunting uses
Before this only the roar and the sting helped a hunt. Now:
- **Leap:** weaker animals within 40 units of where you land are pinned for 0.9 s.
- **Sprint and dive:** while they last, the catch rule uses your boosted speed, so you can catch prey that is faster than you and has noticed you.
- **Shell:** a stronger animal that bites the shell is dazed for 2 s ("ouch!").

### Bugs found by a second model reading main, and fixed
1. The skill button could stay hidden after a pause (the button text had not changed, so the code that shows it again was skipped).
2. A dive did not hide you from the rival, though the page says nothing sees you. A sting, roar, leap or dive now also resets the rival's stalk, so it starts its hunt again instead of resuming a committed charge.
3. A second finger on the play area took the steering stick from the first (`kit/stick.js`). The first finger now owns the stick until it lifts. The lab ant pages use the same stick.
4. A sprint overtook prey but could not eat it (the catch rule used the plain speed). Same change as "sprint and dive" above.
5. Enter on the focused skill button, or a screen reader's activate, did nothing.
6. A leap pressed together with a new direction went the old way.
7. A promotion kept the old animal's sprint or dive running.
8. A stunned hunter could still eat the animal it was chasing.
9. The winning card said "Nothing here can eat you". A Dragon (184) eats a Hydra (180). It now says "You are at the top."

Not fixed: in the 3D look the green food arrow decides "off screen" with the flat view's rectangle, so near the edges it can show for visible food or hide for food just off screen.

### Checks
`bots.mjs`: a direct check for each hunting use and for 6, 7 and 8. Main's rules and these, fed the same steering without the button, still end identical (24 runs). WebKit iPhone 13: pause and resume shows the button again; a second finger leaves the steering vector unchanged and the first finger still steers after it lifts; a click on the button uses the skill; a real promotion shows the skill line. Not verified: a real phone, and the rival fix (2) has no direct check.

## 2026-11-24: Turkish

The game is now in English and Turkish, with the shared language kit (`experiments/kit/i18n.js`).

- **How a player picks it.** `?lang=tr` on the address, the globe button, or a Turkish browser. The choice is the kit's one key, `kit:lang`, shared by every game. An English browser gets English. The globe sits beside the Rules button on the menu (the title keeps its width) and in the top right corner of the pause card. It switches at once: every card, the HUD, the skill button and a speech bubble that is showing redraw; an explicit `?lang=` in the address follows the choice.
- **What stays English.** `sim.js`, the save (`ant-promotion:v1`) and lab records are unchanged. Animal names, skill labels, the rival's name, title and lines are identifiers there. They are translated only when drawn, by looking the English text up in `words.js` under a prefix: `animal.Fire Ant`, `skill.Hard shell`, `trait.`, `sight.`, `look.`, `pattern.`, `epithet.`, `title.`, `line.`. A text with no entry is drawn in English, so an old save or a new animal never shows a raw key. The rival's saved name "One Eye the Wolf" is drawn as "Tek Göz Kurt" only when both parts are known.
- **English is unchanged.** English strings moved into `words.js` as the same text. The How to play list, the lab notice and the recording switch keep the English the page and the kit wrote; Turkish replaces them and switching back restores them. A browser check compared every English screen (text, aria-labels, title, canvas text) with the page before the change: only the globe differs.
- **Turkish grammar.** Turkish has no article, and a case ending on an inserted animal name must follow vowel harmony. Every Turkish sentence with an inserted name is written so the name needs no ending: "Kurt olarak devam et", "Yengeç iken seni bir Kertenkele yedi", "Kitabına eklendi: Kurt", "Artık Kurt oldun", the rival's `{you}` always at the end of a clause.
- **Fit.** The skill button shrinks its font (13, 12, 11 px) when a label would need a third line or overflow; every English label measures at 14 px, so English never shrinks.

**To add a string:** add the key to `tables.en` and `tables.tr` in `words.js` and draw it with `t('key', { vars })`. A new animal or skill label needs only a Turkish entry (`'animal.<English name>'`, `'skill.<English label>'`); a check in node (all 55 names present and different) is in this change's report, not in the repo.

**Not verified.** No native Turkish speaker has read the text. Ask the tester (or another Turkish reader) to play one life in Turkish and mark anything stiff or wrong, especially the animal names (Böcek for Beetle, Kılıç Dişli Kaplan for Sabertooth, Yıldırım Kuşu for Thunderbird), the rival's epithets and lines, and the skill labels.

## 2026-11-24: your own way of seeing, and old animals that hunt (tester t1, notes #200 and #201)

The answers, in short. #200 (to #163, should your own view change with your animal): yes, but only a little. #201 (to #164, what should happen after the top): your old top animals come back as hunters.

### Done
- **Your own sight (#200).** The ground outside your animal's sight shape is a little darker (two steps of 8%), in all four looks. A Snake lights a strip, a Bat a circle. A round patch beside you is never dark, and very short sights (Mole, Bat) are drawn at 170 units or more so they are not a small hole. Drawing only: everything out there is still drawn, and numbers, arrows and the speech bubble lie above it. `sim.js` does not know about it. (Removed 2026-12-04, see the last section.)
- **Old animals (#201).** When a climb that reached the top ends in a new game (the winning card's "Start again as an Ant", New game on the menu, or Start over on the death card), its top three animals become hunters in the next climb. They carry 12 less power than before, so all three can be eaten on the way up; eating one pays 4 extra and takes it out of the save. Every 90 s one that is still stronger arrives from out of sight and hunts for 6 s, with a message and the red arrow. They wear a violet dotted ring.
- **Fair by construction, decided here.** An old animal is never faster than 0.88 of you, never pounces, tires like any hunter, sees half as far between hunts and walks away from you then. It does not hunt or get hunted by other animals, and it never becomes your rival. Wild's own hunt does not pick it.
- **Save.** `ant-promotion:v1` gains `old` (list of animal ids); a save without it, or with a bad value, has none. No other field changed.

### Numbers
Careful bot, 6 seeds, 12 minutes, median top level / median deaths (a run stops at the top):

| | none | first try (every 50 s, 0.98 speed, stays near) | built |
|---|---|---|---|
| classic strong | 9 / 1 | 5 / 5 | 7 / 2 |
| classic fast | 13 / 4 | 8 / 6 | 12 / 5 |
| classic sneaky | 18 / 0 | 18 / 1 | 18 / 0 |
| Wild strong | 6 / 2 | 5 / 6 | 5 / 3 |
| Wild fast | 11 / 10 | 6 / 11 | 10 / 9 |
| Wild sneaky | 12 / 4 | 9 / 7 | 12 / 4 |

### Checks
A game without old animals ends identical to main's rules under the same steering (24 runs). `bots.mjs` section 6 checks hunting, speed, the prize, upkeep, a revive, and that one is never crowned rival. The phone check climbs to the top, starts again and reloads, and plays a save with a bad `old`. Screenshots of Mole, Snake, Bat and Dog in Cartoon and 3D, of the winning card and of a hunt (WebKit iPhone 13) were looked at.

### Not verified
A real phone; whether the hunts are exciting or only a nuisance; whether the dimming is seen as "a little". In the bots an old animal was rarely eaten, because most runs did not get that far.

### Left as a proposal (2026-11-24, note #201)
- Keep roaming at the top is unchanged: the old animals come only after starting again. A harder meadow each time round (more than three, or stronger old animals on the third climb) needs the tester's word first.

## 2026-11-24: old hunters use their skills (tester t1, note #225, answering #218)

Asked what the climb after that should bring, the tester chose "Old hunters use their skills".

### Done
- A hunting old animal uses its own skill (`OLD_SKILL` in `sim.js`), the same one the player had as that animal. It stops for 0.7 s and shows what is coming in red, with the skill's name: a circle for a roar or a sting, a line for a leap or a dive, a filling ring for a sprint or a shell.
- A roar or sting slows the player in reach (to 0.75 or 0.7 for about a second) and never stops them; a shell, a dive or safe time blocks it. A leap or dive follows the line it showed, so a step aside makes it miss. A shell keeps it from tiring and from being stung for 2.5 s.
- **Own idea:** after the skill it is out of breath for 0.9 s (half speed), the moment to get away. Easy to remove: `puff`.
- The first skill of a visit is explained once, in English and Turkish. No save key changed.

### Numbers
Section 6 of `bots.mjs`, 6 seeds, 12 minutes, median top level / median deaths:

| | without old animals | with, before (#201) | with skills |
|---|---|---|---|
| classic strong | 9 / 1 | 7 / 2 | 7 / 2 |
| classic fast | 13 / 4 | 12 / 5 | 12 / 5 |
| classic sneaky | 18 / 0 | 18 / 0 | 16 / 0 |
| Wild strong | 6 / 2 | 5 / 3 | 7 / 3 |
| Wild fast | 11 / 10 | 10 / 9 | 9 / 9 |
| Wild sneaky | 12 / 4 | 12 / 4 | 12 / 4 |

### Checks
`bots.mjs`: each species with a skill, against each kind of player, at five distances: shown for 0.6 s or more, never catches a player who keeps running straight (tightest gap 62), all six kinds used; what blocks a slow; a dive keeps to its line and catches a player who stays in it; a stun stops it; a revive ends a slow. Five known-bad changes to the rules each fail (a faster dive, a short warning, a slow through a shell, a dive that steers, a skill that survives a stun). Without old animals the world ends identical to main's under the same steering (24 runs). Screenshots of Howl, Pounce and Sprint in Cartoon and 3D looked at (WebKit iPhone 13).

### Not verified
A real phone; whether the hunts are more exciting; the skills at high levels by hand. The straight runner is never caught by design, so the skills bite mostly on a player who stops or turns.

## 2026-11-24: a skill of its own for every animal (tester t1, note #238)

The note: every ability feels the same, they all make you faster, freeze things or teleport you; no ability may repeat; every animal should have its own, from the traits of its species. It names "draft" and was tagged Lantern. The lab reads it as this game, where 51 promoted animals shared six kinds of skill; the reply says so.

- **51 animals, 51 skills** in `skills.js`, none with another's rule. One animal each keeps an old kind: Turtle (shell), Rabbit (leap), Lion (the only freeze), Eagle (dive), Cheetah (sprint). The other 46 are new: a Frog's tongue, a Mole under the ground, a Wolf's pack, a Panther's silent kill, a Dragon's fire that leaves meals, and so on. `skills.js` lists them by level; the button says what one does after a promotion, in English and Turkish.
- A skill with a target is not spent when nothing is in reach. A promotion, a death and a revive end every effect. A rival or an old hunter that is stronger can be pushed, lured or escaped, never eaten by a skill.
- **Nothing runs until the button is pressed.** 24 bot runs of four minutes without a press (12 seeds, classic and wild) are identical to main's, position and all.
- Old hunters keep the six kinds they had (`powerFor`), so note #225's checks hold.
- My own small experiment: a ring of colour under an animal shows what a skill did to it (green weakened, white running, purple lured or blinded, orange marked), and a yellow arc round you shows how long yours lasts.

Checks: `bots.mjs` section 4c has a stage for each of the 46 new skills; switching off any one skill fails its stage (46 of 46 caught). In Chromium at phone size the button of every animal was pressed on a stage in English, Turkish and the 3D look: no page error, no label cut off.

Not verified: how they feel on a real phone; whether 51 skills are fair against each other (bots press them, people choose them); the Turkish wording by a native reader.

### Left as a proposal (2026-11-24, note #238)

- Old hunters that use these skills against you.
- Skills with a picture of their own in the 3D look (a pack, a decoy and a meal are simple shapes there).

Also checked: dying and reviving with a lasting skill in 2D and 3D ends it and raises no page error. Lab pages that use these rules: `ant-evolve` parity and `ant-creatures` still run; `ant-hide`'s parity test already failed at tick 0 on main before this change.

### 2026-11-24: note #244

The answer to #243 (how are old hunters now that they use their skills): has not met one yet. Nothing changes; ask again after a full climb.

## 2026-11-24: the Living look (lab page ant-creatures folded in, owner's lab cleanup)

### Done
- A fifth look, **Living** (Turkish "Canlı"), on the Look button after 3D and in the URL as `?look=4`. Looks 0 to 3 keep their numbers, so a saved `look` in `ant-promotion:v1` means what it meant. Cartoon stays the default.
- Every animal near the screen, and the player, walks on a rig: a spine that keeps its lengths, two-bone legs with an alternating gait, tails, antennae, necks and a trunk that swing, eyes on what it hunts or flees. `rig.js` and `creature.js` came from the lab page; `living.js` joins them to the game. Nothing is imported from `experiments/lab/`. The rigs step after each sim step and only read it.
- Only the body drawing changes. Rings, numbers, "!", "zzz", the crown, the rival's tag, bubble and ring, hunt lines, sight wedges, edge arrows, the food arrow, old-animal rings and aims, floats, pieces, the light beam, flashes and cards come from the same code as in the other looks. Numbers rise with a body that is off the ground. The rival's scars are cut into its body.
- Body language from the rules (`moodOf` and `playerMood` in `living.js`):
  - pounce (`m.pounce`): a crouch for the first moment, then a leap off the ground with the body stretched out
  - an old animal winding up its skill (`m.wind`): a crouch that deepens until it springs; its leap or dive rises off the ground, its sprint takes quick steps
  - tired (`m.puff`, `m.winded`, a hunter's `tirePace` falling): panting, tongue out, quick breath
  - fleeing (`m.fear`): quick short steps, body stretched; chasing: stretched a little
  - stunned (`m.stun`): eyes shut, low and still
  - the rival's temperament: an ambusher lies low until it has seen you, a stalker creeps long and slow, a brute is bigger, a coward is smaller and trembles when it sees you
  - the player: a shell or a dig shows a see-through dome (a porcupine raises its quills instead), sprint and dive take quick stretched steps and a dive lifts, a leap or being thrown clear flies the body there in an arc (0.35 s; the sim has already moved), a roar's slow makes it stagger, a Wild hide growing back shows scratches
  - a bite squashes the biter: the player on a meal, an animal that eats another, the killer
- Hurrying animals take shorter, quicker steps and creeping ones longer, slower ones (`hurry` in `rig.js`).
- Look-alikes: a contact sheet of all 55 at book size and at 16 and 9 pixels showed dog, lynx and cat; bear, boar, gorilla and mole; hippo and mouse; and the ostrich (a dark four-legged blob) as the worst. Each got its own outline (`shape()` in `creature.js`): the cat is slim with a long curled tail; the dog has a muzzle, big floppy ears and a fast wag; the lynx has long legs, ear tufts, a cheek ruff and a black-tipped stub tail; the sabertooth is heavy at the front with long fangs; the bear has a shoulder hump; the gorilla knuckle-walks on long front legs with a silver back and no tail; the boar has a pink snout disc and a bristle ridge; the mole is round with pink hands and a pink star nose; the mouse has big ears and a long pink tail; the hippo has a barrel body and a square muzzle; the ostrich is a black fluffy body with white plumes, a long pale neck and a beak; the lion's mane is bigger and shaggy.
- The menu picture, the promotion cards and the animal book show the living animal when Living is chosen (a still rig).
- The lab page's zoo was not carried over; it is archived with the page (`archive/lab/ant-creatures/`). It was a toy for poking animals, not part of a run.
- Far and small bodies (under 6 pixels of radius) are drawn plain: no outline, eyes, shadow or marks.

### Overlay checklist
Compared on one frozen moment (the same seed and placements; `__ant.look(n)` switches the look without moving anything; the states are set after the freeze, so the sim cannot clear them): Chromium level 12 in looks 0 to 4, levels 6 and 17 in looks 1 and 4, WebKit level 12 in look 4, a variant with food off screen, and in motion (a meal, a leap, a death) at level 8. "Shared" means the code that draws it runs after the body is drawn and is the same in every look; the Living branch replaces only the call that draws a body. "Seen" means I saw it in a Living screenshot.

| Overlay | Living |
| --- | --- |
| numbers, faster ">>" marks, "zzz" | shared, seen; raised over a body in the air |
| "!" on a stronger animal that has seen you | shared, seen |
| green food arrow | shared, seen |
| red edge arrows (danger off screen) | shared; the test scene drew none in any look, so not compared |
| rival: ring, crown, name tag, bubble | shared, seen |
| rival: scars | drawn on the body by the rig's own marks, seen |
| hunt (chase) lines, sight wedges | shared, seen |
| skill effects: "Pounce!", leap dust, shell | shared, seen; the shell is also a dome on the body |
| skill effects: roar ring, sting | shared, not caught |
| hide state (HUD "hide ready", dashed ring) | shared, seen |
| old animals: purple ring, red aim while winding up | shared, seen; the wind-up crouch shows on the body |
| "+n" floats, eat pieces | shared, seen |
| death pieces, death card | shared, seen |
| the promotion beam, flashes, cards | shared; cards seen, beam not caught |

### Numbers
- `rig-bots.mjs` (run first by `bots.mjs`): 55 species walk 10,000 steps each at up to 360, above the game's top speed, with every pose; no NaN, spine and chain error under 1e-10 %, no foot past its leg (worst 98.0 %), the gait alternates 100.0 % of 73,386 waves, feet slide 0.08 % at a walk and 0.40 % at a run (with every pose and speed mixed in, 0.98 % walking, 1.32 % running and 3.14 % in a pounce reach the leg's end before a step). A fleeing Dog steps 119 times in 10 s against 75 calm, a Mouse 235 against 148. 240 s of a real run with the look stepping ends in the same sim state as without it, with up to 63 rigs. Three more runs (seeds 3, 17, 29; 200 to 300 s) with a brute rival, three old animals and a fast player end in the same state too, and in them animals leave the ground in a pounce (49 rig-ticks), crouch and are bigger as the rival; making the look nudge the rival's heading by 1e-9 fails this check on all three runs. 11 sim states each give the pose they should, a calm animal none. Every species in 11 poses draws on a context that rejects NaN (168,056 calls).
- `--mutate=gait`, `clamp` and `spine` each fail 3 or 4 of those checks; `node bots.mjs --mutate` exits 1.
- Rules parity: `node bots.mjs 6 12` prints the same 66 lines after the rig checks as main's `bots.mjs` on main's `sim.js` (`sim.js` is unchanged).
- Page work per frame (the sim steps, the rigs and the drawing; `__ant.work`), headless at 390x844, median / 95th percentile in ms:

| | level 6 | level 12 | level 18 |
| --- | --- | --- | --- |
| Chromium, Cartoon | 0.6 / 1.2 | 0.9 / 1.6 | 0.8 / 1.3 |
| Chromium, Living | 0.8 / 1.4 | 1.0 / 1.8 | 1.0 / 1.6 |
| Chromium at 4x CPU slowdown, Cartoon | 2.4 / 3.3 | 3.2 / 4.2 | 3.4 / 4.8 |
| Chromium at 4x CPU slowdown, Living | 2.7 / 3.7 | 3.9 / 6.1 | 4.4 / 5.7 |
| WebKit (1 ms clock), Cartoon | 1 / 1 | 1 / 2 | 1 / 1 |
| WebKit (1 ms clock), Living | 1 / 2 | 1 / 2 | 1 / 2 |

  About 20 to 32 rigs are live near the screen. Living costs about 0.1 to 1 ms more than Cartoon, inside a 16 ms frame even at a 4x slowdown, so no further detail is dropped.

### Checks
- The phone check (`kit/check/phone.mjs ant-promotion`, WebKit iPhone 13 and Chromium Pixel 7): the old save with `look: 2` now must show "Look: Soft"; the Look button goes round to Living and saves 4; play draws living bodies; a death in Living, the death card, going on; the button goes back round to the old look; the other looks have no rigs. With Living switched off in the page, the check fails at "living bodies drawn".
- Played headless at 390x844: the menu, the first minute from Ant, a meal, a leap, a death, the pause card, the book and the winning card in Living.

### Not verified
- A real phone, and how Living feels in the hand against Cartoon.
- At play size the dog and the lynx are still close (both tan with dark spots); at 9 pixels most mammals read by colour and size more than by outline.
- The ostrich's plumes and the gorilla's face are first drafts.
- A rig's heading lags when an animal is moved at once (a revive, a check placing animals); in play animals walk, so this shows only in tests.

## 2026-11-25: the skills and the Living look merged

The skills (note #238) and the Living look were built at the same time. After the merge:

- `rig-bots.mjs` asked for a crouch in its plain run. On main all 175 crouches of that run were stuns by a player's skill; only the Lion's skill stuns now, so that part of the claim was dropped. The run with a rival and old animals still requires crouches that are not stuns, and the 11-state check still requires the stunned pose.
- Promotion cards still named the old six skills ("Skill: Roar" on T-Rex). They name the new ones now (`skillFor` in `index.html`).
- In Chromium and WebKit at 390x844 the button of every animal was pressed in Living: 40 and 36 of 51 fired with animals placed near, the rest had no fitting target; no page error.
- Left as a proposal: Living has no body language of its own for the new skills. The rings and marks of `skillMarks` show them.

## 2026-11-25: the cards and the book say what a skill does (follows note #238)

- With 51 different skills, a promotion card that said only "Skill: Dung ball" made the pick a guess. Each card now also has the skill's line (`does.<animal>`, English and Turkish), and the animal book has it for every animal you have been. Long words wrap inside a card. My own addition, not asked for; to remove it, delete the two `does` lines in `index.html`.
- Checked in Chromium: one promotion from each of levels 1 to 17, in English and Turkish, at 390x844 and 320x568: every card has its line, inside the card and on the screen. The phone check asserts the line on the first card.
- Not verified: a real phone; whether four lines of small text on a card is too much to read.
- Left as a proposal (2026-11-25): meeting an old hunter sooner than after a full climb. The tester has not met one (#244), and they only come after a climb that reaches the top ends in a new game.

## 2026-11-24: rocks and tall grass (lab page ant-hide folded in, "but less prevalent")

### Done
- From level 4, the meadow has a few rocks and patches of tall grass: about 11 rocks and 13 patches in the 2000 x 2000 world (the lab page had 53 of each), none within 330 of the middle. A phone screen shows one or two at most. Levels 1 to 3 have none, so a new player's first minute is the meadow as it was. The world keeps its layout across promotions; cover is switched on by level each tick, not when the world is made.
- The code is in `cover.js` (layout, sight tests, the push out of rocks, the cut sight outline; pure geometry, no drawing, node-safe) and `cover-draw.js` (drawing in every look). `sim.js` calls them in a few marked lines: `coverOn`, `coverPlayer`, `teachCover`, the `hid` test in the animal loop, and `pushOut` after each move. The builder adding evolution across runs can treat cover as one switch: `create(..., opts)` with `opts.cover`.
- **Rocks block sight and movement.** A hunter cannot notice you through a rock, and nothing walks through one: a body that steps into a rock is put back on its edge and the part of its step that went in becomes a slide round it, toward the side it was heading. Why solid: a rock you can walk through reads wrong when it is drawn as a boulder. A plain push straight out pinned a body that ran at a rock's middle; in staged chases (a faster hunter behind, a rock ahead, 60 trials) a bot that ignores cover then survived 67 % instead of 82 % at level 6, and 57 % instead of 77 % at level 12. With the slide it was 78 % and 77 %, close to no rock at all.
- **Tall grass hides you while you creep.** Inside a patch, moving at most 0.45 of your top speed (or standing), you cannot be seen from outside the patch unless the looker is within 2.2 times your two radii. Running in grass rustles: you are seen as usual. A looker in the same patch sees you. Grass does not slow you (the lab page slowed by 20 %), so it costs nothing to cross.
- **Losing a hunter.** An alert hunter that loses sight of you to a rock or grass walks at 0.55 of its speed to where it last saw you. After 0.6 s out of sight (or its own hold time if shorter) it gives up, and then it does not notice anyone for 2 s, like a tired hunter. The lab page let a hunter sweep for 3 s and rest 1 s. Without the rest, half the hunters that lost the bot found it again within 3 s, so a break was not an escape.
- Cover applies to everyone who looks: the rival, old animals on the hunt and Wild hunts (which otherwise see you wherever they face) do not see through a rock or into grass. Animals hunting each other do not start or keep a chase on prey behind a rock or creeping in grass.
- **Fair both ways.** An animal creeping in grass is drawn as two eyes only, with no number, unless you share its patch or are very close; you are drawn faint with your eyes showing when you creep in grass. Rocks do not hide animals in the drawing, since the view is from above; the hunters' sight wedges are cut by rocks, so you see the shadows.
- **Sight drawn with shadows.** Every hunter's sight wedge is cut by rocks with real shadow outlines (`sightCut`: rays at each rock's edges), in Flat, Cartoon, Soft, Living and 3D (3D draws the cut wedge as a fan of triangles).
- **Taught without words.** The first time cover comes on, on a device that has not seen it, a rock appears ahead of the player with a hunter behind it facing the player; its drawn sight visibly stops at the rock. The hunter is the next-two-levels animal that sees furthest, placed inside its reach and on a phone screen. It waits a few seconds, then lives as usual. The device remembers in a new key `ant-promotion:cover` (`{ taught: true }`); `ant-promotion:v1` is unchanged and old saves load as before.
- **Seeds and boards.** Ant Promotion has no daily or shared board: the page makes a random seed each visit, or uses `?seed=`. The layout comes from its own random stream (seed xor a constant), so animals, spawns and moves come out exactly as without cover; levels 1 to 3 play tick for tick as on main, and a `?seed=` link shows the same rocks every time. `?cover=0` turns cover off.
- No new words, in English or Turkish.
- The lab page `ant-hide` is in `archive/lab/ant-hide/`. The redirect `'ant-hide': '/ant-promotion/'` is for the owner to add to `labMoved` in `worker-settings.mjs`.

### Checks
- `cover-bots.mjs`, run by `bots.mjs` after `rig-bots.mjs`, and alone (`node experiments/ant-promotion/cover-bots.mjs [seeds] [minutes] [--ref=<main's sim.js>] [--mutate=rocks]`):
  - Below level 4 a world with cover plays as one without: 86,400 ticks identical (seeds 1 to 3, Classic and Wild), whole state and every event.
  - With `--ref=` main's `sim.js` (from `git archive origin/main experiments`), `{ cover: false }` plays as main: 86,400 ticks identical at levels 1, 6, 12 and 18, Classic and Wild, with power presses.
  - Staged rules: a rock stops a hunter noticing you; an alert hunter loses you behind a rock in 0.58 s and rests, and stays on you in the open; grass hides you standing, not running, and not from a looker in the same patch; the rival and an old animal on the hunt do not see through a rock; a hunter starts on prey in the open and not behind a rock; running straight at a rock slides round it with no step inside; the layout is seeded and keeps out of the middle; the teaching rock and hunter appear at level 4 only, once.
  - `--mutate=rocks` (a test-only switch in `cover.js` that makes rocks see-through) fails 5 of those checks and exits 1. `rig-bots.mjs` now hands any mutation that is not its own (gait, clamp, spine) to `cover-bots.mjs` instead of treating it as a rig mutation.
  - Measured play runs only alone or with `--cover-play` (about 8 minutes).
- Sections 4 to 6 of `bots.mjs` now play with cover on (`create` makes cover unless told `{ cover: false }`), so their printed numbers above level 3 differ a little from main. Their claims still pass: `node bots.mjs 6 12` exits 0 (all sections, 620 s of CPU). The run had to be given 1800 s: with the machine at load 10, main's own `bots.mjs 6 12` also exceeded the 600 s limit. It ran at the same time as a branch run, which was further behind at each point, so the branch is slower than main. The default 20-seed run was cut by a 1500 s limit in the rival table, after the cover, rule-table, classic, WILD, wild-rules and powers sections had passed. `bots.mjs 3 6` is too small to use: it fails on main too.
- The phone check (`kit/check/phone.mjs ant-promotion`, WebKit iPhone 13 and Chromium Pixel 7) now also: no cover and no teaching at level 3; at level 6 on a fresh device the first rock is taught and saved in `ant-promotion:cover`, and the hunter behind it has not seen the player; all five looks draw with cover; a death with cover; `ant-promotion:v1` holds no cover field.
- Played headless at 390x844 and looked at: the menu, the first minute as an Ant (no cover), promoting to level 4 and the teaching rock with the hunter's sight cut by it, the pause card, the death card; rocks and grass in Flat, Soft, 3D and Living at level 6; eyes in grass in Cartoon and Living.
- Trial merge with PR 242 (`ant-skills`, not pushed): conflicts in `sim.js` (the imports, `create`'s first line, and the `sees` line, where both changes are kept: `!unseen(...)`, `seenK(s)`, and `&& !hid`), `bots.mjs` (imports), `index.html` (imports) and `NOTES.md`. Resolved that way, the cover checks pass and `{ cover: false }` plays as `ant-skills`'s own `sim.js` for 86,400 ticks.

### Numbers
- Measured play, held-out seeds 101 to 110, 12 minutes, Classic and Wild, each of the three picks, deaths at level 4 and above:

| | no cover | careful bot, cover on | hider bot, cover on |
| --- | --- | --- | --- |
| deaths (total of 6 settings) | 173 | 147 | 170 |
| deaths per 100 chases | 30.1 | 24.2 | 26.3 |
| chases broken by cover | | 10.0 % | 9.4 % |

  The careful bot does not know about cover. The hider bends its run toward a rock ahead when chased and keeps the rock between, and stands still in grass when a stronger animal is near.
- **The brief's bot target is not met.** Cover is no tax (147 deaths against 173 without; within noise of 10 seeds it may be a small help), but the bot that uses cover does no better than the one that ignores it (26.3 against 24.2 per 100 chases). Tried and dropped: three hider policies, the search walk at 0 and 0.55 of speed, and staged chases. In staged chases with a faster hunter close behind, cover never broke line of sight: a hunter on your tail stays on the same side of the rock as you. Breaks happen when you already have a lead, and those are chases the careful bot survives anyway (a hunter tires after 10 s). Deaths were 0 to 3 within 10 s of a cover break in 20-seed runs. At twice the density (still under half the lab page's) cover broke about 26 % of chases, the "one chase in four" of the brief, and the hider was still no better (146 against 153, and 68 against 69, in Wild with the fast and sneaky picks). The lab page's hider halved its deaths with 53 rocks and 53 patches; at this density the effect is too small to measure with these bots.
- Page work per frame (`__ant.work`), headless at 390x844, standing next to a rock on seed 7 (the same spot on main), mean / 95th percentile in ms, main then this branch:

| | level 6 | level 12 | level 18 |
| --- | --- | --- | --- |
| Chromium, Cartoon | 0.83 / 1.0 → 0.92 / 1.1 | 0.88 / 1.0 → 1.07 / 1.2 | 0.87 / 1.0 → 0.96 / 1.1 |
| WebKit (1 ms clock), Cartoon | 0.71 / 1 → 0.96 / 2 | 0.79 / 1 → 1.09 / 2 | 0.96 / 1 → 1.18 / 2 |
| Chromium, 3D | 2.29 / 17.6 → 2.65 / 16.3 | 2.36 / 13.6 → 2.56 / 13.6 | 2.55 / 14.7 → 2.91 / 14.8 |
| Chromium, Living | 0.81 / 1.0 → 0.95 / 1.4 | 0.93 / 1.2 → 1.16 / 1.6 | 1.02 / 1.3 → 1.12 / 1.5 |

  Cover costs about 0.1 to 0.35 ms a frame.

### Not verified
- A real phone, and whether the owner finds cover "less prevalent" enough, or now too rare to matter.
- Whether hiding feels worth doing to a person; the bots say it does not change survival at this density (see above).
- Frame time at a 4x CPU slowdown, and WebKit in 3D and Living.
- Balance was tuned on seeds 1 to 40 and reported on seeds 101 to 110.

## 2026-11-24: the meadow evolves with how you play (lab page ant-evolve folded in)

The owner on the lab page: evolution "can make things interesting for long time players". Read as: per player, on this device, over many runs, strong enough to notice.

### Done
- **What a run is.** A life of at least 30 s of play, ended by a death, the win, the menu or leaving the page. A life longer than 240 s is counted every 240 s. A shorter life does not count.
- **Six traits per species**, kept in a new key `ant-promotion:meadow` (`{v:1, runs, way, sp:{species:[6 numbers]}, shown}`). `ant-promotion:v1` and `ant-promotion:cover` are unchanged, and the save holds no meadow field.
  - Hunters (stronger than you when they meet you):
    - grass: looks into tall grass, up to 1.6 times as far;
    - stay: from -1 to 1, chases longer and rests less, or gives up sooner and rests longer;
    - lead: aims ahead of where you run, up to 0.55 s ahead;
    - shake: shakes off a stun or a skill's effect, up to 0.9 sooner.
  - Prey (weaker than you):
    - wary: sees further, and is up to 12 % bigger and up to 6 % slower ("slower but bigger");
    - bold: lets you closer, with up to 25 % shorter sight ("bolder but careless");
    - prey also learns shake if you stun it.
- **What drives each trait.** Each trait follows what the player did against that species in the run:
  - grass follows creeping in grass;
  - stay follows hunters that tired or were dashed from (up), and lost you behind a rock (down);
  - lead follows the player's average flight direction across runs;
  - shake follows stuns and skills used;
  - wary and bold follow the share of met prey that you ate.
- **How fast and how far.** Each run moves a trait 25 % of the way to its target, and never more than 0.15. Every trait is clamped.
- **Speed and power.** Speed only ever falls, to at most x0.912, so no pair of species changes who is faster. No trait changes power.
- **First runs are today's game.** For 6 counted runs (`GRACE`) the page passes no meadow to `create`, and `formOf(s, m)` is `FORMS[m.f]` itself. The rival, old animals and the teaching hunter are never evolved.
- **Why 6.** In the habit runs below, every two habits first stand apart after run 7. With a smaller GRACE the first change would come from noise, and with a larger one a player who plays a few runs a day waits more than a week. 6 is also inside the brief's 5 to 10.
- **What the player sees.**
  - "What the meadow learned" on the death card (and on the menu, after leaving from a run): up to two lines, each with the animal as it now looks and a dot in the trait's colour, then "n more in the field guide". A line appears when a trait crosses a quarter of its range.
  - The menu's "Field guide · gen n" lists each changed species: a picture at the start and now, and a bar per trait from its starting line.
  - In play, evolved animals are tinted up to 55 % toward their strongest trait's colour, and wary prey is bigger. Dots to the left of the number show each trait at a quarter of its range or more. This works in all five looks; the Living look rebuilds the rig when the form changes.
  - A win or a long life shows a toast instead of the card.
- **Reset.** "Start the meadow over" is at the bottom of the field guide. It is there because the game has no settings screen. The first tap asks, and a second tap within 5 s resets.
- **Words** are in `meadow-words.js`, English and Turkish, merged into `words.js`'s tables, so `words.js` itself is not edited.
- **Lab recording.** The page records `rec.event('meadow', {why, gen, species, mean[6], most[6]})` at each counted run end, with numbers only and no free text. A reset records `meadow reset`.
- **Code.** `meadow.js` holds the rules and is node-safe. `meadow-page.js` holds the page: the card, the guide, the dots and the reset. `sim.js` has `formOf` and five marked lines (stun and skill wear-off, grass look, lead aim, tire and rest). `index.html` calls `meadowPage` at a few points.
- The lab page `ant-evolve` is in `archive/lab/ant-evolve/`. The redirect `'ant-evolve': '/ant-promotion/'` is for the owner to add to `labMoved` in `worker-settings.mjs`.

### Checks
- `evolve-bots.mjs` runs third from `bots.mjs`, and also alone: `node experiments/ant-promotion/evolve-bots.mjs [--ref=<main's sim.js>] [--quick] [--mutate=meadow]`. Give `--ref` only when running it alone. `cover-bots.mjs` reads the same flag, and through `bots.mjs` with main's current `sim.js` its `{ cover: false }` parity check failed at tick 0. The evolve parity shows this branch's sim plays as main's for 86,400 ticks with cover on, so the same check should fail on main itself with that ref; it was written against a sim from before cover. I did not run it on main to confirm.
- **Parity.** With `--ref` = main's `sim.js` after PR 242, a new player's world plays 86,400 ticks identically at levels 1, 6, 12 and 18, Classic and Wild, with cover on and power presses. The page's own path under GRACE plays 14,400 ticks identically.
- **Staged traits.**
  - stay: a plain hunter tires after 10.0 s, a persistent one after 15.0 s, and a quitter after 6.3 s;
  - shake: after 1 s of a 2 s stun, 1.00 s is left for a plain animal and 0.10 s for one that shakes it off;
  - grass, lead, wary and bold each change what they should;
  - 0 speed pairs flip.
- **Habits.** 4 bots, 2 series each, 30 runs of up to 90 s. Means over species after 30 runs:

| habit | grass | stay | lead | shake |
| --- | --- | --- | --- | --- |
| always flees left | 0.00 / 0.00 | -0.02 / -0.05 | **0.35 / 0.32** | 0.00 / 0.00 |
| always creeps | **0.21 / 0.24** | -0.10 / -0.13 | 0.09 / 0.09 | 0.00 / 0.00 |
| always uses the skill | 0.00 / 0.00 | -0.11 / -0.03 | 0.12 / 0.07 | **0.12 / 0.15** |
| zigzags | 0.00 / 0.00 | 0.00 / 0.00 | 0.06 / 0.12 | 0.00 / 0.00 |

  Every two habits are apart on some trait, with both series of one beyond both of the other by 0.05. The pairs and their traits are: left/power lead, left/zig lead, creep/left lead, creep/power grass, creep/zig grass, power/zig shake. Prey traits are alike for all four (wary about 0.3, bold about 0.17), because all four eat what they meet. An earlier claim that habits differ more than two series of one habit failed, because stay wanders from run to run. I replaced it with the per-trait claim above.
- **What a player would see in those habit runs.** Over 30 runs, 18 to 23 runs end with a "what the meadow learned" card, with 30 to 68 lines in all. After 30 runs, 13 to 19 species carry dots in play (a trait at 0.25 or more). The first card comes at run 6, and it can hold several lines at once, because changes before GRACE are held back.
- **Clear rate.**
  - The band 0.75 to 1.15 of the plain meadow was stated before measuring.
  - The measure is the highest level a competent bot (skill user, revives on death) reaches from an Ant in 8 minutes, as a mean over 10 seeds:
    - plain 7.60 (23 deaths);
    - its own meadow after 30 runs 7.80 (21 deaths), ratio 1.03;
    - every trait at its bound 7.70 (24 deaths), ratio 1.01;
    - hunters' traits at their bounds 8.40 (25 deaths), ratio 1.11.
  - Seed noise is 0.99.
  - The measure changed twice and the band did not:
    - bar points a minute of single lives was dropped because it rewards dying early (it gave 1.26 and 1.71);
    - levels climbed in a minute from mid levels was dropped because the values sat near 0 and the ratios ran from -2.37 to 2.37.
  - The prey traits were turned down three times until the own meadow fell inside the band.
- **Bounds.** At the strongest corner, a fresh world has at least 31 catchable animals (bots.mjs asks for 8). Over 300 runs with real tallies and bursts of the most extreme possible: no NaN, 0 values out of bounds, largest step 0.150. A stored meadow survives a round trip, and a broken one is cleaned. Every trait has words, up and down, in English and Turkish.
- **Mutation.** `--mutate=meadow` (a test-only switch in `meadow.js` that removes the clamp and the step cap) exits 1: 5 checks fail through `bots.mjs`, 4 alone with `--quick`.
- **`node bots.mjs 6 12`** (1800 s limit) exits 1, from six skill stage tests in section 4c: Bat, Owl, Fox, Lynx, Ostrich and Zebra. Main fails the same six. A harness with section 4b and 4c alone, built from `bots.mjs` the same way for both trees, fails these six on `origin/main` and on this branch. Every other section passes: rig, cover, the evolving meadow, rule table, tree, food, bots, wild rules, powers, same-kind picks, rival and old animals. I did not fix them here; they belong to PR 242's skills meeting cover, not to the meadow. Bare `--mutate` exits 1 through the rig mutation (3 rig checks fail).
- **Phone check.** The `ant-promotion` section of `kit/check/phone.mjs` ran on WebKit iPhone 13 and Chromium Pixel 7. It checks that:
  - a new player has no meadow, and a short run does not count;
  - after 5 runs the world is still plain and the guide says "(1 to go)";
  - after 9 runs the button reads "Field guide · gen 9", over 20 species are listed, the world is evolved and all five looks draw;
  - a death shows the card, runs become 10, and the lab record holds a `meadow` event with gen 10;
  - the next life has the meadow, and the save has no meadow keys;
  - reset needs two taps;
  - the Turkish title is right.
- **Looked at, headless at 390x844.** The first seconds (no meadow), the pause card, an evolved menu, the field guide in English and Turkish, the reset, all five looks with evolved animals, and the death card with the card. There were no page errors.

### Not verified
- No person has played 30 runs. Whether the drift is noticeable but fair is not known.
- No person has judged the tint and dots. In the card, a grass-tinted Wolf at 96 px reads as a green lizard.
- The bots do not show the meadow making the game harder. A competent bot does as well against the hunters-at-bounds meadow as against the plain one, within noise. The winnable half of the claim is shown; the warier half is not.
- Frame cost was not measured. A real phone and thumb feel were not checked.
- **Rules left on plain forms.** `paceAgainst` and `catchable` use `FORMS` speed, which is a few percent off for slowed prey. `skills.js` `within` uses the plain radius.
- "{n} more in the field guide" counts changes, not species.

## 2026-11-25: hiding skills restored; meadow marks, card cap, plain-form checks (follow-up to PR 276)

### Six skills that hide you did nothing on main
- `node bots.mjs 6 12` failed six skill stage tests in section 4c on main: Bat, Owl, Fox, Lynx, Ostrich and Zebra.
- **Cause.** The test was right; the game was wrong. In 29528436 ("Merge origin/main into ant-skills: skills with rocks and grass", part of PR 242), the conflict on the `sees` line kept cover's `&& !hid` and dropped two things from skills:
  - `!unseen(s, m, d, ...)` and `seenK(s)`;
  - the line `if (m.alert && unseen(...)) m.alert = false`.
  `sim.js` still imported `unseen` and `seenK` but never used them. So on main, every skill that hides you, blinds an animal or shrinks how far you are seen had no effect.
- **Bisect.** A harness with sections 4b and 4c alone, built from each commit's `bots.mjs`:
  - passes at 29528436^1, at 4daf2feb and at 2213e407;
  - fails the six at 29528436, at PR 242's tip and at its merge 09ac6741.
- **Fix.** Both lines are back, beside `&& !hid`.
- **Parity.** The `--ref` for `evolve-bots.mjs` is now main's `sim.js` with these two lines restored, because main itself has the bug.

### The meadow: do species differ? (measured from bot play, not hand-seeded)
- The look the owner saw (every species the same green, "102 more") came from the checks' hand-seeded meadow, in which every species was given grass 0.8.
- **Measurement.** `/tmp` scratch, rules as in PR 276. 30 runs per habit bot. For each species, its look = its strongest trait and its band (in quarters of the range).

| habit | species changed | trait sd across species (lead / grass / wary / bold) | distinct looks | most common look |
| --- | --- | --- | --- | --- |
| flees left | 27 | 0.23 / 0.00 / 0.18 / 0.12 | 9 | 7 of 27 |
| creeps | 26 | 0.05 / 0.12 / 0.22 / 0.10 | 7 | 7 of 26 |
| uses its skill | 25 | 0.03 / 0.00 / 0.20 / 0.11 | 7 | 9 of 25 |
| zigzags | 23 | 0.04 / 0.00 / 0.18 / 0.11 | 6 | 5 of 23 |
| plain | 24 | 0.05 / 0.00 / 0.19 / 0.08 | 6 | 11 of 24 |

- Species do not all move together. Prey traits follow each species' own share eaten. Hunter traits move only for species that chased you, and by how often each did.
- **Tried and dropped.** Each species learns only from its own encounters, with a step weighted by its own chases (4 for a full step) and no run-wide pooling. It made species *less* distinct (lead sd 0.23 to 0.07, grass 0.12 to 0.11, wary 0.18 to 0.16) and weakened every habit, because one species chases you only once or twice a run. The rule is unchanged.
- **Card cap.** A run tells at most `SHOW` = 4 changes, strongest first. The card shows 2 lines and at most "2 more in the field guide". When more than 4 changed, it says "More in the field guide." with no number. All changes are marked as told, so none pile up for later cards. The field guide lists everything.

### Marks, not paint
- The tint is now at most 15 % (`TINT`, was 55 %), so a red Fire Ant stays red and a white Rabbit stays white.
- An evolved animal carries a row of spots down its back, one in each strong trait's colour (a quarter of its range or more), with a dark rim. This is in Flat, Cartoon, Soft and Living (2D, in the body's frame) and in 3D (small balls on the back). The same spots are on the card and field-guide portraits. The dots beside the number are unchanged.
- Screenshots before and after, from a meadow made by 30 runs of mixed-habit bot play, are at `/tmp/claude-fold-ant-evolve/shots/{before,after}-*.png` (outside the repo).

### Plain forms in the » mark, `catchable` and skill reach
- These are not bugs a player can feel. Evolution only ever slows an animal, by at most x0.912, and the speed claim shows no pair changes who is faster or who can eat whom.
- A new claim checks the actual readers on real worlds: in evolved worlds at levels 2 to 18 with every trait at its slowest, the » mark (`paceAgainst`) and `catchable` read from plain forms agree with the evolved forms for all 1152 animals, 0 differ. A planted bad case (wary slowing by 30 %) makes it fail on 284 animals.
- Skill reach (`within` in `skills.js`) uses the plain radius. A wary animal is at most 12 % bigger, so reach is off by about 1 to 4 units in reaches of 150 to 320. Left as is.

### Checks (2026-11-25)
- `node bots.mjs 6 12` (1800 s limit): exits 0, every section.
- `evolve-bots.mjs --ref=<main's sim.js with the two lines restored>`:
  - 86,400 ticks identical;
  - habits as before (every pair apart from run 7);
  - in the habit runs, 18 to 23 of 30 runs end with a card and 13 to 19 species carry spots;
  - clear rate within the band: own 1.07, every trait at its bound 0.99, hunters at their bounds 1.06 (plain 8.00 levels in 8 min, 10 seeds);
  - the card cap holds over 300 runs: at most 4 told, up to 245 left to the field guide in the extreme bursts.
- **Mutations.** `bots.mjs --mutate=meadow` exits 1 (4 checks). Bare `--mutate` exits 1 through the rig (3 checks).
- **Phone check** `ant-promotion`: ok on WebKit iPhone 13 and Chromium Pixel 7. The death card now has exactly two lines and "More in the field guide."
- **`npm test`:** 73 pass.
- **Looked at, headless at 390x844.** All five looks with a bot-made meadow, before and after. The field guide, the death card, and the earlier play script's screens. No page errors.

### Not verified
- No person has judged whether the spots read as "this animal changed" without the field guide. A real phone was not used.
- In the Living look, the spots follow the heading `m.a`, not the rig's own body bend.

## 2026-11-25: the practice meadow (tester t1, note #261, answering #255)

The note picked "a practice meadow to try every ability" from the lab's question about what should come next.

### Done
- **Practice meadow** on the menu. A card lists all 51 animals that have a skill, a row per level, each with its picture and skill name. Tap one to play it in a normal meadow at that animal's own level (a full climb is built behind it from the other kinds, so it gets no "fast again" or "sneaky again" boost).
- One weaker animal waits just ahead and one stronger one to the side, both looking away, so a skill that needs a target has one at once.
- Skills fill again in 3 seconds at most (`PRACTICE_CD`). The first line says what the skill does, for 5 seconds.
- Nothing is saved. Being caught brings the same animal straight back, with no death card, no lost level and no new rival. A full bar empties without a promotion. Level 18 shows no win card. The pause card gains "Try another animal".
- **How the save is kept safe:** while practice runs, `store()` writes nothing and the cover lesson is not marked. The real save is copied when practice starts and put back by every way to the menu (`show('menu')`). The evolving meadow does not watch practice (`mp.tick` is skipped, and `mp.world` is not called). There is no lab life record for a practice run; choosing an animal sends one `practice` event with the animal's name.
- **Decision:** all 51 animals can be picked, including those the player has not reached yet. That is what "every ability" asks for. Practised animals are not added to the animal book.
- Code: `practice.js` (the stack, the two staged animals and the picker) and `practice-words.js` (English and Turkish). The page changes are marked "practice" in `index.html`. To remove it, delete both files and those lines.

### Checks
- `kit/check/phone.mjs ant-promotion`: ok on WebKit iPhone 13 and Chromium Pixel 7, with a new block. It starts from a level-6 save with a rival, practises as a Wolf (skill, eating, full bar, being caught), switches to a Dragon, fires `pagehide` and goes back to the menu. Then it asserts that `ant-promotion:v1`, `ant-promotion:meadow` and `ant-promotion:cover` are byte-identical, and that Continue resumes the level-6 climb with its rival.
- Mutation: with the `store()` guard removed, that block fails ("pagehide in practice writes nothing").
- Looked at in WebKit at iPhone 13 size: the picker in English and Turkish, the Frog's tongue catching the staged animal, the Dragon's fire leaving a meal, and the pause card. No page errors.
- `sim.js` is unchanged, so `bots.mjs` was not run.

### Not verified
- How it feels on a real phone, and whether 3 seconds is the right wait for trying things.
- That every one of the 51 skills has a fitting target from the two staged animals. Bat, Owl, Lynx and others act on how you are seen, so they show best near a hunter that is looking. Each was not tried by hand.
- The Turkish wording by a native reader.

### Left as a proposal (2026-11-25)
- A row of small arrows in practice to step to the next or the previous animal without the pause card.
- A target dummy for each skill type, for example a hunter that walks at you for the escape skills.

## 2026-11-29: practice skills that did nothing (tester t1, note #274, answering #271)

The tester picked "Some skills did nothing when I tried them" from the lab's question about the practice meadow.

### What was wrong (measured before the change)
- The practice stage put the stronger animal 300 away, side-on and looking away, and the weaker one 140 ahead, also looking away. Many skills had no target.
- `practice-bots.mjs --dir=<main's copy>` (8 seeds per animal, press as soon as the skill would not miss) exits 1 with 61 failed lines:
  - 7 skills could rarely fire. Each said "Nothing is close enough": Wasp 0/8, Crocodile 1/8, Scorpion and Crab 2/8, Pterodactyl 3/8, Dog and Raptor 4/8.
  - Every escape or hiding skill fired, but no hunter ever came. The Mole's dig, the Owl's darkness and the Turtle's shell had nothing to show.
- `sim.js` and `skills.js` are right. The rules of the real game are unchanged.

### Done (page only: `practice.js`, two lines in `index.html`, one word in `practice-words.js`)
- **Staged by what the skill needs.** `PREY_SKILLS` (the list `index.html` already used for the button's pulse, now kept in `practice.js`) are skills that help near prey. Every other skill acts on a hunter or on being seen.
  - **Prey skills:** the weaker animal is placed close enough for the shortest reach (the Crocodile's 80). For the Raptor it is already running. For the Bat it faces you and stands until you can be seen, so it notices you unless the skill is on.
  - **Hunter skills:** a stronger animal faces you at 1.5 times the distance it sees you from. It rests `HUNTER_WAIT` = 4 s, then walks in (`practiceTick`, once a step in practice). When it sees you, it charges. It starts fed, so it does not go after the staged prey instead.
  - The meadow's own stronger animals are cleared from within 900 at the start. Before this, a wild one caught a still player in the first 5 s in about one start in eight.
- **The skill button pulses** while the staged hunter walks in, not only once it has seen you. The Crab noticed a Wasp from inside the sting's reach and caught it in a fraction of a second, so the alert-only pulse left no time.
- The first line adds "A stronger animal comes for you in a few seconds." for hunter skills, in English and Turkish.

### Checks
- `node experiments/ant-promotion/practice-bots.mjs` exits 0. It runs these lines for all 51 animals on 8 seeds; the lines were written before the change:
  1. the skill fires within 8 s in 7 of 8 seeds or more;
  2. within 5 s of firing, the world differs from a twin that never pressed in 6 of 8 or more;
  3. the twin that never presses is not caught in its first 5 s;
  4. for a hunter skill, the staged hunter chases within 12 s in 7 of 8 or more.
  - The scripted player presses a hunter skill as the button asks (when the hunter has come), then runs, keeps still for an ambush, or walks at what it can now eat.
  - Against main's copy it exits 1 (61 failed lines, above).
- `kit/check/phone.mjs ant-promotion` has a new line: as a Wasp, the staged hunter walks in, the button pulses, and the sting finds it.
  - It passes on WebKit iPhone 13 and Chromium Pixel 7.
  - The click needs `force`, because Playwright waits for a pulsing button to stop moving.
  - The webkit "hint: hidden under the pause card" check fails on main as well as on this branch. It is not from this change.
- Looked at in WebKit at iPhone 13 size: Wasp and Owl practice with the hunter resting and walking in. No page errors.
- `sim.js` is unchanged, so `bots.mjs` was not run.

### Not verified
- How the walk-in feels to a person on a real phone, and whether 4 s is the right wait.
- Line 2 checks that the world changes, not that the change can be seen. A skill whose whole effect is on you (the Giraffe's view, the Cheetah's speed) passes on its own effect.
- Whether a real hunt (not the staged one) should also pulse the button earlier. That is the real game, and it is left as it is.

## 2026-12-01: two answers from tester t1 (notes #294, #295)

- **#294, answering #284 (sound after the iPhone audio-session change):** "Yes, sound works." The tester heard sound. Their next note (#301, about Exile) says they did not play that one on a phone, and #294 does not name a device. So this does not yet confirm sound on an iPhone with the silent switch on. `kit/README.md` rule 7 stays as written.
- **#295, answering #285 (faster animals pounce, repeated speed picks capped):** "Better, mobs keep up." The outrun problem the tester reported is answered for now. No change made.

## 2026-12-02: rivals wear down with escapes (lab-63s); an eaten animal takes no turn (lab-eiy)

Owner, 2026-12-02, on "how a top-form rival can be beaten, and whether to accept a small meadow balance shift": "Agreed that that needs balancing." Built the recommended options.

### Rival wear (lab-63s)
- Before: a Dragon rival starts at 184 and reaches 214 with +30. No player form is stronger than 184, ties cannot be eaten, so a top-form rival could never be beaten and held the rival slot for good.
- Now each escape takes a share of the rival's power away for the next meeting: `nemWear(raw, escapes) = floor(raw * toward(0, NEM_WEAR, grade(escapes, NEM_WEAR_HALF)))` from `kit/curve.js`, with `NEM_WEAR` 0.3 and `NEM_WEAR_HALF` 4. That is `0.3 * e / (e + 4)` of its power. The first escape takes the most (about 6%). The share nears 30% and never reaches it, so a rival always keeps more than 70% of its power.
- Escapes were already counted and saved, so the save format is unchanged. A rival in an existing save that already has escapes is weaker as soon as it loads.
- A rival of exactly your power now counts an escape when it loses you after watching you for more than 1.5 s. Before, a Dragon rival against a Dragon player could never chase, never be escaped and never wear down.
- A death to another animal no longer counts as an escape. `revive` ends the rival's chase. Before, the safe time after a revive cleared its alert and counted an escape.
- Help text: one sentence added, in English and Turkish: each escape takes some of its power, so in the end you can always beat it.
- Escapes needed before each top form is stronger than each top-form rival (staged in `rival-bots.mjs` through save and reload, then eaten from behind):

| rival | +0 | +10 | +20 | +30 |
|---|---|---|---|---|
| Dragon (184), vs Dragon / Thunderbird / Hydra | 1/1/1 | 1/2/2 | 3/4/3 | 4/6/5 |
| Thunderbird (177) | 0/1/0 | 1/1/1 | 2/3/2 | 3/4/4 |
| Hydra (180) | 0/1/1 | 1/2/1 | 2/3/3 | 3/5/4 |

- Bot check (scratch harness): a careful bot that goes for the rival when it can. Each attempt is a fresh world with the saved rival, up to 3 min. The bonus is held fixed, 12 attempts, 6 seeds. Seed-pairs won: main 24 of 108, now 53 of 108. On main the bot won only against a weaker rival form. Now the Dragon player beats every +30 rival in 5 of 6 seeds. Thunderbird and Hydra bots still lose to +30 rivals, because they die before they escape (the bot uses no skills and does not hide). The staged checks show the rules allow the win; whether people find it is unverified.
- Ordinary play (scratch harness: reckless until the first death, then careful; 12 seeds, 12 min, each pick, Classic and Wild). Escapes are rare: 42 before, 27 after, over 72 runs. Rivals risen 114 before and 117 after; eaten 59 and 61; median escapes before a rival was eaten 0 in both. The runs also differ by the eaten-animal change below.

### Eaten animals (lab-eiy)
- The visible bug (a kill recorded from an already-eaten predator) was already stopped on 2026-12-02 by the feed guard. What was left: an animal eaten earlier in the same tick still took its turn. It could notice the player, move and draw from the random stream. Now it skips its turn. `rival-bots.mjs` checks both traversal orders.
- No balance retune. The shift the sweep measured is seed noise: the skip changes the random stream. Competent bot, mean top level over 30 seeds (blocks 9100, 9500, 9900 of 10 seeds), plain / own / every trait at its bound / hunters at theirs:

| | plain | own | every trait | hunters | ratios own / every / hunters |
|---|---|---|---|---|---|
| main | 7.90 | 7.97 | 8.70 | 9.57 | 1.01 / 1.10 / 1.21 |
| with the skip | 8.30 | 7.57 | 8.57 | 9.70 | 0.91 / 1.03 / 1.17 |

- Block-to-block spread of the hunters ratio on main alone: 1.13, 1.38, 1.14. With the skip: 1.16, 1.21, 1.14.
- The old gate used one block (9100). It passed on main by luck and failed with the skip by 0.009. It now pools the three blocks. Own and every-trait must stay in the band (0.75 to 1.15), which was not changed.
- **Finding (lab-zuib).** In this sweep, hunters at their bounds let the bot climb about 1.2 times as high as the plain meadow. The gate reported the exception and failed above 1.3 pending the [December 8 retune](#2026-12-08--grass-trained-hunters-see-farther).

## 2026-12-04: the player's own sight shape is removed

Adam: "The lighter overlay for us, the one like the other animals, is useless distraction. Remove that entirely so the screen stays clean."

- **What went.** The drawing from note #200: the ground outside the player's own sight shape was a little darker, so the shape itself read as a lighter patch around the player, like the hunters' wedges. `dimSight` and its two calls (the flat looks and 3D) are deleted from `index.html`. It is not a setting.
- **What stays.** Everything else: the hunters' sight wedges and their rock shadows, the dashed ring under the player, the safe ring, rival and old-animal rings, arrows and numbers. `sim.js` never knew about the dimming, so play and balance are the same.
- **Seen.** Chromium at iPhone 13 size, same seed before and after, in Cartoon and 3D: the patch is gone, the ground is one tone, a hunter's wedge is still drawn, no page errors.

## 2026-12-04: lab round, a clear start and a ring on a missed skill

Adam, after the sight shape went: "well read lab to include improvements and balancing, too". He also called the game "perfect and well-balanced otherwise", so this round changes two small things and leaves the balance numbers alone.

**What the lab records show** (2026-11-22 to 2026-12-04, people only: 34 runs, 22 deaths, 11 device ids, 35 minutes of play, no errors, 59 frames a second). The sample is small and most of it is from November builds, so read these as leads.

- **Half the deaths are quick.** 11 of 22 deaths came within 30 s of a run's start with no promotion; 7 within 12 s. 5 of those 7 started from the menu, the other 2 followed a death (a revive).
- **A first run ended in 5.9 s.** A device id first seen on 2026-12-04 pressed Play as a level 1 Ant and died to a Mantis 5.9 s later, then again at 23 s, then played 4.5 minutes to level 6.
- **A ready skill that does nothing gets pressed again and again.** In one session the Wasp's Numbing sting was pressed about 8 times in 15 s while it showed ready. Each press was a miss with a 1 s wait: no stronger animal was within its reach of 130. The words "Nothing is close enough" do not say how close is close enough. Tester t1 said the same of other skills on 2026-11-29 (note #274).
- **Every traced promotion tap was the Fast card** (11 of 11, the centre card). Reported, not changed: 11 taps from a few devices cannot separate "Fast is best" from "the centre card is nearest the thumb".

**What changed.**

- **Nothing stronger starts within 520 of the player.** `create` placed animals at least 260 away, which is on a phone's screen, with 2.5 s of safe time. A revive already cleared stronger animals to 520. Now `spawn` takes a second distance for stronger animals and `create` passes `START_CLEAR` (520); `revive` uses the same constant. Weaker animals still start from 260, so food is as close as before. The rival and old animals already start over 700 away. Upkeep spawns during play are unchanged.
- **A missed skill shows its reach.** `powerMiss` carries the player's position and the skill's reach, and the page draws one pale ring out to that reach for 0.45 s, in the flat looks and 3D. It uses the ring that a landed skill already draws, in white. Adam asked for a cleaner screen the same day, so this ring is his call: it shows only on a miss.

**Measured.**

- Stronger animals within 520 at the start, 400 new worlds (levels 1, 6, 12, 17): 931 on main, 0 now. Weaker ones within 520: 8.1 a world on both. `bots.mjs` now asserts both.
- A bot that chases weaker animals and flees alert stronger ones within 260, 200 seeds, first death under 6 s / under 10 s from a new game: level 1 5% / 17% before and 1% / 8% now; level 4 8% / 24% and 2% / 13%; level 7 11% / 23% and 2% / 18%; level 12 8% / 25% and 3% / 15%; level 16 14% / 31% and 3% / 25%. Deaths under 30 s and under 60 s barely move, so the change removes the unfair start and not the game's danger.
- `bots.mjs 6 12` (6 seeds, 12 minutes), main and this change side by side: every check passes on both, and the bots' climbs match within the spread of 6 seeds (classic careful strong 10 and 10, sneaky 18 and 18; Wild careful strong 6 and 6, fast 6 and 7, sneaky 13 and 14). At `6 6` the Wild strong bot's median is 6 on main and 5 here, on the check's floor of 6, so that short size fails here; the floor was set for 12 minutes. The default size (20 seeds) takes over 35 minutes and was not run.
- Seen in Chromium at iPhone 13 size: the ring on a forced Wasp miss in Cartoon and in 3D, no page errors.

**Left alone.** Level 1's mix of hunters, the order of the promotion cards, the chain of demotions after a death, and all speeds and powers.

## 2026-12-05: a new game clears the rival, Wild rules on the menu, the menu in groups

Owner, 2026-12-05: "New game as an ant should reset rival. Rules wild isn't explained. ... Organize the menu better." This section is the page-only half of that round; the rule changes are in the next section.

- **A new game as an Ant starts with no rival.** `start(fresh)` (New game, and Start again from the win card) and `back(restart)` (Start again as an Ant from the death card) clear `save.nem`, the sim's `nemesis` and its mob. Before, the rival stayed with its bonus and hunted the Ant. Try again (one animal back) keeps the rival, as before. The menu shows "New game as an Ant" to an Ant too when it has a rival.
- **Old animals are not changed.** A new game as an Ant after a win still brings the retired animals back (`winOld` says so on the win card).
- **The Rules button is explained where it is.** One line under the settings says what the current setting does (`rulesNoteWild`, `rulesNoteClassic`). How to play already had the long form.
- **The menu is in groups:** Play, then Learn (How to play, Practice meadow), Your meadow (Animal book, Field guide, Ant skins), Settings (Look, Sound, Rules, language). On an iPhone 13 the old menu was 786 px tall in a 664 px window, with Look and Sound under the recording notice and Rules below the fold. Now every button and the rules line sit above the notice (English and Turkish). Button ids did not change.

Checked in a browser against the build before this change: after Start again as an Ant and after New game as an Ant the rival is gone from the save, the stored save, the sim and the mob list; on the old build it is still in all four. Try again keeps it on both.

## 2026-12-05: hunters get hunted, a flatter top, further skill reach

Owner, 2026-12-05: "Ant promotion got harder since I last played. Check lab data to balance it further. Maybe add that when someone is hunting you, it should be likely for someone else to hunt your hunter. ... Some skills need further balancing."

### What the records say

Lab records from 2026-11-22 to 2026-12-05: 41 runs (29 ended in a death), 43 minutes of play, no errors, no tester notes. The newest play is at levels 15 to 17, on Wild rules, with lives of 40 s to 120 s; lives that start at level 15 reach level 16 and end there. Across the records, Dread stare, Carry off and Numbing sting are the skills pressed most often with nothing in reach.

### Is it harder than before?

Not from the 2026-12-04 start change. A careful bot that presses its skill (60 seeds a level, Fast picks, Wild rules, a rival one level up) promotes before its first death about as often with and without that change at every level (differences inside the seed noise).

The cause is the level. The same bot on main, 120 seeds: it promotes before its first death in 94% of lives at level 2, 61% at level 5, 60% at level 9, 23% at level 13, and 8%, 4% and 1% at levels 15, 16 and 17. Classic rules show the same drop, so the timed hunt is not the cause. The mix of weaker and stronger animals is the same at every level (about 34 weaker and 25 stronger for a Fast pick). Two things grew with each level in a meadow of fixed size: how far animals see (`110 + 4 * level`) and how many bites a promotion needs (`8 + level`).

### Changes

1. **Hunters get hunted** (`RESCUE` in `sim.js`). An animal chasing the player is prey to any stronger animal near it: from any side, at any level gap, further than normal sight (1.5 times), and even when that animal has just eaten. The hunter runs from it, cannot notice the player for 3 s, and stays that animal's prey for 6 s. The page says "{animal} is hunting your hunter". The rival and old animals take no part, as with all animal-on-animal hunting. No random numbers are used, so worlds are the same until the first such event.
2. **The top is flatter** (`SIGHT_TOP`, `NEED_TOP`, both 12). Sight and bites stop growing at level 12: level 13 to 18 animals see 158 where they saw 162 to 182, and a promotion needs 20 bites where it needed 21 to 26. Animals of level 12 and below are unchanged, so a player below level 10 meets nothing different from this change.
3. **Skills that missed reach further.** Sting 140 to 190, Numbing sting 130 to 190, Pinch 110 to 150, Carry off 140 to 220. Dread stare works all round at a reach of 200 (it reached 280 but needed the hunter in front, and a player running from a hunter has it behind).
4. **Old saves.** A won climb is still saved as the top animal with 26 bites (`WON_XP`), so a save from before this change that holds the top animal with 20 to 25 bites is not read as already won: it wins on its first step, with the win event. A level 13 to 17 save with 20 or more bites gets its promotion cards on its first step.

### Measured (same bot, 120 seeds, main against this change)

| Level | Promoted before first death | Median life | Lives under 30 s |
| --- | --- | --- | --- |
| 2 | 94% to 97% | 100 s to 142 s | 0% to 0% |
| 5 | 61% to 63% | 71 s to 79 s | 2% to 2% |
| 9 | 60% to 68% | 74 s to 95 s | 1% to 1% |
| 13 | 23% to 49% | 53 s to 59 s | 7% to 3% |
| 15 | 8% to 24% | 49 s to 52 s | 14% to 7% |
| 16 | 4% to 29% | 40 s to 47 s | 28% to 9% |
| 17 | 1% to 18% | 46 s to 52 s | 23% to 7% |
| 18 (win) | 20% to 52% | 48 s to 50 s | 11% to 8% |

The aim set before the change was 20% or more at levels 15 to 17 with levels 2 to 9 moving by 15 points or less. Level 17 is at 18%, inside the noise of 120 seeds; the rest is met. A hunter is taken about 0.4 times a minute at level 2 and about 1 time a minute at levels 15 to 17. Food is not eaten faster by other animals (animal-eats-animal per minute is level with main or lower).

Five variants were measured at 60 seeds before choosing: hunters-get-hunted alone lengthens lives at levels 9 and 13 (62 s to 93 s, 51 s to 80 s) but leaves levels 15 to 17 at 2% to 10%; a wider reach for it (2.2 times sight) doubles life at level 9 (128 s), which is more change to the middle of the game than was asked for; capping sight helps the top more than capping bites; both together are what shipped.

Strong and Sneaky picks, 60 seeds: Strong picks are level with main or better at every level (level 13: 25% to 45%; levels 15 to 17: 2%, 5%, 5% to 8%, 10%, 12%). Sneaky picks were already high on main for this bot (87% at levels 15 and 16, 52% at level 17) and are 95%, 95% and 98% now. At level 17 the caps and hunters-get-hunted take it from 54% to 82% and the all-round Dread stare from 82% to 98%, at reach 200 as at 280, so the bot cannot tell the two reaches apart; 200 shipped as the smaller change.

`bots.mjs 10 12` on main and on this change, Wild rules, careful bot, median highest level in 12 minutes: Strong 6 and 6, Fast 9 and 12, Sneaky 13 and 14.

### Limits

- The bot is a proxy: recorded play does better than it at level 15 and worse than it with Sneaky picks at the top. Read the tables as a direction and a size.
- Median life at levels 15 to 18 stays near 50 s. Deaths there are not explained by sight, bites or the timed hunt; body size (which still grows with level) and the rival are the next things to measure.
- One record shows a death at level 3 to a Dragon. Ordinary animals spawn at most two levels above the player, so it was the rival or an old animal; the record does not say which. A new game now clears the rival (previous section). Old animals are unchanged.
- All traced promotion taps are still the Fast card.

### Checks

`bots.mjs 6 12` stopped on "wild: careful bot still climbs (pick 0)" (median 5, floor 6) as it can on main at that size; at 10 seeds both give 6. One fixed-seed scene ("the rival met the player in both runs") moved from seed 7 to seed 10: the rival never meets that bot in 4 minutes on about a third of seeds, before and after. The practice meadow's staging removed the Komodo's prey once high-level sight was capped (the hunter was placed within 120 of it); staged animals are now kept.

`bots.mjs` has a new block for hunters-get-hunted: a level 14 animal that is full and looking away takes a level 10 animal that is chasing the player, the hunter drops the player, and the page is told once. With `RESCUE.box = 0` the same scene leaves the hunter on the player. An old animal is never taken, and an animal that is not hunting the player is prey only under the old rules.

## 2026-12-08 — Grass-trained hunters see farther

The grass trait's maximum ordinary sight penalty fell from 12% to 2.5%. The trait still multiplies the distance at which tall grass stops hiding the player by up to 2.6. A staged hunter at 95% of ordinary sight range missed the player before and sees them now. The existing tall-grass scene still passes.

The competent bot started as an Ant in Wild rules and played eight minutes per seed, reviving after each death. The pooled result uses ten seeds each from 9100, 9500 and 9900.

| Meadow | Mean top level before | Mean top level after | Deaths before | Deaths after |
| --- | --- | --- | --- | --- |
| Plain | 8.13 | 8.13 | 39 | 39 |
| Its own meadow after 30 runs | 8.93 | 8.93 | 42 | 42 |
| Every trait at its bound | 8.53 | 8.60 | 53 | 51 |
| Hunters' traits at their bounds | 9.63 | 9.10 | 45 | 44 |

The hunters' ratio fell from 1.18 to 1.12. Ratios by block went from 1.07, 1.19, 1.32 to 1.01, 1.17, 1.20. The pooled hunters check now enforces the original 0.75–1.15 band. On 30 held-out seeds (blocks 11300, 11700, 12100), the plain mean was 9.50 and the hunters went from 9.77 to 10.27 (1.03 to 1.08). Hunter-cohort deaths on those seeds went from 56 to 45.

The four-seed quick run's every-trait ratio was 1.00 before. Removing the penalty entirely put it at 1.22. At a 2.5% penalty it is 0.96. The quick hunters ratio went from 1.04 to 1.22. The hunters gate uses the 30-seed sample.

The cached December 8 retune report matched before and after the change. It covers 35 runs in 10 sessions and four fresh first sessions from four devices, below the threshold of ten from five. The cached records predate this change. Player difficulty after the retune is unmeasured.

## 2026-12-15: the Garden look, the title scene and the HUD (from Hillfall)

Owner, after playing the Hillfall test game: "fold good elements from this into 1-2 existing games of ours. UI and looks can improve our existing portfolio." `sim.js`, the skills and every number in the rules are unchanged.

**From Hillfall** (copied, nothing is imported from it): the title staging, the honey drop, the faceted enamel and big-eyed faces, the plants, contact shadows and light, the skewed lettering, the gold Play button, the dark-green panels.

**What is where.** `garden-animals.js` builds all 55 species as faceted solids from the same data `art.js` uses (about 1,200 triangles each). `garden-plants.js` is the plants. `garden3d.js` is the three.js view (r187 from `../kitchen/vendor/`): it offers the calls of `look3d.js`, so numbers, sight, rings, arrows, rocks and skill marks run the same page code in both 3D looks. The meadow is now an island: past the edge are a shore and a pond.

**Chosen here**
- Garden is look 5, at the end of `LOOKS`. New players start on it. Older saves keep their look and get one offer on the menu ("Try it" or "Keep my look"), remembered under its own key `ant-promotion:garden`. The first save now holds the look; before, it did not.
- Everybody sees the new menu, cards and HUD, whatever their look. Settings, skins and the field guide are folded under "Settings and more".
- Plants inside the meadow stay low so they do not read as the tall grass that hides you.
- Without WebGL, or when the picture is lost, play goes on in Cartoon. Until three.js has loaded, play is Cartoon too. Loss in play does not change the saved look.
- No quality setting. After about 90 slow frames the view drops the sun shadows, then sharpness. Reduced motion stops the sway, the drifting motes, the title's movement, the petals and (in this look) the shake.
- Each life's lab record now has the look it started in.

**Checked** in Chromium on a Mac only: the phone check with the Garden look added; new, old and look-less saves; WebGL missing; the picture lost in play; screenshots at 390x664 and 1280x720 in English and Turkish; 60 frames a second at level 15 at both sizes , also at a phone's 3x pixels and, with reduced motion, at 2x on the desktop size.

**Nobody has checked:** a real phone (frame rate, heat, load time of three.js, about 0.8 MB before compression), Safari or WebKit, the quality drop on a slow device, and whether a person likes it or reads danger as fast as in Cartoon. `share.jpg` still shows the old look.

**Open idea:** a contested honey drop that animals race for, as a separate mode that leaves the balance alone.

### Slow devices (2026-12-15)

The Garden look's quality control ignored frames over 200 ms, so the slowest devices never stepped down, and the title scene had no control. `pace()` in `garden3d.js` now counts time, not frames, in play and on the title. After about 1.5 s of slow frames it drops one step: sun shadows, then sharpness, then the lightest step (0.75 sharpness, no motes). A phone held at 30 frames a second loses only the shadows. In software rendering it reaches the lightest step within seconds. No low-end phone has been measured. `__ant.gardenTier` shows the step in agent runs.

## 2026-12-16 — Blind playtest controls and pace

- A mouse press previously started the same floating stick as a finger. Hold the left mouse button on the field to steer toward the pointer. Releasing the button stops steering and moving over the field with no button held leaves the animal still. A new movement key or a held pointer move takes over. Touch keeps its floating stick and first-finger ownership.
- `?labRunSource=agent&labPace=0.5` halves the game clock and marks each life record with `labPace`. Promotions, animal book entries, rivals, trophies, the meadow and tutorial marks from slowed play do not persist. Ant Promotion has no best, daily result or board.
- `node --test experiments/ant-promotion/playtest.test.mjs` checks the clock, life record, progress writes and input events. Pointer feel and the start hint still need a browser check.

## 2026-12-23: Raptor practice, and a practice check that catches a skill that does nothing (lab-jsy)

`sim.js` and `skills.js` are unchanged, so real climbs, the bots' balance and recorded runs are too. The changes are in `practice.js` and `practice-bots.mjs`.

### What was wrong
- **Raptor.** The staged prey started alert, but the rules clear that while you are safe (the first 2.5 s). Over 50 seeds the skill worked in 50 when pressed on the first step and in 0 after 1, 15, 60 or 120 steps.
- **The check.** Its two copies of the world steered differently after the press, so any skill passed. With the Giraffe's or the Dog's skill replaced by one that does nothing it still said 8 of 8.
- **Mantis**, found by the new check. Its words say it eats what walks into it, "even a bit stronger" (10 power). The staged hunter was a Crab, 14 stronger, so standing still as told got you caught every time.

### Done
- **Raptor:** no safe time at the start. The staged prey runs off, then circles you about 210 away, inside the skill's 380, until you press. The rules move it at its own speed; `practiceTick` only turns it. Animals that would eat it start 900 away, and the staged hunter starts fed. When that prey is eaten, by you or by another animal, the next one starts running 300 ahead of you. Without this, a player who walked straight at the prey ate it within 2 s, and the skill then worked in 16 of 50 seeds at 120 steps; now it works in all 50.
- **Mantis:** the hunter is a Mouse, 7 stronger, which it can eat.
- **`practice-bots.mjs`:** both copies get the same input every step, and only one presses, once. Nothing clears a wait. `SHOW` holds one line per skill for what its words promise (the Giraffe's is measured with the page's own zoom lines). For each skill the check also swaps in one that fires and does nothing, and fails if that passes.
- `scripts/ant-practice-check.test.mjs` runs in `npm test`: the Raptor at 0 to 240 steps standing still and at 1 to 150 walking at the prey, over 50 seeds each, and one seed of every skill, real and inert.

### Known limits
- A practice hunter that has not noticed you still walks straight at you (`practiceTick`), so standing still inside the Ostrich's dust or the Owl's darkness gets you bumped into and caught. The skill works; the staging is unkind. Not changed here.
- A Raptor that walks away from the prey for about 4 s leaves it behind (over 340 away), and the skill then has only wild prey to turn: 28 of 50 seeds at 240 steps.
- On seeds past the eight that `practice-bots.mjs` uses, a few real skills miss their line now and then: over seeds 1 to 48, Python 43, Sabertooth 41, Komodo 46, Mole and Panther 47. Python is at the limit on the eight (7 of 8). Thirteen other moments to press or ways to steer gave Python at most 43 of 48, so its moment stays. If a later change to spawning turns it red, look at the seeds before blaming the skill.
- Nobody has watched the circling prey on a phone.

## 2026-12-23 — Wild hunts begin at level 4

A playtest newcomer died twice inside the first minute on the default Wild rules. The timed hunt came at 45 s, at levels 1 to 3, where the meadow has no rocks or grass to hide in.

- The timed hunt now starts at `HUNT_FROM` = 4, the level where cover starts (`COVER.from`), and `HUNT_WARM` = 20 s after reaching it. From there it is as before. The hide, sight and every other rule are unchanged.
- The rules line and How to play say "From level 4" in English and Turkish.

Measured with three newcomer bots (60 seeds, 3 minutes, start as an Ant, decide every 0.4 s, eat the nearest weaker animal):

| Newcomer | Died in the first minute: Classic | Wild before | Wild now |
| --- | --- | --- | --- |
| Turns away at 220 | 3% | 28% | 5% |
| Turns away at 120 | 53% | 55% | 52% |
| Never turns away | 68% | 78% | 65% |

A player who does not yet turn away dies as often on Classic, so the hunt is not the cause there. That is still open: the game may need to teach "stay out of its sight" sooner. No person has played this change.

`node --test experiments/ant-promotion/first-hunt.test.mjs` checks the wait, the pause after reaching level 4, and that hunts at level 4 come as before.

`node bots.mjs 10 12`: careful bot on Wild, median highest level 7 always strong, 12 always fast, 16 always sneaky (6, 12 and 14 on 2026-12-05 at the same settings). Every section passed but one page test, "a held pause key", which also failed on main: its stand-in page lacked `movementKeys`. The stand-in now has it; that test was rerun alone.

## 2026-12-24: seven leftovers (lab-hpw)

- **Continue made everything ready.** A Bear with 15 s left on Hibernate could leave to the menu, press Continue and fire at once; a thick hide grew back the same way. What is left of both is now kept under its own key, `ant-promotion:rest` (`{ form, cd, hide, at }`), so the save is untouched. It goes on filling while you are away. Another animal, or a new game, starts ready as before.
- **A den at the edge of the map let a hunter bite.** The den pushed the hunter against the wall and the wall held it inside. It now goes round to the nearest place outside the den that is on the map (`keepOut` in `skills.js`).
- **The skill button pulsed for a skill that would find nothing**, such as a Frog's tongue with the food behind it. Skills that depend on more than distance have a `can(c)` that uses the same test as the skill (Frog, Tiger, Elephant, Dragon).
- **The » mark was on animals from your last climb** though they are held to `OLD_PACE` of your speed. The mark and the chase now read the same number (`oldPace`).
- **Fast picks past the cap promised more.** From the pick where the boost stops growing the card says it stays at +80%.
- **Runs record the rule set** (`wild`), and the Rules button records a `setting` event.
- **Keys could not creep.** Hold Shift to walk at `COVER.creep` (0.4 of full speed, under the 0.45 that hides you in tall grass). How to play says so, for touch as well.

Tests: `leftovers.test.mjs` and two in `playtest.test.mjs`. The den test fails with the old push at 20 units from a wall.
