# Night Flock

A no-build game at `/flock/`. It was the lab page `/lab/night-flock-2/` ("Night Flock II") until 2026-11-24; that address now redirects here. The original hillside, dog, boids, fold, wolf and endless count came from the first [Night Flock](../lab/night-flock/NOTES.md), which stays in the lab. Its measurements belong to that version.

The newest section is at the end. Sections above it describe the page as it was when they were written; where the promotion changed something, the last section says so.

## 2026-11-24 — Twenty evenings in the valley

Start on Low Beck with twelve sheep. Drag uphill behind them. Evening 2 introduces the drafting gate. Bring sheep to the gate, then hold still to lie the dog down. When sheep graze in the opening with the dog watching, the gate opens. On evening 3, flick sideways toward the bellwether's grazing patch. The dog runs a wide arc and whistles the bellwether off the verge. Drag again to drive the gathered flock. Each new gesture has its own kit hint and saved setting.

Low Beck has evenings 1–6, Fellside has 7–13 and High Tarn has 14–20. Tap a numbered stop on the hand-drawn map to revisit an unlocked evening. Family fleece marks identify a lamb's ewe. The bellwether wears a brass bell. Rushing through sheep and a running wolf can start a panic that spreads between neighbours. The calm meter follows the whole flock. A lying dog eases nearby sheep out of flight.

The bridge and stone lane constrain sheep to their openings. Soft ground slows sheep and dog. Mist reduces flocking sight from 67 to 42 world units. The windsock and arrow show which side will hear the flank whistle farther away. Stars record bringing every sheep home, keeping calm at or above 78%, and finishing within the evening's par. A lost sheep ends the evening. Stars earned on separate clears accumulate. A daily uses the UTC date for its seed and rotates among evenings 2–20, including fields still locked in the campaign. The endless count remains available from the map.

State is local to this version. The keys under `night-flock-2:` are `save` for unlocks, endless best and preferences, `stars` for campaign awards, `daily` for the latest daily result, and `hint-drag`, `hint-hold`, `hint-outrun` for the gesture lessons. There was no play recorder at this point (added at the promotion, see the last section).

### Reproduce

From the repository root, with `PLAYWRIGHT` set to the directory containing the Playwright package:

```sh
fnm exec --using=26.12.0 node experiments/flock/bots.mjs
fnm exec --using=26.12.0 node experiments/flock/bots.mjs --mutate
fnm exec --using=26.12.0 node experiments/flock/check.mjs
```

The mutation reverses uphill dog pressure. It should exit 1. The phone check serves the field, kit and feedback button from the checkout. The screenshots from this pass are in `/private/tmp/night-r5-flock2/`. Chromium uses touch drags. WebKit uses a mouse for sustained gestures on the phone viewport and touch taps on menus.

### Simulation results

The ordinary suite exited 0. Reversing dog pressure exited 1 with 0/12 home in the opening drive. The original opening, rescue, hazard, wolf and endless checks keep their numerical thresholds.

| Policy or probe | Result |
| --- | --- |
| Full commands, campaign | 99/99 clears across all 20 evenings |
| Endless | 20/20 clears across waves 1, 2, 5, 8 and 30 |
| Opening drag | 36/36 clears at 10, 26, 80 and 200 world units/s |
| Disable outrun | 0/30 clears on evenings 3, 8, 12, 15, 18 and 20 |
| Disable lie-down | 0/30 clears on evenings 2, 7, 11, 14, 17 and 20 |
| Drive the exposed bellwether first with no whistle | 0/6 clears |
| Park a standing dog outside its usual pressure radius | 0/6 drafting gates opened |
| One correctly directed flick | 90/90 gathers across six fields, five seeds and three contact durations |
| Initial placement | 340/340 layouts started clear of collision geometry |
| Consecutive daily evenings, 24 November–12 December 2026 UTC | 19/19 clears |

Median clear time increased from 19.52 s to 30.20 s to 33.53 s across the three farms. The largest adjacent evening rise in median clear time was 15.03 s. The least daylight remaining on a sampled clear was 53.5%. Evening 20 took 42.3–48.7 s with 80/80 home. Of 99 campaign clears, 62 earned calm, 69 beat par and 45 earned both. A single pass through the 20 fixed campaign seeds took the bot 580.77 simulated seconds, excluding menus and retries.

Paired simulations isolated four effects. Changing the assigned ewe displaced a lamb by 4.31 world units after 1 s. Changing the bellwether displaced a follower by 2.24 units after 1 s. Reversing the wind changed a sheep's response to the same whistle by 0.69 units in 0.3 s. The same 0.6 s drive left a sheep 8.39 units farther behind on bog than on grass. Other assertions cover panic across two neighbour links, mist sight, settling on open grass, and blocked versus open crossings.

Independent play exposed two bypasses. A standing dog could wait out the drafting gate. A dog could drive the uncalled bellwether straight off its grazing patch. The gate now needs both a visibly lying dog and settled sheep. The uncalled bellwether returns to its patch. Ending an outrun stands the dog up. A separate one-flick check covers a case where the dog missed the moving bellwether and the original bot silently retried.

### Phone checks and visual review

The phone check uses normal controls for the opening, a second 10-unit/s drive after par, both command lessons, an entire daily, the next UTC daily, an endless wave and the first arrivals of the next wave. The map and late campaign checks use seeded unlocks. Replaying the slower opening earns two stars and retains the previously earned third star on the map. During testing, a stationary pointer laid the dog down with 19/20 sheep home on evening 3. The phone driver now lifts and starts a fresh drive if the dog lies down while it is still trying to move sheep. Three reduced-motion lessons were also opened and inspected on the Chromium phone profile.

The complete opening HUD fits 390 × 664 and 320 × 568 CSS pixels. A deliberate slow drag had previously triggered a hold. Coherent small movement now resets the hold timer, and a delayed frame contributes at most 50 ms of stationary time. A still contact needs 430 ms. A flick travels at least 28 world units horizontally in at most 300 ms.

One WebKit capture lost the landscape while the HUD and animals continued painting. The screenshot check now samples tonal contrast across the mountain ridge as well as contrast across the whole image. The static landscape requests a CPU-backed canvas and rebuilds on context restoration. Each frame replaces the previous one. Thirteen separate WebKit openings showed the hillside. In a diagnostic session, erasing the cache and dispatching a restoration event recovered the original sampled sky pixel. The cause of the first missing landscape remains unresolved.

In a separate run on each profile, trusted pointer gestures cleared the entire final evening. Both runs gathered the bellwether, opened the drafting gate under a hold and brought 80/80 home. Timing covered the actual animation callback including simulation, canvas drawing and HUD updates. WebKit recorded 3,042 callbacks, with p95 2 ms and maximum 4 ms over the whole clear, in 41.63 simulated seconds. Chromium recorded 2,965 callbacks, with p95 1.0 ms and maximum 16.1 ms, in 48.77 simulated seconds. The measurements run on a host browser with a phone profile. Physical-handset rendering, audible whistle quality and voluntary twenty-minute play remain unverified.

The final phone suite exited 0. Both profiles cleared the opening, drafting gate, outrun, daily and first endless wave. Both reported zero browser errors, external requests and telemetry requests. The kit self-check also passed on both profiles before and after the work.

| Profile | Opening (s) | Slow replay (s) | Hold, 16 home (s) | Outrun, 20 home (s) | Daily, 24 home (s) | First endless wave, 32 home (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| iPhone 13 / webkit | 9.58 | 21.63 | 23.93 | 17.18 | 18.38 | 21.82 |
| Pixel 7 / chromium | 9.62 | 21.62 | 24.22 | 17.17 | 17.88 | 19.97 |

Four short bursts per profile measured all 80 sheep still in the field. Two bursts included a flank command. Each burst had to advance the simulation. The check enforces a maximum callback cost below 16.7 ms. Browser callback intervals are measured separately.

| Profile | Frames | Callback p95 / maximum (ms) | Interval p95 / maximum (ms) |
| --- | ---: | ---: | ---: |
| iPhone 13 / webkit | 80 | 1.0 / 2.0 | 15.0 / 17.0 |
| Pixel 7 / chromium | 83 | 1.6 / 1.8 | 16.7 / 16.8 |

## 2026-11-24 — First-use phone review

- The delayed opening hand swept sideways and replaced the uphill path. It now moves 48 CSS px uphill while the path stays visible. A tap or sideways drag leaves both cues available. An uphill drag of 14 world units dismisses the lesson.
- Rotating the idle field left the visible hand 104 CSS px left of its intended anchor on both profiles, and 127.62 px above it on iPhone 13 or 170.39 px above it on Pixel 7. The cues now use the field itself for positioning. The phone check covers rotation before input and while steering.
- Either flick direction previously marked the bellwether lesson complete. The footer now asks the player to wait while the dog circles. An opposite flick leaves the lesson available. The existing key is written after the bellwether joins the flock.
- With the private feedback link visible, it covered 985.09 CSS px² of the pause button on Pixel 7, and 618.47 CSS px² of the field at 320 × 568. The link now clears the pause, field and valley map controls on both profiles at their portrait sizes and at 320 × 568.

The Playwright check repeats the sideways and uphill drag, idle rotation, unsuccessful and successful flicks, and feedback hit areas. It also exercises pause, retry, navigation away and Back, mid-evening reload, the daily, and endless play. No game or acceptance threshold changed. A flick test retries only if the browser reports more than 300 ms from press to release. The first delivered gesture within the window must work. Against the original opening styles, the regression exited 1 at the sideways path assertion.

Both profile checks exited 0 with zero browser errors, external requests or telemetry. Bots exited 0 with 99/99 campaign and 20/20 sampled endless clears. The reversed-pressure mutation exited 1 with 0/12 sheep home. The shared phone suite passed the three pages and their hints across the two profiles after rerunning one transient WebKit outrun timeout.

| Profile | Opening / slow replay (sim s) | Hold / flank lesson (sim s) | Daily / first endless wave (sim s) | 80-sheep callbacks | Callback p95 / max (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebKit iPhone 13 | 9.87 / 22.03 | 23.65 / 18.07 | 18.05 / 19.55 | 83 | 2.0 / 2.0 |
| Chromium Pixel 7 | 9.93 / 21.82 | 28.05 / 15.73 | 16.40 / 18.63 | 84 | 1.6 / 2.0 |

The landscape anchor finished within 0.013 CSS px of its target on both profiles. Fresh campaign play cleared consecutive evenings 1–10 on WebKit and 1–6 on Chromium. An early pass stalled at the evening 7 cross-gate on both profiles, with 0/40 home after 89 simulated seconds. Holding again after bringing the sheep closer cleared it on the next WebKit run in 32.32 s. With the final evening opened using an unlocked save, trusted gestures brought home 80/80 sheep on both profiles in 46.10 and 44.78 simulated seconds respectively. Both runs used one flank flick and opened the drafting gate. The game checks use the native animation clock. The separate campaign runs advance the Playwright clock between inputs.

Reviewed the 42 final check captures and both final-evening results under `/private/tmp/night-r6-review/flock/`. An uninterrupted 20-evening campaign, physical-device performance, audible feedback and unaided first-time play remain unverified.

## 2026-11-24 — Promoted to /flock/

Done means: a stranger on a phone, reading Turkish or nothing, starts, understands and finishes it. That is measured below with bots and browser checks. It is not confirmed by a person.

### What changed

- **Move.** `experiments/lab/night-flock-2/` is now `experiments/flock/`. `/lab/night-flock-2/` is a redirect that keeps the query string. The storage keys keep their `night-flock-2:` names, so a save made on the lab page still loads. The game is in `kit/games.json` (fresh) and its shared phone check moved from `kit/check/lab-pages.mjs` to `kit/check/pages.mjs`.
- **First card.** The page used to open straight on the field. It now opens on a card with the title, one Play button that names the evening, the language button and the recording notice. Reason: the notice has to be seen before anything can be recorded, and it does not fit on the field at 320 x 568. Cost: one more tap. Play also starts the sound.
- **Teaching without sentences.** The sentence under the field and the paragraph on the pause card are gone. `teach.js` decides what the field should picture at each moment (`cue(game)`), and `art.js` draws it on the field:
  - evening 1: the uphill route and the moving hand (as before);
  - from evening 2, whenever nothing else is asked: a dotted line from the flock to the next narrow place the lowest sheep has still to pass (the bridge, the cross-gate or the lane), and to the fold once none is left. Daily and endless fields show the same line;
  - sheep waiting at the closed gate: a ring at the place to press, with an arc that fills while the gate counts down, and the moving hand of the lie-down lesson at that point (it used to appear in the middle of the field at the start of evening 2, before there was anything to do with it);
  - an uncalled bellwether: a dotted arc from the dog round the outside to the bellwether, a ring on the bellwether, and an arrow beside the dog in the direction to flick;
  - eyes in the trees or a wolf: a dotted line from the dog to it and a ring on it (first seen on evening 4);
  - a sheep within 12 units of a bank: a ring on the far side of it, where the dog should go.
  Not pictured: the bog, the mist and the wind. They change how the flock moves, not what the player does, and the line still shows where to go. The weather keeps its short label above the field.
  The reduced-motion labels of the three kit hints are short and translated. The pause card shows the three star goals as a picture row (none lost, calm 78%+, par seconds).
- **Rule changes that follow from the teaching** (see numbers below):
  - Sheep get a foothold at the banks from evening 2 (it was evening 6). A sheep at the edge is pushed back in unless the dog is close behind it.
  - The time limits are as they were. During the audit evenings 2 to 10 were lengthened for the naive bot, and one replace landed on the wrong rows (evening 6 got 104 s). Once the dotted line existed the longer limits changed nothing (table below), so the original limits are back.
  - A finger on the field no longer calls the dog off an outrun towards an uncalled bellwether. This replaces the sentence "wait before dragging again".
- **Turkish.** All words come from `words.js` through `kit/i18n.js` (`en` and `tr`). `?lang=tr` or the globe button on the first card and the pause card switches. Farm names are translated (Aşağıdere, Yamaçlı, Yukarıgöl).
- **Recording.** `kit/lab.js` with slug `flock`: notice on the first card, switch on the pause card. A run starts at the first touch of an evening with `{ level, mode, wave, seed, sheep, lang }`. Events: `hold` and `flick` (the first 12 of each, with whether the field was asking for it), `gate` (cross-gate opened) and `gathered` (bellwether called). It ends with `won`, `lost` (a sheep lost), `dark` (out of time) or `left` (a retry or a map pick mid-evening), and a summary: home, sheep, lost, lostTo, rescued, time, lowest calm, stars, holds, flicks, wrongFlicks, gateAt, gatheredAt.
- **End of an evening.** Three rising notes on a win and the stars arrive one at a time; a falling note on a loss, and Try again becomes the main button. Winning evening 20 shows "The whole valley is home" with the star total and a longer tune; its main button still leads to the endless count. No modes or menus were added.

### Audit numbers

`bots.mjs` now holds three players that act through a finger model (`playFinger`): a press sets where the dog runs, a press held still for 0.43 s where the dog stands is the lie-down, a flick is the outrun.

- **Careful**: the existing bot, unchanged in behaviour.
- **Clumsy**: the careful bot acting on what it saw 150 ms earlier, with 15% of its half-second inputs replaced by a wrong one (a touch at a random place, an unwanted lie-down, or a random flick).
- **Naive**: knows only what the page pictures (`cue`). It drags uphill from below the flock as the first hand shows, goes to a ring when one is shown, presses where the lie-down hand is, flicks the way the arrow points, drags along the dotted line from behind the lowest sheep when one is shown, and otherwise repeats the uphill drag that worked on evening 1. It answers a picture one second after it appears. It does not look at the terrain.

Sixty fresh seeds per evening for careful and clumsy, twenty for naive (seeds `5000 + 37 i`); the campaign itself always deals seed = evening number.

```
Evening               1   2   3   4   5   6   7   8   9  10  11  12  13  14  15  16  17  18  19  20
Careful, 60 seeds  100%100%100%100% 98%100%100%100%100%100%100%100%100%100%100%100%100% 98%100%100%
Clumsy, 60 seeds    98%100%100%100%100%100% 97%100%100%100% 95%100%100% 98%100%100%100%100%100%100%
Naive, 20 seeds    100%100%100%100%100%100%100%100%100%100%100%100%100%100%100%100%100%100%100%100%
Naive, own seed      9s  22s  16s  20s  27s  36s  33s  29s  37s  30s  37s  59s  31s  37s  30s  37s  66s  38s  49s  60s
Very clumsy (500 ms late, 50% wrong), 20 seeds, evenings 3, 12, 20: 95%, 20%, 0%
```

("Own seed" is the campaign as dealt, seed = evening number; the figure is the time of the win.)

- Careful: no wall. The lowest evening is 98% (59 of 60), against the 85% line. It also wins every evening on the campaign seed. The older suite is unchanged: 99 of 99 campaign runs, 20 of 20 endless runs.
- Clumsy: 95% or better on every evening, 97% or better on the first third (evenings 1 to 7). The check in `bots.mjs` asserts at least 50% on evenings 1 to 7.
- Is the clumsy row a measurement, or can nothing lose? A much worse finger (500 ms late, half of its inputs wrong) wins 20% on evening 12 and 0% on evening 20, and `bots.mjs` asserts that it stays at least 20 points under the clumsy row there. On evening 3 it still wins 19 of 20: the first evenings forgive almost any finger since the foothold change. That is intended for a first-time player and it means the first-third clumsy numbers say little about skill.
- Naive, campaign as dealt: clears evenings 1 to 20 in a row. It is reported, not asserted. The page check also plays evening 20 this way (see below).
- How the naive row got there (20 fresh seeds per evening, evenings 1 to 20):
  - before any change: evening 1 won, then 0 of 20 on each of evenings 2 to 5 (a sheep lost to the woods at about 18 s on evening 2);
  - bank picture, foothold from evening 2 and longer limits (since withdrawn): `100 50 50 30 30 30 25 65 5 75 80 0 85 75 85 75 35 55 30 50` %, as dealt it cleared 1 to 4 and ran out of light on 5 with 24 of 28 home;
  - dotted line to the bridge, cross-gate and lane: `100 100 50 65 30 80 70 100 5 95 75 30 85 50 80 55 80 55 80 90` %, as dealt it failed evenings 4, 5, 9, 13, 14 and 19, always on the clock;
  - dotted line to the fold as well: 100% on every evening.
  The bot is exact and tireless, so 100% is an upper bound on what the pictures can carry, not a forecast for a person.
- Why the foothold. The careful bot had no wall, so the brief's condition for a retune was not met; the one rule change kept is for the first-time player. Before any change the naive bot won evening 1 and then 0 of 20 on each of evenings 2 to 5: on evening 2 it lost a sheep to the woods at about 18 s and never reached the gate. With the bank picture alone: 2, 7, 12 and 13 of 20 on evenings 2 to 5, still losing sheep at 17 to 44 s. With the foothold from evening 2 the losses stopped and the failures became the clock (for example 15 of 16 home). The dotted line removed those. Longer limits were tried in between and withdrawn: with the original limits against the lengthened ones, the careful and naive rows are identical, the clumsy row differs on one evening (7: 97% against 98%), and the very clumsy control reads 95%, 20%, 0% against 100%, 20%, 0%. The foothold was not re-measured without the line in place.
- Test changed with the rule: the bank test in `bots.mjs` now puts the dog 13 units inside the bank (it was 24), because a dog 24 units away no longer drives a sheep over on evening 2+. Its assertions (a pressed sheep is lost, a rescued one is counted) are unchanged.
- `bots.mjs` exits 0 (about 3 minutes). `bots.mjs --mutate` exits 1.

### Browser checks

- `check.mjs` passes on WebKit iPhone 13 and Chromium Pixel 7. It now also checks:
  - the first card and its notice are inside the viewport; nothing goes to the lab address and no player number exists before the first touch on the field;
  - a won run for evening 1 arrives with the fold count and stars; an abandoned evening arrives as `left`; an evening left to run out of light arrives as `dark`, shows "Gece bastırdı", hides Next and focuses Try again as the main button; with the pause-card switch off a whole evening sends nothing and the player number is forgotten;
  - the lie-down hand appears only once sheep wait at the gate, sits under the gate, hides under the pause card and comes back after it; a touch during an outrun does not cancel it;
  - `/lab/night-flock-2/?lang=tr&look=pine` lands on `/flock/?lang=tr&look=pine`;
  - `?lang=tr` on a fresh browser shows no English on the first card, field, result, dark result, evening 2, pause card, map and finale (compared against the word tables, including words painted on canvases and labels read by screen readers; the detector is shown to catch "Paused" and "Try again"), at the phone size and at 320 x 568, with no text leaving its card or column; the tester notes button is present there, has its Turkish label and does not cover the language button;
  - evening 20 is played to its end at 320 x 568 by a script inside the page that reads only `cue()` and dispatches synthetic `PointerEvent`s on the field (the naive bot, in real time; 59 s on Chromium and 51 s on WebKit in the last run, 60 s and 69 s in the one before). It must win; the finale card must show its title, line, star total out of 60 and the endless button, and a second `won` run for level 20 must arrive.
  The lab address is answered inside the check; the real one is never called. The old assertions that the page never sends anything and keeps no `hf-lab` keys were replaced by these, because recording is now wanted.
- That check found one thing: the Turkish label for the countdown ("Hava kararıyor") was wider than its column. It is now "Gün batımı".
- `node experiments/kit/check/phone.mjs flock webkit` and `chromium` pass (save kept, pause, sound, the three first-time hands). The lie-down hand is timed from the moment sheep wait at the gate, so the shared check does not run its pause leg for that hand; `check.mjs` does (above). `phone.mjs lab/night-flock-2` now matches no page and exits 0 without running anything.
- Screenshots of the last run are in `/private/tmp/night-r7-flock/` (not kept in the repository). Looked at: first card (both languages); in Turkish the field, result, dark result, evening 2 with its line, pause card, map, evening 20 early in its run (the dog was on its outrun, so no line was showing), finale; in English the lie-down and outrun lessons, the wolf picture and the fold line on the endless field. `check.mjs` takes about two minutes longer per browser than before (the 50 s wait for dark and the evening-20 run).

### Not verified

- No person has played it, on any device. The naive bot is the only evidence about a first-time player; it reads the pictures perfectly and never tires, which a person will not.
- A real phone: touch feel, the 0.43 s lie-down press under a real thumb, sound after the first touch (the checks count audio contexts; nobody has listened to the end-of-evening notes or the finale tune).
- Turkish was written without a native reader's review.
- Production recording: the lab server accepts only listed games. `flock` must be added to `LAB_PROTOTYPES` in human-framework `apps/site/src/lab/games.ts` and deployed; until then every send is refused. The checks answer the lab address themselves.
- The bank ring was never seen in a screenshot (it shows only while a sheep is within 12 units of a bank). Its position is covered by the bots, which steer by it. The dotted line to a bridge or a lane was never looked at in a screenshot; the line to the cross-gate (evening 2) and to the fold (endless) were.
- A loss by a lost sheep (`lost` outcome, "Lost in the woods / to the stream" titles) was not produced in a browser; the `dark` loss was.
- The redirect was checked on the local server only, not on the deployed host.

## 2026-11-24 — Music (kit/music.js)

The owner moved Lantern's music to the kit for this game and three others. Night Flock now has a score that the flock plays.

What the player gets:
- A Music switch on the pause card, under Valley map and Sound ("Music on / Music off", "Müzik açık / Müzik kapalı"). It is on at first and remembered under its own key, `night-flock-2:music` (`'0'` when off). The save (`night-flock-2:save`) is untouched. With Sound off nothing plays, as before.
- Preset `bell` (a soft bell: sine notes with a quiet bell partial), at the kit's 66 a minute. Why: the kit wrote `bell` for a pasture, and a slow sparse bell suits a dusk field better than the river's plucks or the flute. Lantern's sound is unchanged (no edit to `kit/music.js`; `lantern/bots.mjs 30 music` prints the same line before and after).
- What the music hears is in `song.js`, which the page and `bots.mjs` both import. It only reads the evening; `sim.js` is unchanged.
  - Each sheep into the fold plays the next note of the evening's tune (each evening's tune comes from its seed). The fold's old note plays only when four tune notes already wait (then as a pitch from the chord sounding), or with the music off (exactly as before).
  - A sheep that breaks away (becomes a stray) is a note not played: the streak and its harmony end.
  - A sheep lost to the woods or the stream is a blow: the music thins for two bars (the evening ends there anyway).
  - progress: the share of the flock in the fold. The chords turn major once four fifths are in.
  - danger: the wolf (its eyes 0.45, its run 1) or a flock whose calm is under 80% (full at 40%): a low heartbeat.
  - light: the light left before dark. In the last 28% of the time a thin high note is held each bar.

Volume 0.22, from rendering the score offline in headless Chromium (`OfflineAudioContext`, the score alone at volume 1, then scaled; the graph is linear):
- `bell` at volume 1: the bed (mid-run, calm) peaks at 0.160 with RMS 0.024; one tune note alone peaks at 0.091; the worst case (full danger, the ending, light nearly out, a pickup every 0.2 s, a blow) peaks at 0.315.
- Criterion, set before choosing: the bed's RMS at most a quarter of the quietest regular effect (the whistle, a sine at 0.025, so 0.00625); a tune note between half and twice the fold's own note it replaces (0.035, so 0.0175 to 0.07); the worst case plus the loudest effect under 0.9.
- At 0.22: bed RMS 0.0054 (pass), tune note 0.020 (pass, about 5 dB under the old fold note), worst case 0.069 plus 0.04 (pass). The bed's peaks (pad attacks, 0.035) are as loud as the whistle's peak; a person should judge whether the whistle still cuts through.

Checks:
- `node bots.mjs music`: 192 evenings (evenings 1, 3, 4, 8, 12, 16, 20 and endless wave 3; 8 seeds; the careful shepherd and two clumsy ones with a quarter and three fifths of their targets random), 149.5 minutes of play: 3326 tune notes (22 a minute), 2937 sheep with no tune note (they come through the gate in bunches; a fifth note in under a beat waits for none and the fold's chord pitch plays), 229 strays, 3 lost sheep, 430 wolf runs with 2053 heartbeat pulses, 181 high notes; latest note 938 ms after its sheep (waiting behind others); 0 failures. Claims: one note per sheep into the fold and none otherwise; strays are misses; losses are blows that thin for two bars with no harmony inside; every note on the score's sixteenth grid, 30 ms or more after its sheep, a tone of the chord sounding and the tune's next note (`kit/check/music-claims.mjs`); a heartbeat while every wolf run lasting over 1.2 s; no major chord before four fifths are home; no high note before the last of the light; and a twin evening stepped with the same inputs and no music ends with an identical state (JSON).
- `node bots.mjs music --mutate`: song.js broken two ways (a stray plays a note: 436 failures; notes every second instead of on the fold: 22641 failures); exits 1.
- `node bots.mjs` runs the music claims at its end and exits 0; `node bots.mjs --mutate` still breaks the rules and exits 1 as before.
- `node experiments/kit/check/phone.mjs flock`: 8 of 8 pass on WebKit iPhone 13 and Chromium Pixel 7. New in the shared check: the switch says on at first, the score schedules notes during a run, turning it off on the pause card writes `'0'` under the new key, after resuming nothing more is scheduled, and off survives a reload.
- `node check.mjs`: passes on WebKit iPhone 13 and Chromium Pixel 7, 0 page errors (music on by default throughout, since its key is new).
- Looked at the pause card screenshot (WebKit, 390 wide): the Music button is a full-width row under Valley map and Sound.

Not verified: any of it by ear. Nobody has listened. What a person should listen for:
- Does a sheep into the fold sound like a note the player played, and does a run of sheep through the gate make a phrase rather than a clatter (only four notes can wait; the rest fall back to a chord pitch)?
- Does a stray's missing note register at all? It is silent by design; the only audible sign is the harmony stopping after a streak.
- Is the heartbeat while the wolf runs, or while the flock is unsettled, helpful or nagging? It starts when calm falls under 74%.
- The turn to major when four fifths are in, and the high held note as the light runs out.
- Whether the whistle (0.025, the quietest sound) and the end-of-evening chimes still stand out over the bed at 0.22.

## 2026-11-29 — Hub refresh: a wolf that takes, a fold you can shut, news every evening

Goal (owner, 2026-11-29): polish the page "nicely with gameplay, progression speed, content" before it moves into the small games. Sibling pages were called "too elementary" and "too basic". The bar used here: understood in ten seconds, a real decision with a cost inside the first minute, hard soon and still changing, and every action answered with sound and motion.

### First minute, as a new player (before this change)

Played in Chromium at 390x844 with pointer input, from a fresh save. Evening 1 cleared in 6.3 s with three stars; the first sheep was home at 5.9 s. There was no decision in it: drag up behind the flock and wait. A contact sheet of evenings 2, 3, 4, 5, 9, 12, 16 and 20 showed the same picture each time: one blob of sheep at the bottom, a fold at the top. Evenings 12, 16 and 20 looked nearly identical. In the code, any lost sheep ended the evening, so the "none lost" star was free on every clear, and the wolf only scattered sheep. The old notes record a picture-following bot that won 20 of 20. Where evenings felt alike: everything after evening 9 (more sheep, same shape).

### Pass lines (written before the slices)

- Idle player (one touch, then nothing): wins 0 of 96 (evenings 1–20 and endless waves 1, 2, 5, 10; 4 seeds each).
- Careful player: wins every evening on at least 85% of 60 fresh seeds (bots.mjs), and the campaign as dealt.
- First sheep home: under 20 s on evenings 1–5 for the careful player.
- The wolf: switched off (`measure.mjs wolf --off`), nothing is ever taken; switched on, never chasing it costs sheep on evenings 4 and later.
- Shutting the fold early and bringing every sheep must each win a different star more often than the other.
- Fetching the stray band first and driving the main band first must differ in time or sheep lost.
- Every difficulty scalar reads `CURVE` (kit/curve.js) with floors in world units; `CURVE.problems()` is empty at every pace.
- Screens: 320x568, 390x844, 768x1024 (via phone.mjs), 1280x720 — nothing clipped, the pause card and the options sheet fit in Turkish at 320x568.

### What changed for the player

- **The wolf takes.** It shows its eyes at a bank for 2.3 s, then runs at the sheep with the lowest hunt score: 60 units for each flock-mate within 24 units plus its distance from the wolf (a near sheep with one more mate can be picked over a far, lonelier one; the code has done this since the wolf was written, and this note said fewest mates first until 2026-12-02). A sheep with fewer than `alone` mates within 24 units, reached within `grab` units, is carried off the field. The dog within 43 units sends the wolf away. Packed sheep scatter but are not taken. From evening 11 wolves also come from the stream side; from evening 12 two hunt at once (not on 13 and 17, which bring lambs and rams instead).
- **A loss no longer ends the evening.** The fold needs a share of the flock (`keep`, 72% on evening 1 rising toward 97%); the evening is lost only when too few are left to reach it, or at dark with too few in.
- **Shut the fold.** Once enough are in, a button at the top of the field ("Shut the fold · 15/16") ends the evening at once. Shutting early is faster (the par star, more light left), bringing every sheep is the "every sheep home" star. That star used to be "none lost" and was free.
- **News every evening.** The start card and a short banner on the field name what is new tonight (20 lines, plus one for endless). New content on evenings 11–20: a stream-side wolf, the pack, a lamb-heavy flock, a split field, three bands in little light, three rams, two bands at opposite corners, everything at once.
- **Evening 2** brings the wolf, but only after the cross gate is open, so the lie-down lesson and the wolf do not land in the same seconds. Evening 2 also has a separated band of three, so the first choice (fetch them or drive the main band) comes inside the first minute.
- **Juice** (kit/fx.js, names in `flockState().fx`): a bleat when a sheep takes fright (pitch by lamb, ewe or ram, at most every 0.7 s), the bellwether's bell while she walks, a low howl when eyes show, a yelp when a sheep is taken, a chime when the fold can be shut, a thunk and chord when it shuts (the field plate jolts and the tally bumps), the tally bumps for each sheep home, stars ring in one at a time. Dust puffs behind the running dog, a panicked sheep and a running wolf. The fold gate is drawn shut across the opening when the player shut it.
- **Options** (kit/settings.js, keys `flock:set:*`, `snapshot()` in every run's start): Look pine (default) or heather (the old `?look=heather` link still works and now sets the option); Pace calm, standard (default) or brisk (the gradient's pace: 0.5, 1, 1.6); Lie-down press quick 0.3 s, standard 0.43 s (default) or long 0.6 s; Dog goes to the finger (default) or 34 world units above it, so a thumb on a 320-wide phone does not cover the dog. The pace applies from the next evening.
- **Small games home**: opened with `?from=small`, the start and end cards carry "‹ Small games" / "‹ Küçük oyunlar" (kit/home.js); without it there is no link. A finished run is reported there.
- Save keys and formats are unchanged. The stars bit that meant "none lost" now means "every sheep home"; old saves keep the stars they earned.

### Difficulty (kit/curve.js)

`CURVE = gradient({ half: 3 }, …)` in sim.js, progress = evening − 1 (endless wave w = 19 + w), times the pace. Every value at standard pace (`node measure.mjs curve`):

| | start | evening 2 | evening 5 | evening 10 | evening 20 | limit | hard floor/ceiling |
|---|---|---|---|---|---|---|---|
| wolf run speed (u/s) | 58 | 63.0 | 69.4 | 73.0 | 75.3 | 78 | 52–90 (a panicked ewe tops out at 67, the dog runs 188) |
| gap between wolves (s) | 22 | 18.5 | 14.0 | 11.5 | 9.9 | 8 | 7–30 |
| share the fold needs | 72% | 78% (13/16) | 86% (25/28) | 91% (55/60) | 94% (75/80) | 97% | 60–100% |
| grab reach (u) | 10 | 11.0 | 12.3 | 13.0 | 13.5 | 14 | 6–16 |
| "alone" below (mates within 24 u) | 3 | 3.5 | 4.1 | 4.5 | 4.7 | 5 | 2–6 |

`CURVE.problems()` is empty at calm, standard and brisk.

### Measurements (`node measure.mjs <question> 8`, seeds 5000 + 37i, careful player unless named)

- **Idle**: won 0/96. Exit code 1 if any idle win.
- **All evenings**: every evening won 100%. First sheep home: 8.6 s (evening 1), 17.0, 13.0, 13.7, 16.7 s (evenings 2–5), 21.9 s on 6, 20–34 s on 7–20 (bigger flocks, longer fields). All home: 100% on most evenings, 25% on 14, 38% on 20, 50% on 12.
- **Wolf** (chase always / near / never): evening 4 all home 100 / 100 / 75%; evening 9 100 / 100 / 13% (1.38 taken when never chasing); evening 16 100 / 75 / 0% (1.75 taken); evening 20 50 / 38 / 25%. Evening 2: the careful player is done (19.9 s) before its wolf comes; a slower player meets it (main-band-first never-chase: 0.5 taken).
- **Wolf --off** (taking disabled): taken 0.00 on every row — the measurement can fail.
- **Stray** (fetch the band first / main band first / main band and never chase): evening 2 19.9 s vs 37.4 s, all home 100 / 100 / 50%; evening 17 42.5 s vs 79.2 s, all home 100 / 88 / 13%; evening 14 the main band first keeps more home (63% vs 25%) at 11 s more.
- **Shut** (bring every sheep / shut at enough / main band and shut): evening 7 under par 50 / 75 / 0%, all home 75 / 0 / 0%; evening 20 under par 38 / 75 / 38%, all home 38 / 0 / 0%. Shutting buys the par star with the all-home star.
- **Weak spot, honest**: the careful player still wins 100% of evenings without ever chasing a wolf. The wolf costs stars and points, not evenings, for a skilled player; for the clumsy and naive bots (bots.mjs tables) it does cost evenings late on.

### Checks

- `node bots.mjs` exits 0; `node bots.mjs --mutate` exits 1 (evenings won by the careful bot on at least 85% of 60 fresh seeds each; the music claims 0 failures over 192 evenings).
- The music claims: a second loss inside a thinned stretch adds no second blow (`song?.hit()` only when the music is not already bare), on the page and in the bench. Before 2026-11-29 a loss ended the evening, so two never came close together.
- `check.mjs` (WebKit iPhone 13, Chromium Pixel 7) and `kit/check/phone.mjs flock`: pass on both (WebKit iPhone 13, Chromium Pixel 7); phone.mjs all ok, exit 0.
- check.mjs changes: every run's start names its options; the old `?look=heather` link becomes the look setting; the lie-down lesson stands the dog up first if a drive laid it down near the gate. pages.mjs seeds `flock:set:look` and `flock:set:pace` and expects a returning player to get them back.
- Driven by hand-written Playwright with pointer input (careful policy via the real canvas, not the sim): 390x844 English evening 2 (won 16/16, wolf eyes, fold-ready chime), 320x568 Turkish evening 2 (won 16/16 in 24.1 s), 1280x720 evenings 4 and 9 (won all home). Pause and options in Turkish at 320x568, English at 390x844, Turkish at 1280x720: nothing overflows; an option persists over a reload; the "‹ Small games" link shows with `?from=small` and not without; no page errors (a 404 for `/notes/button.js` is the local static server, not the game).

### Second-family review (Codex, read-only, lens: do evenings differ, herding on a small phone, concrete bugs)

Fixed:
- Shutting the fold showed the win card but did not unlock, award or record it (the click set `won` before the frame's end handling). The end handling is now `settle()`, called by the frame and by the button. Checked in Chromium at 390x844: evening 7 shut at 37/40 saved stars 6 (calm, par).
- Two wolves in one step could take and count the same sheep. A taken sheep now leaves the step's field list.
- The pictures and music followed `wolves[0]` even when the second wolf was the one running. `game.wolf` is now the running wolf, if any.
- "Above the finger" capped the dog at y 486, so the rear of the field (sheep reach 500) was unreachable. The lift now eases to none over the bottom 60 units.
- The loss sound picked the highest-numbered lost sheep, and a rescue in the same step hid the loss. Now each newly lost sheep is matched, and both cues play.

Left, with reasons:
- Evening 1: the pace setting changes nothing (progress 0) and shutting the fold saves a fraction of a second. Evening 1 is the drive lesson; the first real cost is evening 2 (shutting at 13/16 earns par, waiting earns all home).
- With "above the finger", the evening-1 guide hand still shows the dog's destination, not where to put the thumb.
- The first-ten-seconds critique (the demo hides on any touch, the reason to stop at "need" needs the words) is not changed; no person has played it.
- The careful policy wins every sampled evening while ignoring wolves; the wolf costs stars for a skilled player (see Measurements).

### Tried and dropped

- First wolf tuning, 40–64 u/s with `alone` 2 and grab 10: it never caught a lone ewe, because a panicked ewe runs 67 u/s. Raised to 58–78 with grab 10–14 and `alone` 3–5.
- Evening 14 as two far bands (`[0.5, 110, 290]`, `[0.5, 255, 450]`): the median drive rose 45 s over evening 13, past the 16 s rise bots.mjs allows. Softened to `[0.5, 120, 300]`, `[0.5, 245, 425]`.
- The wolf on evening 2 at 5 s: it arrived during the lie-down lesson and took a sheep while the hint asked the player to hold still. Now it waits for the open gate.
- The shut button over the fold opening (21.5% down the field): it hid the last sheep at the gate. Moved to the sky strip at the top.
- "need N" inline after the tally: it wrapped differently as the count grew. Now on its own line.

Found and fixed on the way: at 1280x720 the "until dark" clock ran 20 px past the field's right edge, on main before this change too (measured against a copy of origin/main). On landscape screens taller than 580 px the column now takes its content's width.

### Not played by a person

Nobody has played any of this. Unverified by a person: whether the wolf reads as a threat or as noise; whether "Shut the fold" is understood without reading; whether the bleats and bell are pleasant or nagging; the options' words in Turkish; whether "above the finger" helps on a real small phone.

## 2026-11-29: music louder

The owner heard no music in the small games. Measured offline (kit/music.js alone, calm mid-run mood, RMS above 300 Hz, where a phone speaker plays): Lantern's score at its volume 0.8 is -37.2 dB; this game's was -49.5 dB at volume 0.22. Volume is now 0.9, which puts it at about -37.3 dB, within 2 dB of Lantern's. The worst-case peak stays under 0.3. The effects are now relatively quieter against the bed than the earlier rule ("bed under a quarter of the quietest effect") allowed. Nobody has listened yet: check that the cues still cut through.

## Stable daily (2026-12-03)

Owner, 2026-12-03: "not changing the daily selection and data when adding new games". The daily evening is `dailyEvening(date)` in `sim.js`: evenings 2 to 20 by the day's number, the range kept by `DAILY_EVENINGS` (19), not by `LIMIT_LEVEL`, so more campaign evenings never move a daily. Changes to the evenings' rules on 2026-12-02 changed the dailies of earlier days; the test pins the evening numbers from 2026-11-25 and the full run from 2026-12-03. Rule and steps: `kit/daily.js`, AGENTS.md "Consistency for players"; checked by `scripts/stable-picks.test.mjs`.

## Tester features (2026-12-22, lab-mj3n)

Asked for in the 2026-12-15 agent playtest (lab-l5i5): click to send the dog, a ghost arc that teaches Q and E, the gate and the wolf of evening 2 explained. All of it is page code (`main.js`, `art.js`, `words.js`); `sim.js` is untouched and `bots.mjs` prints the same.

- **What was already there.** A press (finger or mouse) already sent the dog and drew the mark; the arrows' mark already stayed after the key lifted. Evenings with a bellwether already drew a dotted arc to the asked side, and the dog's route was already dotted while it ran. Held arrows repeat with `?keys=1`. The Q and E "no effect" bug after an arrow was fixed on 2026-12-15.
- **Send by tap or click.** What was missing: the mark was dropped when the finger lifted, so a tap moved the dog one step. Now a press shorter than the lie-down press (Options, 0.3 / 0.43 / 0.6 s) that moved under 8 field units leaves its mark, the mark answers with one ring (`fx` name `send`), and the dog runs on to it. A drag still ends where it lifts, so lifting still stops the dog. A whistle, a new press, an arrow, pause or the end of the evening clears the mark. Evening 1 keeps its rule: until the first uphill drag, a tap above the dog sends nothing.
- **A setting since the review (owner ruling, 2026-12-22).** Options, Tap: "Sends the dog" (default) or "Stops on release" (`flock:set:tap`, `send` / `stop`, in every run's start). With "Stops on release" nothing is a tap and the field behaves as it did before. A tap is judged by the whole path the contact travelled and its greatest distance from the press (both under 8 units) and is never a deliberate drag (the test that lets a slow drag steer), so a drag out and back, or a six-unit drag, stops the dog on release. Cost: a finger that rolls 2.5 units or more in a straight line during a tap is read as a drag. The reasoning for the default: a tap's mark is the same sim input as the arrows' mark; not measured with people.
- **Outrun arcs.** `outrunPath(dir)` runs the sim's own `command()` on a copy that holds only what the rule reads, so the arc is the route the dog will take. On keys (the field reached by Tab, or any arrow, H, Q, E; a press switches back): the asked side's arc with its key on a bellwether evening; otherwise both arcs, marked Q and E, for the first eight seconds of an evening, until three outruns have been whistled by key (new key `night-flock-2:keys-outrun`, a count up to 3). By touch or mouse: the arc of a sideways stroke while it is being made. Each arc ends in a ghost of the dog. `?hint=0` hides them. `flockState().arcs` lists them.
- **Q and E as the first key** did nothing (the evening had not started). They now start it, as a flick does. H still waits for the start. For a player who had only clicked they did nothing either: the press is prevented, so the field never had the focus.
- **Second review (2026-12-22).** The path of a press includes the stretch to the lift point. `clearMark()` drops the destination and the tap ring together (release, H, Q, E). With `?keys=1` the kit's own repeats of a held arrow carry no modifier, so the game remembers keys that went down with Ctrl, Alt or Meta and ignores their repeats. `kit/check/pages.mjs` expects `tap: 'send'` in the options. These fixes and their check assertions were not run in a browser on the Mac (suite lock wait over 20 minutes).
- **One rule for the keys** (`keysAct`): the arrows, H, Q and E act whenever the field is in play, no finger is steering, no modifier is held and the key was not typed into a text field, wherever the focus is (the field, the page, a button such as Pause; a button's Enter and Space stay its own). It is asked at each keydown; there is no remembered flag. `byKeys` (the input last used) only picks words and pictures, and the arcs show by keys exactly while Q and E would act.
- **Evening 1 guide.** It now stays while a tap's or an arrow's mark stands (it used to hide behind any mark); an uphill drag or Up still ends it.
- **Cross-gate and wolf, evening 2.** The wolf "never appeared" by design: it waits for the open gate (`moveWolf`), and the testers never opened it. No rule changed. Added: a line on the first card of evening 2 ("First the cross-gate..."), a shorter one under "new tonight" on the field (an evening 2 reached by Next or from the map has no first card), a line under the field once sheep have waited three seconds at the closed gate with the dog standing (it names H on keys), and "Gate open. Now watch the banks for the wolf." when it opens on evening 2. The reduced-motion lesson words name H and Q or E on keys.
- **Recording.** `send` events (first 12, with `t`) and a `sends` count in the run's end. No new setting.
- **Checks.** check.mjs, three named steps at the end (Chromium, 360x740 touch and keys): `flock tap on evening 1 keeps the drag lesson`, `flock tap and click send the dog; cross-gate lines` (also: save, stars and daily keys unchanged by taps; a drag leaves no mark), `flock outrun arcs for Q and E` (the shown arc ends where the dog's route ends). With `send(end)` removed the tap step fails.
- **Not done.** No person has tried it. The dog can still be sent across the lake and through the closed gate (sim rule, left alone). The arcs for touch show only during the stroke, about a quarter of a second.
