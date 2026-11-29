# Harvest Morning

Served at `/harvest/`. It rebuilds the archived "The Valley" idea as a fresh game; no code was taken from it.

**Read the section "2026-11-28 — the storm, the market, the season" first. It describes the game as it is.** The
sections after it (baseline, 2026-11-24 retune, music) are history: their field numbers, quotas and bot tables describe
rules that no longer exist. The music section is still current except where the new section says otherwise.

## Files

| File | What it is |
|---|---|
| `index.html` | the page and its cards (menu, days, market, options, paused, end) |
| `main.js` | view, input, sound, save, barn and market, settings, lab recording, hint |
| `art.js` | everything drawn in code: people, sheaves, golden wheat, cart, ox, tools, crows, hare, reason pictures |
| `sim.js` | the rules: pure, fixed step `DT = 1/30`, seeded, no `Date.now` or `Math.random`; `CURVE`, `dayLevel`, `TOOLS` |
| `brain.js` | the careful player (orders `storm`, `near`, `gold`; load size) and the clumsy one |
| `measure.mjs` | quick questions about the balance: `node measure.mjs storm|idle|tools|days|season [seeds] [--off]` |
| `bots.mjs` | rule tests, the gradient's promises, the player claims, the music claims; `--mutate` must fail |
| `check.mjs` | Playwright check (WebKit iPhone 13, Chromium Pixel 7, 320x568 and turned, 768x1024, 1280x720) |
| `song.js` | what the music hears |
| `words.js` | every word the player sees, English and Turkish |

## 2026-11-28 — the storm, the market, the season

### What a new player did before this change (honest read)

Played in a browser and read against the lab's play records (3 people, 5 runs, 2.3 minutes in all; no ids here).

- First ten seconds: hold and move, wheat falls, sheaves follow. This part was understood without reading.
- First minute: no decision. Field 1 gave 90 s for a job that takes 25 s; the person who finished it kept 25 of 25 with
  three stars in about half a minute. The storm was a clock in the sky bar and never took anything. The order of
  cutting did not matter, the size of a load did not matter, and nobody was offered until field 3.
- After that: one person played 25 s of field 2 and left; one opened field 2 and went back to the menu inside 2 s.
  Nobody hired anyone, ever. People cleared a field and did not come back for more.
- Missing: something to lose in the first minute, a reason to choose where to cut, anything to spend grain on, a
  reason to open the next morning, Turkish, and any option.

### Pass lines (written before the slices)

| Slice | Pass line |
|---|---|
| Storm | From second 0 the storm's side is on screen. On day 1 the rain reaches the field inside 15 s and a player who cuts the near rows first loses at least 4 grain of 30 to it; one who goes to the storm's side first keeps 3 stars. With the rain switched off the same two players swap places (the measure can fail). An idle player keeps 0. |
| First minute | First cart load inside 20 s. Day 1 ends inside 50 s. Something new on day 2 (crows) and day 3 (a neighbour, golden wheat, the storm from the side). |
| Gradient | Every scalar that difficulty touches comes from `sim.CURVE` (kit/curve.js): seconds per grain 1.5 falling to 0.8 (never under 0.5), crows every 14 s falling to 4.6 s, first star at 40% of the field rising to 78%, field 30 cells rising to 150, golden share 0 to 20%. No field wider than 10 cells or longer than 14 (320 px wide phone, cell at least 28 px). No morning over 3 minutes. |
| Market | Two stars on day 1 buy a first tool. Each tool changes what is kept by at least 4 grain on one of days 5, 12, 30 and by 0 with tools switched off. A skilled player who buys reaches day 30; the same player without tools sticks between day 6 and 16. The last tool is bought after day 10. |
| Choices | Storm-first beats near-first by more than 6% over days 1 to 12; full loads beat loads of two; each neighbour is worth the pay on some day; one well-chosen neighbour beats hiring everyone on days 7, 9, 12. |
| Screens | 320x568, 390x844, 768x1024, 1280x720, and 568x320 turned: field inside the screen, slots at least 48 px, nothing overlapping the HUD. No console errors. |
| Save | `harvest-save` loads as before: `stars` and `best` stay 12 long. New progress lives in new fields. |

### Rules now

- **The storm is on the field, not on a clock.** Each morning it comes from one side (top, left or right; the banner
  and a cloud bank on that side say which from the first second). After a short lead (30% of the morning) the rain
  crosses the field line by line for the rest of it. A line the rain has reached is lost: standing wheat and lying
  sheaves. Behind the rain the farmer walks at 0.72 speed and the load on the back loses 0.3 grain per sheaf each
  second. The morning ends when the rain has the whole field, or at once when nothing is left in it.
- **So the first decision is where to cut.** The cart is at the bottom. The wheat nearest the cart is the cheapest to
  bring in and (with the storm from the top) the last to be lost. The wheat on the storm's side is the dearest and goes
  first. Cut more or carry now is the second: three sheaves on the back (each slows the walk 5%), more lying behind
  you for the crows and the rain.
- **Golden wheat** (from day 3): three grain in a sheaf, slower to cut (0.45), grown on the storm's side.
- **Showers** (from day 9): announced 6 s ahead; a band crosses and halves every sheaf left lying.
- **Stars** are marks on grain kept; the first star opens the next day. A morning without a star pays nothing.
- **The barn and the market.** A starred morning pays its kept grain into the barn (a replay pays only the
  improvement over that day's best payment). The market sells, with prices rising through `kit/econ.js cost`:
  boots (4 levels, 20 first; faster walk, up to +50% by `share`), straps (3; one more sheaf each, 30 first), weather
  glass (3; a longer morning, up to +24%, 24 first), oilskin (60; no mud, no spoiling), ox (80; the cart comes
  toward a loaded back). Tools also apply on Today's field.
- **Days.** Twelve named days teach one thing each (cut, crows, the strong one, the stone, the child, wind, the fast
  one, the nest, a shower, a pond, a far cart, all of it). After twelve the season goes on without end: `sim.dayLevel`
  builds any day from the curve, a shape and a storm side.
- **Neighbours** as before, with new prices: strong 18, child 6 (now also runs single sheaves to the cart between
  crows), old woman 10, fast one 14.
- **Settings** (kit/settings.js, recorded in every run's start): pace calm / **steady** / brisk (seconds per grain
  x1.3 / 1 / 0.82); finger aim **above** / under (34 px lift or none); look **morning** / dusk; shake **on** / off.
- **Language**: English and Turkish, switch on the options card.
- **Way back**: `kit/home.js`; opened with `?from=small` the menu and end cards show "‹ Small games". A starred
  morning is reported with outcome `won` (the reason, `rain` or `cleared`, is in the summary).

### Save (`harvest-save`)

Unchanged: `v, sound, stars[12], best[12], runs, daily, board`. Added: `more: {stars: {day: n}, best: {day: n}}` for
days 13 and later, `bank`, `paid` (what each day has already paid the barn; keys `'<day>'` or `'d<date>'`), `tools`.
An old save without `bank` gets a barn equal to the best of each starred day, and `paid` to match, so replaying old
days does not pay twice. A finished first season is `stars` with twelve values of 1 or more.

### Numbers (`node measure.mjs`, `node bots.mjs`; 6 seeds unless said)

Kept grain and stars, no tools, no hires:

| Day | Field | Near-first | Storm-first | Gold-first | Clumsy |
|---|---:|---|---|---|---|
| 1 | 30 | 21.0 (2.0★) | 26.0 (3.0★) | | 16.0 (1.0★) |
| 3 | 71 | 42.3 (1.0★) | 60.5 (2.5★) | | |
| 6 | 98 | 59.2 (0.3★) | 68.8 (1.0★) | | |
| 10 | 127 | 66.0 (0★) | 84.7 (0.5★) | 87.2 (0.7★) | |
| 16 | 153 | 70.8 | 88.2 | 90.2 | |
| 40 | 172 | 73.2 | 95.7 | | |

- With the rain switched off (`--off`, mutation `no-storm`) near-first keeps more than storm-first (day 6: 63.5
  against 43.8). The order matters only because of the storm.
- Idle and tap-only players (hire and never move): no star and no barn grain on days 1 to 40 and on 40 daily fields,
  with and without every tool. A tap-only player with the fast neighbour does put about 40 grain in the cart on days
  7 and 12; it earns no star, and it does appear on the device's daily board.
- First cart load: about 2 s for the bot on day 1 (asserted under 20 s).
- Season (stars by day): storm-first buying the cheapest tool it can afford `323222223312232222232232111222`
  (reaches day 30; first tool on day 2; last on day 13); storm-first with no tools `32211111-` (sticks on day 9);
  near-first with tools sticks on day 15; clumsy with tools sticks on day 4.
- Tools, kept on days 5 / 12 / 30 against 61.0 / 74.7 / 89.5 with none: glass 1 65.0 / 78.7 / 96.3; boots 1 67.7 /
  82.2 / 94.2; straps 1 65.0 / 82.3 / 97.5; oilskin 74.3 / 77.7 / 89.5; ox 75.3 / 74.8 / 88.8; boots 4 73.8 / 86.0 /
  104.0; straps 3 79.0 / 94.2 / 110.8; everything 85.7 / 108.0 / 131.3. Oilskin and ox earn their price on
  side-storm days and little elsewhere; that is said on their stalls only by the effect line.
- Neighbours, kept after wages (4 seeds): day 7 alone 73, strong 83, child 81, old 85, fast 74; day 9 alone 80,
  strong 87, child 88, old 94, fast 82; day 12 alone 70, strong 88, child 75, old 83, fast 78; day 20 alone 89, strong
  106, child 99, old 101, fast 95. On day 3 the strong one is a loss (47 against 54): he is offered there to be met,
  not because he pays.
- `bots.mjs --mutate` (wages never taken): fails, 8 failures.

Mornings last 45 s (day 1), 63 s (day 2), 90 s (day 3), 109 s (day 6), 129 s (day 10), 144 s (day 16) and about 150 s
from day 30 at the steady pace, unless the field is brought in sooner.

### Decisions

| Decision | Taken | Other option |
|---|---|---|
| A morning without a star | pays nothing; the end card points to the calm pace | pay a part |
| Stars under calm or brisk pace | saved the same as steady; the pace is in the run record | separate stars per pace |
| Tools on Today's field | apply | bare-handed daily |
| Daily board | still records a morning without a star | only starred mornings |
| Lab outcome word | `won` for a starred morning, else the reason | keep `rain` / `cleared` |
| `LEVELS` | still 12 entries, so anything that counts levels is unchanged | grow it |
| Wages | a share of the working morning (start until the rain takes the last line) for the time worked; a field finished early counts as a whole morning; "Stop here" pays pro rata | pro rata always (a tap-only player with three neighbours and every tool then earned a star on 1 of 480 fields) |
| Storm lead | 30% of the morning before the first line is lost | storm only at the end |

### Tried and dropped

- **Storm as a short sweep at the end of the clock** (rain starts at 77 s and crosses in 18 s): with the rain switched
  off the bots kept the same, so the front added nothing. Replaced by rain from 30% of the morning.
- **Scythe tool** (cuts 40 to 80% faster; second try also a wider reach): flat or worse (day 4: 46.0 against 50.3;
  day 30: 76.3 against 85.8). Cutting is not the bottleneck, carrying is. One retune, then removed.
- **Scarecrow tool** (crows less often): 49.3 against 49.3. Removed.
- **Rake tool** (wider pick-up): 52.2 / 74.5 / 90.8 against 50.7 / 74.7 / 89.5. Removed.
- **A child who only chases crows**: a net loss of about 4 grain a morning, even after crows were made to eat faster.
  The child now also carries single sheaves.
- **An ox that follows the farmer all the time**: flat or worse. It now moves only toward a loaded back.
- **Thistle patches** as an obstacle: considered, not built.

### What no person has played

All of it. Every number above is from the two scripted players. In particular nobody has felt whether the storm side
is understood in the first ten seconds without reading the banner, whether losing rows on day 1 reads as fair, whether
days 6 to 9 without tools feel like a wall or a nudge to the market, or heard any of the new sounds.

## Baseline bot results (before the 2026-11-24 retune)

The careful bot plays 12 seeds for every set of offered neighbours on each field. The clumsy bot plays 30 seeds with no hires, then 30 with the careful bot's best set.

| Field | Need | Best hires | Best kept | Best pass | Secs | Nobody kept | Nobody pass | Everyone kept | Clumsy pass | Clumsy kept/need | Clumsy + best hires pass |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 15 | nobody | 25.0 | 100% | 24 | 25.0 | 100% | 25.0 | 100% | 1.67 | 100% |
| 2 | 20 | nobody | 30.4 | 100% | 34 | 30.4 | 100% | 30.4 | 100% | 1.46 | 100% |
| 3 | 34 | strong | 61.9 | 100% | 58 | 59.6 | 100% | 61.9 | 83% | 1.06 | 80% |
| 4 | 40 | nobody | 49.7 | 100% | 74 | 49.7 | 100% | 48.2 | 47% | 0.97 | 47% |
| 5 | 42 | child | 64.7 | 100% | 115 | 59.8 | 100% | 61.3 | 40% | 0.97 | 17% |
| 6 | 46 | child | 65.2 | 100% | 111 | 58.8 | 100% | 59.8 | 27% | 0.94 | 13% |
| 7 | 83 | child+old | 87.8 | 100% | 121 | 77.8 | 0% | 80.9 | 0% | 0.57 | 0% |
| 8 | 81 | child+old | 85.1 | 100% | 115 | 76.8 | 0% | 77.8 | 0% | 0.54 | 0% |
| 9 | 88 | strong+child | 100.3 | 100% | 107 | 79.7 | 0% | 93.6 | 0% | 0.51 | 0% |
| 10 | 94 | strong+child | 103.8 | 100% | 108 | 87.2 | 0% | 96.8 | 0% | 0.50 | 0% |
| 11 | 92 | strong+child | 101.4 | 100% | 111 | 86.2 | 0% | 96.0 | 0% | 0.53 | 0% |
| 12 | 94 | strong+child | 101.3 | 100% | 111 | 88.1 | 0% | 95.4 | 0% | 0.56 | 0% |

What `bots.mjs` asserts (all pass, 0 failures):

- Rule tests:
  - cutting, the carry limit and unloading;
  - Grandma doubles the load;
  - crows land, eat and are scared;
  - the stone blunts (at least 2.5x slower), and Sharpen stops the farmer and sharpens after 1 s;
  - a gust flattens at least 5 cells;
  - the nest pays 12 if left and nothing if cut;
  - the rival refuses;
  - half a morning costs half;
  - pay comes from the cart;
  - no hiring after the end;
  - rain soaks everything.
- Determinism: field 10 digests match run to run.
- The clumsy bot finishes field 1 (100%, at least 90% required). Its pass rate falls by thirds of the game, and so does its kept/need. It is 0% on field 12.
- The careful bot with its best hires finishes every field (100%).
- The careful bot hiring nobody finishes fields 1 to 6 (100%) and none of 9 to 12 (0%).
- Fields 7 to 12: the best set is neither nobody nor everyone. It beats hire-everyone by 5.4 to 7.3 and hire-nobody by 8.3 to 20.6.
- The newly offered neighbour is in the best set on field 3 (strong), 5 (child) and 7 (old).
- Mornings last 24 to 121 s for the careful bot and 51 to 145 s for the clumsy bot.
- Today's field on 2026-11-23 (hourglass, 12 rows): the best set (child) keeps 81 and nobody keeps 75.

Mutation run, `node experiments/harvest/bots.mjs --mutate`: helpers work for free. It exits 1 with 8 failures:

- "half a morning costs half";
- "best beats everyone" on fields 7 to 12, where the two tie at 106.0, 105.0, 127.6, 130.0, 126.3 and 124.2;
- "the new neighbour (old) is in the best choice" on field 7.

## Baseline phone check (`PLAYWRIGHT=/Users/abdul/code/human-framework/node_modules node experiments/harvest/check.mjs`)

Both phones pass, with zero page errors, console errors, failed requests or HTTP errors: WebKit iPhone 13 in 97 s, Chromium Pixel 7 in 117 s.

The finger is steered by the careful bot. Every move reaches the game as a touch `PointerEvent` on the canvas, aimed 34 px low the way a thumb holds.

What the check covers:

- **First visit.**
  - The menu shows only Play and the lab notice.
  - The hold-and-move hint shows after 3 s idle, and the first touch ends it for good.
  - Field 1 is played by touch to the end card: kept 25, 3 stars, all in at 25 to 26 s.
  - Stars are saved, and the save survives a reload.
  - The menu then offers "Field 2" and Today's field.
  - The finished morning is sent once to the lab with its kept grain.
  - The field picker shows fields 1 and 2 open.
- **Pause.**
  - The button pauses, and time stands still.
  - Keep going resumes.
  - Blur pauses, and P resumes.
- **Field 3.**
  - Every neighbour slot is at least 48 px.
  - A real tap hires the strong one; a quick second tap does not send him home.
  - Stop here gives the end card with the why `stopped`. The strong one is paid part of his 22. Kept = cart - pay + bonus, and the ledger names him.
  - Again restarts with one tap.
  - The lab record has outcome `stopped` and the hire event.
- **Today's field.**
  - The same date gives the same field; another date gives another.
  - The device best is saved, and the board grows.
  - A junk daily entry in the save is dropped.
  - The menu shows today's best.
- **Chromium also.**
  - At 360x640, field 12 shows 4 neighbours and Sharpen, each slot at least 48 px, with the lane above the verge and the field inside the width.
  - Desktop: a mouse drag moves the farmer, an arrow key walks, key 1 hires, and Escape pauses and resumes.

Screenshots are in `/private/tmp/night-harvest/`:

- for each phone: `<phone>-1-menu`, `-2-hint`, `-3-mid`, `-4-end`, `-5-hired`, `-6-stopped`, `-7-today`, `-8-today-end`;
- also `small-360-menu`, `small-360-field12` and `desktop`.

## Baseline gaps (before the 2026-11-24 retune)

Current results and remaining gaps are in the dated retune section below. This section records the starting evidence.

- **No human has played it.** The difficulty curve is proven only for the two bots.
  - The need jumps from 46 (field 6) to 83 (field 7), and the clumsy bot is at 0% from field 7 even with the best hires (kept/need 0.53 to 0.64).
  - The careful bot's best clears fields 7 to 12 by only 4 to 12 grain.
  - Fields 7 to 12 are likely too hard for many people. That is the first thing to watch in lab play.
- **The fast one is never in the best set** in bot play. Carrying, not cutting, is the bottleneck, and his early cut sheaves feed the crows. On field 9 his best set keeps 85.2 against 79.7 hiring nobody, but strong+child keeps 100.3.
  - Attempts to make him worth hiring did not work: trample 0.35 down to 0.12, price 13 down to 8, ignoring flattening, and four early gusts.
  - He stays as a choice that looks good and is not. A person may still use him differently than the bot does.
- **Sound** is synthesized for every action, but it was never heard on a real phone. The check cannot hear it.
- **Hire-everyone order:** "hire everyone" in the bots taps in the listed order, so the fast one always refuses after the strong one. A person who taps the fast one first gets him, and then the strong one still works.
- **The lab will refuse sends:** the slug `harvest` is not in human-framework's `LAB_PROTOTYPES` list, so real sends will be refused until it is added there (outside this folder).
- **Phone seed line not added:** `kit/check/phone.mjs` has no seed line for harvest. The brief forbids editing the kit, so this is left undone.
- **Reduced-motion mode** (fewer particles, no shake) was not looked at in a screenshot.

## Ideas left open

- A shared daily board when `/lab-api/board/harvest` exists. The device board keeps the same shape (`{d, k}`).
- Neighbours who remember: a neighbour sent home early asks more next morning.

## 2026-11-24 — difficulty and wheat retune

### Acceptance and decisions

The progression curve below measures the unchanged clumsy brain with a simple hiring policy: nobody on fields 1, 2 and 4; strong on 3; child on 5 and 6; fast on 7–12, hired at 4 s. Solo clumsy results remain separate. This interpretation preserves the existing requirement that even the careful brain must hire to earn its first star late. Lowering only the quotas would let the careful brain pass every late field alone. No bot aiming, reactions or movement changed.

First-star quotas are now 15, 20, 34, 37, 39, 42, 56, 61, 66, 71, 73 and 75. The field 6→7 increase is 14 grain, formerly 37. Late morning limits are 50, 60, 60, 65, 70 and 75 s, formerly 120, 110, 115, 120, 130 and 140 s. Late two-star targets are 64, 68, 76, 79, 80 and 82; three-star targets are 68, 74, 80, 88, 88 and 90, retuned to the shorter mornings. The fast neighbour arrives on field 7, cuts and bundles his own load of 3, then delivers before cutting again. His price remains 8 and trample chance remains 12%. He avoids selecting nest cells and shares the player's nest swing protection.

The hiring search now hires fast before strong when both are selected. “Everyone” therefore measures everyone actually working; it no longer silently omits the refusing neighbour. The refusal rule itself is unchanged and still tested in both orders.

The clumsy curve assertion changed from solo failure on field 12 to the simple-policy progression above: every field must have nonzero success; the last must be 10–25%; each adjacent drop must be at most 25 percentage points and each rise at most 10. The old solo kept/quota trend assertion was removed because the new late hiring gate deliberately separates solo and hired play. The careful first-star assertions retain 90% minimum with the best hires and 20% maximum alone late; the solo gate now includes fields 7 and 8 as well as 9–12. Added checks require fast in the best roster on at least two fields, every quota increase at most 15, and independent fast deliveries within his carry limit. These changes define the new target rather than relax a failed delivery or phone check.

Wheat now has a stem, leaf, 4 paired spikelet rows (8 pointed grains) and awns. The title, standing wheat and sheaves share that shape. Three cached 48×112 canvases draw dry, storm and wet wheat. This replaces detailed geometry work on every frame. Rain leaves blue-grey collapsed stalks, a 0.65 s collapse and splash ring, and a pale blue leading edge. Reduced motion skips collapse interpolation while keeping the colour boundary and stalks. The rain banner says “Uncut wheat is lost.” Fixed the cutting flag assignment that was accidentally inside a comment, so scythe animation reflects cutting again.

### Verification

Commands used the pinned runtime: `fnm exec --using=26.12.0 node`.

`bots.mjs`: exit 0, 0 failures, 236.1 s. Careful: 12 seeds per hiring set. Clumsy: 30 seeds per field, both solo and with the fixed policy. Both brains are unchanged.

| Field | Need | Morning limit (s) | Careful best hires | Best kept mean | Best passes | Solo careful passes | Solo clumsy passes | Clumsy with fixed hires |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| 1 | 15 | 90 | nobody | 25.0 | 12/12 | 12/12 | 30/30 | 30/30 |
| 2 | 20 | 95 | nobody | 30.4 | 12/12 | 12/12 | 30/30 | 30/30 |
| 3 | 34 | 90 | strong | 61.9 | 12/12 | 12/12 | 25/30 | 24/30 |
| 4 | 37 | 105 | nobody | 49.7 | 12/12 | 12/12 | 23/30 | 23/30 |
| 5 | 39 | 110 | child | 64.7 | 12/12 | 12/12 | 25/30 | 21/30 |
| 6 | 42 | 115 | child | 65.2 | 12/12 | 12/12 | 18/30 | 17/30 |
| 7 | 56 | 50 | fast | 67.5 | 12/12 | 0/12 | 0/30 | 10/30 |
| 8 | 61 | 60 | fast | 71.3 | 12/12 | 0/12 | 0/30 | 8/30 |
| 9 | 66 | 60 | fast+old | 81.8 | 12/12 | 0/12 | 0/30 | 10/30 |
| 10 | 71 | 65 | fast+strong | 80.4 | 12/12 | 0/12 | 0/30 | 7/30 |
| 11 | 73 | 70 | fast | 80.4 | 12/12 | 0/12 | 0/30 | 6/30 |
| 12 | 75 | 75 | fast | 81.6 | 12/12 | 0/12 | 0/30 | 6/30 |

The progression percentages are 100, 100, 80, 76.7, 70, 56.7, 33.3, 26.7, 33.3, 23.3, 20 and 20. Largest adjacent drop: 23.3 percentage points. Largest rise: 6.7. Fast is in the best set on all 6 late fields. Late best sets beat hiring everyone by 11.0–19.5 grain and hiring nobody by 12.8–28.2 grain. Careful mornings take 24–115 s; solo clumsy mornings take 51–120 s. The fixed daily sample keeps 83 with fast+strong versus 75 alone.

`bots.mjs --mutate`: exit 1, 17 failures, 229.0 s. Free wages break the direct half-morning wage assertion and the hiring/progression comparisons. No check was suppressed.

`check.mjs webkit`: final exit 0 on the iPhone 13 profile, 100 s, zero page, console, failed-request or HTTP errors. Field 1 finished with 25 kept and 3 stars at 25 s. Rain showed 14 wet-standing cells and 10 cells still standing ahead of it. Viewed the final hint, mid-play and rain screenshots: dry ears and stems are present, the rain boundary is distinct.

The new pixel assertion requires more than 50 golden wheat pixels in the untouched upper quarter-field; it excludes the HUD and cart. It caught an actual blank-crop screenshot during development. Sprite canvases now request CPU readback and flush once before caching. The page draws immediately after beginning a morning or resizing, so clearing the canvas does not wait for an animation frame.

Chromium investigation exposed a defect in the new pixel check: a 3 s rain-test morning darkens wheat to about RGB(178, 143, 68), outside its initial dry-wheat limits. The zero-gold failures from that assertion, including an original-source reference and alternate browser modes, do not establish a rendering regression. Those alternate browser options were not retained. The main canvas keeps its original context options. The corrected classifier requires R>150, G>110, R>1.1G and R>2.3B, while retaining the count of more than 50 pixels. Independent controls accept dry RGB(240,194,79), storm (178,143,68) and darkest storm (160,131,67); they reject soil (176,136,80), stubble (216,182,114) and white (255,255,255). The sample waits for simulation time above 0.05 s and uses the upper quarter-field to avoid the banner. This corrects the new check's false negative rather than suppressing an existing failure.

A prior full retry also failed the unchanged zero-console-error check with an AudioContext device/renderer error; a standalone tone/reload reference did not reproduce it. No error was suppressed. Host load averages reached 222.94, 247.05 and 227.45 during these runs, but the cause of that audio error remains unresolved. The final default Chromium run with the corrected assertion passed; no alternate launch flags remain. The exact final WebKit run also passed with the final foreground/first-frame helper and corrected pixel assertion.

`check.mjs chromium`: exit 0 on the Pixel 7 profile, 148 s, zero page, console, failed-request or HTTP errors. Field 1 kept 25, earned 3 stars and cleared in 24 s. Both normal and reduced-motion rain views had 14 wet-standing cells and 10 still standing. The 360×640 layout and desktop mouse/keyboard/pause checks also passed. Viewed final screenshots from both phones, normal/reduced rain, field 12 at 360 px, and desktop; no missing-wheat artifact remains in those captures.

The check now brings each new context forward and uses `startGame` to wait for a running first frame after each start/restart. Desktop holds last 0.9 and 0.7 simulation seconds with bounded 10 s waits, rather than sampling a fixed wall-clock delay before a loaded window has rendered; the movement thresholds remain more than 1 cell vertically and 0.8 horizontally. All existing input, accounting, save, lab and zero-error assertions remain.

### Remaining gaps

- No human playtest or real-phone audio test. Bot pass rates do not measure enjoyment. Frame timing on a real phone is unmeasured.
- The target curve uses the fixed hires above. Solo clumsy play still fails fields 7–12; solo and hired results are not interchangeable.
- The lab transport in the phone check is mocked. Live lab acceptance is unverified; this folder cannot register or deploy the slug in the external lab service.
- The shared kit suite did not pass in this environment. The broad run failed unrelated kit/3D/hint cases with timeouts and WebGL context loss. The post-change `phone.mjs kit` run passed Chromium but timed out after 150 s on WebKit. No shared files or thresholds were changed to hide those failures.

## 2026-11-24 — Music

The kit's score (`kit/music.js`, Lantern's music) now plays under a morning, and the player plays its tune.

- **Preset.** `flute` (slow attack, a little vibrato: the kit's "garden" voice) with three overrides in `song.js`, no change to the kit: 88 a minute (the flute's 80 is a stroll; a harvest walks), `turn` 0.8, and morning chords in place of Lantern's night ones. Written in D like the kit's: D add9, Bm7, G, A sus4 while the field stands; the kit's bright D, G maj7, A, D once four fifths of the field is cleared. The flute preset plays them a fourth up, in G. A night minor did not suit a sunny field.
- **What plays it** (`song.js`, read by the page and by `bots.mjs`; `sim.js` is unchanged and never calls it):
  - each sheaf the farmer bundles (`pick` by `me`, 29 a minute for the bots, median 0.4 s apart) plays the next note of the morning's tune, in place of the pick sound. The neighbours' sheaves play nothing. When four notes already wait, a pitch from the chord sounding plays as the pick sound (never with the bots: 0 of 2647);
  - a sheaf lost (eaten by a crow, trampled by the fast one, the hare's nest cut) is a note not played: the streak ends, its harmony stops;
  - the hidden stone and the start of the rain are blows: pad, bass and walk drop for two bars;
  - progress: the share of the field cleared; danger: 0.35 for each crow eating, rising over the last 10 s before the rain, full in the rain (a low heartbeat); light: the time left before the rain (below 28% one thin high note each bar).
  - The cart drop, the crows, the stone and every other sound are unchanged.
- **Switch.** "Music: on" beside each Sound button (menu and pause card), on by default because Sound is. Its own key `harvest-music` (`'0'` when off); `harvest-save` is untouched. With Sound off the music is off too.
- **Words.** `words.js` (kit `i18n.js`) holds only `musicOn`/`musicOff` in English and Turkish ("Müzik: açık", "Müzik: kapalı"). The rest of Harvest Morning is still English, so a Turkish phone sees "Sound: on" beside "Müzik: açık".
- **Volume 0.4**, from rendering offline in headless Chromium (the score at volume 1, preset with these overrides; linear in volume): bed (calm, mid-morning, after a 6 s fade-in) peak 0.161, RMS 0.0243; a single melody note peak 0.085; the kit's worst case (full danger, the ending, light nearly out, a pickup every 0.2 s, a blow) peak 0.279. Game effects: a kit tone peaks at its volume; the kit's band-passed noise measured offline (median of 20): cut noise 0.052 (with a 0.015 tone), footstep 0.0084, trample 0.030, soak 0.039. Criteria, fixed before choosing: (1) bed RMS at most a quarter of the quietest effect that signals something, the cut (0.052): 0.0097 ≤ 0.013; (2) the melody note within half to twice the pick sound it replaces (0.06): 0.034 (−5 dB); (3) worst music peak plus the loudest effect (the storm, about 0.47) under 0.9: 0.11 + 0.47. Footsteps (0.0084 peak) are under the bed's RMS: they will be masked while the music plays. I counted them as texture, not a signal; a person should judge that.
- **Checks.**
  - `node bots.mjs music`: 84 mornings (levels 1, 2, 4, 6, 7, 10, 12; 6 seeds; careful with a simple roster and clumsy alone), 91.5 minutes: 2647 tune notes, 0 without a note, 648 lost sheaves (missed notes), 89 blows, 48 rains, latest note 362 ms after its sheaf; 0 failures. Claims: one note for each of the farmer's sheaves and none otherwise; misses and blows as above; every note on the score's grid, in its chord, in the tune's order (`kit/check/music-claims.mjs`); a heartbeat in the rain; no major chord before four fifths is cleared; no high note before the last 28% of the time; a twin morning stepped without music ends identical (digest, result and stats).
  - `node bots.mjs music --mutate`: exit 1. The neighbours' sheaves playing notes: 2866 failures; a sheaf eaten playing a note: 1023 failures.
  - `node bots.mjs`: exit 0 (runs the music claims as section 6). `node bots.mjs --mutate`: exit 1, 17 failures, as before.
  - `phone.mjs harvest`: both phones pass, the hint included. The shared check now also asserts the switch says on at first, the score schedules notes in a run, off is saved under `harvest-music` and schedules nothing after resuming, and off survives a reload.
  - `check.mjs`: exit 0 on both phones (field 1 by touch kept 25, 3 stars, 25 s and 26 s).
  - Looked at: the pause card (Sound and Music side by side, WebKit iPhone 13) and the Turkish menu at Pixel 7 size.
- **Not verified.** Nobody has listened: every number above is measured, none heard. What to listen for: does each sheaf picked up sound like a note of a tune rather than a blip, and does a quick run of pickups sound like a phrase; does a crow taking a sheaf leave a gap you notice; do the stone and the rain make the music drop out for a moment and come back; does the heartbeat with one crow down feel too much (it starts with a single eating crow); do the chords brighten near the end of a good morning; are the cut swish and the footsteps still heard under the music; is the volume right on a phone speaker.
