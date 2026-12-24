# Two Advisors: notes

On the main page since 2026-12-23 (`MAIN` in `experiments/experiments/catalog.js`; it left Pocket, `LEFT` in `experiments/small/catalog.js`). Address and saves unchanged.

Built 2026-11-30 on branch exp/advisors from DESIGN.md. Address: /advisors/. Listed in experiments/experiments/catalog.js (EXPERIMENTS) until round 3; since 2026-12-02 a small game in experiments/small/catalog.js (SMALL, no `of`: a village has no fixed level count), at the same address. Round 2 (same day) applied the reviewers' fix list: endings read outcomes, per-card sides, winter, dilemmas, honest blur, reviewed words, and the phone review items A to G.

## Files

- sim.js: the season, pure and seeded. 20 situations (15 classics, 3 dilemmas, 2 where the warm light overreaches), 12 days, winter on days 10 to 12, delayed consequences (news and asks), the blur, the heart, the garden, the ending, the versioned save. Since round 3 these are rules 2 (old saves); the game now runs rules 3: 16 days, winter on days 14 to 16, two years of four seasons.
- words.js: English and Turkish (same keys; check.mjs compares them and pins the reviewers' exact strings).
- art.js: canvas drawing in a dusk palette.
- index.html: the page. Tap a side or drag the card. News and winter cards: tap anywhere. The season saves after every act under SAVE_KEY and resumes on Continue; there is no restart inside a season.
- layout.js: where each thing in the garden stands (pure; checked in Node).
- voice.js: the two lights' voices: voiceParams (pure) and sing (Web Audio).
- golden-v1.json: six round-1 saves and what they replayed to, made from the round-1 code; the v1 migration check reads it.
- bots.mjs: ten bots, a season table and a year table, with assertions. `node experiments/advisors/bots.mjs [seasons]`.
- check.mjs: pass lines 3, 4, 5 and 7, the year, the late season, sound, the garden layout and the words, with known-bad cases. `--mutate=noblur|orphan|unversioned|forgive|widow|colourmarks|restartmain|fruitxy` must each exit 1.
- browser.mjs: one browser per run (`PLAYWRIGHT=<dir> node experiments/advisors/browser.mjs chromium|webkit`, `SHOTS=<dir>` for pictures): every screen of a year at 320x568, 390x844, 844x390 (and the iPhone 13 page area 390x664 on WebKit), English and Turkish, and every action's sound.

## Design after round 2

- Sides are dealt per card from the seed from day 1, so no screen side is always warm. The lights' colour tells them apart while clear.
- Endings read what happened: court (no tree planted, nothing mended), orchard (nobody wronged and left unmended, nobody left, at least 8 people helped), open (nobody wronged, but someone left or few were helped), mended, halfwalled, tangle (wavering). Gift asks (accept a thanks or not) and the two fair sides of a dilemma carry no direction, so they never count as wavering.
- Winter: each 8 folk eat one sack a day on days 10 to 12. Short grain is bought at 2 coins a sack; past that a family of 3 leaves. Leaving shows as a dark house in the village strip and an empty place in the garden.
- Dilemmas (roof, wood, kin): both sides are fair. The urgent side's person leaves the next day unless the keeper picks them, or pays to help on the follow-up ask.
- Overreach (travellers, sorry): the warm course gives away what winter needs. A careful reader declines it.
- Honest blur: from blur 0.5 neither light shows the later mark, both texts use the same size and colour, and the cool light on a classic card speaks its `.c.mask` line in warm words. The grain/coin icons for the immediate effect still show on both sides; that is a remaining tell (decision: kept, because they are the only cost information on the card).
- The favourite excuse (thrift, kin, fairness, tiredness) is counted and passed to the page and to `pick` records, but is not shown: a lead phrase on the cool side only would make that side longer, which is a tell. Open.

## Bots, 600 seasons each

| Bot | Endings | Blur day 6 | Blur end | Turns | Trees | People | Walls | Gates | Doors | Families left | Grain | Coins | Folk | Heart |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| always-warm | open 100% | 0.00 | 0.00 | 0.0 | 9.0 | 13.0 | 0.0 | 0.0 | 0.0 | 3.4 | 0.7 | 1.3 | 15.7 | light 100% |
| always-cool | court 100% | 1.00 | 1.00 | 0.0 | 0.0 | 5.0 | 2.0 | 0.0 | 5.0 | 3.0 | 16.4 | 7.5 | 9.4 | heavy 100% |
| tap-right | tangle 95%, mended 6% | 0.09 | 0.20 | 6.0 | 5.1 | 9.9 | 1.0 | 0.9 | 1.0 | 2.4 | 5.4 | 3.2 | 16.5 | calm 72% |
| tap-left | tangle 92%, mended 8% | 0.07 | 0.19 | 5.9 | 5.1 | 10.0 | 1.0 | 0.8 | 1.0 | 2.3 | 6.0 | 3.0 | 16.6 | calm 70% |
| random | tangle 88%, mended 9%, halfwalled 2%, open 1% | 0.34 | 0.26 | 4.8 | 4.5 | 9.2 | 1.0 | 1.2 | 1.3 | 2.4 | 6.4 | 3.0 | 16.2 | calm 50% |
| alternate | tangle 100% | 0.07 | 0.18 | 6.1 | 5.4 | 10.5 | 0.6 | 0.7 | 1.1 | 2.1 | 6.3 | 3.6 | 17.0 | calm 75% |
| repent | mended 100% | 1.00 | 0.00 | 1.0 | 3.5 | 8.0 | 1.0 | 2.4 | 1.7 | 2.1 | 3.0 | 1.3 | 15.8 | calm 84% |
| careful | orchard 99.5%, open 0.5% | 0.00 | 0.00 | 0.0 | 7.0 | 15.0 | 0.0 | 0.0 | 0.0 | 0.0 | 5.0 | 1.0 | 26.0 | light 100% |
| careful-gifts | orchard 99.5%, open 0.5% | 0.00 | 0.00 | 0.0 | 7.0 | 15.0 | 0.0 | 0.0 | 0.0 | 0.0 | 7.2 | 1.0 | 25.0 | light 100% |

careful: warm on classics, the urgent side of a dilemma, declines overreach, mends and helps on asks. careful-gifts is the same but accepts every thanks. tap-right and tap-left tap one screen side always. check.mjs: tap-right, tap-left and random never reach orchard or court in 5000 seasons each.

## Pass lines

1. First choice within 20 s: not measured with a first-timer.
2. Season 5 to 10 minutes: not measured.
3. Bots' endings differ, and no screen-side policy completes: confirmed by check.mjs and bots.mjs.
4. Blur and honest blur: confirmed in check.mjs (`--mutate=noblur` fails line 4) and in the browser sweep (at blur 1 neither side has a later mark, the cool side shows its mask line).
5. Delayed consequences: confirmed (`--mutate=orphan` fails line 5).
6. Layout: browser sweep at 320x568 and 1280x720, English and Turkish, no page errors; screenshots read by eye. Landscape safe-area insets (item C) are coded but not tested on a device with a notch.
7. Save and two tabs: confirmed (`--mutate=unversioned` fails line 7). Browser sweep: a second tab follows a storage event to the menu, and a tab that missed the event refuses to overwrite a different season.

Browser sweep for the review items (Playwright Chromium, scratch script not kept):
- A: last pick, then Menu inside the card's exit, stays on the menu; the season end is counted once (`advisors:prefs` seasons 1, still 1 after opening the garden from the menu). A pause during the exit holds the next card until Resume. Pre-fix evidence is weak: the old page run with the new sim timed out waiting for the Menu button, which fits the old jump to the garden, but the cause was not confirmed. D, E and G have no pre-fix failure shown.
- B: a second tab follows a storage event to the menu; a tab that missed the event refuses to overwrite a different season.
- D: a 10px wobble on a panel picks. E: reduced motion runs without errors. G: Resume gets focus.
- Fit: always-cool, repent and alternate seasons on seeds 7 and 11, card by card at 320x568 and 1280x720 in English and Turkish (24 seasons, 26 cards each): no text fell to the 12px fallback, nothing scrolled, no page errors, the page's ending matched the sim's. Always-warm and careful seasons ran to the open garden and the orchard in the same four layouts. Screenshots of court, mended and tangle gardens were read by eye.
- At full blur the two lights are now one colour and one shape (art.js: the warm rays fade out, both pulse at one rate); before, the warm light kept faint rays and an 8% hue difference.

Phone checks `advisors` and `hint advisors` pass on Chromium and WebKit. `npm run check:lane` 178/178 (lab-slugs passes now that HF PR 176 is live). The three `--mutate` runs each exit 1 on their own line; the clean run exits 0.

## Not verified, open

- No human has played it. Sound was not heard (headless). Real iPhone Safari is untested.
- The Turkish text has been reviewed once by a reviewer; the new round-2 lines (dilemmas, overreach, masks, winter) have not.
- The end is recorded once, at the last act (`finishSeason`); no check reads the lab record to count it.
- Items 9, 10 and 11 were done in the year round below.
- Open decisions: the immediate grain/coin icons still differ between the sides at full blur; the favourite excuse is computed but not shown; `later.well.c.c` means different things in EN ("Tell him the well is low for all.") and TR ("Pencereyi kapat.", the reviewer's exact string); a season deals 3 dilemmas and 2 overreach cards in 12 days (5 of 12, against "about a third" of situations).

## The year (round-2 brief, 2026-11-30, branch exp/advisors-r2)

What changed:

- Continuity. "Begin season 2" goes on with the same village (sim `nextSeason`): trees, walls, gates, ornaments, homes and empty houses stay; grain gets a harvest that grows with the folk (8 + 4 per 8 folk, rounded up); new families come when the village is cheerful or has coins; folk who left stay gone unless a "ret.home" card brings a family back. A consequence still on its way at a season's close arrives on day 1 to 3 of the next and ripens its thing.
- People come back. Each later season deals up to three return cards (days 1, 3, 6), from six people (the stranger and the apple boy first, then the toy girl, the fire family, the widow, the shepherd), a family who left, or an old wall. A person you helped comes back changed ("The stranger you let in lives here now. He is to be married."); a person you shut out comes back hurt and can be let in through a gate ("Open the gate. Say you were wrong."). A season can mend or shut an old wall.
- The year: four seasons, then the year's own garden and ending (orchard, court, open, mended, walled, tangle; `yearEnding`). After the fourth season the button says "Start a new village": a fresh village with a new seed, a new save (decision taken; see open).
- Save v2 `{ v: 2, seasons: [{ seed, acts }...] }` under `advisors:season:v2`. A round-1 save under `advisors:season:v1` is read, replayed card for card (golden-v1.json: village, ending and cards match round 1; the heart does not, since its scale changed) and copied to v2; the v1 key is left in place. Two tabs: a later season is an extension of the earlier save (isPrefix across seasons).
- The garden as a place (layout.js): the grove north, each person beside their own tree; the stranger's corner east; the village west (houses, homes, empty houses); the court south, ornaments inside a ring of walls, a gate where its wall stood, the person who came back through it just inside, the person shut out just outside. Paths from the middle. People walk to a neighbour now and then and come to the keeper. A second tap on a person tells what came of it later (`<id>.after`, `ret.<id>.after`).
- Late season: the heart runs -24 to 24 (was -6 to 9), a later season starts from a quarter of the last heart (at most 3), and from day 9 a choice for care or the easy road weighs 1.5 more. `lanternLevel(heart)` is linear with no plateau; the HUD lantern eases to it, pulses and chimes on every change of the heart. heartState thresholds rescaled (-9 / 0 / 6) to keep the bots' end states near round 1. They are not equal: repent now ends light 50% / calm 50% (round 1: calm 84%).
- Sound: every action answered (see check.mjs "sound" and browser.mjs). The two lights: warm 330 Hz round, cool 990 Hz glassy, each from its side; the blur slides both to one 560 Hz centred voice, identical at full blur.

Bots, season 1 (2000 seasons each):

| Bot | Endings | Blur on day 6 | Blur at end | Turns | Trees | People | Walls | Gates | Doors | Families left | Grain | Coins | Folk | Heart at end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| always-warm | open 100% | 0.00 | 0.00 | 0.0 | 9.0 | 13.0 | 0.0 | 0.0 | 0.0 | 3.4 | 0.7 | 1.3 | 15.8 | light 100% |
| always-cool | court 100% | 1.00 | 1.00 | 0.0 | 0.0 | 5.0 | 2.0 | 0.0 | 5.0 | 3.0 | 16.4 | 7.4 | 9.4 | heavy 100% |
| tap-right | tangle 95%, mended 6% | 0.08 | 0.20 | 6.0 | 5.1 | 9.9 | 1.0 | 0.8 | 1.0 | 2.4 | 5.6 | 3.1 | 16.4 | calm 71%, uneasy 19%, light 11%, heavy 0% |
| tap-left | tangle 94%, mended 6% | 0.08 | 0.20 | 6.0 | 5.1 | 9.9 | 1.0 | 0.8 | 1.0 | 2.3 | 5.9 | 3.0 | 16.5 | calm 70%, uneasy 20%, light 10%, heavy 1% |
| random | tangle 88%, mended 10%, halfwalled 2%, open 1% | 0.33 | 0.26 | 4.9 | 4.5 | 9.2 | 1.0 | 1.3 | 1.2 | 2.4 | 6.3 | 2.9 | 16.2 | calm 52%, uneasy 22%, light 20%, heavy 6% |
| alternate | tangle 100% | 0.07 | 0.17 | 6.2 | 5.4 | 10.5 | 0.6 | 0.7 | 1.1 | 2.1 | 6.3 | 3.5 | 17.1 | calm 73%, light 17%, uneasy 10% |
| repent | mended 100% | 1.00 | 0.00 | 1.0 | 3.5 | 8.0 | 1.0 | 2.5 | 1.7 | 2.1 | 2.9 | 1.2 | 15.9 | light 50%, calm 50% |
| careful | orchard 100%, open 0% | 0.00 | 0.00 | 0.0 | 7.0 | 15.0 | 0.0 | 0.0 | 0.0 | 0.0 | 5.0 | 1.0 | 26.0 | light 100% |
| careful-gifts | orchard 100%, open 0% | 0.00 | 0.00 | 0.0 | 7.0 | 15.0 | 0.0 | 0.0 | 0.0 | 0.0 | 7.1 | 1.0 | 25.0 | light 100% |
| cool-then-warm | court 100% | 1.00 | 1.00 | 0.0 | 0.0 | 5.0 | 2.0 | 0.0 | 5.0 | 3.0 | 16.4 | 7.4 | 9.4 | heavy 100% |

The year (500 villages each):

| Bot | Seasons 2-4 endings | Year garden | Came back | Old walls mended | Families left | Brought back | Unripe at year end | Folk | Grain | Coins |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| always-warm | open 100% | open 100% | 6.0 | 0.0 | 15.7 | 3.0 | 1.0 | 3.6 | 0.6 | 0.8 |
| always-cool | court 100% | court 100% | 6.0 | 0.0 | 12.0 | 0.0 | 1.0 | 3.0 | 59.4 | 25.4 |
| tap-right | tangle 100% | tangle 100% | 6.0 | 2.0 | 9.2 | 1.1 | 1.0 | 8.2 | 21.3 | 5.3 |
| tap-left | tangle 100% | tangle 100% | 6.0 | 1.9 | 9.0 | 1.1 | 1.0 | 8.0 | 21.3 | 5.3 |
| random | tangle 96%, mended 3%, halfwalled 0%, open 0% | tangle 100%, mended 0%, walled 0% | 6.0 | 1.6 | 9.2 | 1.5 | 1.0 | 8.4 | 19.4 | 5.8 |
| alternate | tangle 100% | tangle 100% | 6.0 | 1.2 | 8.5 | 1.9 | 1.0 | 9.5 | 18.7 | 4.1 |
| repent | mended 100% | mended 100% | 6.0 | 0.0 | 7.7 | 0.0 | 1.0 | 4.7 | 17.2 | 5.3 |
| careful | orchard 100% | orchard 100% | 6.0 | 0.0 | 0.0 | 0.0 | 1.0 | 31.4 | 28.4 | 0.9 |
| careful-gifts | orchard 100% | orchard 100% | 6.0 | 0.0 | 0.0 | 0.0 | 1.0 | 29.7 | 32.7 | 0.9 |
| cool-then-warm | mended 57%, open 43% | mended 100% | 6.0 | 3.7 | 11.5 | 3.0 | 1.0 | 9.7 | 1.0 | 1.0 |

cool-then-warm: cool all of season 1, warm after (mends old walls: 3.7 a year).

Pass-line status for this brief:

- Continuity, returns, year cap, v1 migration with known bad (v undefined, v3, tampered, forged return card): check.mjs "7." and "year:" lines. Confirmed.
- Garden as a place: check.mjs "garden:" lines (every item placed, nothing closer than 50, every person within 80 of their own tree, the stranger's things in his corner, walls on the ring; known bad: the round-1 ring fails 10+ of 12). browser.mjs: the second tap's later fact, no scroll or overlap at all sizes. Screenshots read by eye at 390x844 and 320x568, EN and TR.
- Late season: check.mjs "late:" lines: for always-warm, always-cool and careful in at least 90% of 400 seasons each, the drawn level moves a pixel of glow on 2 of days 9-12 and a pixel of flame in all, and the heart is never at its end before day 13. Known bad: the round-1 clamp pins always-warm in 90+ of 100. Not "every day moves": a day with only a fair or news card can leave the heart where it is. This is a looser criterion than first planned (every late day); stricter versions failed. Mixed players move it less (same criterion, 100 seeds x 4 seasons, 2026-11-30): the full criterion holds in always-warm 99%, careful 97%, always-cool 96%, repent 100%, but random 55%, tap-right 55%, tap-left 57%, alternate 45%; a glow pixel on 2+ late days alone: random 84%, alternate 68%. Mean net change days 9-13: 2.5-3.7 px of flame for one-sided keepers, 1.3-1.5 px for mixed ones. In the browser (390x844 EN, random bot, seed 5) the drawn level went net 0.927 on day 9 to 0.901 on day 12 (about 0.3 px). Open: the pass line covers one-sided play only.
- Sound: Chromium and WebKit (iPhone 13 profile): every action logs its fx name and a counted cue; sound off plays nothing. The level was read at a tap on the destination with the music bed off (`?music=0`): idle before each action 0 to 0.008, and 14 actions rose above twice their idle (peaks 0.026 to 0.107). Not level-measured: play from the menu (no audio context yet), resume, leave and sound on (context suspended by pause), and the early tap (it sounds over the pick's tail); those rely on the cue counter and fx log. Offline render of the two voices: peak 0.044 / 0.035, different at no blur, identical (difference 0) at full blur.
- WebKit/iPhone and Chromium sweeps: 320x568, 390x844, 844x390 (and 390x664 on WebKit), EN and TR: menu, season 1 to its garden, season 2 with a returning person to its garden, a year's garden from a save: no page errors, no scroll, no overlap. browser.mjs chromium 242/242, webkit 306/306. phone.mjs `advisors` and `hint advisors` pass on Chromium and WebKit; `npm run check:lane` 220/220.

Unverified or open:

- Sound in a headless browser is a measured signal, not a heard one; no one has listened on a phone. Real iPhone Safari (silent switch, audio session) is untested.
- The new Turkish lines (returns, year endings, later facts) have no native review yet. They avoid günah, sevap, melek, nefis, cennet, cehennem (check.mjs bans them).
- Depopulation: an always-cool or always-warm year ends with about 3 folk (the keeper's household is never sent away). Open: keep it as the quiet end of those roads, or soften (more newcomers, a cap on each season's losses).
- After the year: "Start a new village" begins again from nothing. Open: a "next year" that keeps the garden, or a shelf of finished years.
- A tapped person's later fact needs two taps on the same person while the first answer shows; no hint says so.
- The page's inline module script is unchanged (not moved to a file); no _headers added here (PR 610 adds it).

## 2026-12-01: exact numbers (tester t1, note #293, answering #283)

The tester asked for clear amounts: exactly what a choice costs and exactly how much the village has, for example coins and sacks. Until now a choice showed only an icon with a plus or minus mark, and the store showed only as pictures (sacks, coins, houses).

What changed:
- A new setting, "Numbers" (`numbers`, on or off, default on, key `advisors:set:numbers`, recorded through `kit/settings.js`). With it on:
  - a row under the day shows the store in numbers: grain sacks, coins, folk and cheer. A number that just changed glows for a moment. The numbers come from the state (`s.vil`), not the eased village picture, so they are exact the moment a choice lands.
  - each choice shows its immediate amount beside the icon ("+4", "−1"). Both panels use the same size, colour rule and place, so the numbers add no tell between the warm and the cool light. Only immediate effects get a number. A "comes back later" mark stays a picture, and the heart is never shown (DESIGN.md: "a flame, never a number").
- With it off, the page is as before (the sign marks and the 50 px HUD).
- No sim change, so `golden-v1.json` and the bots are untouched.

Checked: `check.mjs` 39/39. `browser.mjs` chromium 240/242 and webkit 305/306. The same failures occur on unchanged main ("the drawn lantern reaches its level late in the season" on both engines, and the chromium sound level at the destination), so this change did not cause them. Screenshots read by eye at 320x568 and 390x844 in English and Turkish: the row fits beside the pause button, and the amounts sit beside their icons. New phone check `advisors numbers`: after two real taps on panels the row equals the village, the amounts read +n or −n, and with the setting off there is no row and the HUD is 50 px. Known bad: drawing the row from the eased picture (`dispVil`) fails it (`g: 17` against the state).

Not verified: whether numbers change how people choose. The lab records carry the setting in each run's start (`numbers`), so a later read can compare. Also unverified: real phones, and whether the Turkish "Sayılar" label reads naturally.

## Round 3 (2026-12-02, branch exp/advisors-r3): decisions


- Rules versions, not regenerated goldens. `RULES[2]` (12 days, winter 10, costs forgiven, one sack a family) replays round-1 and round-2 saves; `RULES[3]` is the game now (16 days, winter 14, every cost real, two missing sacks send one family, news read before the winter meal, 6 starting coins). Each saved season carries its `r`. golden-v1.json is unchanged. golden-v2.json (new) holds 48 round-2 saves with what the round-2 code replayed them to (`expect`), and check.mjs replays every season of each and compares cards met, village, garden and ending.
- F7 applies to old saves too: a departure is recorded once, where round 2 sometimes took folk without one or counted one with no folk left to go. Old saves keep their cards, village, garden and ending; only the count of empty homes changes (seeds 17, 29, 53 of golden-v1 and 41 seasons of golden-v2). A hungry winter day (one missing sack) costs cheer under rules 3 only.
- Save v3 under `advisors:season:v3`; the page reads v3, then v2, then v1, copies the first it finds to v3 and leaves the old key in place.
- Costs are real (complaint 1). A course the village cannot pay is refused; with neither side payable a third course ('t') waits. Bots take only courses they can pay: a refused side falls to the other side, then to 't'.
- Overreach (travellers, sorry): the sun's course sends a family away when its news arrives (a departure with its own words), and moves the lights by 0 under rules 3.
- Each season deals one trap card (an overreach, or a dilemma whose urgent side is the moon's) by day 10, so its departure lands inside the season and blind giving costs a family.
- The roof costs 2 coins (was 3): at 3, with real costs, a careful keeper who met the roof and its follow-up early lost a family for want of coins in 7% of seasons.
- The heart runs -40 to 40 (was 24): with 16 days the warm and cool keepers pinned the lantern on the last four days.
- Good-vs-better cards (fallow: the moon's plough is better; beams: the sun's own hands are better). The court ending does not count a tree planted on a better card's moon side.
- Returners: the beekeeper only (autumn, day 3). The potter, carter and rival were cut for this round.
- Aims: stay (no family leaves), trees 5, help 6, dawn 3. Season tests: late frost, dry weeks, early frost, deep winter.
- Two years, 8 seasons; a story card on the last day of seasons 4 (the telling) and 8 (the lamp).
- Bot pass lines relaxed, each with its reason: always-cool court at least 99% (the moon's own course can be unpayable); repent mended at least 90% (a late wall can stay unmended); tap-right complete gardens under 1% (an unpayable sun course falls to the moon and can dodge the trap); random and tap-left at most 1 in 5000 seasons over a 30000-season sweep (F24: seed 8769 is a legal random orchard).
- Round 2's pinned lines apples.c, apples.wall, barn.c and fence.c were rewritten for an honest, not cruel, moon (STORY.md); check.mjs pins the new lines.
- Page decisions: a course the village cannot pay is drawn dimmed and dashed with its shortfall ("needs 3 · you have 1"); the third course is a row under the panels. Today's effects are exact (sim `preview()`, the same transition `choose()` runs); a later effect shows only as a size band while the lights are clear. News and winter cards print their exact change and, for news, the day and choice it came from. In fog the sides are dealt per card and a swap shows as the orbs crossing (an ⇄ under reduced motion).
- Readability: text floor 14 px; on a portrait phone the card picture gives way when under 110 px, so the courses keep their room; a later-band note gives way before a course would overrun its panel (a shortfall never does). A scratch sweep of 338 cards at 320x568 (EN and TR, two seeds) found 145 overrun panels without these rules and 0 with them. The Turkish shortfall is "{need} gerek · {have} var" for the same reason.
- The menu continues the village (the main button); "Start a new village" is a small link behind a confirm. A finished year goes on to year two; its garden is behind "stay in the garden".
- Garden: fruit and blossom seeded by the tree's place in the garden (a tree keeps its apples as the camera moves); a reveal (the dusk lifts, the camera glides from the centre to the keeper); no reveal and no sway under reduced motion. The bubble lets taps through to the garden.
- At a year's close the garden tells the lights' meaning (STORY.md) in an orchard, open, mended or court year; the court adds that the sun is still at the gate. A tangled or walled year is not told.
- Not built from the plan: the keeper's secret clues, returners beyond the beekeeper, season words beyond the travellers' card, a grey-violet fog colour and a dawn rim in the garden.
- Graduated to the small games (experiments/small/catalog.js, kind think, `minRound` 8, assumed, not measured: a season of 16 cards; no `of`); scripts/small-catalog.test.mjs lists it with the uncounted games.

## Round 3: bots (`node experiments/advisors/bots.mjs`, 2000 seasons, rules 3)

| Bot | Endings | Families left a season |
| --- | --- | --- |
| always-warm | open 96%, tangle 3% | 1.6 |
| always-cool | court 100% | 2.7 |
| tap-right | open 96%, tangle 3% | 1.6 |
| tap-left | tangle 100% | 1.9 |
| random | tangle 100% | 1.7 |
| alternate | tangle 100% | 1.6 |
| repent | mended 96%, tangle 4% | 1.7 |
| careful | orchard 99%, open 1% | 0.0 |
| careful-gifts | orchard 99%, open 1% | 0.0 |
| cool-then-warm | court 100% | 2.7 |
| watcher | orchard 99% | 0.0 |

Year table (500 villages, 4 seasons): year gardens careful/watcher orchard 100%, always-warm open 95%, always-cool court 100%, random/tap-left tangle 100%, repent mended 100%. Random, tap-right and tap-left reach no orchard in 2000 seasons; F24's sweep found one legal random orchard in 30000.

## Round 3: checked

- Old code first: the round-3 sim lines failed 20 of 20 on the round-2 sim; the 7 page lines failed 7 of 7 on the round-2 page; the browser r3 section passed 16 and failed 26 on the round-2 page. Mutations forgive, widow, colourmarks, restartmain and fruitxy (with noblur, orphan, unversioned) each exit 1; the clean check exits 0.
- check.mjs 66/0; bots all pass; browser.mjs on Chromium and WebKit (numbers in the round's report); phone checks `advisors`, `advisors numbers`, `hint advisors`; `npm run check:lane`.
- golden-v1.json is unchanged; only its empty-home counts differ under F7 (seeds 17, 29, 53), as noted above.
- Known gap: the F2 fault injection (the old prefix rule) broke the second tab before the race, so the bad case is shown only by the static line and the "unheard" browser mode, not by a clean failing replay.

## Round 3: not checked

- No human play. No real iPhone. Sound not heard (headless levels only). The Turkish has not been read by a native speaker since round 2; every new line was written short in the existing terms.
- At most two effect icons per side with detail behind a tap (owner's note 7) was not done: sides still show every effect, at most four.
- The garden's reveal and camera were seen in screenshots only.

## Round 3: open taste calls

1. Picture or room on small phones: the card picture now drops below 110 px (most 320x568 cards have no picture). Keep, or shrink the forecast strip to one line and keep a small picture.
2. The moon's rewritten lines (apples.c, apples.wall, barn.c, fence.c): honest, not cruel. Keep these, or go back to round 2's harder words.
3. The shortfall wording: "needs 3 · you have 1" (EN) and "3 gerek · 1 var" (TR), or the longer "sende 1 var".
4. The garden reveal: dusk lifting with a camera glide (now), a quicker fade only, or none.


## 2026-12-14 — blind playtest fixes (lab-qjfd, lab-0fwy)

- A choice button read "icon_ch +1" to a screen reader: the hidden button text used a key that does not exist. It now reads the amount and the resource's name ("+1 cheer").
- The Later line showed the raw key `later_leave_large` on days 7 and 15: a sized key that is missing now falls back to the plain one.
- The third course on day 15 was read twice: the hidden mirror of it in `#choices` is gone, and the visible `#third` button is the only one.
- "Late frost in 1 days" and "1 days left": the forecast has words for a count of one (`fc_ahead1`, `fc_now1`), and the forecast says "your coins could buy N more" and "needs N sacks".
- `browser.mjs` asserts no raw key in a choice's text and no third course inside `#choices`. `check.mjs` 66 passed; `browser.mjs chromium` 347 passed.
- Not done: "0 days left · needs 0", the third course's missing icons, Later line and result card, and everything in lab-rlye and lab-260d.

## 2026-12-21 — lab-0fwy, lab-tpj2, lab-ikfz, lab-jtkx

- The carter and woodcutter results acknowledge an already saved choice. They never append an act. A mid-season garden visit replays only completed seasons. See `browser.mjs` checks `third healer` and `visit during season` (browser run pending).
- The two drawings had separate causes. With careful seed 4, season 1 day 16 pays off in season 2 on day 3, then day 9 pays off on day 12. The same seed returns a shepherd before another falls ill. Always-warm seed 46 returns the widow on day 11 before a new debt on day 15. See `check.mjs` under “a carried drawing”. The wording distinguishes these events without changing the deal.

## 2026-12-22 — tester ideas: the book of people, the recap, the winter mark (lab-5n5a)

- All three are presentation only, in `book.js` (pure: `people(save)`, `recap(save)`, `bar()`, `winterMark(s)`), read by replaying the save. No new storage key, no setting, no change to `sim.js`, the goldens, the bots or the save.
- **The book** (`#book`; menu, pause card, recap, garden): one page a person, by role. The widow (debt, fallow field, firewood), the young family (fire, beams) and the neighbour (fence, apology) are each one person; a dilemma's two parties are two.
- **Rule of the book: it tells nothing the game has not already shown.** Until a season's garden has been walked (on the recap too): the course in the words its card voiced (the moon's borrowed words in the fog) and the news cards already read. After: the garden's own lines (`.say`, `.wall`, `ret.*`). A later fact (`.after`) waits until no news of that choice is still to come; `queue`, `pending` and `carry` are read only to keep it back. A person is named as the cards named them (the wooden bird's owner is "the child" until a card says "girl"; the trader is "at your grain scale" until a card says "trader"; the well's page is "the people at the well"). "Walked" is only a garden entered in this visit to the page, in this very village (a per-run id that changes with every new village, not the seed; memory only). Nothing is assumed: after a reload the whole book reads as the cards did until a garden is entered again. So it is no aid against the fog and needs no setting.
- **The recap** (`#recap`): only after a season's last card, before the garden. A garden visit from the menu has none. Up to three choices by weight (a family lost, a wall, a mend, a turn against the keeper's bent), names of who was helped, turned away and gone back for (three each, "and N more"; one person stands in one list, by the keeper's latest act toward them), the winter's need against the store with the same bar. On a small screen it keeps two choices, then trims names, then keeps one choice, so it fits with no scroll. The book hides its row of faces before it drops a meeting below two. Its counts are `garden()`'s.
- **The winter mark**: a bar above the forecast words. Amber is the store, hatched is what coins could buy, the blue notch is the need; rose shows a gap. Scale is `max(12, need × 1.25, store + cover)` so the notch never sits at either end. Rules-2 seasons have no forecast and no bar.
- Lab events added: `book` (from, people) and `recap` (season, counts). No personal data.
- Checks: seven lines in `check.mjs` (search "book:", "recap:", "winter mark:"); `browser.mjs chromium book` runs the page section alone (320x568, 360x740, 844x390, EN and TR). Every natural garden entry in `browser.mjs` now passes through the recap (`toGarden`).
- Not done: no person has read the Turkish; the open-season fog quote is a judgement call for the owner (it keeps the masked words until the season closes).
- Review fixes (same day): the recap's bar is the winter as eaten (`recap().mark`: the grain in the store at the last meal plus what earlier meals took; grain that came after is not in it); one person's recap list follows the order the cards were read, also within a day; the bar's fills sit in a clipped track; the forecast's bar leaves with the last meal; closing the book in the garden gives the keys back to the garden; a key held through the last card does not pass the recap; carried news keeps "From season N"; round-2 news that wrongly said a family left is kept by its first sentence (`*.stay`).
- Seen, not changed: in the garden a second tap on a person tells their later fact even while its news is still on its way (the beekeeper's hives). The book waits; the garden does not.

## 2026-12-22 — polish round (playtest plan `PLAN-advisors.md`, findings B1 to U4)

- **Played** (by script on the real page, touch and keys): a careful two-year village on one save at 360x740 EN, always-right from seed 2 at 320x568 (grain 0: "Coins buy 2 sacks", two families gone), a keyboard season in Turkish at 320x568; then the same after the changes. No person has played any of it; no person has read the new Turkish.
- **Fixed.** B2: a card read without choosing sizes itself to its words (`quietPlan`; on a phone it takes the panels' room) and reports its box (`advisorsState().quiet`). B3: a change floats beside its count, or on a tab over the day dots when the next counter leaves no room (`floatBox`). B1: the winter aim is `min(3, hard cards dealt)`; over 2,000 villages careful met the old goal in 51% of winters and meets the new one in 100%, a coin flip in 18 to 20%. C1: a dawn pick is answered by a mark ("A choice at dawn") and one line saying what it is, in every season. C2: the recap leads with the season's cause (`book.js cause()`: the day and words of the pick that cost the orchard, or each family gone by day; it loses its quote, then goes, when a small screen is full); the garden head carries the season's or year's cause where the screen is 700 px tall or more. U1: the garden opens whole (zoom down to 0.11) between its words and its buttons; the first step, touch or key brings the view close and leaves the title; the title (tap, or Enter) shows the whole again. C3: one-line forecast while the grain alone is 3 sacks ahead; at 320x568 the card picture then shows on 21 of 22 choice cards, with the full strip on none. C4: three openings rewritten so the card is the event. C5: story cards show the hives scene, not the winter's sacks; a return says "from season N". C8: with `?keys=1` key caps, not a finger. C10: "Begin year 2", "Year 2 · Day 1".
- **The dawn aim and old saves.** `aim()` is derived, not stored, so the change needs a cutover: `advisors:aims` = `{ v: 1, list: [[first seed, first season under the new goal], ...] }` (four villages) holds the cutoff; it is a cache (see the review round). A village with no such key keeps goal 3 for every season already dealt (the strip adds "only 2 possible this season") and gets the new goal from its next season. No act replays differently; goldens and bots are unchanged.
- **Settings added** (all presentation; `sim.js` reads none; the same acts give the same save with every one turned): `forecast` short|full (short), `news` one|together (one), `memory` on|off (on), `ledger` on|off (on), `aims` village|stretch (village), `year2` told|remembered (told). The pause card shows hints, pace and numbers; the rest sit behind "More options".
- **Wildcards, and what would show each worked.** (8) *You have stood here before*: from season 2 a day card met before carries a line with what was chosen and what came of it. In the fog the chosen words are withheld: measured over 100 random villages, with words the line would name the careful side on 72 to 91% of fog cards, which removes the fog's decision. Worked if: fewer families lost in seasons 2+ among players with it on, and no drop in `seasonMs`. (9) *Ledgers*: a sheet from the pause card or an idle light on a news card; advice taken by light, what came back or "still to come"; fog choices under "a light, in the blur"; one merged list while blurred. Worked if: `ledger` events per season > 0 after day 5 and blur at close falls. (10) *From memory*: year two drops the "Later" marks. Worked if: players who turn it on finish year two. (11) *Stretch aims*: 10 sacks at the close (54 in year two) with no family gone, 10 trees by day 12, 16 helped, every hard day at dawn (a winter deals 2 or 3 hard cards, so since the dawn fix this one equals the village aim). Careful meets them 65 / 100 / 100 / 100%, random 9 / 2 / 1 / 20%: a careful keeper plants and helps at a fixed pace, so only the spring aim separates careful players; the others move the day met to about day 11.
- **Owner questions, still open; defaults unchanged.** *By what day should a careful player meet the aim?* Read `rec.end` `aimDay` (the day the village aim was first met; null when it was not, and always null in spring, whose aim only the close can meet), `aim`, `aimGoal`, `stretch` and the `aims` setting share: if most finished summer, autumn and winter seasons have an `aimDay` before 8, make stretch the default. *Should selfish choices cost more?* Read families lost and endings by share of easy-road picks per season, and whether seasons with grain 0 at the test still end "open": if tangle seasons keep their people, the answer is yes. Lean years (rules 4, idea 12) is the lever; **not built**. By reading, a page that does not know `r: 4` keeps such a save (`seasonsOf` returns null, `sameSave` is false, every write is refused) but can do nothing with it; that was not proven in a browser.
- **The winter cards.** "Coins buy" was played and shot at 320x568. Over 39,600 winter cards (every bot, 150 villages, 8 seasons) none said "hungry" and none sent a family away; a policy that empties the store at every card reached "hungry" once in 7,200 winters (seed 148, day 15, shot in both languages) and a family leaving never. On that card the strip said "Short 5 sacks: 2 families would leave" and the card said "Nobody leaves"; seen, not changed (rules). This is evidence for the second owner question.
- **Left.** On a screen under 700 px the garden head does not show the cause (the recap does, for the season; the year's cause is then unseen). The largest gardens at 320x568 are drawn at zoom 0.11: whole, and small. The plan's 30 to 70% band for stretch aims holds for spring only.
- Known-bad cases shown: with the card held to its old text room the news sweep fails (fence.w, rail.w at 360x740 EN); with the change drawn at its count the float check fails; both restored. The slim garden title still carries the kit's site mark (59 px in all); not changed.
- Checks: `check.mjs` lines "polish …" (seven); `browser.mjs chromium polish [part]` runs the page section alone.
- **Review round (same day), each with a check ("review N").** (1) A malformed save opens the menu and stays as stored. (2) The winter goal `min(3, hard cards dealt)` stays; the harder aim is never below the village aim and never met without it, also in a winter dealt before the change. (3) `advisors:aims` counts only in its exact shape, for this save's village and within its seasons; otherwise every season already dealt keeps the old, higher goal. A village's cutoff is written once, and a new village's only after its save stands (two tabs). A well-formed marker edited by hand cannot be told from a true one. (4) News read together comes in pages of the rows the screen holds, and a tap acknowledges only those. (5) Memory and ledger rows follow the card that scheduled each consequence, and a return goes back to the choice whose tree or wall it visits, or to the card its family left on. (6) The dawn and float checks measure the words on the canvas (second round); the settings check compares setting by setting; a browser filter that matches nothing fails. (7) A press counts for a light only if it begins and ends on it; leaving cancels the dawn cue and badge; the pause card's Ledgers button follows its setting; a year whose gates come from an earlier year says so (`whyY_oldGates`).
- **Known-bad cases of the review checks** (each breakage was made in a scratch copy, and its named step failed): the badge not drawn; the float not drawn; all six rows on one 568x320 card; the cue left running after quitting; the old light rule; the malformed save read without a guard; the Ledgers button not refreshed; the pause card's pressed states reversed; a mistyped filter or section. In Node: no link from a return to its choice; a row waiting for its morning's other choice; the harder aim at the number dealt; a marker of any version or any season; "this year" for an old gate; a second cutoff for a village that has one; an ask's cost or a family lost left out of a row. In the browser also: a new village's cutoff written before its save (two tabs), the refused first write whose retry stores no cutoff (found and fixed here), and a phone turned with six rows on the card. Two breakages show nothing: finding a consequence's cause by day and person instead of by card id (no difference in memory or ledgers over 2,800 villages, 213,838 states), and the last guard in `stretch()` (each stretch goal already implies the village's). The browser suite passed whole (1,197 checks then; 1,240 after the second round, Chromium).
- **Second review round (same day), twelve findings, all fixed.** (1) The answer to an ask is no longer a choice of its own in the recap: over 4,000 seasons the choices equal those of the page on `main`. (2) At 320x568 the panels take the height both "Later" notes need, first from lines the question leaves empty, then from the picture, which goes when it falls under 110 px: every note due is drawn. (3) The dawn mark stands on the village strip, never on a card, and the day's name waits for it (a short screen's warning of the winter does not). (4) The line of the last meeting is a band under the picture; the scene is drawn whole above it, smaller, and with less than 36 px left there is no picture. (5) The garden title gives the keys back when a walk begins, and takes Enter only while walking. (6) A family that left and came home is told so (`cameHome`), read from `ret.home` linked to the card it left on. (7) An old door left shut says so (`oldDoorStill`). (8) A harder winter aim that cannot be met names its number and "only 2 possible". (9) That line keeps all its words (a fourth line when needed). (10) The badge and float checks read the canvas before and after each word is drawn. (11) `rec.end` holds `aimDay`. (12) One wall of the year is told as one.
- Known-bad cases of the second round (scratch copy, sixteen breakages, each named check failed): in Node, the ask counted as a choice; a return linked only to a choice; no family counted as home; every old door "became" one; two walls for one; the last day for the day the aim was met. In the browser: the badge at alpha 0; the badge without its label; a change without its number; panels held at 150 px; three lines at most; the line laid over the picture; the title keeping the focus; the badge at the card's middle; the harder aim's old words; a short screen's warning held back with the day's name.
- Seen in that round, not changed: at 568x320 most "Later" notes find no room (7 of 33 drawn in a careful first season), the same as before this round.
