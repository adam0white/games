# Grapevine

## What it is

Grapevine is a wordless routing puzzle for phones. Draw a path from the teller to the listener through villagers who each change the news in a fixed, visible way, so the message arrives as the listener expects it.

## The idea it rebuilds

The idea comes from the archived game Hearsay. In Hearsay, news changes each time someone repeats it, and the player decides who it passes through. Grapevine keeps only that idea. The code, the message model (shape, colour, count), the villager kinds, the levels and the art are new. Nothing was copied or ported from `archive/`.

## Rules

- **Message.** A token has a shape (circle, square, triangle, star), a colour (red, yellow, blue, green) and a count from 1 to 3.
- **Route.**
  - Start at the teller and step along drawn paths to neighbours.
  - The route ends at the listener.
  - Each villager on the way applies its change.
  - The route may not step straight back (a, b, a), because dragging back undoes the last step.
  - The route never re-enters the teller.
  - Loops that revisit a villager are allowed, except for sleepy villagers.
  - The longest route is 14 hops (`MAX_HOPS`).
- **Input.**
  - Drag with one finger, or tap villagers one by one.
  - Touching a villager already on the route cuts the route back to it, unless the route can step on to that villager from its end (a loop back); then the touch extends the route. So a loop can be made by taps alone.
  - Touching the teller clears the route.
  - Lifting the finger on the listener sends the message.
  - A ghost token next to each villager on the route shows the message after that villager.
  - The HUD pill shows "now → want". It turns green when they match.
- **Villagers** (change ids in `sim.js`):

  | Villager | Look | Change |
  | --- | --- | --- |
  | honest | sprout | nothing |
  | painter | beret in its colour | paints the token its colour (ids 1–4) |
  | exaggerator | party hat | count +1, up to 3 (id 5) |
  | grump | flat cap, storm cloud | count −1, down to 1 (id 6) |
  | muddler | spiral eyes | swaps circle↔square or triangle↔star (ids 7, 8) |
  | sculptor | hard hat | makes the shape its shape (ids 9–12) |
  | contrarian | upside-down hat | opposite colour: red↔green, yellow↔blue (id 13) |
  | timid | bow | refuses any red message (the route cannot enter) |
  | parrot | bird | repeats the change of the previous speaker. After the teller or an honest villager it does nothing. After a change that did nothing (for example +1 at count 3), it repeats that change, which again does nothing. The badge shows the copied change live. |
  | sleepy (flag on any villager) | nightcap, moon | speaks once, then goes home and cannot be revisited |
  | bell ringer (chapter 2) | light blue, a bell for a hat | changes nothing, but rings: every gate on the board swaps, open to shut and shut to open. A second ring swaps them back. |
  | keeper (chapter 3) | grey bun, round glasses | hands on the news they hold now, and keeps the news they were given. Their badge shows what they hold. A parrot after a keeper repeats nothing. |

- **Paths** (chapter 2 on; `edges` entries `[a, b, type]` in `levels.js`):

  | Path | Look | Rule |
  | --- | --- | --- |
  | path (type 0, or no type) | dashed lane | both ways |
  | one-way lane (1) | no dashes; yellow arrows that walk along it | only from a to b. A drag against it stops and the lane flashes red. |
  | gate (2 starts open, 3 starts shut) | a red and cream striped barrier in the middle of the path | Across the path: shut, the route cannot cross. Swung aside along the path: open. Every bell ring swaps every gate. |

- **Win and stars.**
  - Right message: celebration, stars, and an end card with a "what they heard" strip.
  - Wrong message: the listener looks confused, and the wrong token is shown next to the wanted one. The route stays on the board; the next touch edits it or draws a new one, so the player can retry at once.
  - Stars: 3 if hops ≤ shortest; 2 if ≤ shortest + 2; otherwise 1. Hop dots show the 3-star budget.
- **Hint.** After 3 wrong sends, a bulb button appears. Each press shows one more hop of a shortest route.
- **Daily village.**
  - Seeded from the local date (`dailySeed`).
  - Generated with `DAILY_SPEC`: 4–5 rows, 7–9 villagers, shortest route 5–8 hops, no straight solve, 0–1 sleepy villagers.
  - Solved in the browser before it is shown. If no seed meets the spec, it falls back to a looser spec, then to level 21.
  - Keeps its own best stars per date.
- **Tuning numbers.**
  - Fixed 60 Hz tick; dt is capped at 0.25 s.
  - A hop takes 18 ticks.
  - The end card appears 70 ticks after a win.
  - Pause stops the tick.
  - Each hop plays the next note of a major scale. Each villager kind has its own voice.
- **Layout.**
  - The board is a grid of 3 columns by 3–5 rows with jittered positions.
  - The listener is in the top row and the teller in the bottom row, so the dragging hand stays below the path it has drawn.
  - Villager radius is 15–30 CSS px, set by the screen.
- **Levels** (`make-levels.mjs` writes `levels.js`).
  - Levels 1–3 are hand-made:
    - L1: one path. A ghost finger draws it. A player with no save first sees the shared kit hint (`../kit/hint.js`, kind `path`, key `grapevine:hint`) after 3 s of idle play; the ghost finger waits while it shows. Since round 3 the game picks the hint's height each time it appears (`hintBottom` in `index.html`, the kit's `bottom` as a function), so it covers no villager on 4–5 row boards either; see round 3 below. `check.mjs` asserts that `?hint=hand` shows it and a tap removes it.
    - L2: two paths, one painter wrong.
    - L3: the short path is wrong and the long one is right.
  - Levels 4–30: each new villager kind gets 3 levels, in this order: exaggerator, grump, muddler, sculptor, contrarian, timid, sleepy, parrot. The last 3 levels mix every kind.
  - Each spec sets a hop range, and requires that:
    - no shortest-by-distance path solves it;
    - the new villager kind is essential: with those villagers removed, no route of the shortest length solves it. For timid and sleepy levels, the rule itself is essential: with the rule switched off, a shorter route would solve it.
  - "Round again" (L9) and "Lantern night" (L30) require a loop.
  - From 8 seeds per level, the curator keeps the one whose random-walker win rate (`wanderRate`) is closest to the target `0.75 − 0.6·(n − 4)/26`. The target falls from 75% at L4 to 15% at L30.
- **Save.** One key `grapevine-save`: `{v, sound, best: {level: stars}, opened, daily: {date: stars}}`. Round 3 added three fields to the same blob, with defaults, so old saves load unchanged: `dailyHops: {date: fewest hops}`, `dailyTier: {date: tier}` and `bestStreak`.
- **URL parameters.** `?level=n` opens level n, even if it is locked. `?seed=n` plays today's village with a practice seed. Earlier days ignore the seed override. `?tier=n` (0–3) picks a tier without pinning it. From the December 12, 2026 village onward, a tier override makes that village practice, including when played late. Practice awards no campaign or daily record.

## Bot results (`fnm exec --using=26.12.0 node bots.mjs`, exit 0, 0.1 s)

The bots check:
- **Determinism:** generate, walk and rng.
- **Per level:**
  - The level is solvable.
  - The stored shortest equals the solver's.
  - The solver route is correct by `walk()`.
  - A brute-force search that uses only `walk()` agrees with the solver on the shortest length and on the number of routes up to shortest + 2.
  - After L3, no straight path solves the level.
  - The new villager kind is essential.
- **Random bot:** 400 random-walk attempts per level, 3 sends each.
- **Daily:** 365 villages for 2026.

| n | name | villagers | paths | shortest | routes at shortest | routes ≤ +2 | straight path | random bot wins | new kind |
|---|---|---|---|---|---|---|---|---|---|
| 1 | First words | 3 | 2 | 2 | 1 | 1 | solves | 100% | paint |
| 2 | Two ways | 4 | 4 | 2 | 1 | 1 | solves | 91% | paint |
| 3 | The long way | 5 | 5 | 3 | 1 | 1 | fails | 90% | paint |
| 4 | Big talk | 5 | 5 | 3 | 1 | 1 | fails | 70% | more |
| 5 | Tall tales | 6 | 7 | 4 | 1 | 1 | fails | 73% | more |
| 6 | Three of them | 6 | 6 | 4 | 1 | 2 | fails | 68% | more |
| 7 | Grumbles | 6 | 6 | 4 | 1 | 1 | fails | 70% | less |
| 8 | Ups and downs | 7 | 9 | 4 | 3 | 5 | fails | 61% | less |
| 9 | Round again | 6 | 7 | 6 | 2 | 4 | fails | 51% | more (loop) |
| 10 | Mix-up | 7 | 10 | 4 | 2 | 9 | fails | 62% | swap |
| 11 | Shape shift | 8 | 8 | 4 | 1 | 1 | fails | 57% | swap |
| 12 | Muddle | 9 | 9 | 5 | 1 | 2 | fails | 52% | swap |
| 13 | Carved | 7 | 10 | 4 | 2 | 10 | fails | 51% | carve |
| 14 | Star-maker | 8 | 8 | 4 | 1 | 1 | fails | 58% | carve |
| 15 | Chips fly | 9 | 10 | 6 | 1 | 3 | fails | 44% | carve |
| 16 | Not so | 6 | 7 | 4 | 2 | 2 | fails | 45% | flip |
| 17 | Quite the opposite | 7 | 7 | 5 | 1 | 2 | fails | 51% | flip |
| 18 | Back and forth | 9 | 11 | 7 | 1 | 8 | fails | 47% | flip |
| 19 | Not red! | 7 | 8 | 5 | 1 | 1 | fails | 44% | timid |
| 20 | Tiptoe | 8 | 11 | 4 | 1 | 1 | fails | 35% | timid |
| 21 | Hush | 9 | 11 | 7 | 1 | 1 | fails | 35% | timid |
| 22 | Bedtime | 8 | 14 | 7 | 3 | 28 | fails | 38% | once |
| 23 | Lights out | 8 | 10 | 7 | 3 | 4 | fails | 32% | once |
| 24 | Night owls | 9 | 13 | 5 | 2 | 2 | fails | 30% | once |
| 25 | Pretty bird | 6 | 7 | 4 | 1 | 1 | fails | 22% | parrot |
| 26 | Echo | 8 | 11 | 5 | 1 | 3 | fails | 20% | parrot |
| 27 | Says it twice | 9 | 11 | 5 | 1 | 2 | fails | 20% | parrot |
| 28 | Market day | 9 | 11 | 7 | 1 | 9 | fails | 31% | mix |
| 29 | Festival | 9 | 12 | 6 | 1 | 4 | fails | 25% | mix |
| 30 | Lantern night | 9 | 11 | 8 | 1 | 7 | fails | 15% | mix (loop) |

Summary of the run:
- Solver bot: won 30/30 levels, 90/90 stars.
- Random bot: won 49.4% of 12,000 level attempts, 1.24 stars per attempt.
- Ramp (random-bot win rate, groups of three from L4): 70% 60% 57% 51% 47% 38% 33% 21% 24%.
- Do-nothing bot (sends the teller's message as it is): won 0/30.
- Straight path: solves only levels 1–2.
- Daily villages for 2026: 365/365 solvable and repeatable, 0 fallbacks. Shortest route 5–8 hops, mean 6.0.

The random bot is a weak measure: it walks only along paths and gets 3 sends, so the small early levels are easy for it on purpose. Since the follow-up below, `bots.mjs` asserts the ramp: each level from L4 is within 12 points of the median of the five levels around it, and each group of three is no easier on average than the group before, give or take 5 points. The last group (mixed villagers) is 3 points easier than the parrot group, inside that tolerance.

## What the browser check covers (`check.mjs`)

The check serves `experiments/` on port 0, answers `/notes/button.js` with an empty script, and records lab sends locally. It fails on any page error or console error.

Main pass, run on WebKit (iPhone 13) and on Chromium (Pixel 7):
1. Menu screenshot.
2. Level 1 solved by a touch drag (PointerEvents with pointerType 'touch').
3. Pause during a hop freezes the hop counter; resume continues it.
4. End card with 3 stars.
5. Level 2: a wrong route by taps, cleared by a tap on the teller, then the right route by taps.
6. Level 3:
   - A page blur pauses the game, and P resumes it.
   - 3 wrong sends make the hint button appear. The hint shows hop 1, then hop 2. Then the level is solved.
7. Reload: the save persists (opened 4, best stars for levels 1–3, "Play 4").
8. Mid-route screenshot on `?level=14`.
9. Daily village solved; its stars are saved.
10. Lab records: at least 4 solved runs, a 'left' run, send and hint events, and `runSource: 'agent'`.

A third pass runs Chromium at 360x640. It checks:
- no sideways scroll;
- Play is on screen;
- every level-30 villager is on screen;
- a screenshot of the parrot level 25.

A fourth pass runs Chromium at 1280x800 with a mouse. It takes a menu screenshot and solves level 1 by a mouse drag.

The desktop pass also opens level 29 and checks that every villager stays within 300 px of the middle.

A colour pass (Chromium) draws tokens and painter badges with `art.js`, then simulates deuteranopia and greyscale on the pixels and compares every pair of the four colours (see the follow-up below).

The main pass also takes screenshots of the level 2 and level 3 tutorials.

Last run: ok on webkit, ok on chromium, ok on chromium 360x640, ok on colour cues, ok on chromium desktop 1280x800.

## Reduced motion

With `prefers-reduced-motion: reduce`: no screen shake, no hint-button nudge, no squash and stretch on the hopping token, and a quarter of the celebration particles.

## Not verified

- Not run on a real phone.
- Audio was not heard on a real phone; only the WebAudio calls ran in the headless browsers.
- No person has played it. The quality bar ("a new person solves L1–3 without reading anything, and smiles") is untested.
- Desktop: only level 1 was played with a mouse, at 1280x800.
- Colour blindness: only a simulation was checked (deuteranopia and greyscale). No colour-blind person has looked at it. Protanopia and tritanopia were not simulated.

## Ideas of the builder

Labelled: these go beyond the brief.

- **Wildcard: "what they heard".** The end card shows a comic strip of the message at each villager, so the player sees how the news was bent on the way.
- **Teller at the bottom, listener at the top.** The dragging hand stays below the path it has drawn. The brief's example put the teller left or top; this is a deliberate change.
- **The route is a growing vine.** It has leaves and chevrons that point the way.
- **"now → want" pill.** The HUD compares the current message with the wanted one.
- **Live parrot badge.** The parrot's badge shows the change it will copy on the current route.
- **Villager reactions.** Each kind has its own silhouette and voice. Timid villagers shake when they refuse red. Sleepy villagers show "z z" after they speak.
- **Proposals not built:**
  - A sandbox where the player places changers to make a route work.
  - Two listeners who want different news from one teller.
  - (One-way lanes and a daily streak were built in round 3; see below.)

## Kit candidates

- **A fixed-tick loop helper.** It would cover the accumulator, the dt cap, pause freezing the tick and the interpolation alpha. This game writes its own in `index.html`.
- **A finger path sampler.** It would turn pointermove into evenly spaced samples (every 6 px here), for drag-to-draw input.
- **A check server helper.** It would serve `experiments/`, stub `/notes/button.js`, and capture lab sends. `check.mjs` has its own.

## For the lead

- The lab endpoint stores records only for slugs listed in `LAB_PROTOTYPES` (human-framework `apps/site/src/lab/games.ts`). `grapevine` must be added there before real lab sends are kept. The check captures sends locally, so it does not depend on this.
- Teller at the bottom versus the brief's left/top example (see above).
- Levels 16, 23, 25 and 26 changed on 2026-11-23 (see the follow-up below). Saved stars for those four numbers came from the old puzzles.

## Follow-up, 2026-11-23

The game went live less than an hour before this round. Changes:

1. **Level 1 ghost finger.** The finger now runs beside the route, about one villager-width to the right (mirrored to the left near the right edge). The painter's badge, which is what level 1 teaches, stays fully visible. Screenshots of levels 1, 2 and 3 were checked.
2. **A second cue for every colour.** Each colour has a small mark in the middle of every coloured shape:

   | Colour | Mark |
   | --- | --- |
   | red | dot |
   | yellow | ring |
   | blue | bar |
   | green | cross |

   The marks show in tokens, the thought bubble, the HUD pill, painter badges, the contrarian's badge and the timid villager's badge. They are drawn in soft ink, and skipped on shapes too small to hold them.

   `check.mjs` renders one token of each colour, simulates deuteranopia and greyscale, and asserts that every pair of colours differs on more than 3% of the token's shape. Deuteranopia uses the Machado 2009 matrix at full severity in linear RGB; I typed the matrix from memory and did not check it against the paper.

   | Result | Share of the token's shape that differs |
   | --- | --- |
   | Deuteranopia, least different pair | 59.7% |
   | Greyscale, least different pair (red and blue) | 3.7% |

   Red and blue have almost the same grey, so the marks alone separate them in grey. With the marks switched off, that pair differs on 0.0% and the check fails (mutation test run). The screenshot `colour-cues.png` shows tokens and badges in normal, deuteranopia and grey views.
3. **Ramp.**
   - `make-levels.mjs` now searches 48 seeds instead of 8 for levels 16, 23, 25 and 26 (`MORE_SEEDS`). The first 8 seeds are the same as before, so every other level came out byte-identical. A diff of `levels.js` changed only those four lines.
   - Random-bot win rates for the changed levels:

     | Level | Before | After |
     | --- | --- | --- |
     | 16 | 40% | 45% |
     | 23 | 11% | 32% |
     | 25 | 46% | 22% |
     | 26 | 15% | 20% |

   - Level 25 was not one of the three named outliers. It had to change because it was 26 points easier than its neighbours.
   - Saved stars are keyed by level number, so a player who had stars on these four levels keeps them for a different puzzle. This is accepted because the game had been live for less than an hour.
   - `bots.mjs` now asserts the ramp (see "Bot results"). Run against the old `levels.js`, it fails on levels 23, 25 and 26.
4. **Overlaps.**
   - **Flying token.** It still arcs from above one head to above the next. The arc now bows sideways away from the line between them, more on steep hops, so it passes beside the badge under the next villager instead of over it.
   - **Ghost tokens.** Each villager's "after me" token takes the best of four spots beside its head: the spot furthest from paths, from other villagers and their badges, from its own head and from the screen edge. The spots are chosen once per layout.
5. **Desktop.**
   - Correction: the earlier note said the board stays a narrow column on wide screens. That was true only for level 1. On wider levels the board stretched across the whole window.
   - From 700 px wide, the board is now held to a 600 px column in the middle. Both sides become a street: rows of houses with lit windows, chimneys, trees and lamp posts, plus swaying lantern strings between the rows.
   - Phones (narrower than 700 px) are unchanged.


## 2026-11-23: understood at once (tester t1, note #138)

The lab asked (#127) whether the tester understood what to do without anyone explaining. Answer: "Evet, hemen" (yes, right away). Recorded; no change. This is the first sign that Grapevine's first minute works for a newcomer. Whether it is fun was not asked.


## Round 3, 2026-11-24: chapters 2 and 3

### What changed

- **New board elements, each taught by doing on its own short level** (four on the board: the teller, the listener and two villagers; the short way is wrong, and the right way needs the new element):

  | Level | Element | What the player has to think |
  | --- | --- | --- |
  | 31 One way | one-way lane | the board is directed: where a route can go depends on which way it travels, and the obvious return path does not exist |
  | 36 Ding dong | bell ringer and gates | the board changes while you walk it: a detour to the bell opens the way, and a second ring shuts it again (order matters, not only the set of villagers) |
  | 46 Old news | keeper | a villager with memory: what comes out is what went in last time. A loop through a keeper (in, round, in again) hands on news from earlier in the same route. |

  The keeper is the one that makes new thinking most: the message is no longer a function of the villagers on the route alone. The bell is the second: the route has a state beyond the message. The one-way lane mostly prunes; on its own it is the gentlest of the three, which is why it comes first.
- **Chapters.** `CHAPTERS = [[1, 30], [31, 45], [46, 60]]` in `levels.js`. Levels 1–30 are byte-identical to before (`bots.mjs` checks the hash of `LEVELS.slice(0, 30)`).
  - Chapter 2 "Winter" (31–45): one-way lanes (31–35), the bell and gates (36–40), then mixes with sleepy villagers and parrots (41–45). Night blue sky, a moon, snow on the roofs and trees, falling snow, a string of bulbs with icicles, pale paths.
  - Chapter 3 "Autumn" (46–60): the keeper (46–50), then keepers with lanes, bells and parrots (51–55), then everything (56–60). Sunset sky with a low sun, orange trees, falling leaves, bunting.
  - Chapter 1 keeps its summer evening with lanterns.
  - Each chapter's first level shows "Chapter n: Name" under the top bar for 2.5 s. The new element pulses with a ring until the first touch.
  - The last level of a chapter (30, 45, 60) ends on a "Chapter done!" card with the chapter's stars and fireworks behind the card; Next becomes "Next chapter".
  - The menu has a tab per chapter with its stars; a chapter opens when its first level opens. A finished old save (`opened: 31`) now lands on chapter 2 with "Play 31".
- **"What they heard" strip.** Each villager has a speech bubble with the news as they passed it on and a line under them from what they did ("Psst!", "Splash!", "And more!", "Swapsies!", "Snip!", "Opposite day!", "Ding dong!", "Old news!", "Phew, not red", "Same again!", "Er... same?" for a parrot with nothing to copy, "Heard it!"). Long routes wrap to two rows. A Share button hands over a PNG postcard (chapter sky, name, stars, the strip with every bubble) with a text version: the level, stars, the chain of lines and "One blue square became two green stars in 7 hops." The card is drawn when the end card opens, so the tap calls `navigator.share` without waiting. Fallbacks: text share, then clipboard, then "Could not share". No link is included (see "For the lead").
- **Daily village.** Still one per date. New in the save: fewest hops per date, the tier the date showed, and the best streak. The streak counts days in a row with a solved daily, ending today or yesterday; the daily button shows it from 2 days. Tiers by progress (`TIER_AT`): from level 32 the daily has one-way lanes, from 37 bells and gates, from 47 keepers; each tier requires its newest element to be essential. The tier is pinned per date the first time it opens, so finishing a chapter does not change today's village; a date already played before tiers existed stays on tier 0. The daily wears the look of its tier's chapter.
- **Kit hint placement.** The kit centres the copy across the screen, so only its height can move. `hintBottom` scores every height in 4 px steps by the area it covers: villagers (hat to badge) count four times, the teller's news, the listener's bubble and the top bar once, and picks the least, nearest the old height. The hint's `reach` went from 46 to 40 (the dots are 38 px apart instead of 44). Probe at 390x664 and 360x640 on levels 5, 8, 12, 20, 24, 30, 33, 40, 45, 52, 55 and 60: the old fixed height covered a villager in 18 of 24 cases; the new one in 0 of 24. `check.mjs` asserts it on levels 20, 30 and 52 and the tier 3 daily on every phone.
- **Taps make loops.** Touching a villager already on the route used to always cut the route back to it, so a loop could only be dragged. Now, if the route can step on to that villager, the touch extends it. `check.mjs` plays levels 34, 40 and 50 (whose best routes loop) by taps alone.

### Bot results (`bots.mjs`, 3.0 s)

Solver 60/60 levels, 180/180 stars. Random bot 44.0% of 24,000 attempts (1.08 stars per attempt). Do-nothing bot 0/60. Straight-path solves: levels 1, 2 and 46 (46 is the keeper's first level, where the keeper is the straight way by design). 40 random villages with every element: brute force over `walk()` agrees with the solver. Hand-made unit cases for the lane, the gate, the bell (twice), the keeper (old news, loop, parrot after keeper, timid after keeper, sleepy keeper).

| Level | Name | Villagers | Paths | Lanes | Gates | Shortest | Random bot | Must use |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 31 | One way | 4 | 5 | 1 | 0 | 3 | 88% | lane |
| 32 | Downhill | 7 | 8 | 2 | 0 | 4 | 51% | lane |
| 33 | Ice road | 8 | 12 | 2 | 0 | 5 | 56% | lane |
| 34 | Roundabout | 8 | 8 | 3 | 0 | 6 | 55% | lane (loop) |
| 35 | Sledges | 9 | 12 | 4 | 0 | 5 | 47% | lane |
| 36 | Ding dong | 4 | 4 | 0 | 1 | 3 | 88% | bell |
| 37 | Gatehouse | 7 | 9 | 0 | 1 | 4 | 47% | bell |
| 38 | Open, shut | 7 | 8 | 0 | 2 | 4 | 39% | bell |
| 39 | Two bells | 7 | 8 | 0 | 2 | 6 | 34% | bell |
| 40 | Back for the bell | 8 | 11 | 0 | 1 | 7 | 30% | bell (loop) |
| 41 | Frost | 7 | 9 | 1 | 1 | 6 | 26% | bell + lane |
| 42 | Snowed in | 9 | 14 | 0 | 2 | 7 | 36% | bell + sleepy |
| 43 | Icicles | 9 | 10 | 2 | 0 | 5 | 19% | lane + parrot |
| 44 | Winter market | 9 | 13 | 1 | 1 | 7 | 18% | bell |
| 45 | Midwinter | 9 | 12 | 3 | 1 | 7 | 13% | bell + lane |
| 46 | Old news | 4 | 4 | 0 | 0 | 2 | 87% | keeper |
| 47 | Last week | 7 | 9 | 0 | 0 | 4 | 61% | keeper |
| 48 | Two keepers | 8 | 10 | 0 | 0 | 5 | 50% | keeper |
| 49 | Tea and cake | 8 | 11 | 0 | 0 | 4 | 43% | keeper |
| 50 | Swap shop | 6 | 6 | 0 | 0 | 6 | 51% | keeper (loop) |
| 51 | Leaf lanes | 8 | 10 | 3 | 0 | 6 | 31% | keeper + lane |
| 52 | Harvest bell | 8 | 8 | 0 | 2 | 7 | 38% | keeper + bell |
| 53 | Old and new | 8 | 9 | 0 | 0 | 6 | 34% | keeper + parrot |
| 54 | Scarecrow | 9 | 13 | 0 | 0 | 6 | 12% | keeper |
| 55 | Bonfire | 9 | 11 | 1 | 0 | 8 | 20% | keeper |
| 56 | Apple picking | 8 | 10 | 2 | 0 | 6 | 24% | keeper |
| 57 | Windy day | 8 | 9 | 0 | 1 | 6 | 22% | keeper |
| 58 | Pumpkins | 9 | 12 | 2 | 0 | 8 | 15% | keeper |
| 59 | Long shadows | 9 | 13 | 2 | 1 | 7 | 15% | keeper + bell |
| 60 | Harvest moon | 9 | 12 | 2 | 1 | 8 | 10% | keeper |

"Must use": with that element removed (or for a lane, with lanes made two-way), no route of the shortest length solves it. Random-bot rates vary a little from run to run of `make-levels.mjs` versus `bots.mjs` (different seeds).

Ramp, by group (random-bot win rate): chapter 2 52% 37% 22% (32–35, 37–40, 41–45); chapter 3 51% 27% 17% (47–50, 51–55, 56–60). `bots.mjs` asserts each level is within 12 points of the median of its 5 neighbours inside its chapter, group means do not rise by more than 5 points, and every teaching level (1, 2, 3, 31, 36, 46) is at least 50%. Each chapter starts easier than the last one ended, on purpose: a new idea gets an easy start.

`make-levels.mjs` targets: chapter 2 `0.6 − 0.48·(n − 32)/13`, chapter 3 `0.55 − 0.47·(n − 47)/13`. Levels 48 and 50 swapped specs ("Two keepers" and "Swap shop") because "Swap shop" came out easier than its place in the ramp.

Daily tiers, all 365 days of 2026 for tier 0 and every second day for tiers 1–3: every village solvable, its newest element essential every day, 0 dropped to a lower tier, 0 fallbacks, shortest route 5–8 hops. Generation is at most about 130 ms on this machine (while a browser check ran beside it; 13 ms when idle).

### What the browser check adds (`check.mjs`, round 3)

On WebKit (iPhone 13, 390 wide), Chromium (Pixel 7) and Chromium at 360x640, after the old passes:
1. A finished round-2 save (`opened: 31`, 30 levels at 3 stars, one old daily) loads: progress kept, the menu opens on chapter 2, "Play 31", "90/90" on the chapter 1 tab.
2. Level 31 by touch: a drag against the lane stops at it (route `[teller, painter]`), then the best route by drag wins.
3. Level 36: a drag through the shut gate stops at it and the gate reads shut; after the best route rings the bell, the bell parity is 1 and the gate reads open within half a second; the level is won.
4. Level 46: mid-route, the keeper holds the teller's news.
5. Levels 34, 40 and 50 (best routes loop) by taps alone, 3 stars each.
6. Level 45 won: "Chapter done!", payoff 2, "Next chapter" on screen without scrolling, and it opens 46. Level 60 screenshot.
7. The tier 3 daily (`?tier=3`): won; fewest hops and a streak of 1 saved; the share text has the chain of lines; the daily card fits; Share runs with no page error; `?tier=` does not pin; old save fields are kept.
8. Level 40's end card with a two-row strip (screenshot).
9. The kit hint on levels 1, 2, 3, 20, 30 and 52 and on the tier 3 daily: no dot or hand rect overlaps a villager's head-to-badge box.
10. Share with a stubbed `navigator.share` that can share files: it receives one non-empty `image/png` and the text. With no `navigator.share`, the text goes to a stubbed clipboard and the button reads "Copied!".
11. Streaks: with yesterday and the day before solved, the menu shows a streak of 2 ("2 days"); with a gap, 1.
12. Level 33 (six villagers) won on each screen: the strip is tall enough for the rows it draws (this caught a clipped second row at 360 and 390 wide; fixed).
13. Desktop 1280x800 also opens levels 45 and 60 (winter and autumn on the wide street) and checks the column stays phone-wide.

### Known weaknesses

- **The random bot understates difficulty on directed and gated boards.** It dead-ends at lanes and shut gates and wastes sends, but it also never "gets" the bell or keeper; humans may find 36–40 and 46–50 harder or easier than the numbers say. Untested with people.
- **Tap ambiguity.** A tap on a villager already on the route now extends the route when it can. To cut back to such a villager, the player taps the villager after it, or drags back.
- **Lanes on short paths** show one arrow, sometimes half hidden by the villagers. The lane's missing dashes still mark it.
- **The share card** has not been seen in a real share sheet. The check stubs `navigator.share` and the clipboard; which branch a real browser takes was not observed.
- **The chapter card's firework sound** plays for about 4 s, then stops; the fireworks keep going without sound.
- **`bots.mjs` takes about 3 s**, up from 0.1 s, because it solves 30 more levels and four daily tiers over a year of dates.
- **Hint placement** is judged against boxes for villagers; it may still sit over a path or the teller's ghost token on a crowded board.

### Last runs (round 3)

- `bots.mjs`: all checks passed. With level 4's stored shortest changed from 3 to 4 it fails on the levels 1–30 hash and on that level (mutation run, then restored).
- `make-levels.mjs` rebuilds `levels.js` byte for byte.
- `check.mjs` (last run, after the strip fix and the added checks): ok on webkit, chromium, chromium 360x640, colour cues, chromium desktop 1280x800.
- `experiments/kit/check/phone.mjs`: grapevine and hint grapevine ok on webkit and chromium; its grapevine entries need no change. In the same run `lab/lantern-3d` and `hint lab/lantern-3d` failed on chromium ("needs WebGL2"); this game does not touch them.
- Hint placement probe (a scratch script, not in the repo): the old fixed height covers a villager in 18 of 24 board and screen cases, the new placement in 0 of 24.

### Not verified (round 3)

- No person has played chapters 2 or 3. Whether the bell and the keeper are understood without words, and whether they are fun, is unknown.
- The share sheet on a real phone. The PNG card was saved from Chromium for levels 40 and 52 and looked at (`window.grapevineCard()` returns it as a data URL); WebKit's rendering of it was not looked at.
- Sound for the bell and the keeper was not heard.
- Streaks across real days: the check seeds past dates in the save and reads the count; it never waited for midnight or crossed a time-zone change.
- Daily generation time on a real phone (it runs a solver for each candidate village).
- The hint's placement was checked at 390x664 and 360x640 on 12 levels and one daily, not every level or every daily.
- Whether the `lab/lantern-3d` failures in `phone.mjs` on Chromium happened before this round: only the grapevine entries were run before the changes.

### Builder ideas (round 3)

Labelled "Builder": these go beyond the brief.

- **Builder: villagers talk in the strip.** The lines under each villager come from what they actually did on this route, not from their kind alone (a parrot with nothing to copy says "Er... same?").
- **Builder: the share card is a picture.** It is the strip itself on the chapter's sky, so a friend sees the joke (the news bending) without the game.
- **Builder: a shut gate darkens its path,** and a refused lane or gate flashes red along the path, so the "no" is on the path rather than on a villager.
- **Builder: tiers pinned per date.** See "For the lead".
- **Proposals not built:**
  - A weekly "village of the week" with a fixed seed for everyone, ranked by hops on the shared board (needs an owner decision on what is stored).
  - A rumour mill: two tellers whose news meets at a keeper.
  - A gate that only the listener's own bell opens, for a last level that asks the player to plan both ways.

### For the lead (round 3)

- **The daily village now differs by player.** A player past level 32, 37 or 47 gets a daily with lanes, bells or keepers; a new player keeps the old kind. Two friends comparing a date may have different villages. The alternative is one village for all with only old villagers; I chose progress, because a finished player would otherwise never see the new elements daily.
- **The save blob gained three fields** (`dailyHops`, `dailyTier`, `bestStreak`) under the same key. Old saves load unchanged and keep every old field; the check loads a finished round-2 save. AGENTS.md says storage formats never change; this is an addition with defaults, not a change, but it is the lead's call.
- **Share carries no link.** The text and picture name the game and level only. Adding the URL is one line once the lead wants it.
- **Levels 48 and 50 swapped specs** before anyone played them (see above).
- **Level 46 is the one level after 3 where the shortest-by-distance path solves it,** by design: it teaches the keeper with the straightest route.
- **The kit hint's reach is 40 here, not 46.** No kit file changed.
- **A tap on a villager already on the route now extends the route when it can** (so loops can be tapped). Before, it cut back to that villager. This changes chapter 1 input too. The other way: keep cut-back and require a drag for loops.

## 2026-11-24 — Cold play audit

Two fresh browser profiles played the first eight villages and the daily against a local server. One used WebKit at 390×664 and one used touch-enabled Chromium at 360×640. Each player chose coordinates from the previous screenshot. Neither read the game, used the solver or read the state hook during cold play. Both tried a wrong delivery, recovered, paused, reloaded mid-route, returned to the menu and tried sharing. The main playthroughs used single taps. The browser regression suite separately exercised dragging. Each action has a numbered screenshot in the requested `audit-grapevine/` directory. Paths below are relative to it.

### Findings in order of impact

| Rank | What the player saw | Change and replay evidence |
| --- | --- | --- |
| 1 | The animated hand pointed near the orange teller and its token. Tapping either produced a reaction but advanced nothing. The two dots and colour pair gave no instruction. `webkit/0002.png` through `0005.png`, `chromium/002-start.png` | The first village marks the red hat and asks for one tap. It then marks the listener and explains what changed. Villages 2 and 3 give the goal and leave the route to the player. Tapping the teller keeps the first instruction visible. The shared idle hint still works. `webkit-after/0003.png`, `0004.png`, `0012.png`, `0020.png` |
| 2 | A wrong delivery left the route on the board. Tapping the listener or the other branch appeared to do nothing. Even after an undo, the rejected token stayed beside the listener on the new, correct route. `webkit/0012.png` through `0016.png`, `chromium/010-loss.png` through `015-yellow.png` | The wrong message remains visible until the player edits. A caption and ring identify the teller as a restart. Editing immediately clears the rejection. `webkit-after/0015.png`, `0016.png`, `0017.png` |
| 3 | Reload erased a partly drawn route. Completed stars survived, so the menu looked like a successful restore until the player reopened the village. `webkit/0022.png` through `0024.png`, `chromium/025-reload-mid.png`, `026-reopen-3.png` | Route edits checkpoint to this browser history entry. Reload opens the same village paused with its route. A delivery still in flight returns to its last editable hop. Finishing or choosing Menu clears the checkpoint. A daily checkpoint expires when its local date changes. No new persistent save field or storage key. `webkit-after/0004.png` through `0006.png`, `chromium-after/064-checkpoint.png`, `067-restored-path.png` |
| 4 | The HUD showed a green match until the player tapped the listener. Then it returned to the original blue token, even on a winning delivery. `webkit/0005.png`, `0006.png`, `0016.png`, `0017.png` | The HUD now keeps the submitted result. The flying token still shows each intermediate change. `webkit-after/0017.png`, `0018.png` |
| 5 | The daily awarded a successful route but the comic twice claimed that an unchanged star had swapped shapes. On the board the tiny pair on the badge was the only explanation. `webkit/0057.png`, `0058.png`, `0068.png` | Touching the villager names the pair it swaps. An unchanged message is labelled “No change” in the comic, share text and postcard. `webkit-after/0064.png`, `0071.png`, `0072.png` |
| 6 | Share showed no card on WebKit. Chromium showed “Could not share” with no further action. During replay the first version of the postcard squeezed eight cells into one line. Its captions rendered at 7.95 CSS pixels on WebKit. `webkit/0008.png`, `chromium/006-share.png`, `071-daily-share-button.png`, `webkit-after/0060.png` | The player can inspect the postcard before sharing, go back, copy the result, or select the text after clipboard failure. Cancellation has visible feedback. The image lays out at phone width and exports at triple resolution. `chromium-after/010-copy-result.png` (manual copy), `webkit-after/0072.png` (final postcard) |
| 7 | The add and subtract badges used marks only a few pixels high. The comic mixed narrow captions with visible routes and faces behind them. `webkit/0028.png`, `0042.png`, `0068.png`, `chromium/041-l5-result.png` | Count badges now say “+1” and “−1”. Comic cells have opaque backs and larger captions. Each changed count remains visible beside the villager. `webkit-after/0024.png`, `0039.png`, `0071.png` |
| 8 | Thirty level buttons pushed the recording disclosure below the first screen. A swipe reached it. The Privacy link was a small inline target. Locked chapter and village buttons gave no unlock condition. After inspecting later chapters, selecting Winter left the Play button pointing to Autumn. `webkit/0001.png`, `chromium/073-winter-lock.png`, `076-bottom-of-menu.png`, `092-winter-tab.png` | Campaign and daily play share a row. The disclosure fits and Privacy has a full tap target. Pressing a lock names the prerequisite. Play launches the selected chapter's current village, or its first village when revisiting a finished chapter. `webkit-after/0001.png`, `0002.png`, `chromium/097-selected-winter.png`, `098-selected-evening.png` |

### Coverage and open observations

- The cold sequence on WebKit is `webkit/0001.png` through `0068.png`. On Chromium it is `chromium/000-title.png` through `076-bottom-of-menu.png`. Later images in the Chromium directory document a separate, assisted visit to the final chapter. That visit used the level override and an offline solution, then opened all three chapter tabs. `chromium/087-override60-result.png` shows the final result. There is no endless mode. A wrong delivery is the game's loss state and permits immediate retry.
- Both replays completed villages 1–8 and the daily by touch. WebKit's menu after eight wins is `webkit-after/0049.png`; its daily result and postcard are `0071.png` and `0072.png`. Chromium's final village-8 route and corrected daily receipt are in `chromium-after/070-l8-finish.png` and `092-receipt-corrected.png`.
- Villages 4–8 reused a similar board, delivery animation and win screen. The second count operation and the required order of operations gave the later routes a distinct decision. No route felt impossible or required guessing once the changes were legible. The puzzle sequence and scoring were retained. Preference for a faster victory sequence needs a human playtest. Examples are `chromium/035-l4-result.png`, `047-l6-result.png`, `053-l7-result.png`.
- The 22-pixel recording checkbox sits within a 44-pixel label. The small token badges are readouts. Villager heads receive taps beyond the drawn circle. Neither phone profile showed another undersized menu control after the changes. The screenshot run cannot reproduce a physical thumb covering a face. The HUD remains visible above the touch and the first instruction points directly at the required face.
- Source inspection paired touch and refusal sounds with a ripple, reaction or flashing path; changes with a token, face or burst; successful sends, misses, stars and fireworks with visible outcomes; and the sound toggle with its updated label. No sound-only instruction was identified. Pitch, loudness, device speakers, haptics and OS mute behaviour were not independently verified.
- A reload restores the editable path. It starts a new recorded attempt. This audit did not simulate an OS killing the browser, exercise reload across midnight, or exhaust every generated village. The shared hint, old completed saves and lab outcome payloads are covered by local regression checks. An actual share recipient, hosted feedback button, production lab receipt, physical accessibility and enjoyment by a new human player remain unverified.

### Regression evidence

The prior build failed assertions for the missing first action and retry instruction, the disappearing green HUD check, the lingering red rejection mark, swap explanations and the false swap receipt. The visual checks sample the rendered canvas for the HUD, rejection, badge ink and opaque comic cells. The old count badges yielded 10 and 6 ink rows, and the strip yielded only 52 opaque pixels across the sampled row. The first postcard failed the rendered-caption-size check. The share check now inspects the visible canvas, exercises cancellation, verifies the PNG and text passed to the share API, and forces clipboard failure to verify selectable text.

The menu and reload checks failed before the fixes on clipped disclosure, unexplained locks and a lost route. A first checkpoint implementation passed WebKit but failed on Chromium because a history update during page exit was too late. Checkpointing on route changes passed the same test on both engines. The chapter regression first observed “Play 31” on the selected Evening tab, where it should launch village 1. Tests also check the target dimensions and that explicitly leaving clears the route.

### Final local checks

| Check | Result |
| --- | --- |
| `bots.mjs` | Passed. The solver won 60/60 villages and earned 180/180 stars. The random walker won 44.0% of 24,000 attempts. The daily, determinism and difficulty checks passed. |
| `check.mjs` on WebKit | Passed the phone suite, including old saves, touch routing, pause, reload, hint placement, wrong sends, share branches and local lab outcomes. |
| `check.mjs` on Chromium | Passed the phone suite, the 360×640 checks, colour simulation and desktop mouse checks at 1280×800. |
| Shared `phone.mjs grapevine` | Grapevine and its shared hint passed on both WebKit and Chromium before and after the changes. |

The final browser run exited successfully. Its screenshots are under `audit-grapevine/final-checks/`. One earlier concurrent WebKit run timed out clicking Play. The timeout did not recur in the final run; its cause is unresolved.

## 2026-11-24 — Words and pictures

| Audit copy | Picture that teaches the rule |
| --- | --- |
| “Match the listener’s news.” and the level 2 and 3 goal captions | The wanted token in the top bar and the listener’s matching thought bubble are both outlined while the route is empty. The two branches stay available for the player to figure out. |
| “Tap the villager in the red hat.” | A finger taps the ringed painter on the actual board. The ring stays after an empty tap or a tap on the teller. It also stays when the shared idle hint appears. |
| “It turned red! Tap the listener at the top.” | The blue and red tokens show the change side by side. The red token appears beside the painter and matches the listener’s bubble. The next tap is marked beside the listener. |
| “Tap the orange teller to try again.” | The rejected token keeps its red cross. The teller gains a tap ring and a reset arrow. Editing the route clears the rejection and the retry cue together. |
| “Swaps …” and “Only … swap here.” | An enlarged two-way arrow between the eligible shapes sits beside the actual input and output. The actual tokens have an arrow if the shape changed and an equals sign if it stayed the same. |
| Comic and postcard captions | Each speech bubble retains its actual token. The portraits carry operation badges, an equals sign for an unchanged token, a start arrow and a delivery check. The exported picture uses the same cells as the result screen. |
| Result praise, route length, best, daily streak and chapter wrap-up | A check and stars mark the win. Footprints, a medal and a flame pair with counts. Chapter totals use a star fraction, and the next chapter is named beside an arrow. The daily and chapter have different icons. |
| Locked chapter and village instructions | The prerequisite number appears before a check and an arrow to an open lock. The matching tile is outlined when it is in the current chapter. |

The buttons and headings keep short labels for navigation, sound, language, dates, daily availability and sharing. The recording notice and privacy link retain the retention period, the device link and the pause-menu control. Share cancellation, clipboard failure and copying have short statuses so the player can tell what happened. The board descriptions and receipt remain available as screen-reader labels and as a plain-text share alternative. The shared hint uses a localized instruction when reduced motion is requested.

Both menus use the kit language preference. The game formats dates and displayed numbers in that language. Turkish calls the game “Kulaktan Kulağa.” Numbered villages identify campaign postcards, and the daily postcard names the date. The language choice preserves the paused route. Game saves, levels, shared kit code and lab outcome identifiers keep their existing formats.

The browser checks compare both tables and their placeholders, inspect visible and accessible text and canvas text, and exercise switching, reload, the short and long share cards, and the viewport. English and Turkish passed on WebKit at the iPhone 13 size and on Chromium at 360×640. The real notes button script is served locally with a test key to check its label. The bot solver earned three stars on all 60 villages. The shared phone check passed on WebKit and Chromium.

No Turkish speaker has reviewed this copy, and a new player has yet to try these picture-only cues. The screenshots and local browser checks do not establish physical-phone layout, screen-reader output, native sharing or production lab receipt.

## 2026-11-24 — Middle and late game audit

A returning player played villages 9 to 60 and the daily village by touch, in Turkish, then fixed what was most likely to make a player stop. Screenshot paths are relative to the audit's `shots/deep-grapevine/` folder. That folder is outside the repo, in the session's temporary folder.

### How it was played

| Browser | By touch | Skipped with a save the game wrote (progress raised only) |
| --- | --- | --- |
| WebKit, iPhone 13, tr-TR (`play-webkit/`) | Villages 1–60 in order (`0002`–`0476`). The daily village three times (`0478`–`0501`). | Nothing. |
| Chromium, 360×640, tr-TR (`play-chromium/`) | Villages 1–9 (`0001`–`0042`), 31 (`0044`–`0048`), 46 (`0050`–`0053`), 60 (`0055`–`0069`). The daily village three times (`0071`–`0103`). | 10–30, 32–45 and 47–59. WebKit had cleared them by touch. |

A tap was a touchscreen tap at coordinates read from the last screenshot. The state hook and game functions were not used to choose moves. Some screenshots were looked at only in contact sheets of 4 to 16. The three daily "runs" in each browser are one village replayed with "Tekrar oyna". The game has one daily village per date and no endless mode. All 60 villages and every daily run were won. Two villages got 2 stars in WebKit, 45 and 59 (8 hops where 7 was possible).

### Findings, most likely to make a player quit first

| Rank | Finding | Screenshots (`play-webkit/` unless named) |
| --- | --- | --- |
| 1 | **Hidden count limits decide puzzles.** The count stays between one and three: a grump at one and an exaggerator at three change nothing. Villages 11, 32 and 43 need the first limit, and 17 and 41 need the second. Nothing on the board said so. The comic showed an "=" afterwards. At village 17 the player found no route until guessing the limit. | `0049`–`0053`, `0088`–`0094`, `0251`, `0309`, `0324` |
| 2 | **The parrot's teaching village (25) never shows what a parrot does.** The only route puts it right after the teller, so it repeats nothing. A parrot also repeats nothing after the teller in 43 and after a keeper in 58. | `0170`–`0174`, `0324`, `0449` |
| 3 | **The end of the game is flat.** Village 60's card has a dimmed "Hepsi bitti!" button that does nothing. Back on the menu, the big button says "46. köye git", although every village is open and two lack stars. Nothing points at the stars still missing. | `0474`–`0477`, `play-chromium/0069`, `0070` |
| 4 | **The first keeper villages are the same level three times.** In 47, 48 and 51 a keeper already holds the listener's news, so the level is "walk to her and deliver". Every hop before her is wasted. 46 is the teaching village and may be like that. | `0349`–`0364`, `0386`–`0395` |
| 5 | **New villagers after the opening appear with no lesson.** The shape swapper has a picture plate, but the hard-hat shaper (13), the colour swapper (16), the bow who refuses red (19, a 200 ms red X) and the sleepy villager (22) do not. They were learnt by trial and error. | `0060`–`0064`, `0083`–`0087`, `0109`–`0119`, `0139`–`0153` |
| 6 | **Refused taps are easy to miss.** A lane flashes red, or the route's end frowns, for well under a second. In WebKit, screenshots 300 ms after the tap often showed nothing. In Chromium the flash was caught. Chevrons are hard to read at phone size. The player misread a lane's direction 5 times. | `0244`, `0303`, `0322`, `0341`, `0387`–`0390`, `play-chromium/0046`, `0051` |
| 7 | **A green HUD tick when the listener cannot be reached.** The tick means "this news is right". In 49, 58 and 59 it showed while no legal hop led to the listener. | `0366`–`0371`, `0447`, `0459`–`0460` |
| 8 | **Easy late villages.** Village 20, 24, 31, 36 and 37 are solved in a few obvious hops. Gates and bells do nothing for the best route in 37, 40, 42, 44 and 57. | `0120`–`0127`, `0162`–`0169`, `0275`–`0279` |
| 9 | **The chapter marker is a number.** A snowflake "2" or leaf "3" appears under the top bar at a chapter's first village and leaves on the first tap. It reads like a counter. | `0242`, `0346`, `play-chromium/0050` |
| 10 | **The Next button moves.** It is at y≈452 when the comic is one row and y≈502 when it wraps. One mistap started a replay instead (village 20). | `0120`–`0122` |
| 11 | **The daily village gives nothing new on replay.** The same route wins again. The streak flame stays at 1. | `0486`–`0501` |
| 12 | Text: no English was seen. Turkish read naturally. The menu's recording notice breaks with a blank line in the middle of a sentence ("Kaydı" / blank / "duraklatma menüsünden"). | `0477`, `play-chromium/0001` |

Good villages, for keeping: 18, 28, 30, 34, 39, 40, 44, 50, 52, 55, 58, 60.

### What was fixed

| Finding | Change | Assertion that failed before and passes now |
| --- | --- | --- |
| 1, 2 Hidden count limits; the parrot with nothing to repeat | When the villager at the end of the route changed nothing because of a limit, the board shows the same plate as the swap: their picture, then the news before and after with "=". The screen-reader cue says why: "One is the least.", "Three is the most.", "Nothing to repeat: the one before changed nothing." (Turkish: "En az bir olur.", "En fazla üç olur.", "Tekrarlanacak bir şey yok …"). Levels 1–30 are frozen by the save, so the lesson is on the board, not in a new level. | `check.mjs` `lateGame`: levels 11, 17 and 25, cue text and plate ink |
| 5 Untaught shaper, colour swapper and bow | The hard-hat shaper and the colour swapper get the swap's plate (their badge, then before and after) and a cue sentence. A bow refusing red news sets the cue "Will not pass on red news." / "Kırmızı haberi iletmez." | `lateGame`: levels 13 and 16 cue and plate, level 19 cue |
| 3 Flat ending, menu pointing at 46 | After the last village, the menu's play button and the last card's button go to the first village still short of three stars: "Village 45 ★★★" / "45. köyde ★★★". On the menu that label uses a smaller font and does not wrap; the first wording ("45. köyde ★★★ al") wrapped onto two lines in the replay (`after-webkit/0087`). The last card's button was dimmed and dead; it is live while any village lacks stars, and says "Hepsi bitti!" only when none does. No save field was added: the goal is read from `best` and `opened`. | `lateGame`: with every village open and 45 and 59 at two stars, `#play` says 45 and starts 45; the card after 60 has a live button that starts 45; the save keeps its stars; the menu label is one line in Turkish and English (failed with 2 lines for both the first and the shorter wording before the font rule) |
| 4 Keeper levels 47, 48, 51 | `make-levels.mjs` skips a candidate village where a keeper starts out holding the listener's news (levels after 46), and searches 48 seeds for 47, 48 and 51. Level 47 aims at a 47% wanderer win rate, down from 55%, so it sits on the ramp. Only levels 47, 48 and 51 changed; saves keep stars by level number, so old stars for them still show. New shortest routes: 47 is 5 hops (was 4), 48 is 5, 51 is 5 (was 6), and each needs work after the keeper. | `bots.mjs` section 8: "no keeper starts with the listener's news" failed for 47, 48 and 51 |
| 9 Chapter marker | The banner at a chapter's first village shows the emblem and the chapter's name ("Kış", "Sonbahar") instead of a number. | None (a drawing change, checked on screen in the replay) |

The failing runs: `bots.mjs` printed `FAIL level 47/48/51: no keeper starts with the listener's news` before the generator change. For `check.mjs`, the new checks were run against the committed game in a scratch copy of `experiments/` (the repo was not touched by git) and failed with 15 misses; they pass on the changed game.

### Replay of the changed parts by touch

WebKit, iPhone 13, tr-TR, a fresh profile (`after-webkit/`). Progress was raised only on a save the game wrote after village 1 was won by touch.

| What changed | Seen on screen |
| --- | --- |
| Floor rule (village 11) | `0013`: after a −1 at one, the plate shows "−1", then red = red. Also seen in village 60 (`0077`, `0080`). |
| Cap rule (village 17) | `0019`: "+1", then three red squares = three red squares. Village won (`0021`). |
| Parrot with nothing to repeat (village 25) | `0024`: the parrot's badge, then yellow = yellow. Village won (`0027`). |
| Shaper (village 13) | `0032`: the hard-hat badge, then two stars → two squares. Won (`0033`). |
| Colour swapper (village 16) | `0036`: the swapper's badge, then blue stars → yellow stars. Won (`0045`) after one wrong delivery of my own (`0040`). |
| Chapter banners | `0048` "Kış" (village 31), `0051` "Sonbahar" (village 46). |
| Keeper villages 47, 48, 51 | 47 won in 5 hops (`0054`–`0060`): the keeper's blue star still needs the yellow painter. 48 won in 5 (`0061`–`0066`): a chain through both keepers, then the colour swapper and −1. 51 won in 5 (`0068`–`0073`). |
| End of the game | Village 60 won in 8 hops (`0075`–`0084`). The card's button reads "2. köyde ★★★ al" and is live (`0084`); it started village 2 (`0085`). The menu then pointed at village 2, but the label wrapped onto two lines (`0087`). That led to the shorter wording and the font rule above; after the fix, a fresh profile won village 1 and 60 by touch again: the card reads "2. köyde ★★★" (`0101`) and the menu label is one line (`0102`). |

What the replay showed was still weak:
- In 47 the two hops before the keeper are forced and do nothing that matters.
- In 51 the HUD tick turns green after −1 (`0071`), but the lane from −1 to the listener runs the other way, and the last hop through the yellow painter changes nothing ("=" on already-yellow news). Finding 7 is still present there.
- The bow's red-news cue is a screen-reader line only; the bow has no visible plate. It was not replayed by touch (the check covers the cue text).

### What was left, and why

| Finding | Why it was left |
| --- | --- |
| 6 Brief refusal feedback, hard-to-read lane chevrons | Feedback exists (flash, frown, shake). Making it longer or redrawing lanes needs a design choice across the whole game and the kit hint's placement rules; not attempted. |
| 7 Green tick while the listener is unreachable | The tick states a true fact (the news matches). Changing its meaning, or adding a reachability mark, is a design decision. Still seen in 51 after the retune. |
| 8 Easy late villages, decoy gates and bells | Levels 1–30 are frozen by a hash in `bots.mjs` and saves keep stars by level number. Of the later ones, 31, 36 and 37 teach a new villager and are meant to be easy. Decoys in 40–57 were not retuned. |
| 10 The Next button moves with the comic's height | Not changed. A fixed slot would change the result card layout that `check.mjs` already measures on three screens. |
| 11 The daily gives nothing new on replay | Design: one village per date. |
| 12 Blank line in the recording notice | Not investigated; likely the notice's layout, which is shared with other games. |
| Sleepy villager (22) has no plate | Not added: its rule (works once, then fades) needs a different picture from a before/after pair. |
| Keeper 47's wasted opening hops | The generator now rejects a keeper that already holds the answer, but not forced filler before her. |

### Not verified

- No Turkish speaker read the new strings ("En fazla üç olur.", "Her şekli bu şekle çevirir.", "45. köyde ★★★" and the rest).
- No person new to the game has seen the new plates. Whether a picture plate after the fact teaches the limit before a player is stuck is unknown.
- Chromium was played by touch only for villages 1–9, 31, 46 and 60 and the daily; 10–30, 32–45 and 47–59 there were skipped with raised progress. The replay of the changes was WebKit only.
- Many play screenshots were looked at in contact sheets, not one by one.
- The three daily runs per browser are one village replayed.
- No physical phone, sound, haptics or screen reader.
- The retuned 47, 48 and 51 were each played once, by the same player who had just read their source.

### Checks after all changes

| Check | Result |
| --- | --- |
| `bots.mjs` | All passed: 60/60 villages, 180/180 stars, chapter 3 ramp 45% / 30% / 17%. |
| `check.mjs` | ok on webkit, chromium, chromium 360x640, colour cues, chromium desktop 1280x800; English and Turkish screens ok on webkit-iphone13 and chromium-360x640. |
| `kit/check/phone.mjs grapevine` | grapevine and hint grapevine ok on webkit and chromium (before and after the changes). |

## 2026-11-24 — Open items after the audits

The items the middle and late game audit left open (its findings 6, 7, 8, 10, 11, the sleepy plate and keeper 47's opening).

### What changed, and the check that covers it

Every check below was run against the code from before this section (a copy of the old directory with the new `check.mjs` and `bots.mjs`) and failed there.

| Change | Why | Check |
| --- | --- | --- |
| A refused touch lasts 1.4 s (`REFUSE_TICKS`), with a `refusal` record in `grapevineState()`. A lane the other way throbs red with a no-entry sign in its middle; a shut gate throbs red and its barrier rattles; a tap away from the vine's end rings, in dashed gold, every villager the vine can go on to; the bow and a sleepy villager who went home shake for the same time. Each has a one-line screen-reader cue. | The old flash was about 0.4 s, often under the thumb. | `check.mjs` open items: on 31, 0.7 s after a tap against the lane the refusal is still on and the no-entry sign is drawn; 0.7 s after a far tap both exits are ringed. |
| A one-way lane is a big yellow arrowhead with a dark outline just short of the villager it leads to, and small chevrons in the middle. Nothing yellow sits at the end it comes from. Under reduced motion the chevrons stand still. | The auditor misread a lane five times; the old double chevrons ran the full length and only read when moving. Shape and position carry the direction, so it reads in a still frame and without colour. | Open items, reduced motion on 31: yellow arrow ink next to the villager each lane leads to, none next to the one it comes from. |
| The top bar has three pictures: arrow (not yet), an equals sign in a dashed pale frame (the news is right, but the listener cannot be reached from here), green tick in a green pill (right, and the route ends at the listener or one more hop gets there). When ready, a gold ring also pulses around the listener. `right` and `deliver` are in `grapevineState()`. | 49, 58 and 59 showed the tick when no legal hop reached the listener. | Open items: a searched route on 49 with the right news and no hop to the listener shows no green tick; one hop short of the best route shows it. |
| Picture plates for the bow (her badge, the red news, a no-entry sign) and the sleepy villager (badge, the villager awake, then dim under the moon). The bow plate and an "asleep" plate show after the refusal and stay until the route changes; the sleepy plate shows while a sleepy villager ends the route, unless the villager is a swapper, shaper or colour swapper or changed nothing, whose own plates win. | The bow lesson was screen-reader text only and the sleepy villager had none. | Open items: plate ink and cue on the 19 bow refusal, plate ending in the no-entry sign; plate and cue at the end of a route on 22 and after a drag back to her. |
| From chapter 2 on, `make-levels.mjs` rejects a village with a decoy (`sim.js decoys`: a bell, keeper, parrot, bow or sleepy flag that, made plain, leaves the shortest length, the number of shortest routes and the number of routes up to two hops longer all unchanged; the same for a gate made a plain path) or with two or more forced opening hops that do not shape the news (`sim.js filler`). Only villages that fail are made again; the others are made exactly as before. Remade: 35, 37, 38, 39, 40, 41, 42, 43, 44, 45, 47, 52, 53, 54, 56, 57, 58, 59, 60. 37, 45 and 52 then took the next best seed (`AVOID`) because the first strict pick left the first-time hint no clear spot on a 360 x 640 phone (`check.mjs` asserts this on 52). Rerunning `make-levels.mjs` gives a byte-identical `levels.js`. | The audit found decoy bells and gates in 37, 40, 42, 44 and 57, and forced filler in 47. | `bots.mjs` 9: no decoys and no forced filler on 31–60 (fails on 19 old villages). The chapter ramps still pass: chapter 2 52% / 34% / 20%, chapter 3 47% / 34% / 17%. |
| After a daily village, the result card shows the last seven days (weekday, stars, today outlined, the day played ringed); a tap plays that day. Next opens the newest unsolved day: "Yesterday's village", then a weekday's village; "New village tomorrow" when none is left. A village solved after its day goes to a new save field `dailyLate` (best stars per date), so `daily` and the streak still count only days played on the day; `dailyHops` takes both. A route in progress on an earlier day survives a reload. | Replaying the daily gave nothing new. | Open items: after today's daily the week has seven days and Next says yesterday; Next starts yesterday's village; its solve writes `dailyLate`, leaves `daily`, the streak and the old fields alone and shows pale stars in the week; a week cell opens its day. |
| The result card fills the screen: the story scrolls in the middle and Next, Again and Menu sit at the bottom. | Next moved between two heights and caused a mistap. | Open items: Next's top is within 1 px on today's and yesterday's daily cards and the cards of 1, 40 (two strip rows) and 45 (chapter line). English and Turkish screens: the same for 1, the daily, 40, 45 and 60 on iPhone 13 and on 360 x 640. On the old code Next sat at 510, 560 and 573 px. |

New strings, English and Turkish: `sleepy`, `asleep`, `oneWay`, `gateShut`, `notNext`, `fewestOn`, `week`, `yesterday`, `dayVillage`.

### Decisions

- "Special" means bells, keepers, parrots, bows, the sleepy flag and gates; one-way lanes are not tested as decoys. "Matters to a tempting wrong route" is read as: making it plain changes the number of routes up to two hops past the shortest.
- Six villages the audit had listed as good for keeping were remade because they held a decoy by this test: 39, 40, 44, 52, 58 and 60. Saved stars stay with the level number, so a player who had three stars on an old 40 keeps them for the new 40.
- A village from an earlier day does not count for the streak: a late solve is catching up, not playing on the day.
- The menu's daily button still opens today's village; the week is reached from a daily result.

### Played by touch

`page.touchscreen.tap` in WebKit (iPhone 13) and Chromium (360 x 640), locale tr-TR, reading the screenshots: the refusal against a lane on 31 and a far tap (the no-entry sign, the red lane and the ringed exits still shown about 0.7 s later, gone by 1.5 s; the Turkish cue), the "=" and the ready tick on 49 then winning 49, the bow plate on 19, the sleepy plate on 22, wins on the remade 37 and 47 (three stars each), today's daily, then yesterday's from Next ("Dünün köyü"), then the week and "Pazar köyü", and wins on 40 and 45 with Next at the same height on all four cards (516 px on Chromium, 540 px on WebKit).

### Still open

- The first-time hint covers a villager on 32 and 54 on a 360 x 640 phone (true before this change too; only 52 is asserted). It shows only to a player with no save who opens a late village by link.
- The menu has no way into the week without solving today's village first.
- The ringed exits after a far tap are drawn for any refused tap off the vine's end, including on the teller's first move; whether that is too busy on crowded boards was not judged by a player.
- Finding 12 (the blank line in the recording notice) was not in this round.

### Not verified

- No Turkish speaker read the new strings.
- No person new to the game has seen the new lanes, refusals, plates or the week. The lane reading was checked only by pixels and by this player's eye.
- The decoy test is a proxy: it counts routes; it does not measure whether a player is tempted.
- The remade villages were each won once by touch (37 and 47) or by the checks; the others were not played by a person.
- No physical phone, sound, haptics or screen reader. The 1.4 s refusal was not tried with a real thumb.

### Checks after all changes

| Check | Result |
| --- | --- |
| `bots.mjs` | All passed, including the new section 9; chapter 2 ramp 52% / 34% / 20%, chapter 3 47% / 34% / 17%. |
| `check.mjs` | ok on webkit, chromium, chromium 360x640, colour cues, chromium desktop 1280x800; English and Turkish screens ok on webkit-iphone13 and chromium-360x640. |
| `kit/check/phone.mjs grapevine` | grapevine and hint grapevine ok on webkit and chromium. |

## 2026-11-24 — Second cold play

A first-time player who reads no English, by touch only (`page.touchscreen.tap` at points picked from screenshots, a screenshot after every action), locale tr-TR, empty save: WebKit with the iPhone 13 profile and Chromium at 360 x 640. The source and these notes were read only after the play. The play screenshots (named in the tables below) were deleted by mistake during the scratch-folder cleanup; only their names and the notes taken while playing remain. What could be shown again was re-shot from a copy of the old code and from the new code (`old-webkit-*` and `new-webkit-*` in the session scratch folder `shots/cold2-grapevine/`, outside the repo), and every fixed finding also has a `check.mjs` assertion that fails on the old copy.

### How it was played

- WebKit: villages 1–44 all won by touch (2 stars on 28, 29, 30, 40, 44; 3 on the rest), losses on 5, 8 and 44, today's daily, then yesterday's, a Wednesday and a Sunday from the week strip, pause, the language button both ways, the share card, a reload in the middle of 9 (it came back paused with the route), the locked Winter tab. Village 45 was not won by touch in three tries (see finding 2).
- Chromium 360 x 640: villages 1–3, a loss on 2, a reload in the middle of 3 (restored), pause, the menu, the daily board.
- Remade villages won cold by touch: 35 (after four tries, see finding 2), 38, 39, 41, 42, 43 (3 stars each), 40 and 44 (2 stars). 38, 41, 42 and 43 felt fair and quick; 44 felt like a real puzzle and the loss there was mine; 35 and 45 were lost to the lanes, not to the puzzle.

### Did the picture plates teach each new piece before it cost a village?

| Piece | First met | Taught before it cost a try? |
| --- | --- | --- |
| Shaper (hard hat) | 13 | Yes: the before-and-after plate. |
| Colour swapper (top hat) | 16 | Yes, though the dots on its badge are small. |
| Bow (refuses red) | 19 | No: the badge's no-entry sign read as "does nothing"; learned from the refusal plate (`webkit-140-l19a`). Known. |
| Sleepy villager | 22 | Partly: the moon plate shows once they end a route. |
| Parrot | 25 | No: on 25 it follows the teller and copies nothing; learned by trying on 26 (`webkit-195-l26a`). Known; 1–30 are frozen. |
| One-way lane | 31 | Yes on 31–34. On 35 and 45 no: the arrowhead was under a villager (finding 2). |
| Bell and gate | 36 | Yes: the bell-gate badge. That one bell turns every gate was learned on 39. |
| Keeper | 46 | Not judged cold: 45 was not won cold, and 46 was played by touch only after reading the source. Then her badge (swap arrows and the news she holds, updated after the swap) read clearly. |
| Count limits (1 and 3) | 11, 17 | The floor at 1 was seen on 11; the cap at 3 is first needed on 17 and only shown after it happens (`webkit-120-l17c`). Known. |

### Findings, most harmful first

| # | Finding | Evidence | Status |
| --- | --- | --- | --- |
| 1 | After a wrong delivery a round reset arrow sits beside the teller. It looks like a button and a tap on it did nothing, on both browsers. Only a tap on the teller restarts. Met on the first loss of every new player. | `webkit-024-l8undo2`, `chromium-009-c2undo` (lost); re-shot `old-webkit-005-l2-tap-reset-symbol` (tapped, still lost) | Fixed |
| 2 | A lane's yellow arrowhead can sit under a villager's raised arms, hat or badge, so the lane is unreadable. On 35 two lanes were misread (four tries); on 45 the parrot→swapper lane was invisible, so the solution looked impossible. The pixel check found heads hidden or on a badge on 34, 35, 45 (two lanes), 56, 59 and 60. | `webkit-266-go35`, `webkit-283-l35g`, `webkit-368-l45b` (lost); re-shot `old-webkit-007-l35`, `old-webkit-009-l45` | Fixed |
| 3 | The daily button opens from the first screen, before village 1, and its tier-0 village uses pieces a new player has not met (sleepy, swappers, the bow, the parrot). | `chromium-017-cdaily`, `webkit-038-daily` (lost); re-shot `new-chromium-007-fresh-daily` (empty save, first tap on the daily: sleepy +1, two shape swappers) | Left |
| 4 | The menu gives no way into the week (known open item). | — | Partly fixed: once today is solved the button goes on to the week. Before today is solved there is still no way in from the menu. |
| 5 | A tap on a villager already on the route that cannot be entered again (a sleepy villager who went home) cuts the route back to them without the refusal plate. On 45 this silently undid two hops. | `webkit-376-l45c` | Left |
| 6 | "26. köye git" broke onto two lines beside "Günün köyü ★★★" on the iPhone 13. | `webkit-191-go26` | Fixed |
| 7 | The win tick in the top bar overlaps the row of step dots on long routes and the daily. | `webkit-051-dailywin`, `webkit-163-l21` | Left |
| 8 | A road that runs close behind a villager seemed to connect to it (40). | `webkit-317-l40` | Not a bug: every road clears every other villager by at least 2.5 R on both screen sizes (computed from `levels.js` and the layout). My misreading. |
| 9 | After winning 25, Next seemed to land on the menu. | `webkit-202-go27` | Not reproduced: Next always calls `begin(index + 1)`; most likely my tap hit Menu. |

Good, to keep: the loss feedback (rejected bubble, ringed teller), the restore after reload, the chapter lock showing "30 ✓ → 🔓", the instant language switch, no English on any Turkish screen seen.

### What was fixed, and the assertion for each

Each new assertion was run on a copy of the code from before this section (`check.mjs webkit`) and failed there; the copy's own reset assertion was disabled for a second run so that the later sections could run.

| Change | Assertion (`check.mjs`) | On the old code |
| --- | --- | --- |
| The reset symbol is a button: after a wrong delivery a tap within 24 px of it (and not on another villager) restarts from the teller. One function, `resetSpot()`, places both the drawing and the target. | Board feedback: a second wrong delivery on 2, a tap on the symbol (outside the teller's own touch circle, its 44 px target on screen) leaves `result` null and the route at the teller. | `a tap on the reset symbol starts again (wrong, 0,2,1)` |
| Lane arrowheads are drawn after the villagers (`laneHead`); the chevrons stay under them. A lane that comes in from below would put its head on the badge, so its tip moves back along the lane until it clears the badge (`laneBack`); on 35 and 45 such a head now sits just above the villager the lane leaves. A lane too short to clear the badge would keep its head by the villager, over the badge; there is none on the phones the check uses. | Open items, reduced motion: on every village 31–60 with a lane, yellow ink in the middle of each arrowhead where `laneBack` puts it, and no lane too short for its head to clear the badge. The level-31 assertion (arrow ink at 1.4 R before the villager) is unchanged and still passes. | `34:0→3 35:3→7 45:8→2 45:8→6 56:0→5 59:2→3 60:0→6` hidden or on a badge |
| With today's daily solved, the menu's daily button opens the newest unsolved day of the week and shows "→ weekday" under its stars; its spoken label adds "Yesterday's village" or the weekday's village (existing strings). With every day solved it opens today's as before. No new strings. | Open items: with today and yesterday solved, the button reads "→ (day 2's weekday)" and opens day 2; that village is then solved and its card joins the Next-height check. | `(★★★)` and today's date |
| The start button does not wrap (`white-space: nowrap`, font 16–21 px); the daily button gives way instead. | English and Turkish screens, both phones: with village 26 next and today's daily solved, `#play` is one line and fits; the screen passes the existing fit check. | `tr: the start button is one line ({"text":"26. köye git", ... "lines":2})` |

This reverses the decision of the open-items round that the menu's daily button always opens today's village (Builder: the week was the only part of the daily a player could not find).

### Replay of the changed parts by touch

Not cold any more. WebKit (iPhone 13) and Chromium (360 x 640), tr-TR, touch taps at points from the screenshots:

- Village 2, a wrong painter, then a tap on the reset symbol: the route went back to the teller with the listener ringed, on both (re-shot: `new-webkit-005-l2-tap-reset-symbol`).
- Village 35: all four arrowheads in view, none on a badge (re-shot: `new-webkit-007-l35`). Village 45: the parrot→swapper head now shows above the parrot (re-shot: `new-webkit-009-l45`); 45 was then won with the solver's route (3 stars) and 46 by reading the keeper's badge (she shows the news she holds and swaps it; after the swap her badge holds the teller's news): 3 stars.
- Today's daily (tier 3, with a keeper) won by touch; the menu then showed "Günün köyü ★★★ → Pzt" and the button opened Monday's village (screenshots lost). The first try put "· → Pzt" alone on the second line; no-break spaces now keep "★★★ → Pzt" together.
- The start button on one line in Turkish at 360 x 640 beside a solved daily: `chromium-360x640-tr-menu-26-daily-solved.png` from `check.mjs`.

### What was left, and why

- Finding 3 (beginner daily): fixing it changes which village every new player gets on a date and needs a tier below tier 0, which `dailyTier` saves by index; not done in this round. Builder: hold the daily button back until village 13, or add a beginner spec as a new tier index chosen while `opened` is under 13.
- Finding 4, the rest: before today is solved, the week is still reached only from a daily result.
- On 59 the 2→3 lane is short: its head, moved off the painter's badge, now sits on the yellow hard hat of the shaper the lane leaves; the dark outline keeps it readable, but it is the weakest head in the game (`new-webkit-004-l59`). 41's heads are clear (`new-webkit-002-l41`).
- Finding 5: cutting the route back on a tap is how a route is edited; telling a deliberate cut from a mistaken re-entry needs a design decision.
- Finding 7: cosmetic; not attempted.
- Known items not touched: the parrot's teaching village 25 (1–30 are frozen by hash), the cap at 3 shown only after 17, the hint covering a villager on 32 and 54 at 360 x 640.

### Not verified

- 45 and 46 were won by touch only after reading the solver's route and the source, so there is no cold verdict on 45 or on the keeper.
- Chromium cold play covered villages 1–3, not 4–10; the share card, the language button and the daily result with its week were played cold only in WebKit. The new daily-button behaviour was replayed by touch in WebKit only (`check.mjs` covers it in both engines).
- The reset target was checked by computation on all 60 villages at 390 x 664 and 360 x 640: its 44 px circle is on screen and at least 49 px clear of every other villager's touch circle. The assertion taps it on village 2 only.
- Taps were sent one at a time with 1.3 s between them; no drag was tried by touch, and no fast tapping.
- No Turkish speaker, physical phone, sound or screen reader.
- Whether the arrowheads drawn over villagers hide anything that matters was judged only by eye, on 35, 41, 45 and 59.
- The start button is now narrower than the daily button once today is solved (`chromium-360x640-tr-menu-26-daily-solved`); whether that demotes the main action was not judged by a player.

### Checks after all changes

Each run alone.

| Check | Result |
| --- | --- |
| `bots.mjs` | All passed. No level, generator or daily spec changed; the tables are the same as before this section (chapter 2 ramp 52% / 34% / 20%, chapter 3 47% / 34% / 17%, random bot 43.8%). |
| `check.mjs` | ok on webkit, chromium, chromium 360x640, colour cues, chromium desktop 1280x800; English and Turkish screens ok on webkit-iphone13 and chromium-360x640. |
| `kit/check/phone.mjs grapevine` | grapevine and hint grapevine ok on webkit and chromium. |

## 2026-11-24 — Open items of the second cold play

Three items the second cold play left open (findings 3, 5 and 7 there). Only `index.html`, `check.mjs` and these notes changed; `sim.js`, `levels.js` and the daily specs did not, so every date still gives everyone the same village.

### What changed

| Item | Change | Assertion (`check.mjs`) | On the old code |
| --- | --- | --- | --- |
| Beginner daily (finding 3) | The menu's daily button is locked until the player has cleared village 25. 25 is worked out in the page (`DAILY_AT`) as the latest first village of any piece a tier-0 daily can hold: `DAILY_TIERS[0].kinds` plus the sleepy villager (its spec allows one). First villages by code kind: `paint` 1, `honest` 3, `more` 4, `less` 7, `swap` 10, `carve` 13 (the shaper), `flip` 16 (the colour swapper), `timid` 19 (the bow), sleepy (`once`) 22, `parrot` 25. This replaces the village 13 the previous section proposed: by 13 a player has not met the colour swapper, the bow, the sleepy villager or the parrot, and a tier-0 daily can hold all four. "Cleared 25" is `save.opened > 25`, the rule the level grid uses. A save with any entry in `daily` or `dailyLate` keeps the button open. Locked look: dimmed (opacity .5), dashed border, "🔒 25" under the name; spoken label "Daily village · Finish village 25 to unlock this." (existing `unlock` string, no new words). A tap stays on the menu, plays a low tone (130 Hz; the tap starts the audio context if it is the first) and nudges the Play button (a scale pulse; a gold ring pulse under reduced motion); it pins no daily tier. No storage change. | `secondColdPlay`: the derived number is 25; a new save is locked, dimmed with 🔒 and 25; a tap stays on the menu, nudges Play, sends a tone at or under 200 Hz to a live audio context (`lastTone`, check-only state like `dailyNudges`) and stores no `dailyTier`; a save that cleared 24 is still locked; one that cleared 25 opens the daily; a save with only a `dailyLate` or only a `daily` entry is open. | 8 misses: the tap opened the daily and pinned today's tier. |
| Cut cue (finding 5) | A tap on a villager already on the route who cannot be entered again cuts the route back to them, as before; now, on every such cut (a sleepy villager who went home or any other villager the route cannot go on to), the cut-off hops are drawn in pale blue with a dark edge and shrink back into that villager while a ring closes on them (0.67 s, `CUT_TICKS` 40). The villager bounces. Under reduced motion the hops and ring stay put and fade. No sentence. | `secondColdPlay`: on village 23 the route passes the sleepy villager and goes three hops on; a tap on them cuts it back, `cut` names them, pale-blue ink shows on the cut-off hop and on the ring on the side away from that hop, and both are gone 1.2 s later. The check ends by clearing the save, so the checks after it start empty as before. | 4 misses (no cue, no ink). |
| Win tick (finding 7) | The tick on the result card moved out of the card's scrolling story to an absolute place over the top bar's own tick (15 px below the safe top), and the story starts 72 px down the card, below the hop dots (their row ends 75 px below the safe top). One function, `hopDots()`, places the dots for the top bar and the state hook. The scroll area is now 453 px high on 390 x 664 and 429 px on 360 x 640; on the cards measured (Turkish, the tier-3 daily and villages 1, 21, 48 and 60 on both phones) the content did not overflow, so nothing scrolls. The spare room on the 360 x 640 tier-3 daily card is about 16 px, computed from the old layout's measurements, not measured. | `tickClear`: after the daily and village 40 in `chapters()` (iPhone 13, Pixel 7, 360 x 640) and after the daily win in English and Turkish (`localizedScreens`, iPhone 13 and 360 x 640): the tick's box and the dot row do not meet, and the story starts below the dots. | `en daily: the win tick clears the hop dots` (tick 46–82 px, dots 65–75 px). |

Old-code runs (`check.mjs` in full, both engines) used a copy of the game from before this section with the new `check.mjs` and one read-only addition (`hopDots` in `grapevineState`), so the tick assertion failed on measured overlap, not on a missing field.

Existing checks that opened the daily from a fresh save now start from a save that has cleared 25, and nothing was loosened: the hint loop in `chapters()` seeds best 1–25 and `opened: 26` before the daily; `run()` keeps its own progress and fills best 4–25 and `opened: 26` after the level-14 "left" run, before the reload and the daily. Checks whose saves already had `opened` 31 or more or a daily entry are unchanged.

### Replay by touch

WebKit (iPhone 13) and Chromium (360 x 640), tr-TR, `page.touchscreen.tap` at points from the screenshots and the state hook:

- Empty save: the daily button reads "☀ Günün köyü 🔒 25", dimmed and dashed (`chromium-02-locked-tap`, `webkit-02-locked-tap`); a tap left the menu up, the Play button pulsed, the tone asked for was 130 Hz.
- A save that cleared 24: the daily still locked; "25. köye git" played and won (3 stars) by touch; back on the menu the daily was open and its tap opened today's village, won by touch (3 stars, 7 hops). The win card shows the tick in the top bar above the dots (`webkit-07-daily-win`).
- Village 23: the route through the sleepy villager and three hops on, then a tap on her: the hops shrank back into her with a closing ring (`webkit-09-l23-cut-120ms`, `chromium-09-l23-cut-120ms`); the cue was gone within a second; 23 was then won by touch (3 stars), the win tick above the dots (`chromium-12-l23-win`).
- The whole replay ran twice, the second time on the final code; both runs as above, no page errors.

Screenshots: session scratch folder `shots/fix-grapevine/touch/` (outside the repo).

### What is still open

- The parrot is taught on 25 but the earlier cold play learned it on 26 (25's plate copies nothing); the lock counts 25 as taught. 1–30 are frozen, so not touched.
- Before 25 nothing opens a daily: not the menu, not a `?seed` or `?tier` link (those set the seed or tier, the button still opens it), and the week is only on a daily result.
- Read from the code, not tested: a save that opened a daily but has no daily result, with a daily route kept in the browser history, still restores that route on reload, because the lock is on the button only.
- The cut-off hops are drawn over the villagers between; on village 23 the line crosses the painter's face for half a second.

### Not verified

- Sound: the tone was checked as the pitch asked for (`lastTone`), not heard.
- The reduced-motion versions of the nudge and the cut cue were not looked at.
- No player has judged whether "🔒 25" says "finish village 25"; the spoken label says it.
- No Turkish speaker, physical phone or screen reader.

### Checks after all changes

Each run alone.

| Check | Result |
| --- | --- |
| `bots.mjs` | All passed. Output identical to the run before this section except the wall-clock columns (`slowestMs` of the daily tiers and the total seconds); every level, ramp and daily row is the same. |
| `check.mjs` | ok on webkit, chromium, chromium 360x640, colour cues, chromium desktop 1280x800; English and Turkish screens ok on webkit-iphone13 and chromium-360x640. |
| `kit/check/phone.mjs grapevine` | grapevine and hint grapevine ok on webkit and chromium. |

## 2026-11-29 — Hub refresh: harder villages on one gradient, options, small-games link

The game moves into the small-games collection. The bar: understood in ten seconds, a real decision with a cost in
the first minute, comfortably hard soon and changing, every action answered with sound and motion.

### Evidence before the change

- People's play records (private, mined by the lead; no ids here): 4 players, 25 runs, about 5 minutes in all,
  23 solved and 2 left, median run 9.8 s. One player went 1 to 18 in order at about 3 to 15 s and one send per level,
  then spent 49 s on level 18 (a 12-hop route, one star), replayed 16 and 17 and left 18. Nobody reached chapter 2.
- A new scripted player, `greedy` in sim.js, takes the legal next step that brings the news closest to what the
  listener wants and goes to the listener when it is right (one send). On the old villages it won 100% of levels 4 to
  10, 12 to 14, 17, 22, 24 and 26. A player who only looks one step ahead did not need a plan. That matches the
  records: too easy for too long.
- First play at 390x844 (chromium): level 1 teaches by itself (blue token, a painter in a red hat, a pointing hand,
  the listener thinking red; two taps, about 5 s). Two faults: the recording notice broke into "Turn recording /
  (blank line) / off in the pause menu", and after 3 s the kit's generic drag hint appeared beside level 1's own
  pointing hand, with dots that point at nothing in the village.

### Pass lines (written before the slice)

- bots.mjs: from level 8 on, leaving out hand-made lessons, random routing (three sends) wins at most 30% of any
  level (40% on the first level of a new idea), the one-step player wins at most 25% of any level, and random routing
  averages under 20% over levels 4 to 60. Each check fails on the old levels.js.
- Every generated level (4 to 60, not only chapter 2 on) has no decoy villager and no forced filler; the parrot's
  levels show a parrot copying a real change on the best route.
- The sawtooth holds: each group no easier than the one before (5 points), breathers at most 25 points easier.
- Level 1 is still solved by two taps inside 20 s with no reading; no kit hint on level 1.
- Options panel fits the pause card at 320x568 with 44 px targets; Turkish strings fit.
- ?from=small shows "‹ Small games" on the menu and end cards; without it, no link.

### What changed

- **Villages.** Levels 4 to 60 were picked again by make-levels.mjs on one gradient from kit/curve.js:
  `D(n) = relief(grade(max(0, n-3), 6), { minus: 0.35 on the first level of each idea })`, the random-routing aim
  `toward(0.45, 0.04, D, 1.5)` and the one-step cap `toward(0.6, 0, D, 2.2)`. 72 seeds per level; the pick is the
  village nearest the aim, with a penalty for beating the cap. Every generated level must be tight (no decoys, no
  filler) and the base `maxMin` dropped from 4 to 3 hops of slack. Slots, kinds, names, chapters and the three
  hand-made lessons (and 31, 36, 46) are unchanged. Run time 2 min 20 s.
- **Saved stars.** Stars are keyed by level number in `grapevine-save`, as before. The format is unchanged, so old
  saves load; a returning player's stars on levels 4 to 60 now stand on the new village with that number, and
  `opened` still opens the same levels. Decided: accept this rather than add a second key; the stars stay earned.
- **Options** (kit/settings.js, pause card, recorded in `rec.start` with `snapshot()`):
  - `pace` calm / **normal** / quick: 24 / 18 / 10 ticks per hop at 60 Hz (0.40 / 0.30 / 0.17 s). Normal is the old speed.
  - `hints` after 1 miss / **after 3 misses** / never: when the hint button appears. 3 is the old rule.
  - `marks` **soft** / bold / off: the colour-blind marks on tokens. Soft is the old look.
- **Juice.** The flying token leaves a spark trail; when a villager changes the news, the old token pops off with a
  ring in the new colour; the listener sends two rings out on a win. Reduced motion turns off the sparks.
- **Small games.** kit/home.js wraps the recorder: with ?from=small the menu and end cards show "‹ Small games",
  and a solved level reports outcome `won` (was `solved`) so the hub counts it.
- **First seconds.** The recording notice is one line with a 44 px link; level 1 shows only its own pointing hand.

### Bot results after the change (`node bots.mjs`, 1.9 s, all checks pass)

| | old levels | new levels |
| --- | --- | --- |
| random routing, all 60 levels (three sends) | 43.8%, 1.07 stars/attempt | 20.7%, 0.56 stars/attempt |
| random routing, levels 4 to 60 mean | | 13% |
| one-step player wins, levels 8 to 60 (50 levels) | 100% on most of 4 to 26 | on 2 of 50 levels (10 at 20%, 12 at 6%) |
| solver | 60/60, 180 stars | 60/60, 180 stars |
| do-nothing | 0/60 | 0/60 |
| ramp ch1 by group 4-6 … 28-30, breather left out | | 33 20 14 16 13 8 11 9 8 |
| ramp ch2 / ch3 by group, breather left out | | 11 7 6 / 4 6 6 |
| ramp ch1 by group, all levels (old table's measure) | 70 60 57 51 47 38 33 21 24 | 36 28 14 18 13 11 10 15 8 |

The measurement can fail: run on the old levels.js, the new checks give 86 failures (levels 8 to 26 won by the
one-step player, chapter starts 50 points easier than the chapter before, decoy timid, sleepy and parrot villagers
in 20 to 30, forced filler on 29).

Shortest routes now run 3 to 5 hops in levels 4 to 19 and 6 to 8 from level 20; the old curve had 12-hop routes by 18.

### Tried and dropped

- A neighbour-median ramp check over every level: it fights the sawtooth on purpose (each new idea starts with a
  breather), so breathers are checked against the group before instead.
- Holding levels 1 to 30 unchanged by hash (the old rule, so saved stars meant the same village): the records say
  those levels were the problem; keeping them would keep the game too easy where people actually play.
- Group averages that include the breather: level 25's breather alone made its group look easier than the sleepy
  levels before it. The averages now leave breathers out (they have their own bound). This bound, the warm-up bound
  (levels 4 to 7 under 50%) and the breather cap (40%) were set after seeing the bot output, not before.
- A fourth chapter with a second listener, and an endless generated mode under a new key: not built this round. The
  level count stays 60; the daily village is the only source of new villages.

### Known weaknesses

- Levels 4 and 5 are both near 45% random wins (the warm-up); 5 is not harder than 4.
- The late game sits at 5 to 8% random wins with 7-hop shortest routes; no person has played it.

### Not verified

- No person has played the new villages. Times per level are the bots' and mine, not players'.
- The late-game curve (5 to 8% random wins) was tuned against bots only; whether a person finds levels 40 to 60
  comfortably hard or unfair is open.

### Checks after all changes

- `node bots.mjs`: all checks pass (3 s; longer when the machine is busy).
- `check.mjs chromium` and `check.mjs webkit`: pass. New: `hubRefresh` (the small-games link only with ?from=small,
  44 px, on the menu and the end card; `hub:results` counts the win; the three options and their defaults; hints after
  1 miss brings the button after one wrong send; calm news takes longer than quick news). Changed: the swap, grump,
  exaggerator and parrot board-feedback tests now find their case in the shipped villages (`draftWhere`) instead of
  naming a hop of the old levels; level 1 asserts no kit hint; the run outcome is `won`.
- `kit/check/phone.mjs grapevine`: pass on webkit and chromium; the hint check starts on level 2, since level 1 has its own finger.
- `node --test scripts/*.test.mjs`: 134 of 140 pass; the 6 failures need games/ (absent in this sparse clone) and fail on origin/main too.
- Driven by hand in Playwright (chromium, pointer taps): levels 1 to 5 solved by taps at 320x568 and 1280x720; 390x844 level 1 by two taps, the spark trail and the
  pop-off ring mid-flight, the win rings and end card with "‹ Small games"; levels 4 and 8 read as one real choice
  each (8: the grump before the painter, or the count comes out wrong); 320x568 pause card in English and Turkish
  fits without scrolling (558 of 568 px) after shortening the hint labels; 1280x720 level 20; turning the phone to
  844x390 mid-level keeps the board.

### Codex review (read-only, second model family) and what changed

Ran once on commit 743cf4a0 with the lens "first ten seconds comprehension and puzzle quality". Fixed:

- Pause and resume showed the hint button after three misses whatever the `hints` option said (and hid it after one
  miss). One rule now, `hintDue()`, for both places; check.mjs pauses and resumes under "1 miss" and "never".
- After a full hint the route ends at the listener and a tap there did nothing (old bug). The tap now sends on
  release; check.mjs draws the whole route with the bulb and taps the listener.
- "The new villager acts" was proved by a nonzero operation id: level 26's parrot painted blue on blue, level 7's
  grump took one away from one. make-levels.mjs (`mustActs`) and bots.mjs now require that a villager of the level's
  kind changes the news on the best route, for more, less, swap, carve, flip and parrot. Levels 7, 12 and 26 were
  picked again; 13, 25 and 26 look at 400 seeds (13 now 19% against an aim of 20%; 25 still 26% against 11%).
- Bold colour marks also mark the small pieces in keeper badges (threshold 2.2 px instead of 3.5 px).
- A draft kept in the tab's history now names its village, so a draft from before the re-pick is not restored onto
  a different village.
- Reduced motion: the change ring and the win rings fade in place instead of growing.
- make-levels.mjs is reproducible: a second run before these fixes gave a byte-identical levels.js.

Left, with reasons:

- Level 1 teaches where to tap more than what the news is; Codex suggests one line of on-board text. The brief asks
  for almost no reading; the level is solved in two taps and the end card's strip shows the change. Open for a
  person's play.
- A one-step player that also skips visible dead ends wins levels 11, 12, 25, 33 and 34. Not added as a bound.
- Levels 9 and 20 to 24 need a revisit, and the board keeps only a villager's latest token; level 48 walks one lane
  twice. A per-visit receipt on the board is a bigger UI change; not built.
- Level 22: tapping a sleeping villager already on the route cuts the route back; dragging onto them explains the
  rule. Old behaviour, not changed.
- The random bot's "three sends" includes walks that never reach the listener, so its rate is a routing benchmark,
  not a model of a person.

## 2026-11-29 — More villages: an endless run after level 60

The owner asked for more content: 60 fixed villages and one daily a day run out once a player clears them.

### Pass lines (written after the generator prototype, before the page code)

- Village n is the daily generator's board (`DAILY_TIERS[tier]`) seeded by n and the tier; the same n and tier give
  the same village everywhere (bots: twice, byte for byte).
- The curve goes on from level 60 (7-hop shortest route, 9 villagers, about 4% random wins, the one-step player 0%):
  villages 1 to 10 are no shorter on average than level 60; in blocks of 20 the mean shortest route never falls by more
  than 0.25 hops and the last block is at least 0.5 hops longer than the first; random wins fall from the first block
  to the last. A flat generator (village 1's spec for every n) must fail this test.
- Every village: solvable with 3 stars by the solver; the do-nothing bot and every straight path lose; the one-step
  player wins at most 10% (200 tries); at most 5% fall back to the plain daily village. Villages 500, 2000 and 100000
  generate and are as long as villages 41 to 60. Slowest village under 1.5 s in Node.
- Unlocks with the daily (after village 25). Progress in a new key, `grapevine-more`; `grapevine-save` byte-identical
  after More play. Score: villages solved in a row, each the first time, without a hint; best run kept.
- Each win recorded as run `more-<n>`, outcome `won`; leaving recorded as `left`.
- Menu at 320x568, 390x844 and 1280x720: the new button fits without scrolling the menu off the grid; English and
  Turkish.

### What changed

- **sim.js** `moreSpec(n, tier)`, `moreSeed(n, tier)`, `moreVillage(n, tier, fallback)`. The gradient is
  `D = grade(n, 20)` from kit/curve.js. The shortest route moves from 7 toward 10 hops (`hops: [lo, lo+1]`), the
  villagers from 9 toward 11 on a 3x5 board, the slack (`maxMin`) from 4 to 1, and the random-router cap from 8% to 2%,
  all with `toward`. Every village is tight (no decoys, no forced filler) and the one-step player (40 tries) never wins
  in the search. The original search dropped the random cap, then widened the hop range by one on each side
  (never under 7), then tried the daily village for that seed. The December 8 revision below keeps the cap.
- **index.html** mode `more`: an "∞ More villages" button under Play and the daily (locked with a padlock and 25
  like the daily; it shows the next village number and the run with 🔥). The lantern on the board shows the village
  number. The end card shows the run (🔥) and, when it is lower, the best run (🏅); Next goes to the next village,
  Again replays this one. Level 60's card, once every village has three stars, offers More villages instead of
  "All done!". A reload resumes the drawn route as for levels. Tier is the player's daily tier (`tierFor(opened)`).
- The run: the first win of a village with no hint pressed on it (also before a restart) adds one; a hint ends it.
  Again on a solved village changes nothing. `grapevine-more` = `{ v, at, run, best, solved, hinted }`.
- **words.js** EN and TR: moreVillages, moreVillage, moreNext, moreRun, moreRunOne, moreBest.

### Tried and dropped

- Starting the curve at the daily's numbers (6 hops, 8 villagers): village 1 was easier than level 60 (17% random
  wins, the one-step player 12%). The start is now level 60's numbers.
- Only a decoy and filler filter, no one-step cap: the one-step player won up to 100% of some villages.
- "One-step player never wins" as the bots' bar: the search uses 40 tries at one seed, the bots 200 at another, and
  found 7 to 8% on a few villages. The bar is 10%, like "rarely", not "never".
- A best-stars streak as the score: every village is solved at 3 stars by anyone who finds the shortest route on a
  short board, so the hint-free run says more.

### Known weaknesses

- The curve flattens after about village 30 (mean shortest route 9.3 to 9.7 hops); the board has 15 cells, so the
  limit is near. Later villages vary rather than grow.
- The daily tier decides the pieces: a player at village 26 to 31 gets tier 0 More villages until they learn one-way
  lanes; the same village number then shows a different board.

### Not verified

- No person has played More villages. The difficulty is the bots' measure only.

### Codex review (read-only, second model family) and what changed

Ran once on commit 5c0909e1 with the lens "a player who has cleared the 60 levels and wants more". Fixed:

- Another tab could roll the run back: each tab held its own copy of `grapevine-more` and wrote it whole. Every
  change now reads the key again first (`freshMore`), and so does the menu button.
- A village changed under a drawn route when the player's tier rose in another session (a reload showed a new
  board). The current village now pins the tier it first opened with (`pin` in `grapevine-more`); reload and Again use
  it. check.mjs raises `opened` to 32 between drawing and reloading and asserts the same village and route.
- A hint left the old run on the menu until the village was won. A hint now sets the run to 0 at once.
- Records name the board: `rec.start` for a More village carries `tier` and `board` (the seed); `rec.end` carries
  `run` (whether the win added to the run).
- PR CI runs phone.mjs with PHONE_QUICK=1, which skipped the separate 'grapevine more' entry. The More check is now
  part of the `grapevine` entry.
- The lantern on a More board shows ∞ under the number, so village 1 does not read as level 1.

Left, with reasons:

- After all 180 stars the menu's Play button still points at the campaign; making More the primary button is a taste
  call for the owner.
- Again on a solved village is practice only: it cannot repair a run. Kept on purpose (otherwise the run is free).
- Before the December 8 fix, tier 1 village 1 dropped the cap. The random player won 45/200 attempts there. After the fix it won 14/200.
- bots.mjs section 11 passed a generator that returned one board for every village past 60. Added: villages 1 to 60
  and the three far ones are all different boards, per tier.
- In Turkish at 320x568 the last lines of the kit's recording notice need a small scroll (26 px); English fits.

## 2026-12-08 — Practice records and More villages (lab-9ejd)

- **Daily records.** On the December 12 board, a player with tier 1 pinned needs eight hops. Before the change, solving `?tier=0` set a five-hop record on that date, including on a late replay. Now both practice solves make zero writes to `grapevine-save`. The official eight-hop solve still earns three stars. An on-time `?seed=5` solve with no pin previously made two writes and awarded three stars to campaign village 1. It now makes zero writes. The result and postcard say “Practice” or “Alıştırma.”
- **Cutover.** The tier rule starts with the December 12 local board, which first opens at 10:00 UTC on December 11. Earlier boards keep their tier rules. A seed override opened on December 11 still pins the official tier across later campaign progress.
- **More villages.** The search measures random-router wins in 40 three-send trials with seed 7. It keeps the cap when widening the hop range and when checking the usual daily fallback. An over-cap fallback triggers a search for a replacement that also passes the one-step, decoy and filler checks. If all searches fail, tier-0 seed 24 provides an 11-hop village with 0/40 wins.
- **Balance check.** Across villages 1–60, 500, 2000 and 100000 at each tier, 15 of 252 exceeded their cap before and zero did afterward. The other 237 boards stayed byte-identical. Tier 2 village 19 went from 28/40 to 1/40 wins in the search and from 118/200 to 9/200 with a separate seed. Across villages 1–60 at all four tiers, the separate 200-trial samples averaged 2.93% wins before and 2.29% afterward. In those independent samples, 31 boards exceeded the threshold before and 21 afterward.

## 2026-12-14 — Tab no longer opens Pause (lab-ixha, lab-fjrv)

The first Tab moved focus to the browser's own bar, the window fired blur, and the kit paused. `kit/pause.js` now ignores a blur that follows an unmodified Tab within 250 ms while the page is still in view. `check.mjs chromium` passes.

## 2026-12-22 — Polish round: the middle and late game

**Played** (an agent, through real input; no person). Touch at 360x740 in English: villages 20 to 33, 36 to 47 and
50 to 60 with a full save, each with refusals (too far, red hat, one-way lane, shut gate, sleeper, the 14-hop limit),
a wrong delivery, an over-length win and a best win; the chapter cards at 30, 45 and 60; the daily at tier 3 (today,
yesterday, a week cell, reload in the middle of a route, the all-solved state); More villages at tiers 0 to 3 with a
hint ending a run. Keyboard on a desktop page (`?keys=1`) for the three lab-ebqe items. The page console stayed
empty in every run.

**Numbers read.** `solve(lv, { any: true })` over the 60 villages: 203 wrong messages a listener can hear (0 to 14
per daily, up to 24 on a More village); 13 of villages 18 to 60 have one route within two hops of the best, so two
stars cannot be earned there. Working the set out costs 1.3 ms a village on average, 34 ms at worst (a tier-3 More
village) in Node.

**Findings, ranked, and what was done.**

1. Dull: a solved village had nothing left to find, and a wrong delivery was only an error. → **Tall tales** (the
   wildcard, below).
2. Dull: every campaign result card looked the same; a chapter's progress showed only at its last village. → the
   card now has a chip with the chapter's name and stars (`#chapterChip`), on every campaign village but the last of
   a chapter, which keeps its own line.
3. Confusing: the 14-hop limit only shook a head. → a touch that asks for a 15th hop is refused with a plate under
   the top bar (three hop dots, the number 14, a no-entry sign), the hop dots are ringed red, and the cue reads
   `tooLong`. A tap on a villager already on the route still cuts the route back to them, at the limit too, as on
   main: a first version refused that tap and the review showed it changed a route on the 2026-12-22 tier-2 daily
   (`bots.mjs` now holds that route). Enter never cut; on a ringed route villager at the limit it now shows the plate.
4. Broken (keyboard): holding Enter on the listener added them and sent in one press, through key repeat. → a
   repeated Enter does not send. Seen failing on the unchanged page (`sends=1` after one held press).
5. Ugly: the listener's bubble reached about 4 px under the picture plate at 360 px wide. → the bubble starts below
   the plate (`bubbleY`).
6. Tooling (lab-0oa): `bots.mjs` printed FAILED on a loaded machine. The run took 46 minutes of clock time and 46 s
   of processor time; the failures were `more villages: slowest village made in 114714 ms` and `bots finish in under
   60 seconds`, both clock limits. The three limits now read `process.cpuUsage()`. Everything else the bots print is
   the same before and after.
7. lab-0oa, the hint on villages 32 and 54: `check.mjs` now runs its hint-cover step on both; it passes on
   Chromium at 360x640 and at the phone size, so the hint covers no villager there now.
8. lab-ebqe: the three keyboard and visual fixes of PR 1077 are now steps in `check.mjs` (`polish`): Enter on the
   last villager changes nothing; the ring does not cross the ringed villager's badge; no listener is drawn under
   the result stars (at 700 px wide). On the unchanged page all three already held (keyboard run and screenshots).

**Tall tales (wildcard; option `tales`, default `on`; key `grapevine-tales`).** Every message a village's listener
can hear other than the wanted one is a tall tale of that village. A wrong delivery that brings one not heard there
before keeps it: a plate ("A new tall tale!") with the news as it arrived, which then flies to a count under the
pause button. The count appears only after a player's first tale. The result card shows the count as a button that
opens the village's album: found tales as tokens, the rest as question marks, each with the fewest hops that deliver
it. Stars, the hint rule, daily records and the More run do not read it; practice boards keep none; `grapevine-save`
and `grapevine-more` are not written. Daily tales older than two weeks are dropped, and of More villages the 24 furthest
along stay. Kept data is read as untrusted (anything malformed counts as empty) and every write first merges what
another tab kept. The lab record gets a `tale` event and `tales` on the end of a run that found one, and the option is in the
settings snapshot.
*What would show it worked:* in lab records, runs with `tales` followed by more sends on an already-won village
(replays with `sends` above 1 and three stars already held), and a higher share of players who replay a solved
village, against players with the option off. If nobody opens the album (no replays after a first tale), remove it:
delete the block marked "tall tales", the dialog, the option and ten words.

**Left.**

- A player with 180 stars still sees "Play 46" on the menu (the last village opened, not the next unsolved). Owner
  call.
- Two More villages read as padded, reported and not regenerated: tier 0 village 2 (4 of its 7 best-route hops
  change nothing) and tier 3 village 23 (3 of 9 hops change nothing; a −1 then a +1 cancel).
- "Share today" is the kit's label on a late day's card too.
- Share and copy buttons end in their failure text in a headless browser (no clipboard permission); the success
  path was not seen in this round.
- A phone's vibration on a refusal was considered; the kit has no helper for it.

**Review round (same day).** An independent review and the first hosted run found: malformed `grapevine-tales`
stopped startup; an older tab could drop newer More collections; the hop-limit refusal changed a daily route; the
options step expected three rows; the `tale` post was awaited with localhost recording off. All fixed, with check
steps. Writing the steps found one more: the first sanitiser kept only strings while message keys are numbers, so a
reload emptied every collection. Also fixed: a second tab's tale now shows the count and album without a reload;
with reduced motion the tale plate leaves when the route changes; the full-vine flash ends when the route is reset;
the tale chime does not play after Menu or Start over. On 320 px wide or 600 px high screens Start over and Menu
share a row and the title is smaller, so the pause card with four option rows is no taller than before.

**The daily's postcard step at 360x640 fails on main too** (2026-12-22, a route of 8 hops takes two rows; the result
card scrolls and tapping Share scrolls the stars above the top). The check's fit rule now reads only the open modal
dialog while one is open. The scrolling daily card on a 640 px screen is left as it is.

**Seen in a browser** (English and Turkish, 360x740 and 320x568, console empty): held Enter on the listener
(unchanged page `sends=1`, now `sends=0`); two tall tales on village 44 (plate, flight, count, result chip, album);
the full-vine refusal on village 40; the pause card. Not seen: reload, Start over and Menu in the middle of a
campaign route after the changes; a long keyboard play; a replay of every earlier stretch.

**No person has played** any of this: tall tales, the full-vine plate, the chapter chip. The Turkish strings were
written by an agent and read by no Turkish speaker in play.
