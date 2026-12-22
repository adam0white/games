# Saltplate

## 2026-11-24 — six resonance prints

**Bet.** Tuning by eye can be satisfying because the grains reveal a change of pitch before they settle. Plate one marks its pitch with a copper notch and a silent, animated fingertip. The other five show only the engraving. The first-time test is an unaided player opening the page with the sound off and clearing Twin Fans within 60 seconds, without reading the instruction. Five such trials would be enough to reject the opening if fewer than four people clear it. If most stop after the guided print or need the target frequency to complete the second plate, the unmarked tuning game also needs another pass.

The page opens on the instrument. Tapping the tuning rail sets the pitch and sliding it sustains and changes the tone. Lifting the finger leaves the plate vibrating. The pitch runs from 110 to 440 Hz. It controls the blend of two neighboring standing-wave modes and the pitch of the synthesized note. The printed frequencies belong to this instrument. The simulation does not predict the resonances of a particular material or plate thickness.

At 60 ticks per second, 460 seeded grains move down the local amplitude gradient toward stationary nodal lines. The impression meter measures the grain distribution against the engraving. It checks both how close the grains are and how much of the figure they cover. Filling only the diagonal of a branched figure cannot earn a print. The steel-blue and oxide finishes use the same rules.

Progress, finish and sound preferences use `night-saltplate:save`. The kit stores the dismissed first-use hint in `night-saltplate:hint`. Reload opens the next uncleared plate. After all six it opens plate one with all six clears retained. The page uses the private notes button and has no play recorder.

### Reproduce

From the repository root: `node experiments/small/night-saltplate/bots.mjs` (add `--mutate`, `--mutate=handle` or `--mutate=stiff`: each should exit 1) and `PLAYWRIGHT=<folder with playwright> node experiments/small/night-saltplate/check.mjs [webkit|chromium]`.

### Simulation results

The opening design changed after inspecting the first capture. Diagonal produced a single line. Twin Fans produces two curved branches as well as a diagonal, so it now opens the set. Moving it from fourth to first changed its in-game match requirement from 0.89 for 0.85 s to 0.83 for 0.65 s. The first plate uses a spatial tolerance of 0.021 plate widths and the later five use 0.016. The wider opening tolerance accepts imprecise taps. Quartic blending broadens each resonance so the player can find it with a thumb. Diagonal keeps its 0.85 requirement and now holds for 0.70 s instead of 0.65 s. Four Petals and Lattice exchange the last two slots and take those slots’ requirements. No bot acceptance threshold was relaxed.

| Plate | Required match | Hold (s) | Meter-only search (s) |
| --- | ---: | ---: | ---: |
| Twin Fans | 0.83 | 0.65 | 15.07 |
| Diagonal | 0.85 | 0.70 | 4.05 |
| Cross | 0.85 | 0.75 | 8.33 |
| Saltire | 0.88 | 0.80 | 11.40 |
| Four Petals | 0.91 | 0.90 | 25.42 |
| Lattice | 0.92 | 0.95 | 21.17 |

The meter-only search starts at 110 Hz, tries 37 evenly spaced pitches and waits longer when the impression meter reaches 72%. It uses no target frequencies. All six plates cleared. Across 12 seeds for each plate, the bot that tries a wrong pitch then retunes with jitter cleared **72/72**, the slowest at **2.20 s**. The direct opening notch took **0.95 s**. All **12/12** off-center, noisy opening attempts cleared within **0.98 s**.

Two bugs appeared during play checks. Under proximity-only scoring, a wrong pitch could fill one branch and score above 0.99. Scoring now takes the lower of grain fit and spatial coverage on an 18 × 18 grid. Cross also exposed a grid-edge case where exact axis alignment left no cells to score. Sampling slightly across cell boundaries restored the cross. All **30/30** wrong campaign pitch pairs failed to clear after 2.5 s, then recovered within **1.68 s** after retuning. All **12/12** continuous sweeps cleared within **1.57 s** of reaching their target. A substantial pitch change gives the grains a seeded velocity impulse with friction and wall reflection so settled lines can break apart.

**109 checks passed.** Removing the force toward nodes made `--mutate` exit **1**. Mean perpendicular distance from the known diagonal then measured **0.2311** plate widths against a limit of **0.015**.

### Phone results

Headless WebKit (iPhone 13) and Chromium (Pixel 7) each cleared 6/6 through trusted touches; the opening notch printed in 0.967 simulated seconds on both. Screenshots of both finishes, landscape and the prints were inspected. **Unverified:** no unaided first-time player has tried the opening; listening quality, finger feel and frame rate on physical phones are unmeasured.

## Play recording (2026-11-24)

Records under `night-saltplate` (`kit/lab.js`). One run for each plate: it starts at the first touch on the tuner, ends `won` when the plate prints (event `plate-printed`), and ends `quit` on Reset plate, Reprint or any other new plate. Summary: level, match percent, grains, plates cleared. The notice is under the title (this page has no menu card), on screen from the first look. To keep the tuner on screen the short-phone rule now reserves 312 px instead of 247 px and lets the page get narrower (232 px minimum): the plate is a little smaller on phones under 700 px tall. At 320x568 the page now scrolls about 60 px (13 px before). The page sends nothing typed, no names and no room codes. The recording notice and off switch are the kit's own (`kit/lab.js`); the switch is on the pause card. `check.mjs` answers the lab endpoint itself, loads the page with `?labRunSource=agent`, and asserts that a played run sends a run record under the slug with recording on and nothing with the switch off. Not verified: the live endpoint (it refuses these names until the human-framework change lands and deploys). Changed on purpose: the check's "no lab storage" assertion now allows the player id and this page's session id (`hf-lab-player`, `hf-lab-session:night-saltplate`); any other lab key or write still fails, and the block on `/kit/lab.js` is gone. Bots: unchanged outcome. `check.mjs`: exit 0 on both profiles.

## 2026-11-24 — eighteen plates, the instrument, the daily figure

The owner played this page on a phone and said "saltplate but improve and extend". This pass does both.

Before (played at 390 x 844 and 320 x 568): the header took 40% of a short phone and the page scrolled; the first seconds were still; the print was two quiet sines; a pure sine under 200 Hz is near silent on a phone speaker; six plates all played the same way, with no daily, free play or picture.

### What was built

- **Layout.** One column that is exactly the screen's height. The title shares its row with the pause button. The recording notice is 10 px. The plate's box is a CSS size container, and the plate is `min(100cqw, 100cqh)`, so it takes all the height the other rows leave. The print card covers the tuner's place instead of pushing the page down. Landscape keeps the two-column layout.

  | Screen | Scroll before | Scroll after | Plate before | Plate after |
  | --- | ---: | ---: | ---: | ---: |
  | 320 x 568 | 59 px | 0 | 226 px | 261 to 265 px |
  | 375 x 667 | 7 px | 0 | 320.5 px | 351 px |
  | 390 x 844 | 0 | 0 | 354 px | 365 px |

- **Twelve new plates**, one idea each. The first six are unchanged, grain for grain: the bots compare a digest of their trajectories with main's `sim.js`.

  | Plate | Idea | What the player does |
  | --- | --- | --- |
  | 7 Spokes | a round plate: still lines are diameters (Bessel modes, free rim) | tune |
  | 8 Halo | a round plate also rings in circles | tune |
  | 9 Delta | a triangle has its own family (Lamé modes of the equilateral triangle, free edges) | tune |
  | 10 Bowing Point | a bow cannot drive a figure from that figure's own still line: two figures share the pitch, the bow picks one | drag the bow onto the rival's still line |
  | 11 Turning Star | on a round plate the bow turns the figure (a degenerate pair mixed by where it is bowed) | drag the bow round the rim |
  | 12 Violin X | a violin back; makers tune its X mode and its ring mode an octave apart | tune |
  | 13 Finger | Chladni's touch: a finger silences the figure that moves under it | touch the plate where the line should be |
  | 14 Duet | two tones at once: salt rests only where both are still (spots) | tune against a fixed drone |
  | 15 Stiff Plate | hysteresis: the stiff plate's peak bends up, so the loud branch is reached only by sliding up from below; a jump lands on the quiet branch | slide up into the pitch |
  | 16 Powder | heavy and light grains: salt runs to the still lines, fine powder to the loudest places | tune |
  | 17 Shaker | a time limit: after 5 s of ringing the salt starts to shake off, a grain at a time (the salt gauge turns red and the plate hisses once); when less is left than the print needs (about 8.5 s), the plate must be salted again | tune quickly |
  | 18 Violin Ring | the ring, its twin, and a time limit together (salt starts to go at 8 s; gone past use at about 14 s) | finger, tuner, quickly |

  The model: every mode of the shape sounds with a quartic resonance weight around its place on the tuner (the classic plates' rule). The bow multiplies each mode by its value at the bow; the finger by `exp(-14 v²)` of its value at the finger. Two tones add as `sqrt(a² + b²)`. Modes are tabulated on a 97 x 97 grid, so every shape costs the same per grain. The violin back is the square's modes warped into a violin outline: an illustration, not a solved violin plate.

- **The instrument** (free play), from the Instrument button after plate 1: any of four shapes, any pitch, the bow where the finger is, a picture to share or save. Shape choice in `night-saltplate:free` `{v:1, shape}`.
- **The daily figure**, from the Daily button after plate 1: one shape and mode chosen from the UTC date (the same for everyone at the same moment), timed from the first touch. Best time and tries in `night-saltplate:daily` `{v:1, day, best, tries}`. 28 figures in the pool; thirty days give 18 different ones. Two violin figures are left out because their salt cannot fill the print without a finger.
- **Pictures.** Night Sand's image share moved to `kit/share.js` (`shareImage`, README entry) and both pages use it. Saltplate's picture is the plate with its name and pitch (1080 x 1230). A daily picture's words carry the day and the time.
- **Plate list** from the plate number (and Plates on the pause card): cleared plates and the next one open.
- **First seconds.** The salt falls onto the plate; the copper-mark hint comes at 1.6 s instead of 3 s. On bow and finger plates a drag hint shows on the plate if the player tunes without touching it.
- **The snap.** When the figure locks in, the plate rings (five inharmonic partials, as a struck plate). At the print: the engraving glows, a light sweeps the plate, every grain hops, and a major chord on the plate's pitch plays with a hiss of salt.
- **Sound.** The tuned tone is a bowed voice: a fundamental plus eight harmonics through a soft low-pass, with slow vibrato, so a phone speaker that cannot play 110 Hz still gives the pitch through its harmonics. The duet's drone is a second voice.
- **Languages.** Every string is in `words.js`, English and Turkish (`kit/i18n.js`); a language button is on the pause card. The hub entry now has `tr: true`, a Turkish name, and counts 18 plates. The recording notice stays English (it is the kit's). The Turkish has not been read by a native speaker.
- **Recording** (`kit/lab.js`, slug `night-saltplate`) covers everything new: each plate, daily figure and instrument visit is a run (summary has `mode`, and `day` for the daily figure); events `plate-printed`, `daily-printed`, `salt-shaken-off`, `picture`; a shaken-off plate ends `lost`.

Saves: `night-saltplate:save` keeps `{v:1, cleared, look, sound}` exactly; `cleared` may now be up to 18. A save with six plates cleared opens plate 7 (checked in the browser).

### Checked

- `bots.mjs`: **178 checks passed**. New claims: classic parity digest; free edges (triangle slope across the edge 0.00000 of the steepest slope; disk 0.027, from four-place Bessel roots); every new plate's answer prints from 12 seeds; one claim per idea (bow at its start cannot print, the star a sixth of a turn round prints too, no finger fails, the drone's pitch alone fails, a jump onto the stiff pitch and a slide down from above both fail while a slide up prints, salt and powder both match on the Powder plate, a long wrong ring shakes the salt off, the Violin Ring fails without the finger); every daily figure prints; the instrument never ends; every new plate still prints 12/12 after 2.5 s settled on a wrong pitch 0.15 below and a slide up.
- **Meter-only searcher** (knows only the impression meter; for bow and finger plates it sweeps the tuner with the bow or finger at each point of a 5 x 5 grid, then nudges it uphill on the meter; salts again when salt shakes off). It clears all 18. Seconds: 15.0, 4.0, 8.3, 11.4, 28.0, 23.7, 5.8, 9.0, 16.9, Bowing Point 47.3, **Turning Star 127.8**, 12.0, Finger 26.3, Duet 22.1, Stiff 18.8, Powder 19.7, Shaker 20.4 (2 resalts), Violin Ring 33.0 (2 resalts). Turning Star is long for a blind searcher because the star prints only within a few degrees of the right bow angle (396 s before its tolerance went from 0.05 to 0.07); a player sees the salt star turn as the bow moves.
- **Clumsy player** (slides in from below, wobbles 0.017 on the pitch at the old bot's rate, bow or finger 0.015 off the best place): before, six plates, **72/72**, slowest 2.20 s. After, eighteen plates, **216/216**, slowest 2.12 s (Powder). Every plate 12/12. With the bow or finger further off (reported, not asserted), clears of 12 at 0.03 / 0.045 of the plate (about 10 / 15 px): Bowing Point 12 / 10, Turning Star 12 / 8, Finger 12 / 12, Violin Ring 12 / 12. Before the tolerance change below these were 6 / 5 and 9 / 4: a cliff for a thumb 10 px off.
- `--mutate` (salt does not drift), `--mutate=handle` (bow and finger do nothing) and `--mutate=stiff` (no bent peak) each exit 1.
- `check.mjs` on WebKit iPhone 13 and Chromium Pixel 7: all 18 plates cleared through trusted touches (a touch on the plate for the bow or finger, a touch below the pitch and the arrow keys for the stiff plate), plus the old save, the daily figure and its record, two pictures through a stubbed share sheet, the instrument and its shape save, the plate list, Turkish, every visible box inside the screen and no button's words overflowing at 320 x 568, 375 x 667 and 390 x 844, and again in Turkish at 320 x 568 on plates 10, 13, 15, 17 (two gauges) and 18 and on a Turkish result card with three buttons (the plate keeps its size when the print appears), the instrument's runs recorded as the instrument with their shape and picture event, and recording. Exit 0 on both. A known bad case (the deck pushed 600 px down) is caught by the box check; `#work` hides its overflow, so a scroll-height check alone could not fail. Exit 0 on both.
- Page work per frame (simulation and drawing, timed in the page) at 390 x 844 on the Powder plate with all 700 grains: Chromium p95 0.6 to 0.8 ms over two runs, WebKit p95 1 ms (WebKit's timer has 1 ms steps). Compositing is not in that number.
- Night Sand's `check.mjs` after the share move: exit 0, picture shared on both profiles. `phone.mjs lab/hub-a`: ok on both. `npm test`: 73 pass.
- Screenshots of the first minute, every new plate, the daily figure, the instrument, the plate list, the pause card and Turkish were looked at on both engines (under `/tmp/claude-improve-night-saltplate/`).

### Changed on purpose

- `bots.mjs`: the first checks now run over the six classic plates only (they compare plates in the classic mode series, which the new plates do not use); "campaign prints are distinct" became "classic prints are distinct" and requires exactly six. `--mutate` now breaks the drift in both the classic and the new simulation.
- `check.mjs`: plates 10, 11, 13 and 18 get one touch on the plate before the tuner; plate 15 is reached by a touch below its pitch and ten arrow presses.
- Thresholds of new plates were set from measurement: Violin Ring prints at 0.80 (its salt fills 0.83 of the print from some seeds); Bowing Point and Turning Star score salt within 0.06 and 0.07 of the line instead of 0.017 (Bowing Point's threshold 0.80), so a bow 10 px off still prints; the claim that the bow on the wrong line cannot print still holds.

### Not verified

- Sound on a real phone speaker, and whether the bowed voice is pleasant from 110 to 440 Hz. Feel of the bow and finger under a real thumb. Frame time on real phones.
- Whether an unaided player understands plates 10 to 18 from one line of text and the engraving. Turning Star is the one most likely to be fiddly.
- The Turkish wording (no native reader here). The live lab endpoint.

## 2026-11-25 — the way back to the small games home

Opened from `/small/` (`?from=small`), the page shows "‹ Small games" ("‹ Küçük oyunlar" in Turkish) on the pause card and under the result's buttons, through `kit/home.js`; a printed plate or daily figure is reported to the home as a win. The recording notice and switch are now in the page's language. `check.mjs` asserts the two links in Turkish. Same keys, same records.

## 2026-11-26 — warmth on the tuner

A cold sweep of plate 2 (Diagonal) at a steady thumb pace passed the right pitch (impression 0.89) without holding it long enough to print, and nothing on screen said where it had been. Changes:

- **Brass mark on the rail.** The tuner's scale keeps a gold mark where the impression was highest so far on this plate (shown once it passes 0.3; brighter as it rises; slides to a better place). A player who slides past the figure can go back to it. Not shown in the instrument. Reset on every plate.
- **Haptics** (where `navigator.vibrate` exists: Android, not iOS): a small tick for each tenth of impression gained above 0.25, a 25 ms pulse when the print starts to take hold, and a five-pulse pattern at the print.
- No new words, keys, sim or recording change.
- `check.mjs`: since `kit/lab.js` queues every record under `hf-lab-kit-queue` before sending (kit change, 2026-11-25/26), the check failed on main with "no lab storage writes". Writes to that key are now allowed; the end-of-run key list (which must be empty, so the queue must drain) is unchanged.

Verified: `check.mjs` exit 0 on WebKit iPhone 13 and Chromium Pixel 7 (all 18 plates, Turkish, sizes). It failed on main before the check fix. A Playwright sweep of plate 2 at 6 px per 260 ms: the mark settled at 11.9 % of the rail (the Diagonal's pitch), 26 ticks were requested from a stubbed `navigator.vibrate`, no console errors.

Not verified: real vibration on an Android phone, whether 26 ticks in a slow sweep feel like too many, whether a person notices the gold mark.

## Stable daily (2026-12-03)

Owner, 2026-12-03: "not changing the daily selection and data when adding new games". `DAILY_POOL` in `sim.js` is now written out (28 figures, the order it was built from `SHAPES` in), so a new mode in `SHAPES` never moves a day. A new figure goes at the end with a dated step in `POOL_STEPS`. Rule and steps: `kit/daily.js`, AGENTS.md "Consistency for players"; checked by `scripts/stable-picks.test.mjs`.

## Review fixes (2026-12-07)

From an automated review, each reproduced first. Moving the bow or finger more than 0.12 of the plate shakes settled salt loose, as a retune does: a misplaced finger moved onto the answer used to leave Finger stuck at 33% (new `bots.mjs` check, fails on the old sim). The plate chooser returns to the screen it was opened from (a paused plate stayed paused; a shaken-off plate keeps its retry card). Resume starts a voice switched on while paused. Shaken-off grains fade on the plate's own clock, so the first lost grains on Shaker are seen. `bots.mjs --mutate=…` runs load the kit again and each fails its own claim. Daily rules, the tuner and difficulty are unchanged; the rest is in beads `sweep-2026-12-07`.

## 2026-12-14 — the day's tuning (blind playtest, lab-xoqd)

A blind playtest printed the daily in 1.2 s from a pitch learned on plate 7: every figure sat at the same pitch in the plates and in the daily. The salt draws the figure nearest the tone, so a small slide would not help (measured: with a slide of 0.04 to 0.2, 20 of 90 days still printed at the plates' pitch). From `TUNE_FROM` (2026-12-22; it must be later than the day this reaches players, so move it if the release slips, and re-pin the digest in `bots.mjs`) `dailySpec` gives the day a turn (`spec.tune`): every figure of the shape moves round a ring of length `TUNE_RING` (1.06 of the tuner; a figure past 1 is off the tuner that day), chosen by the date from the turns that keep the day's figure on the tuner and leave its plates' pitch at least `TUNE_CLEAR` nearer to another figure. Which figure a day gets is unchanged (`DAILY_POOL`, the same hash), and earlier days keep their pitch. Storage is unchanged.

`bots.mjs` (188 checks): 40 days before the start keep their pitch; over the next 90 days every daily prints at the day's pitch and none prints at the plates' pitch; those 90 pitches are pinned by a digest, because the turns come from `SHAPES` and a new figure in a shape would move that shape's days. An uninformed scan (37 stops, stay where the meter reads 0.72) finishes all 90 tuned dailies, mean 13.1 s, slowest 26.4 s; the same figures at the plates' pitch: mean 15.8 s, slowest 32.1 s. Browser trial on 2026-12-25 (Triangle figure 3, plates' place 0.32, day's place 0.07): a tap at the day's pitch prints; a tap at the plates' pitch draws another figure and Impression stays at one bar.

## 2026-12-21 — lab-4zh7, lab-xtwm, lab-b5hr

On plates 7–18, `sim.js` now blends pitch proximity with grain fit for Impression below the print threshold. Printing and recorded match still use grain fit alone. The gold mark tracks the displayed meter. `bots.mjs` checks the approach from both sides on plates 8, 9, 10 and 15. At 350 Hz on plate 16 it counts eight salt rays and eight powder heaps. The reported ten sectors remain unconfirmed visually. `check.mjs` covers named controls, 1 Hz steps and keeping the finger on retry. The default time limits are unchanged.

## 2026-12-22 — tester features (lab-pk1w, lab-hqr9)

- **Tune by dragging on the plate.** A sideways drag on the plate moves the pitch from where it is, at the rail's own Hz per px (the thumb's travel, `tuner width - 32`), in the slider's 1/1000 steps. Chosen over a dial: a dial puts the hand over the figure, needs a centre to aim at, and plate 11 already uses a turn round the rim for the bow; a sideways drag starts anywhere, matches the rail under it (right is higher) and works one-handed. Relative, not absolute, so a touch never jumps the pitch (the Stiff Plate needs a slide). A tap or a drag under 8 px (`DEAD`) changes nothing and does not start the ring, the daily clock or the Shaker's loss. Plates with a bow or a finger (10, 11, 13, 18) and the instrument keep the plate for that tool. On by default with no setting: the plate took no touches on these plates before, the page does not scroll, and the plate is already the kit's no-zoom surface. It is input parity, not precision: same rate and steps as the slider. Run summaries carry `plateDrags` (drags per run) so use can be read from the lab.
- **The cue.** Kit `hint` kind `drag` on the plate (a finger sliding along a track; under reduced motion a still copy with "Drag across the plate to tune"), 2.2 s into the first plate that is not plate 1 and has no tool (not on the timed daily figure). It goes for good on the first plate drag or after 5.6 s on screen. New key `night-saltplate:hint-drag`.
- **1 Hz.** The −1 / +1 buttons already existed (44 x 44). New: the minus and plus (or =) keys do the same; the `?keys=1` line says so; a hyphen typed in a text field stays text. Arrows still step 1% of the rail (3.3 Hz).
- **Spoken pitch.** `aria-valuetext` "231 Hz" was already set, but Chromium's accessibility tree still gave the slider's value and range as the rail's 0 to 1000. The slider now also carries `aria-valuemin` 110, `aria-valuemax` 440 and `aria-valuenow` (the Hz); the tree then reads 112 in 110 to 440 (checked through CDP). The input's own value and steps are unchanged. Not heard with a real screen reader.
- **Printed mark.** Cleared plates in the plate list carry a ringed tick; a screen reader hears "02 Diagonal · printed".
- **Tuner and the edge.** The page's bottom padding went from 10 to 24 px (still the safe-area inset where that is larger), so the tuner's box ends 32.7 px above the edge instead of 18.7 and its thumb about 40. Portrait phones under 700 px tall get 18 px (26.7 under the tuner), because the check holds the plate to 250 px at 320 x 568: it is 254 there (262 before). Plate width is unchanged at 360 x 740 and 390 x 844.
- **Pause on results.** The Pause button (and P / Escape) now opens the card over a print or a shaken-off plate, and Resume goes back to the result; leaving the tab still pauses play only. The result card stays under the pause card and the plate list, and follows a language change made there (`resultWords`).
- `check.mjs`: `testerFeatures` (named steps for each of the above, old keys byte-identical, the run's `plateDrags`). With the dead zone removed, "a tap on the plate changes nothing" fails (tried). A third argument runs one part alone (`check.mjs chromium tester`). `checkBounds` accepts 43.99 px: on main the Turkish 320 px result card measured 43.99997 and the check failed.
- Review fixes (same day): a plate drag adds to the pitch as it is now (a key or the slider used mid-drag is kept); a drag ends on lost capture and a move with no button down tunes nothing; the plate list opened from Pause closes back to Pause, on a result too; the cue's words follow a language change and the cue is placed again when the screen turns; `check.mjs` refuses an unknown part name.
- Sim, daily, saves and `bots.mjs` output unchanged. Not verified: a real thumb on a real phone; whether the cue is noticed.
