# Bucket Line · campaign and village · 2026-12-22

The owner finished all five original villages and said “It's fun. Let's push it through our full treatment so it's much more fun and the puzzles are ordered by difficulty and there are more gameplay elements and gamification and things to do besides the missions, etc. all that.”
Round one ordered the fires. Round two adds a village and Dry season.

## Presentation · round three

The six faces use fixed SVG parts. `moments.js` replays the saved orders for mood and dispatch events. A preview never changes a face. `words.js` pairs each line with HF’s actual offer and reason in English and Turkish.
The only new save data is optional `guidance` in `bucketline:brigade` v1. The existing writer stores it on dispatch, pause, page exit, skip and the evening introduction. No new replay fields.

The full `measure-check.mjs` sweep rejected all 537,000 repeated orders. Every reason `people.answer` can give has both translations.

### Review fixes

- The pick prompt counts the neighbours who agree now. Under two, it asks for a counter-offer.
- On the guided fire the reply stays neutral each turn until the player taps a roof or a neighbour. Refusals to leave home when embers are due have their own lines.
- A full order speaks through the called favour, else the first objection, else the first name, in saved order. Live and replay share `speak()`.
- Text slots have fixed heights and scroll when longer. Rows that come and go keep their space for the whole fire. Heights come from macOS text metrics at 360 and 390 px in both languages, not from a browser. A veteran's first fire can join up to four tips, which then scroll.

### Player round fixes · 2026-12-22

Three players and three checkers. Rules, boards, scores and saves are unchanged. `aims.js` holds the display sums.

- “Guard my roof” is now “Stay home”. It never stopped embers (`fire()` ignores `watchRoof`). The answer lists the bucket, the trust and “Does not stop embers”. Refused lines turn down the order and keep the person available. Ada blames heat only for `norm:risk`. A refused shed has its own lines.
- `campaignCurrent` holds one fire, so any new campaign fire deletes a saved one. Resume is the main button when a fire is saved. The other button says “Start over” or “Play” and names the fire and turn it deletes. One tap on it is the choice. There is no second confirmation. Try again after a replay goes to the menu if a fire is saved.
- Rest ignores a second real tap within 500 ms. Scripted clicks are not `isTrusted` and always count.
- Goals show under Continue in the village and in two fixed rows during the fire, with the total heat so far and the ember falls left. A star fills early only if nothing later can take it back. A cross means it can no longer be earned.
- The last embers land on turn 10 on every board, so “you win when the embers run out” is true. With no fire burning, the first choice is the next roof that would catch dry within the time a soak lasts. If there is none, the line says to rest.
- The person called Su in `people.js` is shown as Nur (`shown` in words.js). Never edit `names`: it seeds every answer, so boards and replays would change.
- Turkish `İtibar` is now `Yakınlık` everywhere. `Koru −1` is now `Siper −1`, because “koru” also reads as “the ember”.
- The goal rows add 40 px. Between about 750 and 860 px tall, a smaller board gives back about half. Under about 690 px it was already at its 270 px minimum, so Send sits 40 px lower there.
- The top line drops the village name for a daily, a Dry season fire and a campaign replay, so the turn stays on one line. The menu and the village still name the fire.

### Village round · 2026-12-22

Rules, boards, scores and balance are unchanged. The village used to show everything after the first win.

- `parts()` in guide.js paces the village by distinct campaign wins. After win 1 it shows the neighbours, one sentence and the next fire. Win 2 adds Works and trust, 3 the Ledger, 4 first watch and closeness, 5 Dry season. On the first visit thanks shows only where it restores trust or opens a story. Each gets one sentence while the count matches. Only a save with the optional `paced: true` is paced. `begin()` sets it on a newcomer’s first fire, so every older save sees everything. A part already used stays.
- The screen calls standing “closeness” (`Yakınlık`). Code and saves keep `standing`. The old line “Low standing starts at 1 trust, high at 2” was misleading: closeness moves only the first watch person, to 1 when it is 0–1 and to 2 when it is 3–4. Checked on all 15 campaign fires × 120 seeds. Dry season uses the same rule. The village now shows each person’s real trust in the next fire (♥), read from the board itself, and names first watch only when it changes something.
- The fire warns “will be exhausted, closeness −1” before Send, first in the `#effect` slot. Not in a daily, not at closeness 0, not twice in one fire. It matched the charge in all 1,660 simulated fires. A new player can meet the word here before the village explains it at win 4.
- **A daily no longer touches the village.** These notes documented only its badge. Nothing said it should spend evenings, move standing or cause repairs, so `launch()` and `advance()` skip the village when `s.day` is set. So a daily win no longer brings two evenings or pays for a building either. It keeps its score, date, streak and badge. It leaves `townWin` alone, so a daily after a campaign win no longer replaces the win that pays. A daily that was already started on the old build has already lost its evenings.
- Continue, Try again and Play say how many unused evenings the fire will throw away. Works names the building that helps next, or why none does. An idle one says “Not next fire”.
- Campaign, Village and Daily are one row above the header on the menu and in the village. Settings opens from both villages. The menu opens on the saved or next fire.
- Words on the first visit, before → after: English 128 → 86, Turkish 111 → 61. Counted in the simulated page.
- Test fixtures changed: three older regression tests (and the `--origin` two-tab one) start from a save with one daily, so all parts show. `townMap` became `campaign`. The social check gets its evenings from an old village fire because a daily no longer brings any. Their assertions are unchanged.
- Not checked in a browser. Look at 360 and 390 px for: the three-button row, the two-line ♥ column, the long repair text and “Win fire 3” inside the gear buttons. Turkish was not read by a native speaker.

### Taste choices

- Recognise Ada by her flour cloth, Can by his cap, Ece by her frames, Ali by his knit hat, Nur by her sunflower and Cem by his neckerchief. Use 32 px on roofs, 56 in replies and 96 in profiles.
- Start on Dawn with cream speech cards. Choose Dusk for plum. Keep the village list compact with one memory under each name and the closeness word above ♥.
- Alternate two lines by turn for each verdict. Keep the answer visible until the next choice. Allow Send to skip the reading acknowledgement.

### Browser checklist · pending

Use a disposable test origin at `/bucketline/`. Repeat in English and Turkish at 390×844, 360×660 and 1280×800. Leave real saves alone.

1. Open a fresh village. Check six distinct faces, introductions, one sentence and one primary action. Compare Dawn and Dusk. Check wrapping, overlap, tap targets, zoom at 200% and AA contrast in normal, selected and focused states.
2. On fresh fire 1, tap Can’s roof. Check the reply is neutral first. Then compare Ada’s refusal, Cem’s alternative and Can’s agreement. Follow roof → pair → read → Send. Pause and reload after each step and expect the pick step after a dropped pair. Check no roof, neighbour or Send button moves across the fire, at 390 and 360 px. Check Skip persists and an old save gets no onboarding.
3. Win on seed 1 with plain buckets. Use roof → pair in order. Can → Can/Ece, Cem → Ece/Ali, Nur → Can/Nur, Ada → Ada/Nur, Ali → Ada/Ali, Rest, Ece → Ece/Ali, Can → Ada/Can, Nur → Can/Ece, Cem → Ali/Nur. Check the first visit has no tabs, then visit, thank, repair, drill and build as wins 2–5 bring each part. Check memories, filled icons and next-fire effects.
4. Check the opening tips on fires 2 (goat), 3 (shed), 4 (wind), 5 (promise) and 8 (boat). Check the well on fire 7 turn 2, double embers on fire 10 turn 6 and reverse spread on fire 13 turn 2.
5. In isolated storage set `bucketline:brigade` to `{"v":1,"seed":3,"unlocked":5,"town":{"favours":[5]}}` and reload. Fire 5 → Ada’s roof → Promise → add Ada to Cem → Send. Target Cem with Ada and Cem, call Cem’s favour and send. Check both beats. Repeat from the fixture with Rest instead. Check hurt, then compare replay with live answers and expressions.
6. Compare heat 0/1, 5/6, 8/9 and 10/11 in greyscale. Check open spread pulses, wind drift, wet glints, firebreaks, both ember waves against the next two turns and pips against the water count. Disable WebGL and repeat with the flat board.
7. On a midrange phone record a busy Cape turn. Target 60 fps (16.7 ms), no shifting controls or double dispatch, input back within 600 ms. Pause mid-pass. Test both OS reduced motion and Still for immediate changes without pulses or tweens.
8. Listen for silence before a gesture, low wind, heat-dependent crackle, bucket pass, splash, hiss on hot roofs, collapse bell and distinct promise/win cues. Rapidly tap, mute sound, toggle music separately, background and resume. Check for clipping or sound leakage.
9. Win, lose, retry and replay. Check staggered stars, new versus banked ledger goals, story portraits, rank and UTC daily streak. Check no duplicate rewards. Resume Dry season. Take over in a second tab and verify the old tab stops writing.
10. Complete a fire and visit using Tab, Shift+Tab, Space, Enter and Escape/P. Check focus after each transition and spoken roof, answer, order and result with a screen reader. Inspect console, recording notice and network for errors or new requests. At `?auto=1` expect `document.body.dataset.auto === 'won'` with no save change.
11. Save a fire on turn 3. Check Resume leads on every fire and the other button names what it deletes. In the fire, check the two goal rows, the top line in Dry season and a replay, a “+spare” card and a used favour at 360 px in both languages. Double tap Rest and expect one turn. After Send on a small phone, check the page does not scroll.

## Campaign

Run `node experiments/bucketline/check.mjs` on Node 26.12.0. `node experiments/bucketline/measure-check.mjs` runs the same table with every opening order repeated on every seed. CI repeats them on seeds 1–3. Seeds 1–200, plain buckets, neutral standing and no spending, same boards for all policies. Rates are percentages. Heat is mean accumulated heat on careful wins. The last column is a seed on which careful earned all three goals together. Each goal must also be missed on at least one careful **win**. Replaying wins accumulates goals.

| Fire | Chapter | Lesson | First legal | Fire only | Careful | Heat | Difficulty | All three |
|---|---|---|---:|---:|---:|---:|---:|---:|
| buckets | spring | line | 0.0 | 17.5 | 100.0 | 23.5 | 25.3 | 10 |
| pasture | spring | goat | 0.0 | 1.5 | 100.0 | 34.6 | 31.5 | 13 |
| orchard | spring | shed | 0.0 | 3.5 | 100.0 | 35.1 | 31.2 | 5 |
| pass | ridge | wind | 0.0 | 1.5 | 100.0 | 36.8 | 32.0 | 5 |
| oath | ridge | promise | 0.0 | 1.5 | 100.0 | 35.4 | 31.7 | 5 |
| crest | ridge | – | 0.0 | 2.5 | 98.5 | 52.1 | 36.3 | 14 |
| crust | salt | well | 0.0 | 1.0 | 92.0 | 54.3 | 43.6 | 12 |
| ford | salt | river | 0.0 | 0.0 | 90.0 | 73.2 | 49.6 | 8 |
| marsh | salt | – | 0.0 | 0.5 | 91.5 | 85.9 | 50.5 | 4 |
| clay | kiln | kiln | 0.0 | 0.0 | 88.0 | 77.5 | 52.5 | 1 |
| bricks | kiln | – | 0.0 | 1.5 | 82.0 | 90.1 | 60.6 | 3 |
| furnace | kiln | – | 0.0 | 0.0 | 75.0 | 87.4 | 67.5 | 8 |
| jetty | cape | cape | 0.0 | 0.0 | 56.0 | 109.0 | 90.8 | 8 |
| beacon | cape | – | 0.0 | 0.0 | 56.5 | 113.6 | 91.2 | 17 |
| squall | cape | – | 0.0 | 0.0 | 57.0 | 113.3 | 90.7 | 2 |

Difficulty = careful loss % + ¼ fire-only loss % + heat / 5. Failures dominate. Heat separates wins that needed more turns under fire. No fire may fall more than 3 points below **any** earlier one. CI also tries the last fire before the first and must fail. First legal must lose ≥70%, careful must win ≥55% and beat fire only by ≥20 points on each fire. Require ≥95% careful on the first three and 55–75% on the last three unprepared, 55–80% standard-prepared. All 3,000 openings had a counteroffer.

Both planners see one shift ahead. Fire only assumes assent. Careful scores HF’s actual offers, rescue, spares, trust and promises. Both execute through HF. All 8,055 fixed orders lost.

## Matched trials

Switch off only the named rule at its introduction and rerun careful. Changed means a different order sequence. Uses count games with an actual effect. All four off runs had zero uses.

| Rule | Changed / 200 | Uses | Wins on / off | Decision |
|---|---:|---:|---:|---|
| Goat | 200 | 49 | 200 / 200 | Send the owner to rescue now or let others put out the fire and release the owner for the line. |
| Shed | 200 | 200 | 200 / 200 | Spend the one firebreak and one trust to stop sparks both ways at one roof. |
| Promise | 42 | 42 | 200 / 200 | Borrow the hottest other home's owner, then cool their roof next turn or lose their trust. |
| River | 195 | 27 | 180 / 160 | Spend the one boat on three willing carriers for 10 cooling without well water. A failed trip still costs the boat and energy. |

HF 4.17.0 evaluates every ask in people.js, with caching for identical independent asks. After the frozen install, rebuild with `node experiments/bucketline/hf/build-hf.mjs`.

## State and compatibility

- campaign.js sets rules, goals and waves. Peak heat rounds toward(5,9,grade(index,7)) to 5–8. Water lands before spread at 6, then growth. Ruin at 11. Last embers on turn 10. Lose two houses or leave fire after turn 14 and lose.
- progress.js keeps bucketline:brigade v1. unlocked counts villages. Gear follows fires 3, 6, 9. Each village win credits its chapter opener with no invented goals. Restore recovers unlocks from chapter finales before checking gear. fires maps ids to goals. Only finite scores survive.
- Resume uses current for a village, campaignCurrent for a campaign and dailyCurrent for a daily. Restore moves older daily checkpoints out of current. Replays still use last and campaignLast. Retry keeps the seed. The first order marks seenRules. Previews never do.
- Score adds 1,000 for winning, 200 per standing house, 15 per unused turn, 5 per trust and 3 per water, less accumulated heat. Add promise credit and deduct favour and demolition costs before clamping.
- The UTC daily uses the original rules. `node experiments/bucketline/daily-check.mjs --year` matched origin/main on 2026-12-22 on all 365 dates in 2027 and five legacy boards. Both bots matched every order, turn score and JSON replay. CI pins January and the five villages.

## Village · round two fixes · 2026-12-22

- Two evenings per fire. Each distinct win can pay for one work (ledger.workWins). Losses still allow visits, repairs and drills. Two active slots include works. Each visit, repair or drill takes one. One built work rotates by board seed if there is room. Special gear takes both slots instead of a work. A one-fire commitment takes priority over gear. A resume never consumes a queued commitment. A daily never touches the village.
- A visit adds one standing and unlocks up to three story pages. Further visits still earn favours. One per neighbour for the next launch. Select a countering neighbour and call or cancel before sending. The sixth order field names the neighbour. Only dispatch spends the favour. HF gets higher trust and expected need satisfaction and lowered conviction for the one request. The competing offers stay in the decision. No code replaces HF's action.
- At heat 9–10, eaves scorch. Rebuild scorched eaves, a shed or a fallen home together for +2 standing. A neighbour ordinarily stays home on a cold, dry roof expecting embers this turn or next. It wets nothing. The ember lands. Cover removes that HF objection while cold. They bring a spare when carrying on turns 1–8 while cold. Losing the covered house costs 4 standing instead of 2. A burning home still competes for their attention.
- A broken promise or calling in a favour costs one opening trust next fire. One free thank-you restores the affected neighbour to 2. Otherwise thanks changes no trust or standing. Everyone remembers their actual dispatches. The first watch shifts opening trust by at most one within 1–2 before the trust adjustment. Standing starts at 2/4. Rescue and kept word add one, broken word costs two, a goat, shed or exhaustion costs one. Exhaustion counts once per fire.
- A well adds one water and capacity. A tower cuts peak heat by one. The bell adds one energy up to cap. Drill adds one cooling to the first short relay. Launch transfers it to the checkpoint.
- One ledger badge per distinct winning campaign fire, UTC daily date or Dry season ordinal. Additional completed goals wait for another distinct win. Chapter goals require three ordered wins without a loss. Streaks ignore future wins. Stories and previously earned badges stay.

### Spending comparison

`node experiments/bucketline/village-check.mjs` runs 60 matched campaigns, seeds 1–900 in order. One careful attempt per fire, plain buckets, even after a loss. The game normally requires a retry. Spend through spend(), lowest standing first, thank someone owed trust first. Each single action uses only that action where eligible. Deltas use unrounded means against spending nothing (85.56% wins, 2,058.35 points/fire, 21 stars/campaign). Leads count outright firsts by total score among all eleven policies in the same set of 15 fires. These seeds also informed tuning.

| Spend | Win Δ pp | Points/fire Δ | Stars/campaign Δ | Leads |
|---|---:|---:|---:|---:|
| Thanks | +0.33 | +4.39 | +0.13 | 0 |
| Visit | +3.33 | +56.02 | +0.63 | 8 |
| Repair | +2.22 | +45.28 | +1.13 | 3 |
| Drill | +2.78 | +47.79 | +1.08 | 3 |
| Well | +3.11 | +42.22 | +0.80 | 2 |
| Tower | +3.67 | +58.11 | +1.73 | 6 |
| Bell | +0.67 | +14.93 | −0.70 | 2 |
| Thanks, repair, visit, drill | +5.00 | +91.75 | +1.85 | 14 |
| Thanks, drill, repair, visit | +5.89 | +102.88 | +2.43 | 10 |
| Thanks, well, tower, bell, drill, repair | +5.89 | +93.91 | +2.18 | 11 |

### Difficulty, replay and recovery

`check.mjs` asserts difficulty order only for unprepared and standard-prepared play. It checks standing 0 and 4, then drill at 4 with rotating works (Cape 73.5/72/72%) and well only (77.5/79/76%). With repair, drill and standing 4, careful wins must stay ≤97% across fires 7–12 and ≤88% on each Cape fire. Seeds 1–200, wins in percent. Crust alone exceeds 97% for four neighbours.

| Repair | Crust | Ford | Marsh | Clay | Bricks | Furnace | 7–12 mean | Jetty | Beacon | Squall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Ada | 98 | 94.5 | 90.5 | 95.5 | 88 | 82.5 | 91.50 | 74 | 72 | 78.5 |
| Can | 97 | 93.5 | 89 | 94.5 | 87.5 | 85.5 | 91.17 | 79.5 | 80 | 78.5 |
| Ece | 96.5 | 97 | 88.5 | 95 | 88 | 83.5 | 91.42 | 72 | 72.5 | 79 |
| Ali | 97.5 | 93 | 89 | 92.5 | 92 | 84.5 | 91.42 | 73.5 | 77.5 | 84 |
| Nur | 98 | 92.5 | 90.5 | 94 | 87.5 | 84.5 | 91.17 | 74 | 78.5 | 81 |
| Cem | 98 | 94.5 | 92 | 95 | 89 | 87.5 | 92.67 | 71.5 | 75.5 | 79 |

New campaign launches store prep.v 2. campaign.js keeps the earlier waves for old saves. Dry season v2 mixes the season seed and index, advances two campaign fires each time, then adds one late ember heat per fire beyond eight. An unrepaired ruin counts toward two. A loss ends the season. Replaying the input log reconstructs the village and choices. Unversioned logs retain the old generator, spending and stacking. season-check.mjs includes a captured five-win run. With the bell policy, careful survived 11.25 fires versus fire-only 0.23.

Run `regression-check.mjs --origin` for d121db7a or `--round-one` for eed9ea0b stripping prep at revision 2. Stealing bucketline:writer can grant before the previous request rejects. The new writer waits for bucketline:save before reloading. The old writer disables writes before releasing it (save-check.mjs). Without Web Locks, trust one tab. Pages still check revisions. The writer repairs old-page overwrites on storage events and before saving (save-check.mjs). An old page alone can still overwrite the only key. regression-check.mjs tests both loss signals.
