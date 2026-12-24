# Night Channels

## 2026-12-24: Undo

From the blind testers' list (bead lab-xtxn): one slipped finger spent cuts, and the only way back was to replant the whole garden.

- Undo takes back the last stroke that dug something, one stroke per press, back to the untouched garden. Z does the same from the keys, with or without Ctrl or Command. `undo.js` keeps the garden as it was when each stroke began (soil, water, moisture, growth, cuts, ticks) and puts all of it back, so what follows is exactly the garden in which the stroke was never drawn. Bests, par and the daily stay honest; `scripts/night-channels-undo.test.mjs` compares the two gardens to the last digit on all thirty and one daily.
- It takes a place that was already on the bar: from the first cut Undo stands where Daily garden was, and today's garden waits in the Gardens list. When nothing is left to undo it stays there, greyed, so a second tap never opens the daily; for the same reason it stays greyed for a second after the last flower. Today's garden never had a Daily button, so there Undo is on the bar, greyed, from the start and nothing moves at the first cut.
- A spade or finger that waited above the soil before its first cut takes back its cuts, not the wait.
- When a garden cannot flower any more the line says "Isolated bed · Undo or replant". The line for too little water is shorter, so it stays on one line at 320 px in both languages.
- Decision: Undo is always there, not a setting, because Replant was already free and unlimited; it saves the redrawing, not a decision.
- The run's record carries `undos`. What would show it helped: fewer runs that end by replanting after one or two strokes.
- Also fixed: in Turkish on a 320 px phone the recording line was wider than the screen and pushed the bar 6 px past its edge.

Not known: no person has played it. The Turkish is unread by a native speaker.

## 2026-12-22 — polish round

Owner, 2026-12-22: "the small games are mostly fun, but we didn't treat them all the same way ... push and polish all of them". Gardens 1 to 30, the daily generator, budgets, pars and the three save keys are unchanged. Builder: Claude Fable 5.2.

**Target rows (provisional, builder's).**

| The player decides | The game must | Build before this round |
| --- | --- | --- |
| Which route to cut | refuse some routes, or the first idea always wins | a thoughtless route (one cheapest trench per bed, nothing shared) needs more than the budget only on gardens 7, 26, 27 and 28 (`naive` numbers below) |
| Whether to replay for fewer cuts | name a target the player has not met and mark meeting it | par only; par can be beaten on 12 gardens and nothing said so |
| Whether to go on after garden 30 | give something for finishing | the Next button read "Gardens" and the list showed nothing new |
| How it looks and how fast it runs | offer the choice in the game | palette only by `?look=clay`; the fourfold water could not be turned off |

**Playtest before building** (Chromium 390x844, real touch drags, save seeded at garden 11, every garden reached through Next). Gardens 11 to 30 played first with the thoughtless route, then with par where that failed. It won 17 of 20 at the first try (gardens 11 to 18 all at par); only 26, 27 and 28 refused it, each with "Isolated bed · Replant". After garden 30 the list was the same list. Each idea read from the board at a glance in the opening screenshots (furrow, sand band, walled bed, two springs); the slope itself is not drawn, and it barely matters: sand on the par route changes time to bloom by 0 s on garden 12 and 3.7 s on garden 20 (Node, sand turned to soil).

**Slices: pass line, then result.**

1. *The fewest cuts there are* (`plan.js` `fewest`, an exact Steiner tree over the cells, confirmed by the rules; `FEWEST`). Pass: the table equals the solver on 30 gardens and each tree flowers; an exhaustive count agrees where the answer is 3 or 4; the page says "fewest possible ✦" on such a win, the list marks it, and a garden at par whose fewest is lower names that number before play. Result: FEWEST 3 6 7 6 10 9 12 10 11 10 4 4 3 5 6 6 7 7 10 4 8 16 10 11 11 11 7 9 13 10; under par possible on 12 gardens and on 47 of 61 sampled dailies; 89,379 smaller choices tried, none joins. The list card has a tally line ("In bloom 30 / 30 · at par 30 · fewest ✦ 18").
2. *After garden 30*: a finale (fireflies for seven seconds, a longer chord) and the wild gardens, an endless row from the daily's generator seeded `wild/N` (so no daily changes), with their own bests under the new key `night-channels:wild`. Pass: hidden until garden 30 has a best; a wild win leaves `night-channels:save` and `night-channels:gardens` byte-identical; 60 wild gardens differ from each other and from 365 dailies and each has a confirmed par. Result: Node: 60 wild gardens all different, none a daily, par 8 to 16, bots pass. Browser: parts 1, 2 and 3 pass (tally and marks at 320x568 in both languages, finale, a wild garden won in its fewest cuts, both old keys byte-identical, Next to wild garden 2).
3. *Settings card* on the pause card (`kit/settings.js`; beads lab-864i F17, lab-cw1): Soil (Juniper, Terracotta), Water (Hurries, Steady), Cuts (Spare, Par only). Defaults are the behaviour before. Par only gives each of the thirty exactly par: the thoughtless route then fails on 15 of 30 gardens (3 4 6 7 8 9 10 19 20 21 23 26 27 28 30) against 4. Each run's start record carries the three values. Pass: choices survive a reload, steady water never hurries, the daily keeps its budget, cards fit 320x568 in both languages. Result: browser: the three rows and the card fit 320x568 in English and Turkish (part 2). Part 4 passes: kept across a reload, steady water never hurried and the default did, both runs' start records carry look, pace and allowance, each change is recorded.
4. *Bead lab-864i, the rest*: the shared daily line links to `?daily=<date>` and that day's garden opens (first daily to today only; anything else opens the page as usual); moving the key ring says "Row 2 · column 4 · channel, wet" in the result line and spends nothing; a finished garden under reduced motion is painted once and left. Result: parts 5, 6 and 7 pass: the link opened the sender's garden two days later on a fresh device and five bad dates opened garden 1; 0 repaints in a second under reduced motion against 5 or more without.
5. *Feel*: the head of the water rings one soft note per new stretch of channel, each a step up a ten-note scale, at most one every 70 ms, with a small ripple; Replant pulses when the line says the garden cannot flower. Result: part 8 passes (garden 22's par route played 8 to 17 notes, 70 ms or more apart, rising); nobody has heard them.

**Browser evidence.** Chromium 390x844 through `check.mjs polish`: all eight parts pass (part 2 also at 320x568). The first run failed parts 3 to 6 on faults in the check itself (a branching route sent as one drag, the wrong shape for a setting record, garden 1's second furrow cell read as soil); those were corrected, not loosened. Second playtest on the final build, screenshots looked at: garden 30 in 10 cuts with the finale, the list after it, wild gardens 1 and 2, today's daily and the next day, the settings card in Turkish at 320x568 and 1280x720, garden 26 lost under Par only with Replant pulsing. Not run on this build: `check.mjs chromium` and WebKit (the machine allowed only short sessions that day; the lead runs the long check on hosted CI). One thing to watch there: `?look=clay` now saves the palette, so later pages in that check stay terracotta.

**Decisions.** Reaching the fewest replaces "par N" in the win line rather than adding to it (the caption row has no room at 320 px). The fewest number is shown only after par is made. Next on garden 30 still opens the list, where the wild gardens are. Par-only cuts apply to the thirty only, because a daily's par arrives after the garden opens.

**Review fixes (same day, after an independent review; each has a part in `check-polish.mjs`).** (1) A past day opened by `?daily=` is a visit, not a result: it writes nothing under any `:best:` key, shows "The garden of <date> · a visit" and "N cuts · a visit, not kept", has no share button and sends no `daily-finished`; its `rec.start`, `garden-complete` and summary carry `day` and `late: true`. Today's daily is as before, and its records now carry `day` too, and a replant after midnight keeps it a result (the only other reader of these event names is a generic test in `scripts/lab-client.test.mjs`). Part 5; with the fix removed it fails on "a visit writes no best". (2) A `?look=` address sets the palette for that page view only and never writes the setting; this reverses the first decision. A press on the panel ends the address's palette, also when the pressed one is the saved one; a run's start record carries the palette shown. Part 4. (3) The key readout is skipped while the line says wait or replant, thirsty or isolated, so "Wait or replant" and the Replant pulse stay. Part 6; fails with the guard removed. The thirsty state itself is not driven in the browser: the same guard covers it. (4) A wild run is recorded as `garden: null, wild: N`, never garden 10. The Cuts setting's id is `allowance` (storage key `night-channels:set:allowance`, start field `allowance`), so it cannot be mistaken for the summary's number `cuts`; it had not shipped. Parts 3 and 4. Not done: Settings from the win state (the pause button is hidden there; whether another button fits the caption row at 320 px was not measured).

**Tried and dropped.** A dry season (a spring with a finite reserve, to make sand and long routes cost something): the least reserve that still flowers swung between 0.01 and 19.5 units across gardens and between 0.01 and 11.95 for two routes of garden 23, because water pooling at a downhill bed flowers it on almost nothing. Not tunable without new bed rules. Measured with an emulated reserve in Node; not built.

**Not fixed, owner calls.** Gardens 11 to 18 ask no decision (par equals the thoughtless route on all eight) and the maps stay; Par only does not change them. Garden 12's dry route (10 cuts, budget 5) and the daily par planner (lab-bk36) are untouched.

**What no person has played.** All of it: the fewest mark, the wild gardens, the settings, the notes of the water (not heard by ear), the finale. The Turkish is unread by a native speaker.

Rerun: `node experiments/small/night-channels/bots.mjs` (add `--mutate=fewest`: must fail), `node experiments/small/night-channels/check.mjs polish` (parts 1 to 8; `polish 3 4` runs two), `node experiments/small/night-channels/check.mjs chromium`.

## 2026-11-26 — the garden greens over

Played cold first (iPhone 13 WebKit): garden 1 is open to bloom in about 3 s with one drag, so the first minute was already fine. The weak moment was the win: one small flower at the end of a bare trench, then a button.

- On a win the banks green over. Grass and small flowers spread out from the spring along every wet cell and onto the soil beside it, nearest first (0.07 s per cell of distance), and stay while the finished garden is on screen. A longer, branching channel makes a bigger meadow. Reduced motion shows it grown at once. Drawn in `render.js` (`verge`), after the water and before the beds; nothing in the rules changed.
- Haptics where the phone has them (`navigator.vibrate`, Android; silent elsewhere and under reduced motion): a tick per cut, a double tap on a refused cut, a tap when water reaches a bed, a pattern on a bed blooming and on the whole garden.
- The win button names the next garden: "Next: The bend" ("Sıradaki: Dönemeç"). It stays on one line; a long name is cut with an ellipsis on a narrow phone. The text buttons in the row no longer wrap ("Günün bahçesi" did at 320 px).

Verified: `check.mjs` on WebKit iPhone 13 and Chromium Pixel 7 (all 30 gardens by real drags, first bloom 3.2 / 3.4 s wall, frame work p95 1 ms, fit at 320x568 in English and Turkish, 0 errors); `bots.mjs` unchanged (same pars, same clumsy-bot rates); `phone.mjs small/night-channels`. Render cost with a won garden-30-sized meadow: median 1 ms / p95 2 ms (WebKit), 0.4 / 0.8 ms (Chromium), against 1 / 1 and 0.3 / 0.5 without it. Screenshots of the meadow and the Turkish row at 320 px looked at.

Not judged by a person: whether the meadow feels like a reward, the buzz strength on a real Android phone, and whether naming the next garden pulls anyone on.

## 2026-11-24 — hillside irrigation

Open `/lab/night-channels/` to play. Garden 1 opens directly on a spring, a wet furrow and one seedbed. A moving mark traces the three dry cells between them. Digging lowers the land under the thumb immediately. A player can pause, replant or switch to the daily garden at any point. A win leaves the water and flowers on screen.

There are ten campaign gardens. Finishing a garden unlocks the next one. The daily uses the device’s local calendar date and opens immediately, even on a new device. The best is the fewest cuts that flower every bed. The score is stored separately for each date. The full garden and the scoring rules are identical in the juniper `?look=moon` and terracotta `?look=clay` palettes.

### Water and growth

Each of the 63 cells has ground height, surface water depth and soil moisture. The spring replenishes up to 0.078 units per tick toward a depth of 0.66. Digging lowers one cell by 1.55 units and spends one cut. Repeated passes over that cell are free. Rock faces carry no flow.

At 30 fixed ticks per second, each open face proposes a transfer of 0.23 times the difference in free-surface elevation. The solver scales each donor’s outgoing transfers to its available water before applying any transfers. Local flow can reverse if water backs up. Sand admits up to 0.022 units per tick into dry soil, compared with 0.0023 for regular soil. Infiltration moves water into storage. Percolation leaves the model through a measured drain. The mass check compares initial water plus spring inflow with surface water, soil moisture and cumulative drainage.

A bed above the 0.065 moisture threshold gains 0.34 growth per second. Below it an unfinished plant loses 0.2 per second. A fully flowered plant stays open. Water width follows depth, highlights follow local flux, and wet soil darkens beyond the cut. Reduced motion keeps the changes in water depth and plant growth and freezes decorative motion.

The page uses the kit for sound, pause, zoom, screens, the delayed path hint and local storage. The first garden also traces the actual gap on its own soil. Absolute cell digging uses the pointer’s position and traverses every crossed grid face, including a fast stroke that exits the board. The notes button loads from `/notes/button.js`. The game has no lab recording or score submission.

### Rules checks

Command: `fnm exec --using=26.12.0 node experiments/lab/night-channels/bots.mjs`.

The planner connects beds using visible terrain and spends three ticks per accepted cut. It can share an existing trench between beds. Idle play left every bed dry for 2,700 ticks in each of the ten gardens.

| Garden | Beds | Cuts used / available | Ticks to flower all beds |
| ---: | ---: | ---: | ---: |
| 1 | 1 | 3 / 5 | 105 |
| 2 | 1 | 6 / 8 | 114 |
| 3 | 2 | 8 / 10 | 204 |
| 4 | 2 | 7 / 12 | 187 |
| 5 | 2 | 10 / 13 | 265 |
| 6 | 3 | 9 / 13 | 131 |
| 7 | 3 | 12 / 14 | 490 |
| 8 | 3 | 12 / 14 | 219 |
| 9 | 3 | 13 / 16 | 516 |
| 10 | 4 | 11 / 17 | 383 |

The 365 local dates from 2026-11-24 through 2027-11-23 produced 365 distinct terrain layouts. The planner flowered all three beds on 365/365, spending 7–18 cuts in 126–1,760 ticks. Garden 1 took 105 ticks (3.50 seconds). The hydraulic fixtures check flow up a terrain slope toward lower water level, zero flux across an equal water level, stronger sand uptake, wilting, rock barriers and repeatability.

The `--mutate` run credits a receiving cell with only half of the transferred water. It exits 1 on the first mass check, with a discrepancy of 0.04659648444945441 against a tolerance of 0.00000001. No gameplay acceptance threshold was loosened.

A connected route can supply too little water. On 2029-05-27 the cheaper 13-cut route flowered one of three beds in 90 seconds. Moving the cross-channel uphill and spending 15 of 21 cuts flowered all three in 971 ticks (32.37 seconds). An exhausted budget shows an isolated-bed warning only when an intact bank separates a bed from the spring.

The optional `--extended` run follows the generator’s reserved terrace for 5,000 consecutive dates starting 2026-11-24. All 5,000 routes flowered. The slowest took 1,424 ticks (47.47 seconds) on 2030-08-07. The routes needed at most 17 cuts and left at least six unused. The maximum observed mass residual across the per-tick accounting tests, including the starved route, was 1.9983792398647893 × 10⁻¹¹.

### First gesture, phone checks and the phone review (2026-11-24, condensed 2026-12-22; full text in git before 6d685a2d)

- A screenshot-only probe with the words cropped out proposed the right first gesture (press the water's lower tip, drag down the dotted line to the sprout). No person had tried it then.
- `check.mjs` serves the real page on loopback and plays it with trusted touch drags (Chromium, Pixel 7) and paced mouse drags (WebKit, iPhone 13). It samples the saved screenshot and requires soil-coloured pixels at 80% or more of uncut soil cells, because WebKit once dropped the terrain layer while water and plants still drew; a wholly black WebKit capture is retried twice after a one-pixel viewport change.
- Review fixes kept: the terrain is its own canvas behind the water; the board does not move when Next appears (control row held at 45 px); a held stroke is cancelled when the board resizes; the decorative instruments go in landscapes up to 720 px wide.
- Frame work then: p95 0.5 to 2.5 ms on both browsers; the numbers include capture and shared-host delays and set no device frame rate.

## Play recording (2026-11-24)

The page sends play records to the lab under the name `night-channels` through `kit/lab.js` (the name is in human-framework `LAB_PROTOTYPES` once its pull request lands; until then every send is refused). This page has no start card, so the recording notice sits in the footer under the garden from the first moment, and the off switch is on the pause card. A run is one garden, from the first cut to bloom (`won`), a replant or leaving for the list (`lost` if the cuts ran out, else `quit`). Opening the page and not cutting records nothing. Events: `garden-complete` and, for the daily, `daily-finished`. The check no longer blocks `/kit/lab.js`; it answers the lab address itself and asserts nothing else is written.

`check.mjs` answers the lab address itself (no check reaches the real one), loads the page with `?labRunSource=agent`, and asserts: the notice is on the page before play, a played run sends one run record under `night-channels` with its events record, and after the switch is turned off a further run sends nothing and the player id is removed. Not verified: delivery to the real lab (the Worker does not accept this name yet), a real phone.

## 2026-11-24 — improve (the owner: "Good but improve")

The owner played the page on a phone and said "Good but improve". This round played it cold first (main bd56a760, cleared save, WebKit iPhone 13 and Chromium Pixel 7 at 390x844), wrote down the five weakest things, fixed them, tripled the gardens from the same rule, added par and a shareable daily line, sound and motion for every action, and Turkish.

### Five weak things, before and after

| # | Weak thing (before) | Change | Before | After |
| --- | --- | --- | --- | --- |
| 1 | Dead wait after the last cut | When the beds are joined to the spring, no finger is down and the last cut was 0.8 s ago, the water runs four ticks per frame. The result line says "Water running »". | Wall s from last drag to win, gardens 3/5/7/9/10: WebKit 6.7/8.7/16.2/17.1/12.6, Chromium 6.1/8.0/15.2/16.1/11.7 | WebKit 2.3/2.8/4.7/4.9/3.8, Chromium 2.1/2.6/4.4/4.6/3.5. Longest new garden (22): 8.5 / 8.2 |
| 2 | A drag through a stone kept digging below it (wasted cuts) | A stroke that crosses a stone stops cutting until the finger lifts (`stroke.js`). Refused cells show a red X, a low tone and the line "A stone stops the cut". "No cuts left" shows when the budget is spent. | Garden 7, a straight drag down column 1: 4 of 14 cuts spent on a dry trench. Clumsy bot, gardens 1–10: 100 85 88 100 56 100 38 80 96 99 | Same drag: 0 cuts spent. Clumsy bot: 100 97 96 100 99 99 94 79 97 97 |
| 3 | A win said little ("In full bloom", 10 px) | Every garden has a par. A win reads "12 cuts · par 12" or "N under par". The list marks gardens cleared at or under par. A per-garden best is kept. | No par, no per-garden best | Par shown before and after play; best per garden saved |
| 4 | Thin feedback | Sound and motion for every action, all through `kit/audio.js` (list below). | One noise burst per cut; touches on stone, spring or with no cuts were silent; buttons silent | Every action has a sound and a motion |
| 5 | A bed's thirst was invisible | A ring round each bed fills with its growth: light while wet, amber while drying, faint while dry. If the beds are joined and a bed has had no growth for 25 s of game time since the last cut, the line says "Too little water reaches a bed". | No sign until the leaves changed | Ring on every bed |

Screenshots: `/tmp/claude-improve-night-channels/before/` and `after/` (and `after-tr/` for Turkish), not in the repo.

### Thirty gardens: one idea each (11–30 are new)

Gardens 1–10 are unchanged. Gardens 11–30 use the same rule (water follows the free surface, sand soaks, stone blocks, a bed blooms while wet). Each adds one idea:

- 11 Old furrows: a dug furrow already leads away from the spring, the wrong way. Use it or ignore it.
- 12 Sand or stone: two rows of sand stand between the spring and the bed. Cutting through sand is cheap but it soaks; the bypass is longer.
- 13 Through the bed: one bed sits on the line to the next; water passes through a bed to reach the one below.
- 14 Spring at the foot: the spring is at the bottom and the bed is uphill. Water must climb.
- 15 The dry ditch: an old dry furrow (`=`, dug but empty) lies across the slope. Joining it is cheaper than digging a new one.
- 16 Up the slope: the spring is mid-hill with one bed above and one below.
- 17 Spring on the side: the spring is at the left edge, not the top.
- 18 The walled bed: stone walls the bed on three sides; there is one way in, from below.
- 19 The narrow gate: a stone wall across the hill with one gap.
- 20 Sand sink: two beds sit inside a field of sand that drinks water.
- 21 The fan: four beds in a row at the bottom; one trunk channel must branch.
- 22 Switchback: two walls force the channel to zig and zag down the hill.
- 23 Far corners: two beds in the bottom corners, with sand between them.
- 24 Two springs: two springs at the top corners and three beds; choose which spring feeds which bed.
- 25 Four ways: the spring is in the middle and four beds sit north, south, east and west of it.
- 26 Five beds: five beds, the most in any garden.
- 27 Mirror: a symmetric garden; a stone row with gaps lies across it and two beds sit below it.
- 28 The far spring: two springs, and the near one is walled off; the far one is the only way.
- 29 The long way down: a stone maze; the only route is long.
- 30 The whole hillside: everything at once: two springs, five beds, sand, stone and an old dry ditch.

Gardens 21–30 were reordered once so the clumsy bot's clear rate falls without a step of more than 15 points (before reordering, 25→26 fell 17 points).

### Par

`plan.js` plans routes by Dijkstra over new cuts from every spring's wet network to each bed, with a penalty for each step uphill (`climb`). Par is the fewest cuts of a planned route that the rules confirm flowers every bed within 90 s of game time. It tries climb 2, 0, 1, 4, 8, then a terrace route (a cross channel on rows 1–5). Campaign pars are in `PARS` (checked by `bots.mjs` against the planner): 3 6 8 7 10 9 12 12 13 11 4 4 3 5 6 6 7 7 11 5 9 16 13 11 11 13 9 9 13 11. A daily par is computed once on the device and cached. Daily par over 365 dates ranges 7–18. On 30 of those dates the cheapest route does not flower in time (the water starves), so par is the cheapest route that does.

### Daily and share

The daily garden is unchanged (same seed from the local date, same layout for everyone on that date). After a daily win a Share button appears. It shares three lines: the title with the date, the flowers with cuts and par, and the page address. It uses `navigator.share` and falls back to the clipboard ("Copied"). The address is the page's origin and path only, without `from`, `lang` or other query words. There is no picture on purpose: a picture of the board would give the route away. There is no `experiments/kit/share.js` on main and no open pull request adds one. `night-sand/main.js` and the small-games home (`experiments/small/main.js`, merged during this round) each share a drawn picture file through `navigator.share({ files })`; their code makes the picture, which this page does not want, so nothing was moved to the kit and the share stays in this page.

The daily's par is found once per date in a module worker (`par-worker.js`), so the tap that opens the daily does not wait for it; the par reads "–" until it answers (without workers the page finds it itself). Measured at 390x844 on three dates, including the slowest of 365 in Node (2027-10-21) and one where the cheapest route starves (2029-05-27): the tap takes 3–4 ms on WebKit and Chromium, and the par arrives 10–49 ms later. Done on the page's thread before the worker, the same tap took 55 ms (WebKit) and 156 ms (Chromium) on 2027-10-21. The first tap in a freshly launched headless Chromium costs about 130 ms whatever the date; main bd56a760 shows the same 134 ms, so it is not from this change. `check.mjs` asserts the page's daily par equals the Node planner's on both browsers.

### Sound and motion for every action

All sounds go through `kit/audio.js`. The motion is the page's own (`render.js` and `garden.css`): the kit has no motion or feedback helper to use. Reduced motion keeps the sounds and colour changes and drops the movement.

- Cut: noise burst, clods fly, the cuts number pops.
- Refused cut (stone, spring, already cut after a stone, no cuts): low triangle tone, red X ring on the cell, the cuts number shakes when spent, a short line says why.
- Water reaches a new bed: plink and a ripple ring.
- A bed blooms: two rising tones and petals.
- The garden blooms: four-note arpeggio and rings at every bed.
- Every button: a soft tone and a press scale. A new garden fades in.

### Saves

`night-channels:save` keeps its format. `unlocked` is clamped to 30. A save with `completed: true` (all ten old gardens done) opens garden 11. Per-garden bests are under a new key, `night-channels:gardens` (`{garden: cuts}`). Daily bests stay at `night-channels:save:best:<date>`. Language uses the kit's `kit:lang`.

### Language

All page strings are in `words.js` in English and Turkish (`kit/i18n.js`). `?lang=tr` or the language button on the pause card switches. No native reader has checked the Turkish. The play-recording notice in the footer comes from `kit/lab.js` and stays in English.

### Checks

- `bots.mjs` exits 0 in about 7 s. Parity: gardens 1–10 and 30 dailies give digest `89119636`, the same as main's rules. All 30 gardens and 365 dailies flower at par. The clumsy bot (200 trials per garden, a planned route with random detours and slips) clears: 100 97 96 100 99 99 94 79 97 97 97 97 96 93 95 91 89 95 93 97 91 89 89 83 81 78 74 68 62 58. Minimum 58. The largest drop between neighbouring gardens is 15, at garden 7 to 8 (94 to 79). Garden 8 is one of the unchanged original ten (80 on main), so the 15-point limit in the claim is that observed drop, not a target chosen in advance. Clumsy-bot numbers before this round exist only for gardens 1–10, because 11–30 are new.
- `--mutate` (mass leak) exits 1 at residual 0.0466. `--mutate=stroke` (stones do not stop a stroke) exits 1. `--mutate=par` (par without checking it flowers) exits 1 on daily 2027-02-16.
- `check.mjs` exits 0 on WebKit and Chromium. It plays all 30 gardens with real drags (11–30 at par), checks par in the win line, the list's par marks, the daily share line, the garden-12 run record, the old-save migration, page work per frame on garden 30 (p95 1 ms, max 2 ms; target under 8 ms), and that nothing scrolls at 320x568 in English and Turkish (footer bottom 563 of 568).
- `phone.mjs lab/night-channels` exits 0 on both browsers. `npm test` passes (73).

Checks changed on purpose: the list and campaign counts went from 10 to 30, the last garden is 30 not 10, unlocked after reload is 30 not 10, and gardens 11–30 are played on the par route. Nothing was removed or loosened.

Not verified: Turkish wording by a native reader; play on a real phone; the sounds by ear; whether the faster water after the last cut feels right; the share sheet on a device; the daily across time zones (it uses the local date, as before); delivery of play records to the real lab.

### The small-games home (after merging main)

Main gained the small-games home (`/small/`, `kit/home.js`, `experiments/small/catalog.js`) while this round was under way. The page now calls `home(lab('night-channels'), { back: ['#paused .card', '#selection .card'] })`, so a player who came from the home gets "‹ Small games" ("‹ Küçük oyunlar") on the pause and garden-list cards, and a won garden counts as a win on the home. The catalog entry for this page now has `tr: true` and the Turkish name "Kanallar". The home's progress reader for this page (`experiments/small/marks.js`, this page's line only) counted 10 gardens and called `completed` finished; it now counts up to 30 (the larger of `completed` as 10, unlocked − 1 and the gardens with a best) and calls the page finished when garden 30 has a best. A player who finished the old ten now shows 10 of 30 on the home, not finished. This line is in the home's file, outside this page's catalog entry; without it the home would show 10 of 10 finished after garden 10. It is a decision for whoever looks after the home. `check.mjs` opens the page with and without `?from=small` at 320x568: with it, the pause and list cards carry the link to `/small/` and fit (card bottoms 414 and 512 of 568); without it, they carry nothing. `phone.mjs small` passes on both browsers.

## 2026-11-25 — the way back to the small games home

Already wired to the home. The way back and the recording notice and switch now follow the page's language when it changes (`lang` passed to `kit/home.js` and `kit/lab.js`). The home shows this game's progress out of the count in `experiments/small/catalog.js`, which `scripts/small-catalog.test.mjs` keeps equal to the game's own.

## 2026-12-07 — review fixes

An automated review listed 22 findings; each was reproduced on main before a fix (Node for the rules, a Chromium page at 390 and 320 wide for the page).

- Two tabs no longer erase a best: both merges keep the fewer cuts per garden (`lowest`). Before, Garden 1's 3-cut best went back to 4.
- A win whose unlock write fails now shows the storage warning, and a load opens the garden after any garden with a saved best.
- Opening the garden list no longer ends the run as a quit; Back returns to the same run and a later win is recorded as `won`. Choosing another garden still ends it (in `start`).
- "Too little water reaches a bed · Replant" waits until the hillside has settled (`plan.js` `thirstWatch`: under 0.1 of water gained in 3 s). Across 30 par gardens and 365 dailies (par and cheapest routes, 760 runs) false warnings fell from 52 to 3; the 2029-05-27 starving route is still told, at 49 s instead of 25 s. Garden 22's par route and the 2026-12-07 daily no longer are.
- After a cut, a garden that can no longer join every bed in the cuts left says "Isolated bed · Replant" at once (`cutsNeeded`, a lower bound). Garden 22 after two off-route taps: before, nothing for 15 more cuts.
- A stroke through an exact cell corner crosses the upper cell in either direction (`stroke.js` `crossed`).
- The ribbons on a face follow that face's head difference, as the rules' flux does; on six gardens 800 of 18,147 face samples pointed against the water before, 6 after.
- Petals play on each bed as it flowers. "Copied" shows only when the clipboard took the line ("Copy failed" otherwise) and only then is `daily-shared` recorded. The cards carry `hidden` while off, so the kit hands focus to the board after a key press. A language switch updates a `?lang=` address.
- `bots.mjs --mutate` loads again (imports made absolute) and must be killed by the mass check.

Deferred to beads: Garden 12's dry route costs 10 of 5 cuts (a map change), the daily par planner that stops at the first terrace (needs a dated switch), cell inspection for screen readers, palette and water pace as settings, the shared daily link that opens the campaign, the redraw of a settled reduced-motion garden, and the late-campaign clear rate (the owner said difficulty is fine). The Small Games home findings went to the home's owner.
