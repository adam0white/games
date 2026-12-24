# Night Flock

A no-build sheepdog game at `/flock/` (the lab page `/lab/night-flock-2/` until 2026-11-24; that address redirects here and the storage keys keep their `night-flock-2:` names). Drive the flock uphill into the fold before dark. Twenty evenings on three farms (Low Beck 1–6, Fellside 7–13, High Tarn 14–20), a daily evening, an endless count.

Trimmed on 2026-12-22 from 330 lines. The full text of every earlier round is in git: `git show 5da44497:experiments/flock/NOTES.md`.

## How it plays

- **Orders.** A press (finger, mouse) or the arrows set where the dog runs. A still press (0.43 s; Options 0.3 / 0.6) or H lies the dog down. A sideways flick or Q / E whistles the outrun. A short tap leaves its mark and the dog runs on to it (Options, Tap).
- **The fold** needs a share of the flock (`keep`, 72% on evening 1 toward 97%). Once it holds that, "Shut the fold" ends the evening: faster (par star), without the sheep still out (all-home star). A lost sheep no longer ends the evening.
- **Cross-gate** (evenings 2, 7, 11, 14, 17, 20): opens after about 2 s with sheep settled below it and the dog lying within 125 units. Sheep count as waiting up to 80 units below the rail (`GATE_REACH`); they are settled when the front row grazes or half of all that wait do. Until 2026-12-23 the reach was 30, and a flock whose first row stood 20 or more below the rail never opened it (0 of 40 simulated tries against 40 of 40 now). A daily on a gate evening keeps its field and seed; its gate opens more readily. **Bellwether** (3, 8, 12, 15, 18, 20): grazes apart until an outrun on her side. **Wolf**: eyes at a bank for 2.3 s, then runs at the loneliest sheep and takes it if it is apart; the dog within 43 units sends it off. On evening 2 it waits for the open gate.
- **Terrain**: footbridge, stone lane, bog (slows), mist (flocking sight 67 to 42), wind (carries the whistle). Each evening names its one new thing (`NEWS` in sim.js).
- **Stars**: every sheep home, calm kept at 78% or more, under par. Stars from separate clears add up.
- **Teaching without sentences**: `teach.js` `cue(game)` says what the field pictures (route line, ring at the gate, outrun arc, wolf line, bank ring); `art.js` draws it. The naive bot in `bots.mjs` plays from `cue()` alone.

## Files, keys, commands

`sim.js` rules (pure, 60 Hz), `teach.js` cues, `records.js` record rules (pure), `song.js` what the music hears, `art.js` drawing, `main.js` page, `words.js` EN and TR, `valley.js` map, `bots.mjs` / `measure.mjs` / `players.mjs` scripted players, `check.mjs` browser check.

Storage, all local: `night-flock-2:save` (`v, unlocked, best, sound, played`), `:stars`, `:daily`, `:music`, `:hint-drag|hold|outrun`, `:keys-outrun`, and since 2026-12-22 `:bests` and `:streak`. Options are `flock:set:look|pace|press|aim|tap|lie|lantern` (kit/settings.js; the snapshot is in every run's start). Formats never change.

```sh
node experiments/flock/bots.mjs            # about 3 min; exits 0. --mutate reverses dog pressure and must exit 1
node experiments/flock/measure.mjs <idle|all|wolf|stray|shut> 8
PLAYWRIGHT=/Users/abdul/code/human-framework/node_modules SHOTS=<dir> node experiments/flock/check.mjs chromium
node experiments/kit/check/phone.mjs flock
```

Known check limits: on the Mac the closing `browser errors` assertion fails on aborted `/lab/api/linked` requests (on main too). Hosted Linux skips this check (`scripts/nightly-checks.mjs` SKIPPED, lab-qvhx); see "Linux" below.

## Difficulty (kit/curve.js, one gradient, half 3; progress = evening − 1, endless wave w = 19 + w, times the pace)

| | start | evening 2 | 5 | 10 | 20 | limit | hard |
|---|---|---|---|---|---|---|---|
| wolf run speed (u/s) | 58 | 63.0 | 69.4 | 73.0 | 75.3 | 78 | 52–90 (a panicked ewe 67, the dog 188) |
| gap between wolves (s) | 22 | 18.5 | 14.0 | 11.5 | 9.9 | 8 | 7–30 |
| share the fold needs | 72% | 78% | 86% | 91% | 94% | 97% | 60–100% |
| grab reach (u) | 10 | 11.0 | 12.3 | 13.0 | 13.5 | 14 | 6–16 |
| "alone" below (mates in 24 u) | 3 | 3.5 | 4.1 | 4.5 | 4.7 | 5 | 2–6 |

Pace setting: calm 0.5, standard 1 (default), brisk 1.6. Dailies from 2026-12-03 are always standard. Defaults are open owner questions: do not move them.

## Numbers that later work leans on

- `bots.mjs` (60 fresh seeds an evening): careful at least 98% on every evening; clumsy (150 ms late, 15% wrong inputs) at least 95%; naive (reads only `cue()`) clears evenings 1 to 20 as dealt; very clumsy (500 ms, 50% wrong) 95%, 70%, 0% on evenings 3, 12, 20, so the rows can fail. Idle wins 0 of 96.
- `measure.mjs`: never chasing the wolf costs sheep from evening 4 (evening 9: all home 100% chasing, 13% never); shutting the fold buys the par star with the all-home star (evening 7: under par 50 / 75%, all home 75 / 0%); fetching the stray band first or last differs in time (evening 2: 19.9 s against 37.4 s).
- **Weak spot, honest**: the careful bot wins every evening without ever chasing a wolf. The wolf costs stars, not evenings, for a skilled player.
- Music (kit/music.js, preset `bell`, volume 0.9 since 2026-11-29, about −37 dB above 300 Hz like Lantern): each sheep home plays the next note of the evening's tune; `bots.mjs music` checks the claims.
- Daily: `dailyEvening(date)` gives evenings 2 to 20 by the UTC day number, seed = the date. `DAILY_EVENINGS` keeps the range by date; `scripts/stable-picks.test.mjs` pins past days. Adding evenings needs a dated step.

## Polish round, 2026-12-22 (one builder, Claude Fable 5.2)

Sources: the 2026-12-15 agent playtest (lab-l5i5, in its words: "evening 2 lost twice (0 of 16)", "the dog runs through the closed gate and stands on the lake", "a 1 s hold overshoots 350 px", "New tonight banner sits on the gate", "at 700 high the field shrinks to 320 px with 90 px empty each side. Idea: shrink the title, not the field"), and a cold first play at 360x740 by touch. `sim.js` is untouched: `bots.mjs` prints the same before and after apart from timings, and the daily is as it was.

Pass lines, written before the trials, with results (Chromium on the Mac, driven by touch through the real page):

| Slice | Pass line | Result |
|---|---|---|
| Title shrinks, not the field | field at least 305 px at 360x640, full width at 360x700, at least 350 at 500x700; whole page on screen at 320x568, 390x844, 768x1024, 1280x700, 1280x720 | 307 (was 279), 334 (was 321), 348 (was 321; the line said 350, kept: the limit is the ledger's 44 px tap row); 1280x700 first overflowed by 16 px and was fixed |
| "New tonight" off the gate | banner ends above the cross-gate on evening 2, EN and TR, every size above | ends 33 px (320x568) to 158 px above it (it sat on the gate) |
| Dog at gate and lake | a picture, not a rule: leap within 11 units of a closed gate, fence or lane wall; swim past the lake's bank and in the beck beside the bridge; bots identical | `stance()` lift 5.8 to 9 at the gate, wade in the lake; sounds `leap`, `splash` |
| Lie-down button | shows only while sheep wait at a closed gate and the dog stands; inside the field, 44 px; one tap opens the gate within 3 s; hidden by its option | gate open about 2 s after the tap, EN and TR; evening 2 then won 16/16 in 18 to 25 s in four runs |
| Gate lines | a lying dog that cannot open the gate says why; a lost evening whose gate never opened says so | "The gate opens while sheep wait at it…", "Too far from the gate…", and the line on the lost card (62 s idle run, TR) |
| Key leash | with `?keys=1` a one-second held arrow leaves the dog at most 60 units to run (was about 256 units, 350 px) | mark at most 49.7 units ahead; the dog ran on 49.7 units |
| Records | faster all-home win replaces the best, slower or calm-pace or shut-early does not; a daily won the next UTC day adds one, a gap restarts, a second win the same day adds nothing; old keys keep their format | Node asserts in check.mjs (records.js); in the page 25.3 s then 21.3 s showed "New best"; save keys unchanged |
| Lantern night (wildcard) | dark away from the dog, lit round it; off by default | looked at in EN on evening 9; luminance assert in check.mjs |

What changed for the player:

- **Layout.** From 601 to 720 px high the title is 20 px and the paddings shrink; the field takes the room. Taller and shorter screens are as before. "New tonight" sits over the sky.
- **The dog leaps and swims** (`art.js` `stance`, `paintDog`). Decision: the tester report is answered by a picture, not by a rule. `moveDog` reads no wall, every outrun route crosses the bridge, lane and gate lines, and the bots and every past daily lean on that; a blocking rule would be another game and would need pathing. Collies do jump gates.
- **Evening 2's gate.** A "Lie down" button at the foot of the field while sheep wait at a closed cross-gate (Options, Lie-down button: Show by default, Hide). It gives the same order as the still press and H, so it is not an easing; it is a setting because it is a control choice. The line under the field is now 12 px (it was 10) and says why a lie-down did nothing. The gate opening has a sound and a line on every gate evening ("Gate open"), and a wolf sent off says "Wolf driven off".
- **Keys.** An arrow's mark stays within 56 units of the dog (Shift and an arrow, the 40-unit step, is not leashed). Since round two a held arrow moves the mark itself (below).
- **Records** (new keys `night-flock-2:bests`, `night-flock-2:streak`): the best all-home time of each evening on the end and pause cards with its own chime; the daily streak on the daily's end card and the map; a rank under the star total (Farm hand, Shepherd, Head shepherd, Master of the valley, Legend of the valley at 0, 15, 30, 45, 60 stars).
- **Wildcard: lantern night** (Options, "Trial: lantern night", `flock:set:lantern`, off by default). The field is dark except round the dog, the fold and a wolf's eyes. A picture only; it is harder, so it scores as normal.
- **Options card**: seven options. The two newest share a row, rows are tighter and two help lines are shorter, so the card is 588 px in both languages and fits 360x640 without scrolling. Option buttons are 44 px (they were 40).
- **Key line** (`?keys=1`): the text is main's (H's conditions, Q left and E right; it is also the field's description). The kit puts it at the top, where its two lines covered the title and Pause; `style.css` moves it to the foot of the window for its 7 seconds, over the points line.

Bugs found and fixed in this round: the banner on the gate; 1280x700 overflow (mine, caught by the size run); the new option's word key `night` replaced the end card's "Night has fallen" title (mine, caught by looking at the Turkish lost card; the option is `lantern` now).

Walked through and found sound (no change needed): pause with a finger down, time frozen while paused, language switch mid-run, rotation to landscape and back with the button showing, reload mid-run, reduced motion, sound on for every new sound, the date changing while the page is open (the Daily button deals the new day; the streak line follows the date).

Checks: `check.mjs` has a Node block for records.js and seven named steps at its end (`flock short screens keep the field wide; news clear of the gate`, `flock dog leaps the closed gate and swims in the lake`, `flock lie-down button opens the cross-gate; gate lines; daily streak`, `flock best time, rank and save format`, `flock a held arrow stays near the dog`, `flock lantern night`, `flock options card fits with 44 px buttons; lost card names the gate; key line clear of Pause and the title`). `kit/check/pages.mjs` expects the two new options in the snapshot (one line, a check file).

Results on the Mac, 2026-12-22: `check.mjs chromium` passes every step, old and new, up to the known closing `browser errors` assertion. Each new step was shown to fail on a broken build (banner at 40%, no leap or swim, button never shown, bests never written, leash 5600, lantern never drawn): six of six failed (the seventh step, added after, was not mutated; it failed once for real on a card that scrolled). The first versions of three steps missed their fault and were tightened (the banner was measured before it showed; the leash was measured sideways, where a held arrow never outruns the dog; the best time sat in the gate's step). `bots.mjs` before and after: identical apart from timings. `i18n`, `stable-picks`, `small-catalog`, `lab-catalog` tests pass. `kit/check/phone.mjs flock chromium` passes (flock and its three hint runs).

### Review round, 2026-12-22 (PR 1163, eight findings, all fixed)

- Lie down ends a gesture in progress (`release()`): a finger still down when the button is given (by keyboard or a second finger) sends nothing when it lifts. H does the same with a finger down; Q, E and the arrows still wait for the finger (`keysPlay`).
- Record writes: the best and the streak are read from storage at the write, merged (`records.js` `mergeBest`, `nextStreak`) and read back. A new best is announced only after it reads back; a failed write shows the stored value and the "this session only" notice (`recordLost`); a faster best that another tab saved is shown and is not a loss. The daily result and the streak are written independently: if one fails, the other still counts and the notice shows.
- A stored day that is not a real date, or is more than one day ahead of the clock, counts as absent for the daily result and the streak (`dayOf`); the streak's best is kept. A streak dated one day ahead is valid: it is left as it is and shows on the map and the card (`streakOn`; second review).
- The stored best uses the card's rounding (`shown`, `toFixed(1)`): 8.45 s shows and stores as 8.4.
- Checks: the no-button assertion samples the button every frame from the first press; the key-line step asserts it is clear of Pause, the title and the field and keeps its conditions; the finger-down cases run in one turn of the page, so a slow machine cannot pass them by accident; a new step refuses the bests and streak writes, saves a faster best from "another tab" mid-run and starts from a day in 2099 (`flock a record that failed to save is not announced; a faster best and a wrong day in storage`).

### Round two, 2026-12-22 (lab-3qq4, lab-cuk, lab-l5i5)

- **The dotted route starts at the rearmost sheep** (`teach.js` `cue().from`; it was the flock's middle). The scripted players always drove from the rear sheep, so the wordless test read something the player was not shown; both now read `from`. Evening 1's gold line starts there too. The drawing glides to a new rear sheep in about a third of a second. `bots.mjs` output is identical.
- **The pictured flick is quick enough to copy.** The finger on the field takes 194 ms for 46 units (it was 355 ms; the page accepts 300 ms). The moving hand was already one-way (`command-flick` in style.css), but it lay still before the stroke, 460 ms from landing to lifting; now about 210 ms. It travels 51 field units, not 51 px (`--unit`, set in `resize()`): at a fixed px length the stroke was too slow to count on fields wider than about 420 px. The recogniser and the kit are unchanged.
- **The lie-down lesson ends when the gate opens**, not at any lie-down or key; the outrun lesson ends when the bellwether is gathered (`manual` hints).
- **A sheep the tune refuses chimes**, one chime a frame however many were refused (`song.js` `sing`). Several refused in one frame share it, so a crowd does not get loud. Nobody has listened to it.
- **Calm pace does not raise the endless best**, as it sets no best time; one Calm flock keeps the whole count out, and the card says why. Stored bests and all campaign stars stay as they were.
- **A held arrow keeps the dog moving from the first press**, for everyone. `runHeld` moves the mark each frame inside the leash; the system's and the kit's repeats are ignored. A press under 0.18 s is one step of 16 (40 with Shift), or as far as the dog has already run: the dog reaches the first step's mark after about 85 ms, so a tap of 120 ms goes about 25 units and one of 170 ms about 35. That is the price of moving from the first press: holding every tap to 16 would make a held arrow's dog stand still first, or make a tapped one turn back. Two arrows tapped together keep both steps. H, Q, E, Lie down, a press, pause, Ctrl, Alt and Command stop the run until the arrow is pressed again.

Storage keys and formats, sim.js, levels and dailies are unchanged. Checks: six steps at the end of `check.mjs` (`ONLY=<part of a name>` runs them alone). All six fail on the code before the round; the moving hand and the chime rule were also reverted alone, and their steps fail. `kit/check/pages.mjs` (flock lines) waits for the gate to open and lies down near it.

### Linux (lab-qvhx), not fixed

The failing run (Actions 46971009125) timed out in `selectEvening` waiting for either map button after tapping Pause. No Linux reproduction was possible here. `selectEvening` now waits out the 0.65 s between an evening's end and its card (a Pause in that gap goes to the end card, not the pause card) and reports the screen it found if neither card comes. That race is a hypothesis for the Linux failure, not a confirmed cause: the next hosted run will either pass or print the state.

## Tried and dropped

- 2026-12-22: a rule that stops the dog at walls and water (see the decision above). Help lines under the Lie-down button and lantern options, and 36 px option buttons (the card must fit 360x640 with 44 px buttons). Hiding the title entirely on short screens (the page keeps its h1; check.mjs counts its lines).
- First wolf tuning, 40–64 u/s with `alone` 2 and grab 10: it never caught a lone ewe (a panicked ewe runs 67). Raised to 58–78, grab 10–14, `alone` 3–5.
- Evening 14 as two far bands: the median drive rose 45 s over evening 13, past the 16 s rise bots.mjs allows. Softened.
- The wolf on evening 2 at 5 s: it arrived during the lie-down lesson. Now it waits for the open gate.
- The shut button over the fold opening: it hid the last sheep at the gate. Moved to the sky strip.
- "need N" inline after the tally: it wrapped as the count grew. Now on its own line.
- Longer time limits for evenings 2 to 10 (2026-11-24): once the dotted route line existed they changed nothing, so the original limits are back.
- Any lost sheep ending the evening (until 2026-11-29): the "none lost" star was free on every clear.

## Earlier rounds, in short

- **2026-11-24** Twenty evenings, gestures, stars, daily, endless; first-use phone review (guide hand, rotation, feedback link); promotion to `/flock/` with the first card, Turkish, recording (`kit/lab.js`, slug `flock`: `hold`, `flick`, `send`, `gate`, `gathered` events and a summary), teaching by pictures, the foothold at the banks from evening 2, the finale; music.
- **2026-11-29** Hub refresh: the wolf takes, the fold can be shut, news every evening, evenings 11–20 each with their own layout, the gradient, options (look, pace, press, aim), juice through kit/fx.js. A Codex review fixed five bugs (shut fold not recorded, two wolves taking one sheep, and others).
- **2026-12-02/03** Stable daily and standard pace for dailies; evening 1's still-press exploit closed; rescue pay only for a sheep the evening put out alone.
- **2026-12-23 (PR 1204, second part)** The waiting ground below a shut cross-gate is drawn (`art.js waitingGround`) and reaches 30 past each side of the panel (`GATE_SIDE`): a tester's flock just left of the panel was refused, and nothing showed where the sheep should stand.
- **2026-12-22 (PR 1128)** Tester features: tap or click sends the dog (setting), outrun arcs for Q and E from the sim's own route, Q and E as the first key, one rule for when keys act, cross-gate and wolf lines on evening 2.

## Not played by a person

Nobody has played any of this. Unverified by a person: whether the gate is now understood (the button and the lines are untested on a newcomer); whether the leap and the swim read as an explanation or as a glitch; whether the wolf reads as a threat; every sound by ear (bleats, bell, howl, the new gate, leap, splash, wolf-off and best cues); the Turkish words; whether lantern night is fun or only hard; physical-handset performance.
