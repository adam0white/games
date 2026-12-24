# Bucket Line · campaign and village · 2026-12-22

The owner finished all five original villages and said “It's fun. Let's push it through our full treatment so it's much more fun and the puzzles are ordered by difficulty and there are more gameplay elements and gamification and things to do besides the missions, etc. all that.”
Round one ordered the fires. Round two adds a village and Dry season.

## The map is the fire screen · 2026-12-23

The player said there was too much on the screen. The picture is now the whole control: tap a burning roof, tap two people, Send. Rules, saves, replays, boards and the menu, village and result screens are unchanged.

- `plan.js` holds every place on the screen, without three.js. `village.js` draws the ground, houses, fire and flying water from it. `picture.js` draws people, heat bars, sparks and arrows over the canvas. `play.css` holds the fire screen’s look.
- The old buttons (`#roofs0…`, `#crew0…`, jobs, favours) lie unseen over the picture, so taps, keys, screen readers and the checks use them as before. The old readouts still fill in `#facts`, for screen readers and checks only.
- One sentence at a time, chosen in `line()` in main.js. A check fails if a line of the screen’s own holds two. What a neighbour says can be two short ones. A home that will fall comes first, then promises, then who runs dry or tires.
- An answer is one or two words over the person, with what they would do instead under it. A refuser’s ⚡ and ♥ come when they are tapped. A gold ♥ on an answer is a favour owed. Tap the person and it asks to call it in.
- Pause holds what left the screen: fire number and place, the full goals, what helps here, the limits and the key.
- Three layouts were drawn with the real renderer: the well between the rows, the well at the bottom, people beside their houses. The first won. With the well at the bottom the line crosses the front houses. With people beside the houses the third column’s answers leave the screen.
- Dry season shows no stars, because its fires earn none.
- Seen in Chromium, both languages, 390×844 and 360×640: fires 1 and 2 won by following the guide, the goat freed, turn 1 by keyboard alone, fires 9 and 12 from saves, a daily, Dry season at dusk with reduced motion. The menu, village and result pictures match the old build pixel for pixel in English at 390×844. Not tried: a real phone, a real screen reader, Safari, a new player, fires 3–8, 10, 11 and 13–15.
- Still tight: in landscape the ember marks lie under the faces and answers. On fire 12 at 360×640 the bars and marks crowd. A refuser’s ⚡ and ♥ take one tap to see.

### Two newcomers on the picture · 2026-12-23

Two players who had never seen the game (agents, still pictures, one English and one Turkish) played fire 1. Rules, saves, boards and results are unchanged.

- **The goal was never shown.** The top row says it in words while the guide runs, and turns into “Fires out, hold n more turns” when nothing burns. Under it the night is a track of 14 steps with a spark on each turn that still brings embers. Tap it to read the goal. Later fires show stars in place of the words.
- **“Pick X instead of Y” dropped the wrong person.** A third pick always replaced the first. Now it replaces whoever the advice names, else the latest pick. When a willing pair does as well, the advice never names someone who refuses.
- **“Ready” was said over a refuser or a dry well.** The first order is judged like the others. With one bucket the line says who goes without.
- **Folded arms meant three things.** Folded now means they will do nothing for you. Arms down means they do something else, and the bubble says what before you tap. Arms up without a bucket is the goat’s owner. Tapped, they say why and what in one sentence. Someone whose own roof burns always answers “My roof!”. “Not me” was Cem’s, whose reason HF gives as safety.
- **Hand and words named two roofs on turn 2.** They now always mean the same roof. Fire 1 no longer explains trust or the spare bucket. Energy is explained when its numbers are on screen, 6 when a roof is about to reach it. The bar ends in a fallen house at 11.
- **Water.** The cups show what the line takes and what the spring brings. Rest names the real gain, not always 4. Embers that will find a wet roof read “+4 blocked”.
- **The guide chose every roof.** On fire 1 from turn 4, with two roofs in need, it asks “Which roof first?” and judges the pair only once it is picked. Homes about to fall and a lone roof are still named. Fire 2 keeps naming the roof: with the question, a player who obeys only the visible words and takes the hottest roof won 9 of 40 fires. With the roof named and the hand on the first one, 34 of 40. Fire 1 is won 40 of 40 either way. A check plays both fires like that.
- Ember marks sit above the bar, so the answers under it do not cover them.
- Not changed: 10 turns at least and four taps a turn, because that is a rule. The result page and the village page between fires, where one newcomer would have quit. Two more newcomers played it, see below.

### Two more newcomers, English and Turkish · 2026-12-23

Both are AI agents with only the screen and taps, about 115 taps each. Both won fires 1 and 2, played into fire 3 and said they would play on. Tap a roof, then two people, was clear by tap 4. Both came closest to quitting on fire 2, turn 1.

- The first roof of fire 2 is often not the goat's. One pair can carry there while the owner frees the goat. The hand pointed at that roof while the words told of the goat elsewhere. Now one sentence names both, then who to pick. While that advice stands, no button offers to call the owner away from the goat.
- The goat owner's bubble says "pick me!". A neighbour with a burning roof cools it unasked, so the two no longer read alike.
- The button says "Do this" when one of the two will do something else. A tired neighbour at the pump no longer holds a bucket up.
- Bubbles with news stand over the head, in front of the others. They were cut at the edge and behind the next head.
- On fire 3 a sentence says what the stars are, once per turn in the first two turns, only for a paced save with two wins.
- The ledger lists what is earned. The rest and its rule open on a tap.
- Turkish lines reworded where the player read them wrongly.

Not changed: 1 heat still grows after "cools it 2", three goals on the map, the shed sign showing only at the chosen roof, fire 3's three rules at once. Not checked: a person, a real phone, a screen reader.
- The check “Daily Play leaves both…” failed on 2026-12-24 because that day’s fire is lost after two rests. It now runs on a fixed day.
- `farSparks` never came up on 15 fires × 29 seeds, because embers come at least every second turn.

### The other screens follow · 2026-12-23

Only what can be pressed has an edge, and one amber button leads each screen. Nothing is said twice.

- **Map.** The three goals are listed here and in Pause during a fire, and no longer in the village. Stars show only on won fires. A dim number is locked. Gear and replays live in Settings.
- **Village.** A neighbour's row has a name, a line, trust and one tag. Closeness is on their page and in the row's spoken label. One hint a visit, in this order: a new part, trust in a saved fire, evenings to spend, a free thank-you. The first watch explains its trust on its own page. What a neighbour cannot be offered now is left out. The main button is amber when no evening is left.
- **Result.** "Back in the village" has one row for each neighbour whose home, goat, trust or closeness changed, and is absent when nothing did. Points and the river count fold away.
- **Settings.** In a fire it opens with the place, what wins and the goals. The rules fold under "How it works". "Skip tips" lives here too, on the two guided fires, so the fire screen has one button fewer.

Found while playing it by keyboard and with Reduced motion on:

- A picked neighbour's button jumped to the corner of the map for a fifth of a second: the kit's pulse sets `transform`, which also places the button. The pulse is gone, and the walk to the well answers the tap.
- Resume measures the fire screen again, so a phone turned while paused no longer keeps the old layout.
- `?auto=1` can show a black ground for some seconds: the bot fills the main thread between two frames. The test run only. A person's first tap, half a second after loading, draws the ground.
- Turkish: the first tab is "Yangınlar". "Köyler" beside "Köy" read as the same tab.

A review of the calm screens put back what they had lost by mistake:

- A shed pulled down and scorched eaves are named in the result rows, because both leave a repair to decide on.
- The drill stays in Works when it cannot be bought, like the buildings.
- A season neighbour no longer says that evenings come after campaign fires.
- New gear says where to put it on. The points line shows that it opens.
- White on the red heat number, and a locked fire's number, now reach 4.5:1 (computed from the colours).

## Presentation · round three

The six faces use fixed SVG parts. `moments.js` replays the saved orders for mood and dispatch events. A preview never changes a face. `words.js` pairs each line with HF’s actual offer and reason in English and Turkish.
The only new save data is optional `guidance` in `bucketline:brigade` v1. The existing writer stores it on dispatch, pause, page exit, skip and the evening introduction. No new replay fields.

### Review fixes

- On the guided fire the reply stays neutral each turn until the player taps a roof or a neighbour. Refusals to leave home when embers are due have their own lines.

### Player round fixes · 2026-12-22

Three players and three checkers. Rules, boards, scores and saves are unchanged. `aims.js` holds the display sums.

- “Guard my roof” is now “Stay home”. It never stopped embers (`fire()` ignores `watchRoof`). The answer lists the bucket, the trust and that embers can still land. Refused lines turn down the order and keep the person available. Ada blames heat only for `norm:risk`. A refused shed has its own lines.
- `campaignCurrent` holds one fire, so any new campaign fire deletes a saved one. Resume is the main button when a fire is saved. The other button says “Start over” or “Play” and names the fire and turn it deletes. One tap on it is the choice. There is no second confirmation. Try again after a replay goes to the menu if a fire is saved.
- Goals show under Continue in the village and in two fixed rows during the fire, with the total heat so far and the turns that still bring embers. A star fills early only if nothing later can take it back. A cross means it can no longer be earned. A lost fire says goals count only on a win and ticks those met. With no fire burning, the heading counts the turns to hold.
- The last embers land on turn 10 on every board, so “you win when the embers run out” is true. With no fire burning, the first choice is the next roof that would catch dry within the time a soak lasts. If there is none, the line says to rest.
- The person called Su in `people.js` is shown as Nur (`shown` in words.js). Never edit `names`: it seeds every answer, so boards and replays would change.

### Village round · 2026-12-22

Rules, boards, scores and balance are unchanged. The village used to show everything after the first win.

- `parts()` in guide.js paces the village by distinct campaign wins. After win 1 it shows the neighbours, one sentence and the next fire. Win 2 adds Works and trust, 3 (or a badge) the Ledger, 4 first watch and closeness, 5 Dry season. On the first visit thanks shows only where it restores trust or opens a story. Each gets one sentence while the count matches. Only a save with the optional `paced: true` is paced. `begin()` sets it on a newcomer’s first fire, so every older save sees everything. A part already used stays.
- The screen calls standing “closeness” (`Yakınlık`). Code and saves keep `standing`. The old line “Low standing starts at 1 trust, high at 2” was misleading: closeness moves only the first watch person, to 1 when it is 0–1 and to 2 when it is 3–4. Checked on all 15 campaign fires × 120 seeds. Dry season uses the same rule. The village now shows each person’s real trust in the next fire (♥), read from the board itself, and names first watch only when it changes something.
- The fire warns “exhausted, closeness −1” before Send, right after the well in the `#effect` slot. That slot holds two rows, so a promise and the well come first and a sixth item is left out. Not in a daily, not at closeness 0, not twice in one fire. It matched the charge in all 1,660 simulated fires.
- **A daily no longer touches the village.** These notes documented only its badge. Nothing said it should spend evenings, move standing or cause repairs, so `launch()` and `advance()` skip the village when `s.day` is set. So a daily win no longer brings two evenings or pays for a building either. It keeps its score, date, streak and badge. It leaves `townWin` alone, so a daily after a campaign win no longer replaces the win that pays. A daily that was already started on the old build has already lost its evenings.
- Continue, Try again and Play say how many evenings the fire skips. `wasted()` leaves out an evening that could only switch off a finished building. Works names the building that helps next, or why none does. An idle one says “Not next fire”.
- Campaign, Village and Daily are one row above the header on the menu and in the village. Settings opens from both villages. The menu opens on the saved or next fire.

### Fire 2 taught · 2026-12-22

- `taught()` in guide.js keeps the guide for fire 2 until that player wins it or skips. `guidance.step` stays `evening`, so no new field. `stages()` opens with the goat, then the spread and a live favour, one sentence a turn. Wind, embers and energy show from turn 1. Hearts come with a trust change, a favour that can be called, or a tapped person who refuses for lack of trust. The fire shows only the goat goal. The village, Pause and the menu list all three, and Pause adds the heat so far. Proved on 60 boards × 4 policies × 3 favour sets. Fire 3 has only the shed’s sentence.
- `advice()` in aims.js is worked out once per state (a WeakMap). In Chrome that is 5–60 ms once a turn and about 100 ms on the first, nearly all of it the neighbours’ answers inside `choose()`. Later taps cost nothing. It aims for what `choose(s,'careful')` would do. That planner frees the goat in only 28 of 100 fires, so an order that frees it comes first when it loses no more homes. `good` lists every order that ends as well: homes lost now and after one turn without help, and at most 1 more heat and 1 less water (`SLACK`). `judge()` praises only those, else names who to swap. Following the tips on seeds 1–200, six ways to choose among praised pairs: fire 1 won 200, fire 2 won 196–200 with no, one or two favours, and the goat was always freed. A SLACK of 5 fails the test. Whose goat it is comes from the board (`goatOwner`), never from the fire id.
- On a guided fire the favour button takes the place of Skip, so the advice stays.
- Played in Chromium from a fresh save, fires 1–4 with visits and favours, 390×844, 390×664 and 360×640, both languages. Fires 5–15 were only opened from saves at turn 1.

### Taste choices

- A firebreak shows no ember mark, because embers cannot land there. Recognise Ada by her flour cloth, Can by his cap, Ece by her frames, Ali by his knit hat, Nur by her sunflower and Cem by his neckerchief. Use 32 px on roofs, 56 in replies and 96 in profiles.

### Calm first fire · 2026-12-22

Two new players named the first fire screen as the place to quit. Rules, boards, scores, balance and saves are unchanged.

- `stages()` in guide.js decides what a paced, guided first fire shows. It replays the orders, so a reload keeps the stage and no field is saved. The ember marks are on the roofs from the start. The ember line comes with the first roof tapped, or at once if one lands this turn. Lost, spread, trust and energy each come before they can change an order. regression-check.mjs proves that on 60 boards with three policies. One sentence a turn, in the goal rows. The first win lists only earned goals, with no count. Skip shows everything.
- Only the guide reads `advice()`. Later fires and dailies open on the hottest roof, else the next one embers threaten (`firstRoof`), so the planner’s choice stays hidden. `wetBy()` tries every job and favour before anything says nobody can wet a roof. With every fire out the heading counts the turns, so the row that counts ember turns goes.
- A badge opens the Ledger before win 3. Opening it stores only `seen`. Its closeness goal, the closeness rows and the order warning wait for win 4.
- Trust looked as if a visit lowered it. The board seed draws 1 or 2 for each person at each fire. The village now says so. A called favour costs 1 in the fire and 1 more at the next start unless thanked.
- Heat goals, careful wins that met them, seeds 1–200: buckets 99, pasture 184, pass 123, oath 166. Limits unchanged.
- Not checked: a real phone, a screen reader, a native Turkish reader, landscape on a phone.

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
