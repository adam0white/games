# Two Advisors: notes

Built 2026-11-30 on branch exp/advisors from DESIGN.md. Address: /advisors/. Listed in experiments/experiments/catalog.js (EXPERIMENTS), not in the small games. Round 2 (same day) applied the reviewers' fix list: endings read outcomes, per-card sides, winter, dilemmas, honest blur, reviewed words, and the phone review items A to G.

## Files

- sim.js: the season, pure and seeded. 20 situations (15 classics, 3 dilemmas, 2 where the warm light overreaches), 12 days, winter on days 10 to 12, delayed consequences (news and asks), the blur, the heart, the garden, the ending, the versioned save.
- words.js: English and Turkish (same keys; check.mjs compares them and pins the reviewers' exact strings).
- art.js: canvas drawing in a dusk palette.
- index.html: the page. Tap a side or drag the card. News and winter cards: tap anywhere. The season saves after every act under SAVE_KEY and resumes on Continue; there is no restart inside a season.
- bots.mjs: nine bots and a table with assertions. `node experiments/advisors/bots.mjs [seasons]`.
- check.mjs: pass lines 3, 4, 5 and 7 plus the words review, with known-bad cases. `--mutate=noblur|orphan|unversioned` must exit 1.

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
- Item 11 (Begin another season continues the same village, save v2 with migration) is deferred to the next round.
- Item 10 partly: consequences due after day 12 arrive on day 12, and what is still on its way when the season closes is marked unripe in the garden (smaller tree, green fruit, an extra line). The lantern was not changed. Item 9 partly: people walk over when the keeper comes near, the person behind a wall or door stands outside it (inside for a gate), houses and empty places show; the layout is still the ring of days.
- Open decisions: the immediate grain/coin icons still differ between the sides at full blur; the favourite excuse is computed but not shown; `later.well.c.c` means different things in EN ("Tell him the well is low for all.") and TR ("Pencereyi kapat.", the reviewer's exact string); a season deals 3 dilemmas and 2 overreach cards in 12 days (5 of 12, against "about a third" of situations).
