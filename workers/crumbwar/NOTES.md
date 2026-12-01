# Haul

## First visit · owner pick 2026-12-01: b, one button

The owner picked b ("a single button to start with the coach to learn the game"). It is now the default for a guest with no rated or bot games and no results. "Skip to rated play" is a plain text link under the button, so the Coach match is the only button. `?first=a` previews the other style and `?first=0` gives the ordinary home (the page tests use it). A guest who arrives by an invite link sees the invite instead. The recording notice in the lobby is the chip (kit notice style b). The draft text below is kept for the record.

## First-visit previews · draft for an owner pick, 2026-11-30

A first-time-player audit found the climb home greets a stranger with "Your Elo 1500 · Provisional · 0 of 5 rated games · Not on the leaderboard · publish in You", and the main button is a rated challenge. Losing it to Pollen at K 32 costs 32 × 0.76 ≈ 24 Elo. `?first=a|b` previews two first visits. Without it, the default since PR 619 applies: an unrated Coach challenge as the Climb main button (next section), so the owner's pick is between that default and a or b. Both apply only to a guest with no rated or bot games and no results, so every existing player sees the current home.

- **a · Coach first.** The main button is "Play your first match · vs Coach · unrated" with the goal line under it. The Elo number gives way to "No Elo yet · it starts with your first rated game"; the ladder stays below with the rated challenge as an ordinary button.
- **b · One door.** Only the Coach button, its goal line, Invite and the notice until the first game. "Skip to rated play ›" shows the rest for this visit.

Both start the same unrated Coach challenge that "Learn with Coach" starts. Ratings, offers, allowances and the bots are unchanged. Not played by a person; rendered with the lobby API stubbed (status null, board from `BOT_ANCHORS`).

## Fresh guests and lobby counters · review, 2026-11-30

A first-time-player audit found the Climb home's main button was a rated Pollen challenge for a stranger; losing it at K 32 costs about 24 Elo. On Climb, a guest who has finished no game, Coach included (`profile.finishedGames` 0 and no results), now gets "Challenge Coach · Unrated" as the main button, and "Learn with Coach" hides so Coach is not offered twice. One finished game moves the button to Pollen. Doors and Arena keep their main buttons. Two further first-visit styles wait for an owner pick in draft PR 570.

Simulated-bot reviews reported that the old cues lost: Pollen's 58%, Tug's 62% on short-sugar, and Rival's won only on short-haul. The haul-bots-3 lobby used the round-3 end-of-match tips word for word: Pollen "Push with twenty, recall ten at 16s, push again at 26s.", Tug "Send all twenty by five seconds.", and for Rival on short-sugar "Hold 16, drop to 14 when sugar pays triple, back to 16 after." (`cue-rival-short-sugar`; bot results now carry `layout` so the results list picks it). These loss rates come from the reviews and were not re-measured here; the times assume the 45-second first round. The board's Provisional label and the placement label read the server's `provisional` flag (`players.established`: five rated games that reached the horn); the placement count still adds forfeits, so it is capped below the total while provisional. Turkish changes are not native-reviewed.

## Bot challenges and ranked fallback

The entry ladder shows Coach (the Practice policy), Pollen and Tug immediately. Beat the previous bot in a completed round, or reach the new bot's Elo minus 100, to unlock a higher tier permanently. The reservation stores the successor's ID. Deploying a reordered ladder cannot change that reward.

The server cannot verify the private notes key. Anyone who reads the source can call `tester-unlock` for their own guest. The coordinator accepts the sole consequence, early access to harder bots.

**Coordinator decision on Provisional.** Start at 1500. The first five rated results against people and bots combined use K = 32. An unlocked bot can rate a provisional player across any Elo distance. After placement, bot games use K = 16; a bot more than 200 Elo below the player stops counting, and a bot above the player always counts once unlocked (owner, 2026-11-29: low-rated players must always have a way to climb back; the upper rating limit for Pollen is its published Elo plus 200). Human ranked games retain K = 32. Coach always plays unrated. The limit of three rated games per opponent per UTC day applies during placement too. A void consumes no allowance, changes no rating and never counts toward placement. The leaderboard keeps human and bot counts separate.

At 15 seconds, a queued guest can accept a bot offer or keep searching. Stopping practice closes the embedded game and keeps the original queue ticket. A human pairing takes precedence over a bot fallback. A bot reservation pins the policy ID and version, Elo, K, rated status, UTC day, ruleset, layout, seed and successor. An identical retry returns the reservation, even after midnight. Different terms require an explicit Resume. A cached client can still accept the original empty, unrated Practice offer. A client without bot-term support must reload before entering a bot duel. Haul frames remain protocol 7. The reconnect control adds an optional remaining grace duration in milliseconds.

**Rollback procedure.** Keep the Durable Object storage and schema when reverting the Worker. The database trigger rejects a nonvoid rated bot settlement until the ladder writes its settlement receipt in the same transaction. During rollback the match retains its terminal outcome and its alarm retries delivery. Restore the bot-aware ladder and allow the alarm to deliver it. Verify one result, one Elo change and one allowance charge. A reserved game whose policy version is no longer installed voids before play. The rollback regression in `test/arena-ladder.test.mjs` exercises the old terminal UPDATE followed by two deliveries.

A forfeit requires a live frame and at least one accepted move. In a bot duel the bot's accepted move also counts. A terminal storage failure retries the chosen result before the timer stops. A second failure leaves the result pending for the timer or watchdog. Total storage loss before the first successful write cannot recover an in-memory outcome.

**Play feedback.** The scoreboard uses the bot's name or the other player's published alias. A private alias displays as “Player.” Bot tips default on. The admitted run records the preference so taught and untaught losses can be compared. An unbanked cracker stays on screen at the horn and the card compares net sugar scores. Turkish Brace uses “Sıkı tut.” A native speaker still needs to check that label in play.

**Browser verification.** On fresh local storage, run `loadtest/review-browser.mjs` for both queue languages and bot results, `loadtest/arena-round-robin.mjs` for socket settlement and `loadtest/haul-walk.mjs` alone for geometry. In 3ec3a88 a loss cue lengthened the end card; on a narrow viewport a wrapped cue could reduce board height at frame 5. The cue now uses a board overlay. The walk retains its board-height assertion and reports the measured dimensions.

**Verified before delivery.** All 378 Worker tests passed on Node 26.12.0. Native workerd with SQLite rejected the pre-bot ladder’s settlement write during rollback, then applied the pending loss exactly once after restoring the new ladder. A separate workerd WebSocketPair check paired two guests and dropped one at the opening frame without an order. Both seats received a zero-delta void in their history. Haul and Rush Hill passed their balance checks. Disabling purchases made the Haul check fail as expected. The browser walk and external socket load tests still require a host with loopback access.

### Current calibration · haul-bots-4

Tug opens with twelve pullers at one second, Tempo with two at one second, and Marshal with one scout at two seconds. Their reactive orders use a published frame and execute ten ticks later. Pollen keeps its seeded opening guard at tick zero and uses the same delay for subsequent decisions. Its cracker-position threshold moved from 0.30 to 0.26 to account for that delay.

While the cracker is locked, Tug, Tempo and Marshal watch for an opposing crew of at least fifteen. They recognize pressure when the opposing crew outnumbers their own, adds at least nine pullers within two seconds, or reaches parity after three increases without a recall. Each bot can cover from three seconds onward. The seed fixes the chance of early cover at 50% for Tug, 60% for Tempo and 87% for Marshal. All three cover a sustained opening that has pulled the cracker over 0.45 board units toward the opponent. A drop below twelve ends that opening.

The defenders use the visible position, opposing crew and ticks left to estimate how many foragers they can spare. On short-haul, Tempo keeps enough foragers to afford Sprint when the opponent stages a reinforcement. Marshal ordinarily sends sixteen at four seconds on short-sugar, and sixteen or twenty at four and a half seconds on short-haul, where it buys Sprint when it can.

#### Fitted ladder

The fit uses 1,024 seeds. Each adjacent score below uses 2,048 separate seeds, both seats and both layouts, for 8,192 grade-one matches. The release gates require 80–120 fitted Elo between neighbors, a pooled 95% score interval inside 60–70%, and a positive lower bound for each of the six paired counters. A dagger marks a layout advisory below 45% or above 85%. [Calibration evidence](calibration/haul-bots-4.json)

| Bot | Elo | Fitted gap | Pooled score | 95% score interval | Short-haul | Short-sugar |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Coach | 1200 | — | — | — | — | — |
| Pollen | 1300 | 100.2 | 63.6% | 61.8–65.4% | 72.9% | 54.3% |
| Tug | 1408 | 108.1 | 62.3% | 60.5–63.8% | 50% | 74.6% |
| Tempo | 1520 | 111.4 | 63.9% | 62.4–65.2% | 58.5% | 69.2% |
| Rival | 1638 | 117.9 | 61.8% | 60.6–63% | 86.5% † | 37.1% † |
| Marshal | 1724 | 86.6 | 65.4% | 64.5–66.5% | 30.9% † | 100% † |

Rival moved from 1595 to 1638 through the joint fit. A fresh 1500-rated guest now unlocks Rival by beating Tempo or reaching 1538. Coach remains unrated.

#### Fixed openings and literal cues

The comparison uses commit `64b6b9c` as the baseline. Each cell uses the same 512 seeds starting at `seedFor(5_000_000)`, with the human playing both seats. Values are human percentages in short-haul/short-sugar order. An arrow shows before → after. A single pair gives the same rounded percentages in both runs. Scheduled openings count a draw as half. The cue row counts outright wins and uses a ten-tick human reaction.

| Human order | Tug | Tempo | Marshal | Coach | Pollen | Rival |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 20 at 2s | 40/17 → 24.8/23.8 | 21.2/19.1 → 10/27.5 | 22.1/4.3 → 0/0 | 100/100 | 43/43 | 0/0 |
| 20 at 3s | 40/35.1 → 24.8/39.8 | 21.2/19.1 → 10/29.5 | 22.1/19.7 → 0/9.2 | 100/100 | 43/43 | 0/0 |
| 20 at 4s | 40/35.5 → 24.8/40 | 21.2/22.9 → 10/43.8 | 13.7/21.5 → 0/12.9 | 100/100 | 43/43 | 0/0 |
| 20 at 5s | 38.3/41.2 → 24.8/39.9 | 19.5/22.9 → 10/43.8 | 0/26.8 → 6.9/15.4 | 100/100 | 70.3/43 | 3.2/0 |
| 20 at 6s | 17/36.7 → 11.9/48 | 8.8/10 → 10/10.2 | 0/26.6 → 0/9.8 | 100/100 | 43/48.8 | 0/0 |
| 20 at 7s | 17/17 → 11.9/11.9 | 5.1/8.4 → 10/10 | 0/0 | 100/100 | 43/53.9 | 0/0 |
| 4 at 1s, 20 at 5s | 36.9/35.1 → 24.8/39.8 | 22.9/22.9 → 10/43.8 | 0/26.6 → 0/15.4 | 100/100 | 100/43 | 0/0 |
| 8 at 3s, 20 at 4s | 94.9/98.6 → 24.8/39.8 | 93.6/82.2 → 10/29.5 | 99/76.9 → 0/9.2 | 100/100 | 70.3/43 | 0/0 |
| 8 at 3s, 20 at 5s | 94.9/98.6 → 24.8/39.8 | 93.6/82.2 → 10/29.5 | 96.3/93.5 → 0/14.5 | 100/100 | 100/43 | 0/0 |
| 8 at 3s, 20 at 6s | 94.9/100 → 24.8/39.8 | 87.1/100 → 55.3/43.8 | 58.4/100 → 11.5/15.4 | 100/100 | 100/75.8 | 0/0 |
| 8 at 4s, 20 at 5s | 94.9/100 → 24.8/40 | 93.6/100 → 10/43.8 | 96.3/100 → 0/15.4 | 100/100 | 100/43 | 0/0 |
| 8 at 4s, 20 at 6s | 94.9/100 → 24.8/44 | 87.1/100 → 55.3/43.8 | 58.4/100 → 11.5/15.4 | 100/100 | 100/75.8 | 0/0 |
| 8 at 4s, 20 at 7s | 94.9/84.6 → 24.8/48 | 87.1/62.3 → 52.5/15.8 | 96.3/18.4 → 13.7/2.7 | 100/100 | 100/100 | 42.6/0 |
| 8 at 5s, 20 at 6s | 53.4/100 → 24.5/44 | 87.1/100 → 52.5/43.8 | 28.1/100 → 10.9/15.4 | 100/100 | 81.1/75.8 | 2.5/0 |
| 8 at 5s, 20 at 7s | 94.9/84.6 → 24.8/48 | 87.1/62.3 → 52.5/15.8 | 85.7/18.4 → 0/12.1 | 100/100 | 70.3/100 | 0/0 |
| 8 at 5s, 20 at 8s | 94.9/35.7 → 37.1/23.8 | 87.1/44.5 → 52.5/10 | 65.8/0 → 0/0 | 100/100 | 70.3/100 | 0/0 |
| 20 at 7s, Sprint at 7.5s | 100/100 → 48/60.4 | 55.7/22.9 → 52.5/43.8 | 47.7/26.8 → 1/15.4 | 100/100 | 100/100 | 100/0.4 |
| 17 at 4s | 94.9/35.7 → 24.8/24 | 87.1/44.5 → 37.5/10 | 23.4/0 → 1.8/0 | 100/100 | 43/43 | 0/0 |
| 15 at 4s | 39.5/35.7 → 11.9/23.8 | 87.1/44.5 → 10/10 | 0/0 | 100/100 | 43/43 | 0/0 |
| 4 at 3s, 17 at 5s | 94.9/35.7 → 24.8/24 | 87.1/44.5 → 37.5/10 | 94.5/0 → 0/0 | 100/100 | 70.3/43 | 94.2/3.7 |
| 11 at 2.5s, 15 at 4.5s, 19 at 6.5s | 100/100 → 47.1/48 | 100/100 → 16.2/43.8 | 100/100 → 0/15.4 | 100/100 | 43/43 → 100/43 | 0/0 |
| 7 at 2s, 11 at 4s, 15 at 6s, 20 at 8s | 94.9/100 → 24.8/39.8 | 100/100 → 16.2/43.8 | 100/93.5 → 0/10.5 | 100/100 | 100/61.3 | 0/0 |
| 8 at 2.5s, 12 at 4.5s, 16 at 6.5s, 20 at 8.5s | 94.9/99.8 → 24.8/39.8 | 100/100 → 16.2/38 | 90.2/100 → 0/15.4 | 100/100 | 43/43 → 100/45.3 | 11.5/0 |
| Literal cue | 100/74.4 → 100/85 | 100/82.2 → 100/99.8 | 4.5/26.8 → 98.8/100 | — | — | — |

Run `node calibration/fixed-openings.mjs` from the Worker directory to repeat the 23 opening checks and the three cue replays. The final three scheduled rows cover slower ramps discovered during review. Each layout has its own cap of 70% against Tug, 60% against Tempo and 50% against Marshal. Each literal cue must win at least 75% on each layout. The same command accepts a starting seed index. Additional 512-seed runs used 9,000,000, 11,000,000 and 13,000,000. The final policies and cues were fixed before the 13,000,000 sample was opened. All four batches passed. On that last sample the highest human opening scores (short-haul/short-sugar) were 48.4/60.4% against Tug, 49.6/38.1% against Tempo and 12.5/14.1% against Marshal. The corresponding cue wins out of 1,024 were 1,024/876, 1,024/1,022 and 1,010/1,024.

The first 20 openings gave the same scores against Pollen before and after. On two of the additional slow ramps, the delayed Pollen gave up 100% on short-haul, up from 43%. The opening caps apply to Tug, Tempo and Marshal.

### Earlier calibration · haul-bots-3

Tug sends twelve at one second, changes its crew at seven seconds and braces once its crew grips. Tempo sends two at one second, reinforces at six seconds and buys Sprint when it can. Both choose their reinforcement size from the visible sugar pile. Coach sends four at three seconds and two more at eight, then demonstrates Sprint at nine seconds and Brace at twenty-two (`play/practice.js`; a purchase lands only when it is valid, so the lobby line names the schedule rather than a move count). Pollen starts with a small rope crew. Marshal sends one scout at two seconds and commits at four: sixteen on short-sugar; on short-haul sixteen (90% of seeds) or twenty, after it has banked the ten points for Sprint, which it then buys once. Both Tug and Tempo Brace (Tempo when Sprint is unavailable). Rival matches all 48 reference order traces.

| Bot | Elo | Fitted gap from preceding bot | Wins over preceding bot |
| --- | ---: | ---: | ---: |
| Coach (Practice) | 1200 | — | — |
| Pollen | 1297 | 96.8 | 63.6% |
| Tug | 1397 | 100.4 | 64.4% |
| Tempo | 1491 | 94.2 | 64.7% |
| Rival | 1599 | 108.0 | 63.8% |
| Marshal | 1707 | 107.6 | 65.3% |

Each win rate uses 8,192 grade-one games on held-out seeds, balanced across seats and layouts. Tempo drew 48 games against Tug, giving it a 65.0% expected score when draws count half. The other adjacent pairs had no draws. All five expected-score confidence intervals lie inside the 60–70% acceptance band. All six paired counters improved their bot matchup. These are simulated strengths. [Aggregate calibration evidence](calibration/haul-bots-3.json)

### Earlier calibration · haul-bots-2

The coordinator chose **Practice 1200** to put the initial human rating of **1500** in the middle of the ladder, six points above Tempo. The owner reported eight wins in thirteen games against Practice and one in sixteen against Rival. That ordering supports the choice of origin. The point estimates retain the measured gaps between bots. The intervals measure sampling uncertainty across simulation seeds. Population-level calibration against human players remains open. Every bot has a learnable counter. The repeat-farming proxies describe how often those counters win and have no role in rating eligibility.

| Bot | Elo (95% interval) | Strongest repeatable proxy, wins in 512 | Paired counter gain in expected score |
| --- | --- | --- | --- |
| Practice | 1200 (fixed) | 512, ten pullers at four seconds | +100.0 points |
| Pollen | 1295 (1283–1307) | 512, minimum defense | +29.3 points, commit early from four to twenty |
| Tug | 1394 (1377–1410) | 512, minimum defense | +49.8 points, release the extra defenders for sugar |
| Tempo | 1494 (1477–1511) | 506, one fewer puller after its commitment | +11.7 points, reinforce at Brace expiry |
| Rival | 1597 (1589–1605) | 512, switch rush or harvest by layout | +50.0 points, renew the push after recalling for sugar |
| Marshal | 1696 (1688–1704) | 512, draw its Brace | +50.0 points, harvest and renew while its Brace is still active |

Each paired counter starts with the same opening in both conditions. The control omits the listed intervention. Rival's proxy sends twenty at three seconds, recalls to ten at sixteen seconds and returns to twenty at twenty-six seconds. Its control omits the last push. Each counter's lower 95% bound exceeds zero on the held-out sample.

| Higher bot against preceding bot | Wins | Draws | Losses | Expected score (95% interval) |
| --- | ---: | ---: | ---: | --- |
| Pollen | 5,344 | 10 | 2,838 | 65.3% (64.4–66.2%) |
| Tug | 5,344 | 0 | 2,848 | 65.2% (63.6–66.8%) |
| Tempo | 5,190 | 0 | 3,002 | 63.4% (61.4–65.0%) |
| Rival | 5,418 | 44 | 2,730 | 66.4% (65.4–67.5%) |
| Marshal | 4,916 | 738 | 2,538 | 64.5% (63.6–65.4%) |

The grade-1 round robin swaps seats and gives both layouts equal weight. The Bradley–Terry fit uses 1,024 training seeds and one pseudo-draw per pair to keep estimates finite. The direct matchups use 2,048 disjoint evaluation seeds. Each of 400 bootstrap resamples draws whole seeds, preserving paired seats, layouts and opponents. A draw scores one half. The neighboring fitted gaps are 95, 99, 100, 103 and 99 Elo.

The farming and counter trials use 128 evaluation seeds. The score-following and single-Brace families were held out of strategy selection. A separate proxy chooses one named opening per visible layout on sixteen training seeds, then repeats those choices on evaluation seeds. Six of fifteen ranked matchups reverse by layout. In 4,168 of the 122,880 evaluation games the cracker remained unbanked and each side delivered at most twenty grains. The 16-seed robustness samples at grades 4 and 8 change the tier order. For example, Marshal scored 50% and 0% against Rival there. The published ratings apply to ranked grade 1.

From the Worker directory at 3ec3a88, `node measure.mjs haul --calibrate --check` reproduces this earlier report and verifies the five adjacent bands and six paired counters. `node measure.mjs haul --check` checks the policy and rules digest, public anchors and an independent sample alongside the existing Haul checks. The order-trace parity check is in `test/haul-bots.test.mjs`. The aggregate results and the published anchors are versioned together. [Frozen evidence](calibration/haul-bots-2.json)

Assign a new version before publishing a changed fit or policy with `--calibrate --write-anchors`. A future human calibration can compare predicted scores with observed results in a separate group of players before changing the origin.

## Standalone game and unified lobby · 2026-11-28

The all-games page lists Haul at `/haul/`. Practice and Find a rival start a round in one tap. Ranked and Invite a friend share the same lobby, including Elo, recent results and the opt-in leaderboard. Crumbwar keeps Classic, Feast and Rush. Each Crumbwar menu links to Haul.

| Request | Destination |
| --- | --- |
| `/haul` | 301 to `/haul/` |
| Navigating to `/crumbwar/haul/` or `/crumbwar/duels/haul/` | 301 to `/haul/`, including the query. Browsers inherit the fragment. |
| Old ranked tab fetching the game shell or opening its queue iframe | `/haul/play/` |
| Casual and Practice sockets | `/haul/socket` and the existing `/crumbwar/play` |
| Ranked and invite actions and sockets | `/haul/api/arena/`, with `play` for the socket. The original `/crumbwar/api/arena/haul/` prefix also works. |
| Haul status, metrics and health | `/haul/api/` and the existing `/crumbwar/api/` |

Both games use the same Worker. The existing room names, ladder pool, Durable Object classes and migrations carry over. Haul still uses protocol 7. The Worker copies a valid legacy guest cookie onto the new Arena API path so a returning player keeps their Elo and active ticket. Haul reads existing groove and cloth preferences when initializing its settings.

The kit accepts a supplied game slug. The Human Framework receiver checks `LAB_GAME_IDS` in `apps/site/src/lab/linked.ts`. To switch recording to `haul`, add it to `LAB_PROTOTYPES` in `apps/site/src/lab/games.ts`, deploy the receiver, then update Haul's recorder and per-game opt-out handling. Until then Haul sends `crumbwar` with its existing mode field. The site's route-collision check in `scripts/experiments.test.mjs` requires the coordinator to add `haul` to `reservedPaths` in `worker-settings.mjs`.

All 327 Worker tests and three catalog tests passed in-process. Restoring the extra bot offer failed the queue state tests in English and Turkish. The Haul and Rush Hill measurements exited 0. Haul with spending disabled exited 1, as required. The simulation, rival orders, scoring, clock and wire modules matched their source before the move byte for byte. The coordinator runs `loadtest/review-browser.mjs` on a fresh local ladder to check the 390 px lobby, a complete queued Practice round and the handoff when a second browser joins. Run `haul-walk.mjs` for live input and recording, `review-sockets.mjs` for old/new client interoperability, and `arena-round-robin.mjs` for ranked settlement. Use fresh local state for each run. After deployment, verify both game addresses, redirect queries and invite fragments, cache and robots headers, and a guest returning with only the old cookie.

## One more ant · protocol 7

The slider shows two arrivals. “Already sent” times the first ant due from the current order. “Send ant 7” times the extra ant the next slider step would assign. Its ring follows the same body on the field. The line below says whether the ant switches empty-handed, drops a grain, or delivers it before its turn in the queue. For a dropped grain, it shows when that grain would have scored and its value at delivery, including the triple-sugar window. Times use the match clock and assume both players keep their other orders and purchases fixed.

The simulation assigns a fixed prefix of each crew to the rope. At a target of six, the candidate is always ant seven. The stability test follows the same candidate across 35 public frames spanning 8.5 seconds while the nearest runner changes. A slider move selects the new candidate immediately. Its timing appears when the room confirms the order.

Protocol 7 carries both forecasts for each seat. At seed 205, round 8, tick 70, replay from the rounded field coordinates predicted a dropped grain. The actual ant switched empty-handed. At seed 110, round 1, tick 360, rounding predicted the cracker would bank first. The actual ant attached 24 ticks later. The room now projects from its full-precision positions before encoding the frame. These cases and the 77-tick sugar delivery at seed 46 are in `test/haul-forecast.test.mjs`.

The live camera fits both nests and both sugar piles. Dotted paths show the routes. Returning ants carry outlined grains. In the 372-pixel-wide field used for the 390 × 844 phone fixture, the cracker spans 97 pixels and the grip counts use 13-pixel type. The paint test checks all 20 candidate slots and keeps the sugar labels clear of the ring. The browser walk adds a frame of the first laden return before any input.

In-process verification passed 272 Crumbwar tests, all 50 balance checks (including 480 pinned Rival outcomes), and all 17 transport workloads. The coordinator owns the browser walk, socket checks and deployment. No person has played this version.

## Haul Duels · first Arena ruleset

The original unlisted entry at `/crumbwar/duels/haul/` offered a ranked human duel, immediate novice Practice and an unrated private invite. A queued player sees the Practice offer after 15 seconds. Continuing to wait keeps their original place. The private invitation expires after five minutes and admits one other guest. Before the move, the casual page at `/crumbwar/haul/` used the room directory through `/crumbwar/play?mode=haul`.

| Decision | First slice |
| --- | --- |
| Game | Every duel uses Haul round one, seed 1, short-haul, 20 Hz and a 45-second simulation clock. Both seats are fixed before tick one. The adapter uses the existing Haul simulation, input validation, wire frames and novice orders. |
| Identity | Choosing a guest action creates an opaque guest ID and a generated alias. The HMAC-SHA256 cookie is host-only, scoped to the Arena API, HttpOnly, Secure and SameSite=Strict. It expires after a year. Clearing the cookie or changing the signing key loses access to the old identity. |
| Queue | One pool named `haul:opening-v1`. The mutual Elo band starts at 100 points and widens by 100 every ten seconds to 800. Within the band the oldest eligible ticket wins. A ticket expires after 30 seconds without a poll. Seat reservations last 45 seconds before start. Cross-region latency has not been measured. |
| Ladder | Guests start at 1500, K is 32, and the rating becomes established after five scored ranked games. Each guest has one active match. The ladder admits six new entries per guest per minute and two ranked starts per unordered pair per rolling 24 hours. The Worker also uses its existing per-address join limiter. |
| Disconnect | The clock pauses if a player drops. Each seat has 12 seconds of cumulative reconnect time during a round. A clear leaver forfeits. If both players exhaust their time offline, the round is void. An interrupted simulation with no durable terminal result also voids. |
| Settlement | The match saves its terminal outcome before delivery. Its alarm retries delivery after a lost acknowledgment. The ladder validates the starting roster, ruleset and season, records the result, transfers a single rounded Elo delta and releases both seats in one SQLite transaction. Duplicate delivery returns the existing decision. Only a ranked horn or forfeit changes the ladder. |

The Worker exposes lobby actions under `/crumbwar/api/arena/haul/` and its authenticated socket at `play` under that prefix. Migration `v2-arena` adds the SQLite classes `Arena` (binding `ARENA`) and `ArenaMatch` (binding `ARENA_MATCH`). Every match has a separate object. The API obtains the roster from the ladder before forwarding a socket.

**Stored data.** The ladder stores the private guest ID, alias, publication choice, Elo, ranked count, admission counters, active reservation, queue times, expiring invitation and match history. The match stores its roster, phase and terminal result for recovery. The public board shows up to 50 opted-in aliases with Elo and ranked games. Guests can unpublish their entry and still read their own rating and ten most recent results. Ranked lab starts and summaries carry `mode: "haul-ranked"` and `ratingEligible: true`. Arena IDs, aliases, invite tokens and Elo stay out of lab records.

**Trial measurements.** The existing Analytics Engine dataset uses index `arena` and the ruleset in `blob1`. For `blob2 = 'paired'`, `double1` is one seat’s queue time in milliseconds. Its median and p95 describe paired players. Compare paired seats with new `queued` tickets for the human match rate. Compare `fallback` with `offer` for bot take-up. Match events record reconnects, terminal reason, winning seat and absolute score margin when available. Count unordered pairs in the private ranked match table to measure repeat-pair concentration. Report aggregate measurements.

**Coordinator acceptance.** Run a scheduled five-player round robin. Every participant must finish a human duel. The odd player must be able to choose clearly labeled solo play. Claim an invite and finish it unrated. Replay a ranked settlement and verify both ratings and game counts change exactly once. The script plays all ten pairings, one fallback and one invite through normal client inputs. It checks the authoritative horn, each guest’s result, Elo and game count, every duplicate acknowledgment, and a total of 7500 Elo after every round.

From the repo root, start Wrangler on fresh local storage. Keep this server running while the second command runs in another terminal. Both variables below belong to this local run.

```sh
arena_store=$(mktemp -d)
pnpm exec wrangler dev --config workers/crumbwar/wrangler.jsonc --local --port 8799 \
  --persist-to "$arena_store" --var "ARENA_SECRET:$(openssl rand -hex 32)" --var ARENA_TEST_RETRY:1
```

```sh
node workers/crumbwar/loadtest/arena-round-robin.mjs
```

Stop the local server and remove its temporary storage after the trial. Before deployment, the coordinator sets a stable production `ARENA_SECRET` with `pnpm exec wrangler secret put ARENA_SECRET --config workers/crumbwar/wrangler.jsonc`. The production configuration omits `ARENA_TEST_RETRY`.

**Verification on Node 26.12.0.** In-process, `node --test workers/crumbwar/test/` passed 298 tests, including 38 new Arena cases. Injecting a storage error on the second player’s rating update rolled back both seats. Disabling the duplicate-result guard made the retry regression fail. The round-robin script also passed in-process against both DO classes with SQLite, simulated sockets and an accelerated clock. The existing 50 Haul balance checks passed. The repository lane passed 138 checks and skipped its offline lab-slug lookup. Wrangler 4.164.0 bundled both DO bindings and the static assets in a dry run. The kit phone check requires a loopback listener, which the sandbox denied.

**Remaining acceptance.** Verify browser enrollment, opt-in, reconnect and recording, the real-socket round robin, a deployment with legacy Haul clients connected, and the scheduled five-person trial. No person has played this Arena slice. Accounts and passkeys, seasons, leagues, calibrated bot tiers, a second title and the separate Arena Worker wait. Classic, Feast and Rush remain in the Worlds family.

## Whole points and Practice · protocol 6

One banked grain earns one point, or three during the sugar bonus. Sprint costs 10 points, Brace costs 20, and the cracker scores 240. Both languages, the scoreboard, purchase events and final recording use those units. Every grain scores the moment it reaches the nest, so scores move one point at a time (owner request, 2026-11-28: scores that only moved in tens hid the per-grain rule). The rival still reads food from a coarse ledger that settles in loads of ten, as the whole game did before. Its orders matched the ten-grain simulator in all 720 compared matches (30 seeds, 2 layouts, rounds 1 and 8, 6 scripted plans), and every cracker owner matched, so the late-pull bait still works (seed 42: four more pullers at 38 s bank the cracker at tick 886, 336–111). What changed is sugar-only finishes: across those 720 matches, scripted plans won 80, tied 94 and lost 546 before; with per-grain scoring they win 33, tie 12 and lose 675. Most old ties and many old sugar wins came from up to nine unbanked grains being dropped at the horn.

The competitive reference was the PR 475 simulator (`584f0cd6`). An in-process comparison covered all five existing scripted plans, twelve seeds, both seats, both layouts and rounds one and eight. All 480 matches had the same winner, including ties. Banks and scored events matched ×10 across 393,360 ticks and 27,660 events. The rival made the same purchases and slider moves on the same ticks. On short-sugar seed 42, holding 16 on the rope loses 110–120. Adding four pullers at 38 seconds banks the cracker at tick 886 and wins 340–110. The regression is in `test/haul-sim.test.mjs`.

Rival remains the primary start button. Practice has its own matchmaking directory, permits one human per table, and keeps the same opponent on reconnect and rematch. Its bot starts on sugar. In protocol 6 it sent four ants at 5 seconds, tried Sprint at 8, raised its pull to six at 14 and tried Brace at 22. The current schedule sends four at 3 s, six at 8 s, then tries Sprint at 9 s and Brace at 22 s. A purchase requires the usual points and a valid target. The schedule never reads the opponent or the horn. Practice runs and summaries carry `mode: "haul-practice"` and `ratingEligible: false`. Competitive recordings retain `mode: "haul"`. Protocol 6 marks the new point scale and the room supplies the mode in every frame.

| Scripted player | Round | Practice | Rival |
|---|---:|---:|---:|
| Send ten pullers at 4 s. Never spend. | 1 | 48 wins | — |
| Repeat the beginner plan on the shorter clock | 8 | 48 wins | — |
| Send ten pullers at 7 s. Never spend. | 1 | 48 wins | 48 losses |

Each row covers twelve seeds, both layouts and both seats. The last plan ranked first among 320 candidates on eight separate training seeds, by Practice wins and then total score margin. Rival results played no part in selection. An earlier Practice schedule sent five pullers and then eight. The beginner won only 24/48 on round eight, so we reduced the Practice allocations and kept the round clock.

The slider helper estimates when the next assigned ant will reach the cracker. The tow track keeps the time home under the current grips. Sprint and Brace each show their price, effect and duration at the button. Reading five phone-sized previews in-process exposed overlapping edge markers after the horn and a result pile that still pictured one grain per ten. The final frame hides the markers. Each result tile shows the remaining sugar points beside the total, and the card identifies who banked the cracker. The walk covers the welcome, opening, first deposit, contested rope and result in English and Turkish, along with choosing and leaving Practice.

In-process verification on Node 26.12.0 passed 260 Crumbwar tests, all 50 balance checks and all 17 transport workloads. The default measurement checks all 480 final score pairs and cracker owners against the PR 475 reference. A temporary 241-point cracker failed that check. The peak rolling second used 1,267 bytes per client including framing. Disabling spending failed six purchase checks. The repository lane passed 138 checks and skipped one. Browser layout, socket delivery and deployment remain for the coordinator. No person has played this revision.

Run the in-process checks from the repo root:

```sh
node --test workers/crumbwar/test/
node workers/crumbwar/haul-measure.mjs --check
node workers/crumbwar/haul-measure.mjs --off --check  # expect six purchase checks to fail
node workers/crumbwar/loadtest/haul-bench.mjs
npm run check:lane
```

The coordinator runs the browser walk and socket check against a fresh local Worker. Start the Worker in one terminal, then run the two probes in order in another:

```sh
"$HOME/code/games/node_modules/.bin/wrangler" dev --config workers/crumbwar/wrangler.jsonc --local --port 8799 --var LOADTEST_KEY:local-review

PLAYWRIGHT="$HOME/code/human-framework/node_modules" node workers/crumbwar/loadtest/haul-walk.mjs /tmp/crumbwar-haul-v7
WS_DIR="$HOME/code/games/node_modules/.pnpm/ws@8.21.0" node workers/crumbwar/loadtest/review-sockets.mjs --packing
```

After merge and successful CI on the clean main commit, deploy the Crumbwar Worker from that commit. Compare the served protocol and page with the same checkout.

```sh
"$HOME/code/games/node_modules/.bin/wrangler" deploy --config workers/crumbwar/wrangler.jsonc
curl -fsS https://play.adamwhite.work/crumbwar/haul/wire.js | cmp - workers/crumbwar/public/crumbwar/haul/wire.js
curl -fsS https://play.adamwhite.work/crumbwar/haul/ | cmp - workers/crumbwar/public/crumbwar/haul/index.html
```

## The first human play · allocation and spending

The owner played the live two-crew build from PRs 466 and 470.

> Yeah it is flat, but has some potential. We just need to have the ability to make broader range of decisions. Sacrifice a sugar to speed up a crew for example. And instead of having 2 crews in bulk, have sliders on sugar vs pull. Start with everyone on sugar so we don't miss the first few seconds where rivals make a move quickly.

Both colonies must forage immediately. A phone player can move one thumb to assign any number from zero to twenty pullers. A change takes travel time and can abandon a load or release a grip. Spending subtracts food from the score. The player can see what the rival has ordered and how many ants have actually reached the rope.

The in-process balance gate requires three distinct winning plans against the continuing public bot, a loss for leaving the opening untouched, and a reachable mid-round position where the right continuation depends on the rival's reply. Swapping seats must preserve outcomes. Removing a decision must cause the measurement to fail. The previous byte and tick limits still apply. The coordinator runs the browser and socket checks. The owner's next play decides whether these decisions address the flatness.

### What changed

Haul protocol 5 carries one target from 0 through 20 per seat. The thumb sets how many ants should pull. The label and red marker show the rival's order on the same scale. The rope counts the ants actually attached at each end. One ant changes jobs every 100 ms and walks from its current position. Recalling a puller releases its grip. Redirecting a returning forager drops its grain. Ten returned grains bank one sugar, or three during the premium. The partial ten is visible beside the score.

Both nests start foraging. At round one the cracker stays anchored for nine seconds on short haul and eleven on short sugar. The bot makes its first decision at three seconds. The cracker is worth 24 food. Sprint costs one banked sugar and doubles haulers' approach speed for four seconds. Brace costs two and increases attached pulling force by 35% for five seconds. Buying the same active effect again is disabled. The close camera, Turkish controls, cloth series, logarithmic difficulty and 800 ms result guard carry over. Each connected player sees the same authoritative decisions. The page samples the thumb at most four times per second, sends its final value, and records accepted changes and purchases with their simulation ticks.

### What won in-process

Each cell shows outright wins out of 24 first-round games against the continuing public bot. The twelve reference seeds run once in each seat. Short haul has the longer sugar route. See `haul-measure.mjs` for the scripts and `node measure.mjs haul --trace` for complete representative decision histories.

| Player decisions | Short haul | Short sugar |
|---|---:|---:|
| Leave all 20 collecting sugar | 0 | 0 |
| Send 16 to pull at 5 s, drop to 14 for triple sugar, then return to 16 | 8 | 24 |
| Send 16 at 4 s, reinforce to 20 with 7 s left | 24 | 14 |
| Bank 2, send all 20, then buy Sprint | 24 | 0 |
| Send 4 at 2 s, bank 2, raise to 18, then buy Brace once 10 have attached | 0 | 18 |

Sprint on the long sugar route wins by denying the rival the cracker and keeping a one-point food lead. Brace on the short route delivers the cracker in all 18 wins. Holding the opposing policy and slider script fixed, removing the player's purchase turns 24 Sprint wins and 16 Brace wins into losses or draws. On seed 1 a Sprint for five early marchers costs one point of margin. Buying Brace a second before the horn widens a two-point loss to four.

At 17 seconds on short sugar, seed 1, the player trails 3–4 with 16 ants attached against 15. Four continuations start at that exact position. The following cells give the final player-minus-rival food margins. Both sides make one allocation choice and let it stand.

| Player target | Rival chooses 16 | Rival chooses 20 |
|---|---:|---:|
| 14 pullers | +3 | −20 |
| 18 pullers | −3 | +3 |

Giving the rival one second to move before the player replies changes −20 to −22. The opposite winning replies survive the delay on all twelve reference seeds. The bot reads a published frame, waits half a second, and reconsiders every 2.5 seconds in round one. It also waits between changing the slider and spending. Its learnable habit is to defend a heavy pull with just enough ants to last until the horn. Keep some ants earning sugar, then reinforce as its margin for travel shrinks. A bot with enough food to protect a lead can now buy Brace in response.

The earlier bot chased the rival's target by two ants. A single early order for 8, 10, 11 or 12 pullers beat it on every one of 64 extra layout/round/seed combinations per setting. We rejected that bot and a second version that always lost to the same two timed orders. Repeated Brace purchases at a fixed setting also swept an intermediate version. The bot now accounts for the visible boost when defending, and Brace adds 35% to attached force. Across 240 fixed-setting and purchase combinations, the best won 19 of 24 first-round matches. In the revised first-round check, none of the 21 settings chosen at one second wins on either layout. Scores reflect exactly when swapping seats on the tested ordinary tables and after a cloth-series head start. Leaving every ant on sugar loses all 96 games across rounds one and eight.

A separate twelve-seed run passed all 46 checks. In a further twelve-seed run, Brace won 10 of 24 short-sugar games. That sample missed the check's 12-cracker threshold. It kept all four winning strategies, exact seat reflection, and the crossover on 12 of 12 seeds. Reproduce the latter sample with `node haul-measure.mjs 311,431,809,1231,12239,50821,65537,117101,209389,214001,271828,314159 --check`.

With `--off`, both sides keep their slider and lose access to purchases. Sprint falls from 24 wins to zero on short haul and Brace delivers zero crackers on short sugar. Six balance checks fail and the command exits 1. The slider crossover still works. We kept two temporary purchases with different timing and gave up permanent recruitment and rival slowdowns. Twenty ants remain countable throughout, and every point spent comes directly out of the player's food.

### Time, budgets and verification

After the cracker reaches a nest, both teams return to foraging and the room advances the forced harvest at 8× speed. The server still runs every scoring tick and sends the remaining deposits through the original horn. It broadcasts at four frames per wall-clock second plus the result. On short-haul seed 1, an unattended player saw the cracker bank at 15.95 s. Counting the remaining 29.05 s took 3.65 s. The score was 20–42 at simulation tick 900 in both runs.

On Node 26.12.0 all 251 Crumbwar tests and all 46 reference balance checks passed in-process. All 17 byte and tick workloads passed, including the accelerated tally, cloth game five and two players sending 56 accepted slider changes in one second. The busiest rolling second used 1,253 B/client including WebSocket headers (limit 2,000). The largest ordinary-workload mean was 976.6 B/client/s or less at both six and thirty tables (limits 1,200 and 1,800). Six tables took under 0.02 ms per aggregate tick on the verification run (limit 1 ms). A separate in-process two-human sweep replayed 3,947 accepted allocations and 303 spends in 40 matches. Every event and each final score matched. The repository lane passed 109 checks and skipped one offline check.

The updated walk drives the native thumb, buys Sprint, checks both colonies reach the rope, and saves the same five frames per viewport/language. It compares every accepted decision with the intercepted lab record and replays the authoritative deposits through the horn. The socket check compares allocations across two connections. No person has played this version. Browser geometry, actual socket delivery and deployment are the coordinator's checks.

Run these from the repository root.

```sh
node --test workers/crumbwar/test/
node workers/crumbwar/haul-measure.mjs --check
node workers/crumbwar/haul-measure.mjs --off --check  # expect exit 1
node workers/crumbwar/loadtest/haul-bench.mjs
"$HOME/code/games/node_modules/.bin/wrangler" dev --config workers/crumbwar/wrangler.jsonc --local --port 8799 --var LOADTEST_KEY:local-review
```

Open a second terminal while that server is running.

```sh
PLAYWRIGHT="$HOME/code/human-framework/node_modules" node workers/crumbwar/loadtest/haul-walk.mjs /tmp/crumbwar-haul-v5
WS_DIR="$HOME/code/games/node_modules/.pnpm/ws@8.21.0" node workers/crumbwar/loadtest/review-sockets.mjs --packing
```

## Earlier builds

The following table describes the two-crew build the owner played. The one-ant proposal and older measurements follow it in revision order.

| Target and authority | What the player decides | What the game must do | What the current build does |
|---|---|---|---|
| Share an “ant.io” arena with other people and filler bots (owner) | Which other ant do I follow, challenge or avoid? | Put other ants within reach. Let my movement change what another ant can accomplish. Keep a room playable with one person. | Classic and Rush fill to 32 ants, Feast to 24. In Haul each person orders two crews of ten. A bot takes the other side until another person joins. Both see the same table. |
| Move a load together (provisional, builder's) | Do I join the ants pulling one load or take a crumb I can bank myself? | My joining or leaving must visibly change the load's motion. A small delivery must sometimes decide the same contest. | Haul advances one cracker by the difference in attached crews. A tap sends a named crew from its present position. Its feet must reach the rim before its weight counts. A sugar order repeats until redirected. |
| Read the rival colony (provisional, builder's) | Can I finish this haul before their ants arrive? When should I let go? | Show the rival bodies, the remaining distance, both stakes and the deadline before commitment. Give a losing side time for an answer. | The camera follows the cracker. The rope counts attached ants and edge markers locate nests and sugar outside the frame. Both banks and the time to the horn stay on screen. |
| Choose another contest (provisional, builder's) | After a loss, would I change my route, change jobs or ask someone to join me? | Resolve one disputed prize in under a minute. Show where the cracker ended up and how much food each side banked. Change the next opportunity in a way both sides can read. | Haul ends on the horn. The table waits for an explicit rematch. Ordinary rematches alternate sugar routes. Players may vote to keep the cloth for a series. |

### Haul polish · 2026-11-28

The seven ranked findings on the PR 466 build all reproduced in-process. Two were repeat findings. The other ten regressions from the earlier review still pass.

| Finding | Failing case | Current behavior and evidence |
|---|---|---|
| Rematch participants | One human voted for an ordinary game and left. The survivor could count that result in a series with the bot. | The room keeps seat tokens for the game. Resuming preserves a participant. After permanent departure, a cloth vote starts game one at 0–0 with a centred cracker. A live series ends when its opponent leaves permanently. See `test/haul-room.test.mjs`. |
| Paced traffic | In game five, four attached crews, both seats switched Sugar → Haul on 14 of 20 ticks. The room accepted all 56 orders. A client received 2,356 bytes that second. | Haul protocol 4 packs frequent transitions as integers relative to the frame tick. The receiver recovered the same 56 orders in sequence. The paced second used **1,362 B/client** including WebSocket headers. The highest second across all 13 workloads was **1,722 B/client**, on 30 series tables collecting sugar. See `loadtest/haul-bench.mjs` and `test/haul-transport.test.mjs`. |
| Displayed vote | A second tab switched cloth on. Rematch sent On while the result still showed Off. | The result takes its own copy when the horn arrives. Only its cloth button changes that vote. `test/haul-page.test.mjs` checks the displayed choice and the outgoing message. |
| Recording opt-out | A cloth click buffered between games survived opt-out in another tab and appeared in the next upload. | An opt-out detaches capture and discards pending input. Page regressions decompress the next kit upload after opt-out at the result and after a lost seat. Both retain subsequent opted-in input. |
| Bank forecast | In round five the tick-505 position rounded up and predicted a bank. The cracker stopped at 0.9999365. | Each frame carries the room’s fixed-grip time to bank or its verdict that the horn comes first. `test/haul-decision.test.mjs` advances the actual simulation to the horn. |
| Reinforcement | Round eight, seed 1, short haul. Comparing rounded seconds made the bot decline a winning pull. | The bot compares arrival, unlock and scoring in ticks. It reinforces at 305, banks at 738 and wins 14–7. A bank on the horn tick counts too. See `test/haul-sim.test.mjs`. |
| Reservation deadline | Both seats dropped at tick 194. A return 200 ms before the other seat expired kept the Directory closed through tick 199. | A timer follows the earliest absolute deadline. An early wake rearms it. The Directory reports the free seat and the replacement enters at tick 199. `test/haul-room.test.mjs` includes repeated socket replacements just before expiry. |

**Difficulty and controls.** The page and room both import the shared `grade()` and `toward()` through the standalone asset link `public/kit/curve.js`. The first table starts at 1.00. Each doubling adds 0.35 indefinitely. At round eight difficulty is 2.05. The horn sounds at tick 739 (36.95 s). Short haul and short sugar unlock at ticks 115 and 181. The sugar premium covers ticks 296–492 inclusive. The bot starts at tick 5 and decides every 20 ticks. Its reserves are two and one grains respectively. Net pull is 0.064417 world units/s per grip. Against the public bot, double haul on short haul won 24/24 with mean margin +7.25. Double sugar on short sugar won 24/24 with mean margin +11.42.

The 53 enabled measurement checks passed. The two negative controls answer different questions. Removing the player's second crew's force breaks the tick-310 crossover on seed 1 (top-left margin +5 to −9). For seat fairness, remove the same physical left crew's force when swapping players. Short-haul wins go from 12/12 in each seat to 0/12 left and 12/12 right. Moving the impairment with the player hid the bias in the old test.

**What appears on screen.** The camera holds the tug scale during the opening, either order and the result. The cracker stays in focus until the horn. The result frames the winning nest. A delivered cracker keeps its perforated face and sits under the nest lip. When sugar wins, the camera shows the sugar in the winning nest. A cracker still on the table at the horn earns zero. Attached ants spread around the rim, plant their mandibles and lean back. The rope attaches to two eyelets and counts ants in tens. Edge chips point to absent nests and sugar. At a 366 CSS-pixel field width the live cracker is 172 px wide, the banked face is 131 px wide and an ant is about 21 px long. The drawing checks include a 294 px field and a 16 px minimum body length.

The board takes the available height between the score and the bottom controls. An opaque welcome card replaces the controls in their own space. The gear opens the settings, recording switch and mode links. The one-line recording notice and privacy link stay beside Play. The live view puts the bank estimate on one track below the field. The result gives the food totals and cracker delivery in one sentence. Rematch uses a gold button and retains its 800 ms guard. Both languages use short score and order labels. The screenshot walk checks text lines, header and control bounds, gear access and the share of viewport height given to the board.

We left out the optional horn snap. Awarding both seats six would add a scoring rule for an undelivered cracker. This round keeps the existing horn rule.

On Node 26.12.0, all 242 Crumbwar tests passed in-process. All 13 byte workloads passed. The repository lane passed 109 checks and skipped one. The Worker bundle includes the shared curve. The kit phone command could not bind loopback before or after the change. No person has played this revision. The coordinator owns screenshots, socket delivery and deployment. Use the commands under **Verification and coordinator commands**.

### Late decisions and seat fairness · PR 466, 2026-11-28

The gate for this revision was a reachable state after 10 seconds where two player continuations each beat exactly one of two rival replies. For each plan, swapping seats on twelve seeds could change the number of wins by at most one. No person has played this build. The measurement, page, transport and room checks below ran in-process.

**The 15.5-second decision.** On seed 1 the public bot opens at 0.5 seconds. The player sends one crew to each job at 5 seconds. At tick 310 the player trails 1–2, the grips are 1–1 and the cracker is 0.504 units toward the rival nest. Clone that state four times. The rival chooses its pulling crew’s next job. The player chooses its sugar crew’s next job. The other two crews keep their orders. Each cell shows the actual final bank. Continuing the current job requires no tap.

| Player crew 2 | Rival crew 1 keeps pulling | Rival crew 1 switches to sugar |
|---|---:|---:|
| Switch to pull | **15–10** | 17–18 |
| Keep collecting sugar | 9–10 | **23–18** |

The crossover held on nine of the twelve reference seeds with both an immediate reply and a one-second response delay. On seed 1 it survived the delay at every broadcast from 14.75 to 16.25 seconds. With `--off` the player’s second crew still orders, walks and grips. Only its pulling force is removed. The four margins become −9, −1, −1, +5 and the crossover check exits 1. Removing only the sugar premium with both crews at full strength instead gives +9, +7, −1, +9. Against a bot that continues making decisions after the opening, switching from sugar to pull at 11 seconds converted 11 of 12 losses into wins.

**Opening comparison.** Twelve seeds in both seats give 24 matches per cell. A cell gives outright wins and mean final margin. Both active plans send two orders once. After delivery every hauler automatically forages, including the opponent’s. The split control sends one of each order. One sugar order assigns a single crew for the whole match. See `haul-measure.mjs` for ties, arrivals, banks, 15-second checkpoints, round-eight comparisons and mid-round takeovers.

| Round 1 layout / rival | Double haul | Double sugar | Split | One sugar order | Idle |
|---|---:|---:|---:|---:|---:|
| Short haul / split | 24, +8.00 | 0, −7.67 | 0, 0.00 | 0, −17.33 | 0, −27.00 |
| Short haul / public bot | 24, +8.33 | 0, −7.33 | 0, −8.83 | 0, −17.00 | 0, −26.67 |
| Short sugar / split | 24, +10.00 | 22, +3.08 | 0, 0.00 | 0, −33.67 | 0, −70.42 |
| Short sugar / public bot | 0, −2.75 | 22, +3.00 | 0, −12.75 | 0, −33.75 | 0, −70.50 |

Split versus split drew all 24 on each layout. Double haul also beats a fixed split on short sugar. Against the public opponent on that layout double haul loses all 24. At round eight the public opponent loses 24/24 to haul on short haul and to sugar on short sugar. Split also beats it 24/24 on short sugar there. Idle loses throughout.

**Seats and difficulty.** Ordinary tables centre the cracker and mirror sugar geometry. Against the public bot the short-haul double-haul win counts in seats 0 and 1 were 12 and 12. On the live round-two short-sugar layout, double sugar won 12 and 12. Every other plan had equal counts across seats as well. Simultaneous double-haul mirrors drew all twelve on both layouts. The series checks repeat both previous-winner assignments on both retained layouts.

Both seats use `D = 1 + 0.35 × log2(round)`. The clock remains `round(900 × (0.65 + 0.35 / D))` ticks at 20 Hz. Crews walk and may attach during the opening anchor. Motion starts after 7 seconds on short haul or 11 seconds on short sugar at round one. The anchor scales in proportion to the shorter round clock. Sugar banked from 40% of the clock through just before two thirds pays +3. Other deliveries pay +1. At round one the bonus lasts from 18 to 30 seconds. Redirecting a loaded crew drops its grain. Once the cracker banks, its crews switch to sugar from their current positions. The horn expires an undelivered cracker.

Each net grip pulls at `0.105 / (1 + 0.6 × (D − 1))` units/s. The bot’s opening and reconsideration times are `10/D` and `40/D` ticks, each rounded to the nearest five-tick public frame, with a one-frame minimum. The reserve is `round(base / √D)` sugar deliveries, with base 3 on short haul and 1 on short sugar. Once it has that reserve, the bot uses the published, quantized positions and grip counts. It reinforces when it can intercept a losing tow or finish a stalled pull before the horn. It submits the same orders as a player.

**What changed on the phone.** The wide view shows nests, sugar, crews and live deliveries. Opposed grips move the camera to the cracker. In a 366 CSS-pixel field its face spans 172 pixels. The braided rope shows each side’s grip count. Edge arrows locate off-screen sugar crews by direction, side and count. A reversal gives a 200 ms push-in and a short vibration on supporting devices. Reduced motion suppresses both. The field text shows the opening lock, the current deposit estimate or the stall. Crew labels describe their actual jobs, and an attached crew sees the bank estimate instead of a zero-second arrival. Orders show the current sugar price and repeat indicator. Results keep the nests visible above side-coloured, labelled delivery tiles. The largest delivery and any unfinished grain are explicit. Fresh rails fade after delivery. Rematch occupies the heading above the former order targets. Both result controls wait 800 ms and require an admitted result frame.

**Same cloth** defaults off in kit settings. On a unanimous rematch vote, the just-finished game counts as game one. A solo player may choose it against the bot. Consenting seats keep the seed, route and worn threads. The next cracker begins 0.10 units toward the previous loser, or in the centre after a tie. The series closes at three wins or five games including draws. Each horn still requires an explicit rematch. Ordinary matchmaking excludes a series in progress. The room retains the series only for its participants and normal resume window. Kit snapshots record the local preference and the server-confirmed series separately. An admitted player can record a result-screen setting change after seeing the notice. Welcome preferences stay local until an armed run.

The middle sugar window supplies the measured tradeoff without a new resource or control. We dropped the finite-cache proposal, the request-count bot trigger and manual sugar reorders. Old grooves mark prior travel without giving either direction extra force. Automatic rematches would reintroduce the cold-play failure of leaving a result before the player chooses.

### Round-three code review verification

All twelve reports reproduced. Each fix has a regression that failed with the prior code. Private source pointers are the four round-three reports and the standalone server log in `lab/crumbwar-ft/out/`. Finding 11 also appears in the previous Turkish 320 × 568 fifth frame.

| # | Failing observation | Fix and regression |
|---:|---|---|
| 1 | A key from unarmed play appeared in a later linked run. | Preview the notice with tracing disabled. Arm only after visible notice at Play and a current frame. The delayed-kit page test inspects actual decompressed kit uploads. |
| 2 | Changing grooves with the notice clipped sent a linked between-runs event. | Store welcome choices locally. The clipped-notice regression checks zero uploads and the later armed snapshot. |
| 3 | A missing nonvoter could retain round one past 91 seconds by reconnecting. | Enforce the 90-second result deadline on live seats, late votes and reservations. Room tests exercise each path. |
| 4 | Two accepted input streams used 2,325.7 B/client/s including framing. Replacing a socket reset its rate bucket. | Haul wire v3 packs orders, grips and majority changes as tuples. Preserve tokens/refill time across replacement and reserve. Test both the ceiling and bucket exhaustion. |
| 5 | Returning to a tab after terminal loss reopened an abandoned snapshot. | End the run and clear admission and state. A page test follows loss, hide/show and a new room. |
| 6 | A later opt-in uploaded the old tick-0 opening. | Begin only while recording is on, using a fresh admitted frame. A queued off/on and a hidden-tab opt-in each have a regression. |
| 7 | The surviving seat got an empty result frame before the final bank and horn on a peer send failure. | Finish the current broadcast before dropping failed peers. The injected first-send failure asserts event order at the survivor. |
| 8 | The directory still reported a held seat after a reservation expired on an occupied table. | Report an admission change on expiry. Exercise the early resume/expiry window in the real room handler. |
| 9 | A disconnected Rematch click displayed a vote acknowledgement. Waiting could persist into the next round. | The current result and server acknowledgement govern waiting. Resume and the following round have page and transport regressions. |
| 10 | A sugar bank followed by a same-tick cracker overwrote the bank that took the lead. | Update the lead after each individual bank. The regression checks 0–1 then 0–13. The end card separately names the largest delivery. |
| 11 | The rival delivery tile crossed the sheet edge at 320 pixels. | Two shrinkable grid columns and wrapping heaps. The in-process CSS contract and the walk’s rendered tile-boundary assertion cover the fix. |
| 12 | The horn left an unbanked cracker and live grips. | Release its crews, zero the grip force and draw no expired prize. Sim and paint regressions check the result and bank. |

The two cold-load 404s were `/kit/lab.js` and `/kit/settings.js` (standalone Wrangler log, lines 209–210 and 221–222). The local assets now point to those canonical kit sources and their `save.js` dependency. The walk uses the server’s own modules and fails on HTTP failures, failed requests or uncaught page errors. The standalone asset manifest and in-process disk reads include all three modules.

### Verification and coordinator commands

The PR 466 in-process benchmark ran eight rounds at six and thirty two-seat tables. Values below are rounded mean payload B/client/s. The peak is the busiest rolling one-second client window during the full-burst plus sustained-order workload, including WebSocket server frame headers. The final column is the slowest aggregate mean tick across the three workloads for that row, rounded up. Network, browser and platform RPC latency are outside this measurement.

| Seats | Cloth | Contest | Sugar | Order ceiling | Peak B/client/s | Mean tick at most |
|---:|---|---:|---:|---:|---:|---:|
| 12 | Ordinary | 809 | 1,049 | 1,107 | 1,669 | 0.005 ms |
| 60 | Ordinary | 809 | 1,055 | 1,108 | 1,669 | 0.020 ms |
| 12 | Series | 894 | 1,134 | 1,191 | 1,753 | 0.005 ms |
| 60 | Series | 894 | 1,139 | 1,193 | 1,753 | 0.017 ms |

The six-table limit is 1 ms per aggregate tick. The normal mean payload budgets are 1,200 and 1,800 B/client/s at 12 and 60 seats. The stress gate limits the measured client peak to 2,000 B/s. Node 26.12.0 passed 230 Crumbwar tests. All 53 enabled Haul measurement gates and twelve benchmark workloads passed in-process. The force-disabled measurement exited 1 as required. The repository lane passed 107 checks and skipped the offline lab-slug lookup. The recorder tests use the actual kit with a simulated DOM and an in-memory receiver. The kit keeps small notice nodes for retranslation until navigation. A terminal reconnect or a rapid cross-tab privacy transition can allocate another notice. Ordinary rematches reuse it.

From the checkout root:

```sh
node --test workers/crumbwar/test/
node workers/crumbwar/measure.mjs haul --check
node workers/crumbwar/measure.mjs haul --off --check  # expected exit 1
node workers/crumbwar/loadtest/haul-bench.mjs
```

For the coordinator, start a fresh local server:

```sh
"$HOME/code/games/node_modules/.bin/wrangler" dev --config workers/crumbwar/wrangler.jsonc --local --port 8799 --var LOADTEST_KEY:local-review
```

In a second terminal at the checkout root:

```sh
export WS_DIR="$HOME/code/lab/crumbwar-ft/wsmod"
export PLAYWRIGHT="$HOME/code/human-framework/node_modules"
node workers/crumbwar/loadtest/haul-walk.mjs /tmp/crumbwar-haul-r4
node workers/crumbwar/loadtest/review-sockets.mjs --packing
node workers/crumbwar/loadtest/review-browser.mjs
```

The walk writes five frames per size/language, verifies deposit replay, tile and control geometry, rotates the viewport and rematches. The 320 × 568 Turkish walk also opts into a series. Socket delivery, browser layout, physical vibration and human play remain unverified on this revision. The existing human gate remains four of five new phone players issuing an order and moving the cracker or banking by 15 seconds, explaining the winner and naming their next order. No person has played it.

### Why two crews

Two independent reviewers identified the same decision. A second crew on the rim can turn one active grip against one into two against one. A second steering gesture cannot add a second body. A named order costs a sugar trip and takes travel time. The rival can see the order before the crew reaches the rim. Haul gives one person command of both crews in a colony. Both players can reverse their orders. The other three modes retain direct steering. Scent drawing and a second cracker would introduce another cause for a reversal before we know whether a new player can read this one.

Two independent reviewers called for the same image, a heavy prize going backwards with the losing crew still attached. The client reconstructs the forty bodies, sliding feet, cloth and grooves from four crew positions. The simulation tracks four crews. One person against the public bot and two people in a room use the same simulation and order validator. A new person may take the bot seat during the first ten seconds. Later arrivals open another table, so their first order can still matter.

Review sources are the four reports named in the coordinator's Nov 28 brief under `lab/crumbwar-ft/out/`. The earlier Rush measurements below are evidence about Rush only.

### Recorded play, then interpretation

The private, anonymised lab digest for Nov 23–28 excludes agents. Eight runs from three people totalled 21.6 minutes. Four new runs started within two minutes of a completed round. The median gap was about 12 seconds. People overlapped in a room twice. One completed win included nine kills and zero deaths. Another included nine deliveries and zero kills. A short exit came after 37 seconds and three deliveries. Feast had the longest runs and also has a longer clock than Rush. The one available human input trace used a desktop mouse. Game events distinguish death and tier changes. A gap between them says nothing about attention or movement.

People have seen different kinds of success in this arena. We cannot tell which route they intended, why they left, whether a fresh round was a deliberate retry, or what a phone player understood. The owner said “It has great potential.” The owner has not selected a shared haul. The proposal below tests it.

### Original direction, before the crew reviews

At ant height a sugar cube should look enormous. You see legs straining along its bottom edge and grooves in the dust behind it. You approach with empty mandibles, turn toward home and the cube slides. Across its far edge a rival hooks on. It stops. A teammate arrives and tips the count. Both of you can see the instant your colony starts moving it again. That change of direction is the first-minute spectacle. It tells the other side what to do too.

Build toward several colonies harvesting one picnic. The picnic changes as food leaves it. Ants that carry small crumbs can feed the nest while their teammates risk a big prize. A last crumb can beat a showier haul. The return trip should offer a different decision because the food, the clock and the rival crews have changed. Let another person take any job mid-contest. Later, test two simultaneous loads with different travel distances, or a biscuit that breaks into individually stealable pieces at the first collision. Their value depends on the first haul making sense.

### Original one-ant proposal, superseded by Haul

Stage a 45-second contest between two opposing colonies in a separate unlisted room. The original three mode paths remain playable. In a larger room several ants on either side can join. Each person still steers one ant. Start at a nest mouth with a loose crumb, the cube and the rival approach visible or indicated at the screen edge. Leave two clear paths from spawn. Steer past the crumb to reach the cube empty, or cross the crumb to pick it up. Turn home and watch it disappear into the nest as the colony score changes by one. A carrier must finish that short trip before it can pull.

An empty ant reaches the rim and steers toward its nest to latch. A line between mandibles and sugar appears. Keep steering home to pull. Steer away for two consecutive input samples to detach. A neutral stick stops pulling but keeps the visible latch so a lifted thumb can reposition. On blur, send neutral input immediately. The room stops counting force on receipt or disconnect. Expire a held input if the client vanishes without either signal. An attached ant gives up biting, loose food and free movement. The side with more pullers advances the cube along a short straight path toward its nest. Equal crews stall. Cap the speed at a two-ant advantage. The first nest that receives the cube earns five. Each loose crumb earns one. Highest banked food at the horn wins. Equal scores draw. A cube still on the field pays zero. Only the horn ends the contest. Once banked, the cube is spent. Crumbs can still overturn its five points. Show the seconds remaining and the two banks throughout.

Two openings use the same score. **Pull** when the cube is within one short haul and help is already approaching. **Shuttle crumbs** when the rival already has a crew and the loose food route is short. Spending eight seconds on a stalled cube should be enough for the other side to complete a trip. Both colonies use the same food values and movement rules. Mirror distances across paired trials. Bots and scripted players see the goal marker, the visible ants and food; each issues only heading, move and sprint. No direct assignment of position, latch, score or target ownership by a controller. A new arrival sees the score, deadline and current crews. Releasing the stick, a broken connection and death must each stop contributing force. Only a deliberate turn away, a timeout, disconnect or death clears the latch.

### Original Rush and one-ant pass lines (2026-11-28)

* **Current game, instrument only.** In bot-filled Rush compare going straight to the hill and holding it, carrying loose food home, and never moving. Use the same opposing forager, room seed and both assignments of the two player seats. Default seeds 1, 7, 42, 73, 101, 211. At 30 seconds after joining, the mean personal score of hill holders should exceed idle by at least four points. Disabling just the recurring hill payment should reduce the hill holders' mean at that tick by at least four points. Report both sides, colony wins and draws at the first round end even if team wins disagree with personal points. The result measures this opening in Rush. It cannot establish a preference for pulling.
* **Proposed slice, simulation.** Same six seeds, both seats, both openings and idle against a fixed opposing plan within each layout. Mirror the layout when exchanging sides. In the near-cube layout with one friendly puller approaching and an uncommitted rival, pulling must win at least 8/12 and earn at least two more banked points on average than shuttling. In the contested layout with a rival crew and a short crumb route, shuttling must clear the same thresholds against pulling. Idle must lose at least 9/12 in each layout. Count draws separately. At 15 s print both banks, deliveries, crew counts, signed cube distance from centre, seconds stalled and time to first deposit. Disable the extra ant's pulling force but keep its inputs and feedback observable: the near-cube plan must lose at least four of its former wins. A timer or a scripted victory cannot pass this comparison.
* **Decision after commitment.** Count matched seed/seat win-to-loss flips across plans (at least four in each favoured layout). In a third, identical opening, change only when a rival reinforcement arrives. After its arrival or departure, a player who switches jobs on the visible cue must reverse at least one loss to a win against each fixed plan. Show a crumb breaking a tie after the cube has been banked. Repeat with one-trip-then-stop. Bots can win for an idle teammate; report those wins.
* **Proposed slice, real page.** At 320 × 568 (small phone), 390 × 844 (phone), 768 × 1024 (tablet) and 1280 × 720 (desktop), capture start, first input, refused latch with full mandibles, first bank, disputed cube and result. Repeat the narrowest size in Turkish. Visit each shape fresh and after resize. Show own ant, both crew counts or symbols, home direction, crumb and cube prices, clock and scores without HUD overlap. A cold reader must locate the two options and predict which way the cube will move from the contested frame. On a phone, lift to reposition the thumb, deliberately detach, and switch jobs. Replace a bot with a second client during a tied pull. A two-client run must agree on who banked, how much, and the winner even if one client releases, backgrounds or reconnects mid-pull. Compare first-trip and pull times to the seeded sim within one input interval plus measured network delay. No-input and one-trip-then-stop controls must be able to lose.
* **People.** With the owner's go for recruitment, four of five fresh phone players must bank or move the cube in 15 seconds, then describe which side won and what they would try differently without prompting. Count voluntary repeat choices separately from automatic round starts. No person has played this situation.
* Retain the budgets in DECISIONS.md. Classic/Rush and the proposed colony slice target <1200 and <1800 bytes/client/s at 12 and 60 people, and <1 ms mean full tick at 240 ants. Rush previously missed the tick gate. Feast's later paired gate is <1300/<2200 and at most 10% slower than its baseline at 240. Measure on the coordinator's quiet host. Carry one cube state per room, reuse interest-managed ants, and reconstruct grooves locally. Test both a dispersed room and a contested cube with the crowd in one interest region. Verify bytes before increasing update cadence.

### Original one-ant recording proposal

Keep the visible notice, opt-out and armed-run checks in public/crumbwar/client.js. In record.begin add contest age and starting score deficit, crew counts and layout class, so a mid-contest join has a denominator. Wire optional trail appearance through /kit/settings.js with a recorded default (grooves or a plain outline, grooves by default). Spread snapshot() into rec.start. Put all UI text in both tables in words.js. Recording a setting change uses the kit's setting event.

Record the first attempt to latch and its refusal reason at the input decision boundary. Record pickup, deposit, latch, unlatch and reason, crew majority change, cube bank and timeout on authoritative transitions in receive/record.snap or P.EVENT. Use server ticks, food kind, bank delta, crew counts and a contest-local sequence for deduplication. Log a pull resuming after a regrip, or a deposit following detachment, so the record can distinguish the two job changes in the pass line. A fresh snapshot after reconnect establishes state. Mark the missing interval as unknown. Count one exposure to the pair of options when both cues first render. Derive time to act and time lost while stalled. An explicit “again” input is a choice; an automatic start is a separate event. Keep the ordinary kit trace. Do not infer intent from a bearing, a score jump or a quiet trace. Send no names, room or session tokens. Test one round through the actual recorder and read its joined record. Any shared or wire change for the later slice raises PROTO and refreshes its fingerprint.

### Tried and dropped

The existing build already tried global timed goals in Rush and individual growth in Feast. Those remain playable comparisons. I dropped a private delivery quota as the win condition for this proposal: the opposing crew could ignore it. I also dropped a button to summon helpers: movement by another player should be able to turn the cube. These were design alternatives only.

Three independent read-only design reviews identified the same problem: a last crumb cannot answer a cube that ends the contest. I dropped the instant ending and kept the 45-second horn. They also challenged the obvious opening in each layout. The pass line now requires matched winner flips and a mid-contest switch in an initially identical layout. The phone review separated lifting to regrip from turning away to detach. These proposals await play.

### Rush measurement on the current build

Run from the checkout root with Node 26.12.0.

```sh
node workers/crumbwar/measure.mjs rush-hill --check
node workers/crumbwar/measure.mjs rush-hill --off --check
node workers/crumbwar/measure.mjs rush-hill 7 --trace
```

The second command should exit 1 on these seeds. Without `--check`, both conditions print data and exit normally. The optional second positional argument takes comma-separated seeds. Input and output here use the simulation at commit `2f6db106`. Each JSON match names the seed, the actor's seat, both colonies, both ants' state and all four colony banks at tick 800. At tick 2400 it prints the four final banks, the sole winner (null on a draw), and the server's winner. Rush awards a tied lead to the first colony in index order. The table counts only outright wins.

We warm a fresh Rush room for its usual 200 ticks, join two scripted people in server-selected colonies, and fill to 32 with the production bots. One person always forages; the other holds the public hill, forages, or gives no input. The actor takes each seat once per seed. At four decisions per second a forager steers toward the nearest carryable item in the 390 × 844 field of view and steers home while carrying. A hill holder walks to the centre and stops, including if it picked up a crumb. Neither sprints. Everyone uses ordinary inputs. Only the harness changes the room's hill payment interval, after the identical warmup and joins. The disabled interval expires beyond the horn. The hill goal, bites, incidental pickups, frenzy and the bot brain still work. Opponents follow the same policy; they can react to a different field.

| Actor plan | Mean personal points at 30 s | Mean trips at 30 s | Actor colony wins / 12 | Mean final margin against strongest rival | Actor colony wins with hill payment disabled / 12 |
|---|---:|---:|---:|---:|---:|
| Hold hill | 5.25 | 0 | 7 | +2.08 | 0 |
| Forage | 13.67 | 7.83 | 5 | −3.92 | 5 |
| Idle | 0 | 0 | 1 | −29.58 | 0 |

Disabling the hill payment took hill holders to 0.08 personal points at 30 seconds. The 5.17-point decrease exceeded the four-point line. The four-point advantage over idle failed with payments off. Foragers still averaged 13.67. With payments on, six paired losses under idle became wins under hill, and four became wins under forage. No paired idle win became a loss under either plan. None of the enabled games had tied leaders. The only server-awarded hill win with payments off was a three-way tie, seed 211 in the second seat, with banks 143/126/143/143. The tool reports that tie separately from outright wins.

Seed 7, first seat, shows why personal points can mislead. The hill holder picked up a crumb at tick 274, entered the hill at 302, received its first two points at 320 and never banked that crumb. At tick 800 it had 8 points to the forager's 12, but its colony led 52–48. At the horn its colony won 190–170 over the runner-up. Swapping the hill holder into the other seat on the same seed gave it 10 early points and a 17-point colony loss.

This is a controlled sim experiment across six seeds. The 30-second sample precedes the live room's 90-second unchanged-input kick. The sim leaves the idle ant and stationary hill holder seated through the horn. Thus the final banks describe an uninterrupted simulation; a real room can replace an inactive ant with a filler. The tool uses current simulation positions at each decision and omits snapshot interpolation, network delay and the HUD covering parts of the field. The test measures available payoffs. It supplies no observed rate of human choices.

Verification on Node 26.12.0: all 91 existing Crumbwar tests passed. The enabled measurement passed both four-point checks. The disabled measurement exited 1 on the hill-versus-idle check. Repeated runs produced identical output; a separate check reproduced the three-way tie and verified that the four outcome counts sum to the number of matches. Browser, socket load and quiet-host tick measurements remain with the coordinator.

Owner decision after review: should the first contest centre on a shared haul, stealing a carried prize, or hunting another ant for growth? I recommend the shared haul. It gives a second person a way to change the first person's movement immediately. If the owner does not choose, use the shared haul for the first reviewed slice.

### Review fixes — 2026-11-28

Source: the coordinator’s twelve-item read-only review in `lab/crumbwar-ft/out/*-adv-r1.md`, checked against this branch at `2f6db106`. Each regression below failed on the old behavior or with the fix temporarily removed. The room tests drive the actual room and directory methods with a mock Durable Object host. The page tests dispatch events to the actual client with a mock DOM, socket and frame clock.

| # | Finding and verdict | Fix | Regression test in `test/` |
|---|---|---|---|
| 1 | Real. Resume placed a living ant at spawn and refilled its HP. | Restore wounds, position, heading, stamina, life state, protection, effects and original combat deadlines. A dropped load stays on the field and old steering is released. | `same-round resume preserves wounds and cooldowns`; `same-round resume preserves death and respawn deadline` |
| 2 | Real. The last player’s record disappeared during empty-room cleanup, and a lag kick skipped the record entirely. | Pause the empty sim. Keep each same-round record for 30 wall-clock seconds and expire it on admission too. Save on lag or transport loss. | `empty room pauses until its last 30-second resume window expires`; `occupied room rejects an expired ghost even before its next timer runs`; `lag eviction preserves same-round progress` |
| 3 | Real. Float32 rounding could put a pickup in a different cell from the one used for insertion. | Round before indexing, check membership on removal, and skip inactive food in lookups. | `pickup at a rounded cell edge preserves the adjacent crumb and free list` |
| 4 | Real. A lethal first bite demoted the other attacker before its queued bite read its damage. | Save damage when choosing each attack. | `queued lethal bites retain the damage of both attackers` |
| 5 | Real. Accepted joins counted both as people and as outstanding reservations. | Send a per-attempt ID. Consume it with the accepted headcount or release it on refusal. An unknown RPC outcome retains the five-second expiry. | `reported joins fill all 58 assignable seats before opening another room`; `a refusal releases its reservation without changing the headcount` |
| 6 | Real. Classic allowed a delivery after declaring the winning colony. | Close scoring before the cutoff tick processes deliveries or bites. Classic still allows movement in the break. | `Classic closes scoring on the cutoff tick` |
| 7 | Real. The banner chose the first integer-score row and could change after the winner left. | At cutoff, freeze the exact-mass winner’s identity and display score. Send that result throughout the break, including to new arrivals. | `Feast break results retain the exact-mass winner across departure and seat reuse`; `Feast banner names the departed winner even when the current top row says you` |
| 8 | Real. Losing focus cleared local steering but required another animation frame to stop the ant. | Send neutral input synchronously on blur, page hide and hidden visibility. Renew active steering twice per second. Stop after 20 sim ticks without renewal. | `blur sends neutral steering before another frame` (also pagehide and visibilitychange); `a held direction refreshes before the room expires it`; `the room stops movement after one second without fresh steering` |
| 9 | Real. A ping could advance the cursor past every snapshot sent on this socket. | Clear the page cursor at welcome. Accept only advancing acknowledgments of sent snapshots. Enforce ping expiry independently. | `snapshot acknowledgments advance only to snapshots sent on this socket`; `ping timeout is independent of the snapshot cursor`; `reconnect pings acknowledge only the new socket` |
| 10 | Real. Local movement and replay continued during frozen Feast and Rush breaks. | Send the frozen movement phase in each snapshot. Suppress forward motion, replay and correction offsets during the break. Resume from the new authoritative position. | `feast prediction follows the snapshot movement phase`; matching Rush and Classic tests |
| 11 | Real. A Feast hunter could sprint toward a target outside the reference portrait camera. | Clip sensing to the 390 × 844 camera, about 254 world units horizontally and 550 vertically from the ant. | `Feast hunters see prey along the long phone axis and stop at the short edge` |
| 12 | Real. The mode row could not wrap the language button when its controls exceeded the card’s inner width. | Allow the button to wrap at its natural width. | `the mode links and language button can wrap within the card`; actual English and Turkish geometry is in `loadtest/review-browser.mjs` |

Further faults confirmed while tracing the same paths:

| Finding and verdict | Fix | Regression test |
|---|---|---|
| Real. A thrown send discarded progress, a resume rotated the recorder identity, and a late close could compete with the new socket. | Save on send failure, keep the resume token and replace the old connection before admitting the same ant. Cancel superseded cleanup timers. | `failed send preserves the same resume opportunity as socketError`; `successful resume keeps the welcome identity used by the visit recorder`; `resume can replace its previous socket before the close event arrives`; `a failed resume welcome cannot leave an old cleanup timer in the next session` |
| Real. Resume lost Rush effects and participation, and interrupted Feast chewing even in a paused room. | Preserve those fields with combat state. Match chewing to the food generation. | `same-round resume preserves wounds and cooldowns`; `a Feast resume retains progress chewing the same cake` |
| Real. An empty report or stale headcount could discard other pending joins. Reports on separate RPC stubs could arrive out of order. Directory status counted expired reservations. | Keep unexpired reservations, order reports through one stub, and expire reservations when status is read. | `an empty report preserves other joins still on their way`; `a late assignment survives the previous headcount going stale`; `room headcounts reach the directory in order across join and departure`; `directory status expires abandoned reservations without another join` |
| Real. Feast tested grass against unrounded coordinates, and two cakes reusing one slot could share chew progress. | Check grass against the stored position. Restart chewing when the food generation changes. | `Feast rejects crumbs whose stored coordinates lie inside grass`; `chewing a new cake in a recycled food slot starts at the first tick` |
| Real. Rush could withhold a carrier-bite goal after another simultaneous bite landed first. | Credit eligible bites at selection time. | `simultaneous Rush bites on one carrier both count toward the bite goal` |
| Real. Rush could reassign an award during the break or label a namesake as its recipient. | Freeze award holders and counts at cutoff. Encode whether the receiving entrant earned each award. | `Rush award counts and holders survive departure and duplicate names`; `Rush banner credits you only for your own award when both names match` |
| Real. A new connection could inherit the old results HUD and suppress promotions. A break join could start a recording with no play. | Reset room-specific HUD state at welcome, close the old record using its own counts, and send the round phase at admission. | `fresh welcome clears old results and permits promotion from the new ant’s rank`; `rejoining a break records only played rounds and preserves the old room headcount` |
| Real. Feast bots also steered toward invisible food. | Apply the reference camera to foraging. | `Feast foragers cannot aim at food outside the reference phone view` |
| Real. A bot could use a fractional mass difference hidden by the phone HUD, or request sprint while its own periodic rest stopped a chase. | Compare the displayed size bounds for danger and edible prey. Defer rest while prey is visible. | `Feast bots classify rounded sizes as the phone does`; `a Feast bot keeps moving through its rest interval while prey is in sight` |

The proposed Rush hill capture and golden-crumb escort would give a losing colony a second chance to intercept the prize. One ant would still carry it. The shared-haul proposal tests whether a second player can change the load’s motion by joining it. Keep the escort as the comparison if interception becomes the design priority. Both ideas remain under review.

**Verification.** Node 26.12.0 passed all 135 Crumbwar tests. The Rush hill check measured a 5.25-point advantage over idle and a 5.17-point loss when hill payments were disabled at 30 seconds. The wire and steering changes raise PROTO from 3 to 4. The new shared-code fingerprint is `6e44162799850ad1`. WELCOME still starts with message type and PROTO.

Camera clipping alone regressed two of the twelve-person Feast balance targets in the full-round run. I also tried the public marker as a search destination and compared targeting policies against the existing six-seed gates. The selected policy uses the size bounds players see and stays active during visible prey encounters. All eight aggregate targets pass with one and twelve scripted people, both cold and after a ten-second room warmup. The largest twelve-person bot/player size ratios at 60 seconds were 1.899 and 1.379, respectively, against a ceiling of 2. These are the existing fixed seeds. They measure scripted behavior.

**Coordinator checks.** This sandbox denied loopback binding (`EPERM`) and browser launch. Run the following from the checkout root on the coordinator Mac. Start with a fresh Wrangler process. Run the socket and browser probes sequentially in the second terminal.

```sh
(cd workers/crumbwar && wrangler dev --local --port 8799 --var LOADTEST_KEY:local-review)
```

```sh
export PLAYWRIGHT="$HOME/code/human-framework/node_modules"
# Set WS_DIR to the directory containing the external node_modules/ws (8.21.0).
node workers/crumbwar/loadtest/review-sockets.mjs --packing
node workers/crumbwar/loadtest/review-browser.mjs
node experiments/kit/check/phone.mjs
```

The socket probe checks a nine-second absence, lag eviction, expiry and the 58+1 split. The browser probe checks all three cards in English and Turkish at 320 CSS pixels and synchronous stop messages acknowledged by a real local room. Physical OS suspension timing still needs an app switch while steering on a phone. To serve the local build to a phone on the same LAN, run `wrangler dev --local --ip 0.0.0.0 --port 8799` from `workers/crumbwar` and visit the coordinator’s LAN address at `/crumbwar/rush/`.

**Socket review follow-up, 2026-11-28.** The coordinator’s five-second timeout in `lab/crumbwar-ft/out/sockets-r1.txt` happened on the first client close. The room saved the ant but omitted the reciprocal Close frame required for hibernatable WebSockets. The handler now replies to the peer and skips the reply on abnormal transport loss. Three regressions in `test/room-review.test.mjs` cover a close with no status, a close with a code and reason, and transport loss. [Cloudflare WebSocket close behavior](https://developers.cloudflare.com/workers/runtime-apis/websockets/#state-and-error-behavior)

All 138 Crumbwar tests passed. An in-process WebSocket pair on workerd 2026-11-27 reproduced the original five-second timeout. With the fix and SQLite-backed room and directory objects, the same runtime resumed the original token after nine seconds and again after eviction with code 4004. After 31 seconds the room reported stopped and admission issued a fresh token. A separate run packed 58+1 clients and completed all 59 close handshakes. The coordinator’s TCP probe still needs a rerun on the updated checkout because this sandbox denies loopback.

The second failure (`lab/crumbwar-ft/out/sockets-r2.txt`) occurred while the probe waited for the lagging socket to close. The local Rush directory's hourly total was two no-ping evictions. That total alone could not identify which attempt evicted a client. The Wrangler 4.169.0 trace on Nov 28 shows a WebSocket callback 8.509 seconds after the second upgrade at 15:31:20 UTC.

With a test peer that waited for the client's FIN, Node 26.12.0 acknowledged the peer's 4004 frame and stayed in `CLOSING`. The probe now uses `ws` 8.21.0, which sent FIN and reported the peer's code. The 15-second deadline and token assertions still apply. Each step prints its elapsed time. With `--packing`, the probe also reads room status after 31 seconds of vacancy and before rejoining.

Both checks passed on workerd pairs and over anonymous OS streams with the actual room and directory methods in a simulated host. Substituting 4003 for the server's eviction code failed the wire check at `[resume +18032 ms] wait for lag eviction with code 4004`. The sandbox denied the connection to Wrangler on port 8799.

**Silent resume on Wrangler, 2026-11-28.** The two coordinator runs with `ws` added four joins, two client closes and two no-ping kicks in the Rush directory. The before counts were 9, 7 and 2 in `lab/crumbwar-ft/out/owner-fix-r3.log`. The after counts were 13, 9 and 4 in the local Wrangler SQLite database for `dir:rush:enam`. The final resume at 15:46:27.476 UTC reported the departure 9.003 seconds later. Its trace cleared the room's run mark another 30 seconds later. The client test timed out at 24.042 seconds and its process ended at 48.046 seconds (`lab/crumbwar-ft/out/sockets-r3.txt`).

`Room.fetch` initializes both ping and acknowledgment ticks from the current world tick on every admission. `Room.start` schedules the 20 Hz timer. Once per simulated second, `Room.tick` checks whether more than 160 ticks have elapsed since the last ping. Silence requires no inbound message or alarm. The scheduled timer keeps an occupied room in memory. If the runtime restarts the object, its constructor closes surviving sockets with 4002. [Durable Object lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/)

A fresh disk-backed workerd run resumed at tick 200, received no messages from the client, and closed it with 4004 at tick 380 after 9.001 seconds. Status then showed one no-ping kick and zero people. The same token resumed again. After 31 empty seconds the room stopped and the expired token got a new identity.

The probe now gives `ws` two seconds to finish transport shutdown after closing starts. The default is 30 seconds. With a peer withholding FIN, the same 4004 frame produced a close event at 30.047 seconds with the default and 2.046 seconds with the shorter timeout. A 4003 frame yielded 4003 and a silent peer stayed open. The probe still requires code 4004 within 15 seconds. After that wait it reads the room's own no-ping counter and seat count, and logs whether the peer sent FIN. The precise cause of delayed transport shutdown in the coordinator's Wrangler path remains unresolved.

The revised `--packing` probe passed both cases over anonymous OS streams with a simulated host and the real room and directory methods. With FIN withheld, the resumed socket reported 4004 after 11.006 seconds, with `roomTick=380 people=0 noPingDelta=1 peerFin=false`. The unchanged 58+1 packing assertion passed. All 139 Crumbwar tests passed. Resetting the resumed client's ping tick to zero in a temporary copy failed the new timer regression at its eight-second seat check. The sandbox denied a fresh Wrangler listener and local browser checks.

#### Second review of PR 463 — 2026-11-28

The coordinator supplied seven findings in `lab/crumbwar-ft/out/*-code-r1.md`. The starting commit here was `4bd8be81`.

| # | Finding and verdict | Fix or decision | Regression evidence |
|---|---|---|---|
| 1 | Real. A held input expired after 20 server ticks. A late renewal could stop an ant whose player was still steering. | Renew every 10 local ticks and expire after 40 server ticks. An explicit release still stops immediately. | `prediction-review.test.mjs` reproduced a stop during a 1.5-second delivery gap. Increasing only the timeout missed the tick-11 renewal. Both cases now pass, including expiry and restart after silence. |
| 2 | Real. A pending join kept a stale room eligible, and a thrown join RPC ended the request. | Skip stale rooms while outstanding reservations settle. On an RPC exception, exclude that room from this request, cancel its assigned reservation if present, and try another room. | `directory-review.test.mjs` covers a fresh reservation on a stale headcount and exceptions on both assigned joins and explicit resumes. Each failed on the original code. An unrelated reservation survives the retry. |
| 3 | Real. Each successful resume reset the lag grace period, so the same session could repeatedly reconnect after 4004. | The first lag kick allows resume. A second within 30 seconds invalidates the token and closes with 4006. The page returns to Play. | `room-review.test.mjs` saw a second 4004 even after an intervening ordinary reconnect. `page-review.test.mjs` saw an automatic retry on 4006. Both now pass. |
| 4 | Real. A disconnected ant disappeared from combat and resumed with its old HP. | Keep its body in an occupied room until resume, expiry or round change. Release steering and food. The body can take damage, die and respawn. It cannot collect food, fight or claim the hill while disconnected. | `room-review.test.mjs` covers a lethal bite and resume, Feast predation, dropped Rush food and hill scoring. The old code missed the kill. A body with only its steering disabled reclaimed food and could still fight. |
| 5 | Real. Feast and Rush predicted through the cutoff and discarded outstanding movement on the first new-round snapshot. | Send ticks to the next phase in each Feast/Rush snapshot. Stop at the cutoff on the input acknowledgement clock. Hold position until the server sends the random spawn, then replay the inputs after that snapshot. | Four cases in `prediction-review.test.mjs` delay snapshots across each boundary in both modes. The original predictor moved past cutoff and replayed zero of three post-spawn ticks. Classic still moves during its break. |
| 6 | False. The documented combat rule resolves all selected bites on the same tick together. Both eligible attackers earn the carrier goal. | Keep credit at selection. Moving it to damage application gives the earlier ant ID priority. | Applying the suggested change in memory failed the existing `simultaneous Rush bites on one carrier both count toward the bite goal` test. Only the first attacker advanced its goal. The checked-in behavior passed. |
| 7 | Real. A newcomer could fill a disconnected player's seat before a valid resume. | Reserve the seat within the room and per-address caps until expiry or round change. The directory counts held seats for capacity and ranks rooms by connected players and pending joins. Keep connected people, bots and total ants distinct on the HUD. | `room-review.test.mjs` covers refusal, token reuse and expiry. Directory tests check capacity, packing priority and active headcount. The page test caught a disconnected ant being counted as a bot. |

PROTO rose from 4 to 5. Feast/Rush SNAP adds two bytes for the phase deadline. SCORES adds one byte for the bot count in every mode. The shared-code fingerprint is `69c4f5dd7a83aee7`. The room retains the existing connection IP in memory for the same 30-second seat reservation. It sends only the number of reserved seats to the directory.

Node 26.12.0 passed all 156 tests with `node --test workers/crumbwar/test/`. The six-seed, two-seat `rush-hill --check` passed both thresholds at 30 seconds. Holding the hill earned 5.25 more mean points than idle. Disabling hill payments reduced the hill score by 5.17. The room and page regression tests use simulated hosts. Loopback binding returned `EPERM` here. The coordinator's TCP packing probe, browser probe and kit phone run remain pending on this revision.

### Haul crew acceptance, recorded before the first trial (2026-11-28)

For the two-crew version, a colony commands two files of ten ants for 45 seconds. Test seeds 1, 7, 42, 73, 101 and 211 in both seats. Reflect the map when the actor changes seats. In each layout give the same opponent one crew on the cracker and one on repeated sugar trips. Compare both crews hauling, both crews repeatedly collecting sugar, a single sugar trip then stop, and no input. Require at least 8/12 outright wins for haul on the short haul and sugar on the short sugar route, at least +2 mean final margin over idle for each preferred plan, at least four paired switches from outright loss to outright win over the other active plan in each layout, and at least 9/12 idle losses per layout. Count ties separately. At 15 seconds print banks, deliveries, grips, signed cracker position, stalled seconds and time of first bank. Also report final margins, wins/losses/draws and sugar routes actually completed. With only the second ordered actor crew's cracker force disabled, retain its order, travel and visible grip. Require at least four lost short-haul wins. Running the enabled pass criteria under this intervention must fail.

In a separate matched opening change only the timing of an opponent's second haul order. Compare a policy that reacts to the visible orders with fixed haul and fixed sugar in each condition. Require a loss-to-win switch over each fixed plan in at least one paired encounter, one actual reversal after rival contact, and one sugar delivery breaking a tie after the cracker was banked. Report the ticks and banks. An unattended colony may lose. The horn must consume the prize if it remains outside both nests. The first actual order must change authoritative crew intent before the next tick, and the crew must move on its next tick. The coordinator's screen checks are the small phone (320 × 568), phone (390 × 844), tablet (768 × 1024) and desktop (1280 × 720), including a fresh start and resize. No person has played the crew contest.

**Haul transport budget, before the benchmark.** Keep <1,200 payload bytes per client per second at twelve seats and <1,800 at sixty. Keep <1 ms mean for one step of six full tables (240 drawn ants). Report thirty tables too. Time the 20 Hz production step, order validation, authoritative transitions, frame encoding and mock socket sends. Include the initial frame and horn. Exclude the network, browser and Durable Object RPC latency. Run a contested opening and a sugar-only workload. Each table holds two people by design. These loads occupy six and thirty independent objects.

### Earlier Haul crew measurements (superseded by PR 466 round three)

Run `node workers/crumbwar/measure.mjs haul --check`. Add `--off` to suppress only crew 2's pulling force. The latter command should exit 1. Add `--trace` for the first seed's seat-zero event sequences. Both seats play the same six reflected seeds at four order decisions per second. The opposing anchor is nearer the rival on each map. A sugar order buys a single round trip. The trip needs another order to repeat. A crew redirected while carrying abandons that grain at its current position.

Each cell below gives outright wins out of 12 and mean final score margin. The split opponent always sends one crew to haul and repeats sugar with its other crew. The public bot can reinforce on a two-second decision cadence, finishes a sugar order already in progress, and collects with both crews after the cracker is banked.

| Layout / opponent | Both haul | Both repeat sugar | Haul then both repeat sugar | One trip then stop | Idle |
|---|---:|---:|---:|---:|---:|
| Short haul / split | 12, +6.00 | 0, −6.00 | 12, +12.00 | 0, −17.00 | 0, −18.00 |
| Short haul / public bot | 12, +4.83 | 0, −8.50 | 12, +10.83 | 0, −19.50 | 0, −20.50 |
| Short sugar / split | 0, −6.33 | 12, +6.33 | 12, +14.67 | 0, −29.33 | 0, −30.33 |
| Short sugar / public bot | 0, −1.00 | 12, +5.83 | 0, −1.00 | 0, −29.83 | 0, −30.83 |

No layout comparison drew. Every pair flipped between the two pure strategies. In short sugar the split opponent leaves the cracker underdefended, so following the haul with sugar can also win. The public bot puts its second crew on the cracker after banking its first grain there. This holds a double haul to a one-point loss in all twelve games. Its longer-route opening requires a three-grain reserve. Disabling the second actor crew's force left both files visibly attached but removed all twelve short-haul wins. Earlier builds sent the bot reinforcement too soon on the long route and let it collect too quickly on the short route. Both pure plans then lost from the actual human starting seat. The gate also checks the public opponent and the stronger haul-then-sugar control.

In the reinforcement fixture both fixed policies can collect once the cracker is gone. The actor's adaptive policy sends one file to haul, banks with its other file, and finishes that trip before reinforcing when the rival's orders reveal a second haul. The same starting state runs with the rival's second order at tick 80 or 180. Across 24 seed/seat/timing cases, the adaptive policy converted six fixed-haul losses and eight fixed-sugar losses to wins. On seed 1 in seat 0, the early cue produced 2–1 for the adaptive policy, 0–1 for fixed haul, and 36–41 for fixed sugar. Moving the cue to tick 180 produced 4–3 for adaptive. In a separate last-trip comparison the rival's cracker banked at tick 169, the sugar collector tied 12–12 at 596, and its last grain won 13–12 at 881. Skipping that last order yielded a draw.

The public short-haul first round on seed 1 illustrates a reversal. Start seat 0 with crew 1 on the cracker and crew 2 on sugar. The rival starts moving the cracker at tick 89. Our first crew stops it at 117. Our first grain banks at 142. Order that crew to haul and it reverses the cracker at 259. Release it at 260 and the cracker stops immediately. Reorder at 280 and it must travel back, reattaching at 300. The cracker banks at 542. These are authoritative simulation ticks. Socket cadence, paint delay, phone comprehension and human enjoyment need independent evidence.

The ordinary comparison mirrors the map when it exchanges seats. The live room always starts with the cracker nearer seat 1. Its first human gets seat 0 and an open seat plays the bot until a person takes it. The measurement also uses that fixed public geometry for six five-second takeovers in each layout. Seat 0 starts with the split human policy. Seat 1 takes over the bot's actual positions, orders, grips and banks at tick 100. On short haul the incoming double haul won 6/6, double sugar lost 6/6, and making no new orders lost 6/6 with one inherited grain. On short sugar double sugar won 5 and drew 1, double haul lost 6, and no further orders lost 6 with two grains on average. The entering player can redirect immediately. Both seats use the same walking speed (0.22 nest-to-centre distances per second), pulling speed (0.105 per net attached crew), bank values (12 cracker, 1 sugar), and horn. Seat 1 inherits the geometric head start and any elapsed bot work.

For the public seed walk, insert 0, 5, 10 or 20 ticks of delay before the opening orders, before reinforcing after the first bank and before recalling after the reversal. Leave a full second of actual travel between recall and reassign. Initially seed 73 at the longest delay let the bot save the cracker within 0.10 of the nest and win 3–1. Limiting the short-haul opening offset to 0.15 nest-to-centre distances left all 24 seed/delay walks with a sugar delivery, an opposed reversal, a release, a regrip and a winning cracker. Seed 73 at the longest delay now banks the cracker at 656. The separate reinforcement reversal count requires nonzero opposite directions over time and both sides gripping at the actual reversal. All these checks use simulation time.

### What the phone player can decide

The first sugar trip from the nest takes 6.9–7.5 seconds on the long sugar route and 2.2–2.7 on the short route across the six seeds. Sending two new sugar orders on each return can therefore pay more than twelve before the horn. Doing nothing from a fresh seat banks zero. A sugar order has no automatic pickup on the way to the cracker. A redirection loses the carried grain and begins walking from the crew's actual position. A single additional grip changes 0:1 to a stall, 1:1 to motion at 0.105 nest-to-centre distances/s, or 1:0 to 0.210/s. A third crew per colony is unavailable. The page projects travel toward a moving rim at 20 Hz while the visible grips hold and checks whether a deposit or the horn beats arrival. The far nest, both approaches, each side's grips and both prices are visible before reinforcement. An unbanked cracker contributes zero.

The result shows each nest's sugar and cracker deliveries, the delivery that set the final lead, and the next table's sugar distance or cracker placement. If a crew held a grain at the horn, the card also shows its remaining return time. This addresses the target table's rematch question using the player's own unfinished trip. A two-person rematch requires both votes. An interrupted voter retains its vote and seat through a 12-second resume window.

A recorded visit stores mode, seat, layout, opening tick, both banks and grips, crew jobs, rival control and the groove setting. Ordered jobs, pickups, attachments, releases, changes of direction, deposits, the horn and explicit rematches have simulation ticks. Resume snapshots mark observation gaps. In a fresh room the rival bot and the player use the same order function. No Haul event contains a room name, token or generated ant name. The page uses the established Crumbwar lab notice, recording switch and device privacy controls. A slow or missing recorder leaves Play available. No new service or binding is needed.

### Cold-play verification on the three older modes

| Report from the Nov 28 cold play | Evidence and change |
|---|---|
| Roughly 40 null-colony errors/s after idle eviction | The page kept drawing old room data after clearing its seat. The regression draws consecutive frames after the actual socket close handler. Leaving now clears the room, prediction and controls together. |
| Mode navigation dropped the run or language | The anchors contained bare paths. All four now carry the current query. Switching languages refreshes those links. |
| Feast promised size 13 and returned size 27 | Retention alone predicted the smaller number. The live simulation also applies catch-up on respawn. During the wait the page gives the countdown. At respawn it displays the authoritative size and rank. |
| Desktop got a touch instruction | The touch hint now requires a coarse pointer and active play. Both input classes are exercised in the page test. |
| +1 lay beside an unrelated ant or name | Gains now appear by the player's score. A new seat clears them. |
| Clipped names and competing labels | A test places a 132 px name at x=315 on a 320 px field. Keep the body visible and omit the name when its full bounds cannot fit. Keep HUD text and controls readable over field names. |
| Gold won in a yellow colony | The score chips and results now name the fourth colony Yellow / Sarı. Serialized colony IDs and protocol 4 are unchanged. |
| Rush end card showed 8 delivered vs 14 points | The delivery field holds points earned from deliveries. Show the total, delivery contribution, colony and placement. Reconcile a final scoring snapshot that arrives after standings. |
| Rank jumped and size stalled in Feast | The source trace has #2 at size 27 and #24 at 22. A same-size jump was unconfirmed. The size-22/25 food soft caps and the central Classic food patch are deliberate rules. Empty Classic walks and Feast's uneven first encounters remain gameplay observations. |

The old pages also label meters and carrying, mark the player's ant, suppress steering on the result, expose Play again and Modes, and show the destination language on the button. The seven original fault fixtures failed against the former page. Additional tests cover ordering of final packets and rejoining. Browser geometry and comprehension still need the coordinator's walk and a person.

### Verification and handoff from the earlier crew build

- The Haul pipeline benchmark ran eight 45-second rounds per workload. At 12 people, the contested and sugar tables used 965 and 1,070 B/client/s. At 60 people they used 964 and 1,070. Aggregate mean step time stayed below 0.004 ms at six two-seat tables (240 rendered ants), and 0.009 ms at thirty. The harness serializes the actual messages and counts bytes at a socket sink, including heartbeat replies. Network framing, drawing and platform latency are outside this measurement.
- The legacy three-cycle benchmark passed the existing byte and tick checks. At 240 ants the pooled means were 0.621 ms Classic, 0.629 ms Feast and 0.821 ms Rush. Both cold and warm Feast fairness runs passed all eight aggregate checks at one and twelve people. The original Rush hill check still passed.
- A temporary disk-backed workerd 2026-11-27 test bundled the Worker entrypoint and used its real Room and Directory objects. Two seats saw 2:1 grips at tick 135. Seat 1 resumed at 150, then replaced its old socket. Both seats saw 12–1 at tick 900 after 45.016 s. A finish-screen voter disconnected and resumed. Both votes opened the short-sugar rematch at 0–0. This exercised WebSocket pairs inside workerd. The coordinator owns Chromium, network ingress and deployment.
- The page regression uses the actual UI, transport and kit recorder with a mock DOM/socket and an in-memory receiver for gzip POSTs. It reads both sides' orders, grip, bank, result and rematch. Opt-out and late-loading recorder paths also pass. Receipt by the production lab remains unverified.
- The coordinator's walk accepts an output directory and writes 01–05.png per viewport and language. The order is first screen, first accepted order, first own sugar bank, contested reversal, result. It uses real local sockets, intercepts lab uploads, verifies the choices and final score in the recorded run, compares every deposit tick to a deterministic replay, checks resize and starts a rematch. It exercises the four sizes above and repeats the smallest in Turkish.
- Human gate for this build: four of five new phone players give a crew order and get a bank or move the cracker within 15 seconds, explain the winner and identify their proposed next order. Count an explicit rematch separately. No person has played this situation. The remaining acceptance steps belong to the coordinator and the owner.

From the checkout root, start a fresh server in one terminal and run the walk in another.

```sh
pnpm exec wrangler dev --config workers/crumbwar/wrangler.jsonc --local --port 8799
```

```sh
export PLAYWRIGHT="$HOME/code/human-framework/node_modules"
node workers/crumbwar/loadtest/haul-walk.mjs /tmp/crumbwar-haul-shots
node workers/crumbwar/loadtest/review-browser.mjs
```

Final run on Node 26.12.0: all 171 Crumbwar tests passed. The repository lane passed 105 checks and skipped the offline lab slug lookup. The enabled Haul command exited 0. Its force-disabled counterpart exited 1 on the short-haul win, paired-switch, adaptive and opposed-reversal gates. The browser walk passed syntax verification. Screenshot geometry, real touch and the production recording receiver are still unverified. The pre/post kit phone command could not bind its local server in this sandbox. No browser was launched here.

### Earlier Haul rematch difficulty and PR 463 integration (protocol 2 baseline)

A new table starts at round 1. A rematch advances the table one round when its players agree. Returning to a reserved seat resumes the same contest. Both seats use the same deadline and load weight. This follows the owner's 2026-11-28 direction in `lab/crumbwar-ft/briefs/pending-for-next.md`.

Haul uses `D = 1 + 0.35 × log2(round)`. Each doubling adds 0.35. The bot issues its first order after `10/D` ticks, reconsiders orders every `40/D` ticks, and reinforces after banking `baseReserve/√D` grains if the opposing orders call for it. Round to the nearest integer and allow at least one tick between decisions. These timings determine when the rival crews move and arrive. Unladen crews on both teams walk at 0.22 world units per second. A crew's net pull moves the cracker at `0.105 / (1 + 0.6 × (D−1))` units per second. The horn sounds at `round(900 × (0.65 + 0.35/D))` ticks. The simulation, HUD clock and intercept estimate use the same rules. Haul crews have fixed headcounts and no growth mechanic.

| Haul rule or measured outcome | Round 1 | Round 8 |
|---|---:|---:|
| Difficulty | 1.00 | 2.05 |
| Time to first bot order / time between decisions | 0.50 s / 2.00 s | 0.25 s / 1.00 s |
| Reinforcement reserve on short haul / short sugar | 3 / 1 grains | 2 / 1 grains |
| Load weight relative to round 1 | 1.00 | 1.63 |
| Time to horn at 20 Hz | 45.00 s | 36.95 s |
| Short haul, both crews haul against public bot | 12/12 wins, +4.83 mean margin | 8/12 wins, +4.67 mean margin |
| Short sugar, both crews collect against public bot | 12/12 wins, +5.83 mean margin | 4/12 wins, −1.00 mean margin |

`node workers/crumbwar/measure.mjs haul --check` holds layout, seed, seat and policy constant across rounds. It measures both layouts at round 8 to isolate difficulty from the alternating live schedule. Each layout's preferred policy still wins 12/12 against the split opponent at both steps. Against the public bot, idle loses 12/12 in each layout at each step. The round-one comparison reproduced all 403 measurement records from commit `6c6f30f4`, including both win tables, takeover matches and first-round walks. Disabling the second crew's force removes all twelve short-haul wins at round one. These are simulated matches.

The shared protocol is 6 (fingerprint `15d88a3abda5a7fd`). Haul protocol 2 uses the round number to reconstruct the deadline and pulling speed. In all modes the directory accounts for pending joins and reserved seats separately from connected people. Haul retains its two-seat limit and 12-second seat reservation. Its crews stay on the table during a disconnect. A second lag kick within 30 seconds ends the resume. Held steering expires after 40 ticks in the three individual-ant modes. A Haul order gives a crew one job, which can take longer than 40 ticks to complete.

On Node 26.12.0, all 200 Crumbwar tests passed. Rush beat idle by 5.25 hill points at 30 seconds. Disabling payments cost 5.17 points. Haul passed all 24 opening checks, and `haul --off --check` exited 1. The four bandwidth/step-time benchmarks passed across rounds 1–8. The repository lane passed 107 tests and skipped the offline lab-slug lookup. Room tests used simulated hosts. The kit phone check could not bind a loopback listener in this sandbox.
