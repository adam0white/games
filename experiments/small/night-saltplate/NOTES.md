# Saltplate

Tune a tone so the salt on a vibrating plate draws the engraved Chladni figure; hold it and the plate prints. 18 plates, a daily figure, a print run against a clock, and an instrument for free play. Page: `/small/night-saltplate/`.

## The game as it stands

- **Rules.** The tuner runs 110 to 440 Hz. 460 seeded grains move down the amplitude gradient to the still lines at 60 ticks a second. The match is the lower of grain fit and coverage on an 18 x 18 grid; it must stay at the plate's threshold for the plate's hold time. Plates 1 to 6 are the first version's simulation, grain for grain (`bots.mjs` compares a digest). Plates 7 to 18 are modal: every mode of the shape sounds with a quartic resonance weight; a bow multiplies each mode by its value at the bow, a finger by `exp(-14 v²)`; two tones add as `sqrt(a² + b²)`. The violin back is an illustration, not a solved plate.
- **Plates 7 to 18, one idea each.** 7 Spokes (round plate), 8 Halo (circles), 9 Delta (triangle), 10 Bowing Point (drag the bow off the rival's line), 11 Turning Star (bow round the rim), 12 Violin X, 13 Finger (touch where the line should be), 14 Duet (tune against a fixed tone), 15 Stiff Plate (slide up into the pitch), 16 Powder (salt to still lines, powder to loud places), 17 Shaker (salt starts to leave at 5 s), 18 Violin Ring (finger, tuner and a time limit; salt leaves from 8 s).
- **Daily.** One figure from `DAILY_POOL` (28, written out; a new figure goes at the end with a step in `POOL_STEPS`) by the UTC date, timed from the first touch. From `TUNE_FROM` (2026-12-22, live: do not move it) the day's figures are turned round a ring of 1.06 tuners, so a pitch learned in the plates prints nothing. `bots.mjs` pins ninety days of pitches (`bf2820d0584ec666`).
- **Storage.** `night-saltplate:save` `{v:1, cleared, look, sound}`; `:daily` `{v:1, day, best, tries}`; `:free` `{v:1, shape}`; `:hint`, `:hint-handle`, `:hint-drag` (kit cues); `:set:salt` (`leaves`|`stays`); and from 2026-12-22 `:run` `{v:1, best, runs}`, `:streak` `{v:1, last, run, best, days}`, `:set:tuning` (`known`|`new`), `:set:haptics` (`on`|`off`).
- **Settings** (kit `settings.js`, spread into `rec.start`): `salt` leaves (default) or stays, on plates 17 and 18; `tuning` known (default) or new, on plates 7 to 18; `haptics` on (default) or off, the button is hidden where the browser has no vibration. Finish and sound are in the save.
- **Recording.** Slug `night-saltplate`. One run per plate, daily figure, print run and instrument visit. Events: `plate-printed`, `daily-printed` (with `streak`), `salt-shaken-off`, `picture`, `run-print`, `run-over`, `second-tone`, `setting`. Summaries carry `mode`, and `plateDrags`, `prints`, `tones` where they apply.

## Reproduce

From the repository root:

- `node experiments/small/night-saltplate/bots.mjs` (378 checks; `--mutate`, `--mutate=handle`, `=stiff`, `=mode`, `=slow`, `=sixty`, `=flick` each exit 1).
- `PLAYWRIGHT=<folder with playwright> node experiments/small/night-saltplate/check.mjs [webkit|chromium] [run|recording|extras|tester|polish|records|round2]`. The `records` part moves the clock by hand. The `polish` part lets a print run's 90 s clock run out, so it takes about three minutes.
- `node scripts/i18n.test.mjs`, `node scripts/stable-picks.test.mjs`.

## 2026-12-22 — polish round (one builder)

Played cold at 360 x 740 by touch and by keys before building. What a tester said, and what answers it:

| Tester note | Answer | Default changed |
| --- | --- | --- |
| A plate prints first try at yesterday's pitch | Setting **Pitches · new each time** (pause card, plates 7 to 18); the **print run** | no |
| "Plate 02 / 18" beside the seal reads as a score | The card says "Printed 2 of 18"; the caption says "Plate 02 of 18" | wording |
| Plates 17 and 18 do not challenge a player who knows the figures | The same setting: the figure, finger and time limit stay, the pitch has to be found again | no |
| An Impression gradient | The meter warms slate, red, gold; a mark shows where a print begins; it is 58 px wide (44) | display |

### Slices and their pass lines

The print run's and the new pitches' lines were written into `bots.mjs` before the first measurement; the others were written with the check step.

1. **Bugs** (pass line: each has a check step that fails without the fix).
   - A key typed in a text field tuned the plate: arrows and PageUp called `preventDefault` and moved the focus to the tuner, and P paused. Now a key in a field is text; Escape still pauses. The step fails with the guard removed (tried). The step types into a textarea it adds to the page: the page has no text field of its own today (the notes button is a link that opens a new tab), and a field inside a closed shadow root would not be seen by the guard.
   - A page left open past 00:00 UTC kept yesterday's daily until a reload. The day is read each time the daily is opened; a figure being tuned keeps its day.
   - Reduced motion was ignored: the salt's fall, the hop, the sweep of light and the pulsing bow now stand still.
   - On a phone held sideways (740 x 360) the pause card was 447 px tall and Resume was cut off. It has two columns there (245 px), the plate list shows six across with no scroll, and a card that is still too tall scrolls from its top.
2. **Print run** (pass line: a player who reads nothing prints 3 to 10 figures in 90 s; one who reads the figures at least 2.5 times that; every figure prints at its pitch and none at its pitch in the plates). Figure after figure from the daily's first 28, never one twice in a row, each turned by the daily's rule. The clock counts ringing time only and waits during each print's 0.7 s. The tuner keeps its place between figures. Opens from the plate list once the six square plates are printed. Measured (`bots.mjs`, 8 runs): scanning 7.0 prints, sweeping toward the pitch at half a tuner a second 48.9, going straight to it 83.1; 48/48 figures print at their pitch, 0/48 at the plates' pitch. Against doing neither: the plates give a knowing player nothing to chase. The middle number is a bound, not a person. The first measurement of the scanner gave 2.5 and failed the line: the bot stayed for ever on any pitch that read 0.72 without printing, where the daily's scanner moves on after 87 frames. The bot was corrected, not the line or the game. A run with no print ends `lost`, so it is not a win for the small games' home. The Instrument button is hidden during a run to leave room for the caption.
3. **New pitches** (pass line: every turned plate prints with its answer from six turns; none prints at the old pitch; plates 1 to 6 unchanged). `retuned(level, pick)` in `sim.js` copies a plate with its shape's figures turned. 72/72 print, 0/72 at the old pitch; 125 to 159 turns to draw from per plate. The stiff plate keeps room to slide up (pitch at least 0.15); the Duet's fixed tone stays on the tuner.
4. **Gallery and days in a row** (pass line: the plate list fits 360 x 640 in Turkish with no word spilling; only printed plates show a figure). Each printed plate shows its figure in salt, drawn from the engraving; the others show their bare shape. The list's head counts printed plates and the streak. The Daily button carries a dot until today's figure is printed; the daily's card says "3 days in a row." The first print of a day counts.
5. **Feel** (pass line: hiss above 0.003 while grains move and under 0.002 after a print; nothing with Sound off).
   - The salt hisses by how fast the grains move (band-passed noise at 5.2 kHz, gain from the mean travel of a sample of grains), so a figure is heard to settle.
   - The voice opens and swells with the Impression meter (filter 7 to 11 times the pitch, level 0.05 to 0.075); with no meter (the instrument) it is the voice it was.
   - When the figure locks the plate gives a start of 1.4 % (0.24 s); the seal is stamped on a print; every button answers a press (kit `fx` bump).
   - In a run each print rings a semitone higher than the last, to an octave; the last five seconds tick.
6. **Wildcard: the instrument's second tone** ("+ Tone"; its spoken label and the line above the plate name it an experiment). The instrument's "Salt again" became "Resalt" ("Tuzla") so three buttons fit 320 px in Turkish. It holds the tone that is sounding and tunes another against it; salt rests only where both are still, so the plate draws spots. `freeSpec(shape, held)`; the salt stays on the plate and is shaken loose at the change. Bots: with a tone held the salt leaves that tone's loud places too.

### Checked

- `bots.mjs`: 293 checks. Output for existing content is identical to main's (diff of the two runs: only the new lines and the count).
- `check.mjs chromium` (Pixel 7 profile), all parts with no third argument: exit 0 on 2026-12-22 (run, recording, extras, tester, polish, salt stays). WebKit is not installed for this Playwright on the Mac, so the iPhone 13 profile was not run here.
- Overlap, measured in the check: the run's caption with a two-digit count and the instrument's three buttons at 360 x 740 and 320 x 568 in both languages; the pause card with the Pitches button at 360 x 640 in Turkish.
- Played by keys at 1280 x 720 (`?keys=1`): arrows to a print, P, Tab and Enter to the plate list and into a print run.
- `i18n.test`, `stable-picks.test`, `small-catalog.test`: pass.
- Screenshots at 360 x 740 in English and Turkish of every new or changed screen were looked at.

### Not verified

- No person has played the print run, new pitches, the second tone or the gallery. No one has heard the hiss or the swelling voice on a phone speaker. The Turkish has not been read by a native speaker.
- Whether 90 s is the right length for a run, and whether a person's count lands nearer 7 or 20.

### Review fixes (same day, after an independent review of PR 1162: 1 high, 4 medium, 8 low)
- **Streak, one rule** (`streak.js`, pure, checked in bots.mjs): a print is credited to day D, the UTC day its daily was started for, and D must be a real date. Against stored `{last, run}`: D equal to `last` or earlier leaves the record untouched; D = last + 1 gives run + 1; anything else starts at 1. A record more than one day ahead of the clock counts as absent (best kept). The clock is the real UTC day: an older `?date=` leaves the streak alone, and a `?date=` more than one day ahead is not credited.
- The daily's own result write (`:daily`) was left as on main here; round two below fixed it.
- **Record writes** (run, streak) read storage again right before writing and merge (best = max, runs + 1), then read back: a card announces a new best or a streak only when the stored record carries it, else it shows what is stored. Local storage has no lock: two tabs that finish within the same instant can still lose one run.
- A print on the tick the run's clock reaches zero ends and saves the run there. An automatic figure change keeps a drag held on the plate.
- `?date=` is taken only when it round-trips as a real day (else the clock's day); the Daily dot is looked at again on `visibilitychange`, on `storage` and every fifteen seconds; a daily run's end record carries the day it started on; Turkish plate caption is `Levha n / 18` (fits 320 px with Daily and Instrument in the row); Resalt has no separate accessible name; the engraving cache holds sixty figures at most, the plates always among them.
- Checks made stricter: the run must end at exactly 5,400 ticks with 0 left; the gallery and sideways context is checked for console errors; reduced motion asserts the salt never fell (`saltplateMotion().fall === 1`).
- **Second review (2 low).** `?runSeed=` is gone: it repeated a run's figures, so learned pitches could set a best. The check holds `Math.random` for the one press that starts a run. The Daily button's accessible name is "Daily · not printed yet" ("Günlük · henüz basılmadı") while the dot is on.
- New check part `records`: the print on the final tick, a run finished in another tab meanwhile, a refused run write, an older daily finished after a newer one in two tabs, a daily reset after midnight, the dot at midnight, `?date=` old, far ahead and invalid, and `?runSeed=` not read.

## 2026-12-22 — round two (confirmed bugs and small improvements)

- **Daily record** (`dailyAfter` in `streak.js`; replaces the earlier ruling to leave it). An older day finished late no longer replaces a newer day's best and tries. A stored day more than one ahead of the clock, or no real day, blocks nothing; a `?date=` far ahead does not take today's record. The card names a best only when it is stored; otherwise it says "Daily · <day>". Key and format unchanged.
- **Finish and sound**: each button writes only its own field, and a print only `cleared`, so another tab's choice stays.
- **Salt gauge**: 58 px (44), a mark where the plate is lost (86 % on plate 17, 80 % on 18), none when the salt stays on; `role="meter"` with a value.
- **Finger plates (13, 18)**: until a finger is down the row says "not on plate yet / Shift+arrow: centre". The spoken text names the Finger arrow buttons and Shift with an arrow key: a plain arrow tunes. The start is unchanged (no finger; the first arrow press puts it one step from the centre).
- **Plate list**: the focus goes to the open plate, else to the plate the page would open next. With 0 to 16 printed it went nowhere.
- **Plate 1 for a screen reader**: the tuner is described by where the copper mark stands among the printed numbers ("between 220 and 330 Hz, nearer 330"). The exact pitch is plate 1's answer, so it is not said.
- **Phone buzz** on/off on the pause card. Salt and Pitches share a row, so the card is no taller.
- **Stiff plate on a slow page**: a page with long frames sees the finger once in several ticks, so a slow slide looked like a jump. After a frame longer than 25 ms the page tells `tick` how many ticks the frame lasted (`changeSpan`), and a drag's limit is 0.06 a tick. A press, a key, or a frame up to 25 ms: the first rule exactly.
  - Why the frame's length and not the ticks it ran: a 60 Hz page runs 0, 1 or 2 ticks a frame because its time stamps are rounded. A first version counted ticks and let fast flicks catch about twice as often at 60 Hz.
  - Measured through a copy of the page's loop against the old `sim.js`: 50, 60, 120 and 144 Hz, stamps exact or rounded to 0.1 or 1 ms, slides of 0.05 to 0.5 s, 93 start phases: no run ends differently. One dropped frame on a 60 Hz page (33 ms) is a long frame and is judged by its speed.
  - At 10 to 30 frames a second, slides of 0.2 s and more catch at every phase. Limit: at 10 a flick of 0.1 s catches at 46 of 93 phases (5 before), because one or two frames cannot show its speed; at 15 to 30 at none.
  - A flick is forgotten after a still frame and a half, so a rest and then a slow slide catches.
- **Old dailies**: `bots.mjs` pins the finished plates of 32 days (2026-12-06 on). A figure added to a shape fails it (`--mutate=mode`).
- Not verified: no person has played this; no real slow phone was tried (frames were dropped in the check); no screen reader was used; the Turkish is not read by a native speaker.

## Tried and dropped

- **A dial on the plate for tuning** (2026-12-22, tester round): puts the hand over the figure and collides with plate 11's turn round the rim. A sideways drag ships instead.
- **A small slide of the daily's pitch** (2026-12-14): with a slide of 0.04 to 0.2, 20 of 90 days still printed at the plates' pitch. The ring turn ships.
- **Proximity-only scoring** (2026-11-24): a wrong pitch filled one branch and scored above 0.99. Coverage was added.
- **Diagonal as the opening plate** (2026-11-24): one line teaches nothing. Twin Fans opens.
- **Plates 19 and up, or a longer `LEVELS`** (this round): `cleared`, "Set complete", the hub's `of: 18` and the bots all read its length. The print run and the setting give new play without it.
- **Best time per plate** (this round): a known pitch prints in about 1.6 s every time, so the record would be the same number for everyone.
- **A strobe that shows the loud places live** (this round): it draws the answer before the salt does; it would need its own no-best rule for the daily and the run.
- **Tuning by microphone** (this round): a new kind of personal data, which needs an owner decision.
- **Changing the Shaker's and the Violin Ring's time limits** (this round): an open owner question; left as they are.
- **A stamp that spins in from 2.6 times its size**: it left the page's gutter during the animation and the box check caught it. It scales from 1.8.

## Earlier rounds, in short

- **2026-11-24, first version.** Six square plates; the copper notch and fingertip cue on plate 1; thresholds 0.83 to 0.92, holds 0.65 to 0.95 s; first plate's tolerance 0.021 of the plate, the others 0.016. Meter-only search clears all six (4 to 25 s).
- **2026-11-24, eighteen plates.** One column the height of the screen, the plate `min(100cqw, 100cqh)`. Twelve modal plates, the daily, the instrument, pictures through `kit/share.js`, the plate list, the snap (five inharmonic partials) and the print chord, the bowed voice with eight harmonics so a phone speaker carries 110 Hz, English and Turkish. Tolerances from measurement: Bowing Point 0.06 and Turning Star 0.07 (a bow 10 px off still prints), Violin Ring prints at 0.80. Meter-only searcher clears all 18; Turning Star is slowest (about 130 s blind). Frame work p95 under 1 ms at 700 grains.
- **2026-11-25.** The way back to the small games' home (`kit/home.js`, `?from=small`).
- **2026-11-26, warmth.** The gold mark on the rail where Impression was highest; haptic ticks per tenth of Impression, a pulse at the lock, a pattern at the print.
- **2026-12-03, stable daily.** `DAILY_POOL` written out; `scripts/stable-picks.test.mjs` pins it.
- **2026-12-07, review fixes.** Moving the bow or finger more than 0.12 shakes the salt loose; the plate list returns where it was opened from; Resume starts a voice switched on while paused.
- **2026-12-14, the day's tuning.** See Daily above. An uninformed scan finishes all 90 tuned dailies, mean 13.1 s, slowest 26.4 s.
- **2026-12-15.** Setting: salt stays on (plates 17 and 18).
- **2026-12-21.** Plates 7 to 18 blend pitch nearness into the shown Impression below the print threshold; printing uses grain fit alone.
- **2026-12-22, tester features.** Tune by dragging across the plate (relative, 8 px dead zone, the rail's Hz per px; not on bow or finger plates); a one-time drag cue; minus and plus keys step 1 Hz; the slider speaks Hz; printed ticks in the plate list; 24 px under the tuner; Pause works on result cards. `checkBounds` accepts 43.99 px (the Turkish 320 px result card measured 43.99997).

## Open

- Candidates to move to the kit: the hiss that follows grain motion (`saltMotion` and the noise voice), the warming meter (`warmth`), a days-in-a-row record (`streak.js`), and a canvas thumbnail of a level for a level list (`thumb`).
- The polish part of the check has not run on WebKit. It adds about three minutes per profile.
- Hosted CI skips this check (`scripts/nightly-checks.mjs`, lab-9pjk). The lead decides when it goes back on the list; the local result is Chromium only.
- Owner questions: the time limits of plates 17 and 18; whether new pitches should become the default once people have played it; the length of a print run.
