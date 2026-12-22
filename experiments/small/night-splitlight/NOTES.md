# Splitlight

## 2026-12-22 — tester features (lab-epab): turns on release, daily run, free bench, exact colour

Checked first, and already there: the beam follows a drag live; a drag costs one turn; a move that changes nothing costs none; the slider's number (`#dial-value`); a drag on the bench turns the part; ±1 nudges (Dial: ±1); a 44 px thumb (Dial: Large).

- **Turn counts** (setting `turns`: `move` default, `release`). On release: the beam as it stood before the drag stays as a dashed ghost (`art.js` `was`), the drag is counted when the pointer lifts, and a drag that ends on the tick it began on puts the part back exactly and costs nothing. A plate exposed mid-drag counts that drag at once (`settleTurn`), so a best is never 0. Keys and ±1 count as before. The daily always counts on moving and does not offer the setting (one bench, one score for everyone). It is a setting because a free look eases par; every run's start record has it.
- **Daily run.** New key `night-splitlight:streak` `{ last, run, best }`, written only when the real UTC day's bench is exposed. `:daily` is read, never rewritten; it holds one day, so a run can only begin from that day (read before `:daily` moves on). Shown at the top of the daily bench and on its result ("Daily run: 4 days"). A run that is not alive shows nothing; `best` is kept and not shown. A shared past bench changes nothing.
- **Free bench** (`free.js`; pause card button, or `?free`). Up to 3 lamps, 3 prisms, 3 mirrors, 6 receivers. Drag a part to carry it, the dial turns it (a receiver travels the rail), arrow keys on the bench carry it; tools add, pick the next part, change a lamp's or receiver's colour, remove. Its own key `night-splitlight:free` `{ v: 1, items }`. No clock, charge, turns, par, run or result: `advance` returns early, and one lab event `free-bench` marks an opening. Parts stay inside the rail (`REACH`) because the tracer's rail exit needs the beam to start inside it. The pause card shows Receivers, Finish and Dial there, and the campaign options on a plate.
- **Exact colour** (setting `receivers`: `any` default, `exact`; free bench only). A coloured receiver lights only when its colour is in its window and no other colour is. `bench.js` `fed`, the plates and the daily do not use it.

`check.mjs chromium tester` runs these steps alone (own page; it leaves the Mac-only aborted `/lab/api/linked` request out of its error list). Not judged by a person: whether On release reads as a preview, the run's wording, the free bench's tools at 360 px, Turkish. Older sections were shortened on this date; the full text is in git history.

## 2026-12-21 — playtest follow-up (lab-nq0n, lab-l5i5, lab-jtkx)

- A bench drag or daily can put a part between ticks. Compare native input with the tick on display before moving the part. Rounding the part instead would move the starting beam. The ±1 buttons use the arrow keys' turn grouping.
- The result strip opens unlocked plates. Check the skipped list before clearing a skip so the last gap completes the spectrum. Replaying an earlier plate preserves the highest unlock.
- The normal dial and white beams remain the defaults. Large and ±1 are dial options. Lamp tints stop where wavelengths separate. Plate 17 accepts red from white light by design (`bench.js`, `fed`). With the grating at 300, set the mirror to 620 to see it.
- Node with a simulated DOM, before and after: repeating a daily's displayed tick cost one turn, now zero. After 18 with 5 and 6 skipped, clearing both ended on “Plate exposed”, now “Spectrum complete”. Browser coverage in `check.mjs` awaits a run.

## 2026-12-14 — blind playtest fixes

From one blind agent run at 390 × 844 (plates 1 to 8 of 18 in about 13 minutes). Each finding was measured on main first. Beads: lab-b38c, lab-ufm4, lab-oh4z, lab-f5ta.

**The count and the charge.**
- The count is right in the task that moves the dial. Before, `setControl` redrew it from the receivers' state at the previous setting and the next animation frame corrected it: one frame on a phone, seconds in a browser that gives few frames (measured: `0 / 2` at 3 ms after a move to the answer, `2 / 2` at 57 ms).
- A ring beside each receiver: dim and empty with no light, bright with a dot while it has its light and waits for the others, filling while the plate charges. All rings fill together, because the chord rule exposes the plate by every receiver at once. `FILL`, `DRAIN` and the chord rule did not change.
- The bench clock also runs on a 250 ms timer, so a page that gets few frames still charges.

**Names.** The dial carries its own name (`aria-label`, kept in step with its label). The bench description names the parts this plate's dial moves; it used to say "Turn the glass" on mirror plates. Each plate is read aloud once (`#say`, polite). A plate that moves another part than the plate before it pulses the dial's label, and the moved part is ringed on any bench with more than one part (plate 7: the mirror beside a fixed prism).

**A hint, then a skip** (`kit/stuck.js`, new). After 60 s of play on one plate a Hint button appears by the dial, after 120 s a Skip button. Both are always on the pause card. The hint draws the last leg of each beam that feeds a receiver at the plate's answer, dashed, from where it leaves the last part to the rail. A restart keeps the hint and the clock. A skip opens the next plate, writes `night-splitlight:plate`, and writes no best; a plate skipped and never cleared is listed in `night-splitlight:skipped` (new key) so the result card's row leaves it unlit. Neither is offered in the daily. The last plate has no skip. Each use is a lab event (`hint`, `skip`); a run ended by a skip has outcome `skipped`; a run played with the hint has `hinted: true` in its summary and "with a hint" on its result line.

**Plates.** Measured on main: the stretch of the dial that wins was 34, 27, 19, 28 and 33 ticks of 1001 on plates 2 to 6. The dial is 336 px wide at 390 px, so 6 to 11 px. On plates 4, 10, 11 and 16 the critical angle set that stretch, so wider receivers could not help; the answer had to move. Plates 2, 3 and 4 all answered between .70 and .735 from the same start.

| Plate | Before | Now | Winning ticks |
| --- | --- | --- | ---: |
| 2 Chromatic pair | red passes, violet reflects, at .715 | a plain fan: both pass, at .78 | 34 → 156 |
| 3 Return path | orange passes, violet reflects, at .735 | the bounce alone: one white receiver that only the reflected beam reaches, at .58 | 27 → 60 |
| 4 Violet edge | red, blue, violet at .70 | red, green, violet at .69 | 19 → 36 |
| 5 Twin facets | orange, violet at .256, in the stretch where routes change every few ticks | red (one bounce), violet (two) at .10 | 28 → 52 |
| 6 Critical angle | .279 | .29, wider receivers | 33 → 47 |
| 10, 11, 16 | .72, .724, .715 | .68, .70, .69, wider receivers | 26, 22, 32 → 43 each |

Glass, cut and lamp are the same on every plate, so a saved plate number opens the same bench. `bots.mjs` pins a floor of 35 winning ticks on every plate (`FLOOR`), shows that the earlier plates 2, 3, 4, 5, 6, 10, 11 and 16 fail it, pins that no dial position wins two of plates 2, 3 and 4 (the earlier 2 and 3 shared .719 to .729), and pins plate 2 as two-face routes and plate 3 as three-face routes.

**Settings** (`kit/settings.js`; on the pause card, in every run's start record). Plates: Wide (default) or Classic, the plates as they were. The owner said on 2026-12-07 that difficulty was fine (lab-0xcb), so the earlier plates stay one press away and the lab records will show who switches. Finish: Nocturne (default) or Oxide; `?look=oxide` still works for one visit.

Verified: `bots.mjs` and its three mutations; `check.mjs` on Chromium Pixel 7 and WebKit iPhone 13 (each with the Playwright on the build machine that matches its installed browser), with a new section for the count, names, hint, skip, daily, last plate and the Plates setting; screenshots of the rings, the hint and the pause card looked at.

Not done, and not judged by a person: plate 8 itself is unchanged (two controls, 51 and 91 winning ticks; the tester's 5 minutes there is a search in two dimensions, which the hint and the skip now cover). The hub's progress line counts a skipped plate as reached. The hint shows one answer; plate 14 has two winning stretches. Whether 60 s and 120 s are the right waits, and whether the hint gives away too much or too little, needs people.

## 2026-12-07 — review fixes

From the 2026-12-07 review. Each was reproduced on main first (headless Chromium at 390 × 844, or Node), then rerun here.

- A tab opened on an earlier day no longer writes over a later day's daily result. Today, pressed after viewing a shared bench, opens the real UTC day at that moment.
- A lost `:best` or `:done` write on a finished plate now shows the session-only notice, as a lost `:plate` did.
- A press that moves under 6 px is a tap: it picks a part and moves nothing. A still press no longer starts the clock or the run. A gesture belongs to the pointer that began it, so a second finger lifting does not add a turn.
- A long frame is exposed in 1/60 s steps (`bench.exposeFor`), so a stall cannot grant or erase plate 16's swinging receiver.
- Par follows the play rule (`solver.playPar`): a bench that one control clears at the full window the game accepts has par 1. Plate 17 is now par 1. The daily uses it from `PLAY_PAR_FROM` (2026-12-10); earlier days keep the par they showed (2026-12-08 would have changed).
- The drawing trace uses 16 or 26 lights, which include the six rule colours, so a lit receiver always has a drawn ray in it.
- The dial's read-aloud value follows the selected part.
- With reduced motion a still bench or a result card is painted only when something changes (it was 120 paints a second).
- Share with no share sheet and no clipboard shows the text and link in a box to copy.

`bots.mjs` pins the frame partition, plate 17's par, the 2026-12-08 one-control clear and the drawn ray. Not changed: the bench generator, the 365-day bot run (par 2 by the solver), any daily pick.

## 2026-11-26 — exposure you can feel, and a reason to go on

- A colour landing on a receiver throws a small spray of sparks in that colour and a short buzz (`navigator.vibrate`, where the phone has it).
- A finished plate flashes the bench, bursts 30 sparks and a widening ring at each receiver, and buzzes a short pattern.
- The result card shows a row of pips, one per plate: lit for plates exposed, gold for plates done in par turns or fewer, ringed for the plate just played. Under it, "Next: <plate name>". Both are hidden for the daily. Turkish is complete.
- `check.mjs`: the forbidden-storage regex now allows `hf-lab-kit-queue`, the kit's own retry queue for records. The check failed on main before this change (verified with the change stashed); nothing in the page writes that key.

Verified: `check.mjs` on WebKit iPhone 13 and Chromium Pixel 7 (first plate 0.42 s simulated, 0 browser errors, no lab writes); `phone.mjs small/night-splitlight` ok and hint ok on both; screenshots of the flash, sparks, pips and teaser in English and Turkish looked at.

Not judged by a person: whether the sparks and flash read as reward or noise on a real phone, the buzz strength, and whether the next-plate teaser makes anyone press on.

## 2026-11-24 — first exposure

Turn the glass until the missing colours land on the receiver. On the opening plate, red already reaches the receiver while violet reflects inside the prism and leaves through another face. One rightward movement can bring the beams together. The six lamps outside the receiver show which wavelengths it currently catches. The first plate needs all six at once. A coloured receiver on a later plate needs only its own wavelength. An exposed receiver stays lit while the player turns the glass to find the next one.

**Bet.** The sudden change of exit face makes a player stop, back up and deliberately repeat the split. Test with three first-time phone players, sound off, without coaching. The opening fails if any player needs text or takes 60 seconds to expose the first plate. The optical effect fails as a reason to keep playing if fewer than two can reproduce the split on request after plate two. Human results are pending.

### Play and presentation

Six plates open straight onto the instrument. Slide the brass control, tap its track, drag horizontally on the optical bench, or focus the range and use the keyboard. The dial stays where the player leaves it. There is no time limit. The first plate limits the prism's travel to 29.44° across a critical angle; the other five give the dial 128°. A missed receiver discharges, and the player can keep adjusting. The final plate has one receiver for each wavelength.

Nocturne is the default finish. Add `?look=oxide` for the copper finish (since 2026-12-14 the link sets the Finish setting, so it is kept and the pause card shows it). Both show the traced paths, including reflections inside the glass. The completed exposure stays on the bench above the next-plate control. Colour, position and the fill of the receiving arc work with the sound muted. Kit tones mark an entering wavelength and a finished exposure.

The page uses kit drag, hint, zoom, pause, screens, audio and save, plus the private feedback button. It stores the highest unlocked plate in `night-splitlight:plate`, the sound setting in `night-splitlight:sound`, and first use in `night-splitlight:hint`. Reload resumes the highest unlocked plate. Each plate uses a fixed seed on the page. Replaying an earlier plate keeps the higher unlock. There is no lab recording.

### Optical rules

The source emits six parallel rays into a convex polygon. Each contact solves Snell's law using refractive indices 1.47, 1.49, 1.52, 1.55, 1.58 and 1.61. The deliberately large dispersion makes the difference visible on a phone. Total internal reflection keeps the ray inside the polygon until it exits another face. The bench cuts each outgoing ray at a circular rail of radius 146. Catching a beam depends on its intersection with that rail. Each receiver needs 0.42 seconds of exposure. A miss drains 1.65 units of partial exposure per second.

The seed perturbs the dial positions used to place the receivers by up to 1.2% of travel. The optical solver places the receivers. The aiming bot reads the visible apertures and ray endpoints, then searches a 201-position dial without access to their authored positions.

### Run locally

Serve the experiments tree at the site root and open `/lab/night-splitlight/`. The phone check serves its own copy from this checkout, including the shared kit and the real notes script. It looks for Playwright in the directory named by `PLAYWRIGHT` or in `~/code/human-framework/node_modules`. Run from the experiment folder.

```sh
fnm exec --using=26.12.0 node bots.mjs
fnm exec --using=26.12.0 node bots.mjs --mutate
fnm exec --using=26.12.0 node check.mjs
```

## Play recording (2026-11-24)

Records under `night-splitlight` (`kit/lab.js`). One run for each plate: it starts at the first turn of the dial, ends `won` when every receiver is lit (event `plate-exposed` with seconds), and ends `quit` on Restart plate, Replay or any other new plate. Summary: level, receivers lit, receiver count, seconds, highest unlocked plate. The notice is under the instrument, on screen from the first look; the height formulas reserve 60 px more, and in landscape the notice sits above the title. The page sends nothing typed, no names and no room codes. The recording notice and off switch are the kit's own (`kit/lab.js`); the switch is on the pause card. `check.mjs` answers the lab endpoint itself, loads the page with `?labRunSource=agent`, and asserts that a played run sends a run record under the slug with recording on and nothing with the switch off. Not verified: the live endpoint (it refuses these names until the human-framework change lands and deploys). Changed on purpose: the check's lab-storage assertions allow the player id and this page's session id only, and the block on `/kit/lab.js` is gone. Bots: unchanged outcome. `check.mjs`: exit 0 on both profiles.

## 2026-11-24 — bench v2: 18 plates, chord rule, daily bench

The owner's note on this page was "Good but improve". This section records what changed, the numbers before and after, and what was not checked.

### Plates and their optics

`bench.js` is a new tracer. It calls `sim.js`'s `transmit` unchanged for every glass face and adds a mirror, a colour filter, a thin lens (slope minus h/f), a transmission grating (sin θm = sin θi + mλ/d, orders −1, 0, 1 unless a plate says otherwise), more than one lamp, and parts that slide. Receivers are placed by tracing a hidden answer, so every plate is solvable by construction.

| Plate | Name | Idea | Controls |
| ---: | --- | --- | ---: |
| 1 | First light | dispersion: white light fans into colours | 1 |
| 2 | Chromatic pair | two colours must land at once (the chord) | 1 |
| 3 | Return path | total internal reflection sends violet out another face | 1 |
| 4 | Violet edge | three colours at one setting | 1 |
| 5 | Twin facets | a four-sided glass picks the exit face | 1 |
| 6 | Critical angle | work at the edge of total internal reflection | 1 |
| 7 | Folded beam | a plane mirror: angle in equals angle out | 1 |
| 8 | Mirror and glass | aim the beam with a mirror, then split it | 2 |
| 9 | Two lamps | two beams through one prism | 1 |
| 10 | Green glass | an absorbing filter passes one band | 1 |
| 11 | Sliding prism | where the beam enters changes the path; slide and turn | 2 |
| 12 | Glass mirror | a right-angle prism used as a mirror by total internal reflection | 2 |
| 13 | Focus | a thin lens bends each ray by its height | 1 |
| 14 | Back to white | a second prism recombines the colours into white | 1 |
| 15 | Ruled glass | a diffraction grating: red bends more than violet, the opposite of a prism | 1 |
| 16 | Wandering eye | a receiver that swings; hold the light where it will be | 1 |
| 17 | Mirror and grating | steer onto a grating, then read its orders | 2 |
| 18 | Full spectrum | three diffraction orders at once | 2 |

Plates 1–6 keep the first version's glass, cut and lamp. Their receivers moved so that one setting feeds all of them (the chord rule). This is a deliberate change to those plates.

### Daily bench

`?daily` opens today's bench; `?day=YYYY-MM-DD` opens a given day. The seed is FNV-1a of `splitlight <day>` into mulberry32, so everyone gets the same bench. One of four families (mirror, slide, lamps, grating) is generated and checked: receivers well apart, the answer feeds them all, no knife edge (±0.01 still solves), the start is unsolved, and no single control can solve it. Par is 2. The result card shows turns, par and seconds, and a Share button. Share draws a picture of the bench and offers it with a text line through the Web Share API when the phone can share files; otherwise it hands the text and link to `shareLink` from `kit/room.js` (there is no `kit/share.js`). The link is `?daily&day=<day>`, so whoever opens it gets the same bench. A bench for a day other than the real (UTC) date is labelled "Shared" and does not replace today's saved result. A turn is one gesture, or a run of key presses with gaps of 700 ms or less.

### Storage

Existing keys keep their formats: `night-splitlight:plate` (highest unlocked plate), `:sound`, `:hint`. A saved plate from 1 to 6 loads as before. New keys: `:best` (best turns per plate, JSON), `:daily` (today's result, JSON), `:parts` (the part chips have been used), `:done` (plate 18 finished; read by `experiments/small/marks.js`). Later: `:skipped` (2026-12-14), `:streak` and `:free` (2026-12-22), and one `:set:<id>` per setting.

## 2026-11-25 — the way back to the small games home

Already wired to the home. The way back and the recording notice and switch now follow the page's language when it changes (`lang` passed to `kit/home.js` and `kit/lab.js`). The home shows this game's progress out of the count in `experiments/small/catalog.js`, which `scripts/small-catalog.test.mjs` keeps equal to the game's own.

## Stable daily (2026-12-03)

Owner, 2026-12-03: "not changing the daily selection and data when adding new games". Today's bench draws its family and prism cuts from `FAMILIES` and `CUTS` as counted by `FAMILY_STEPS` and `CUT_STEPS` in `daily.js` (4 and 5). The bench generator itself is pinned by the test on days players saw; a change to it needs a dated switch. Rule and steps: `kit/daily.js`, AGENTS.md "Consistency for players"; checked by `scripts/stable-picks.test.mjs`.

## 2026-12-15 — the dial never disagrees with the prism; the start-over button says so

Agent playtest round 2: a dial value set while the pause card was up moved the thumb but not the prism, and they stayed apart after Resume. A value the game cannot take now does not stick: the dial goes back to the part's real turn. Trial: set 300 in play, set 700 while paused reads 300, and 300 after Resume. The pause card's "Replay plate 1" read as a label for the current plate; it now says "Start over from plate 1". `check.mjs chromium` fails on this machine at its final "browser errors" assertion with two aborted requests to `human.adamwhite.work/lab/api/linked`; it fails the same way with main's `main.js` and `words.js` (five runs, 2026-12-15), so the failure is not from this change. Cause unresolved (lab-lzwr).
