# Night Bells

Served at `/lab/night-bells/`. A visual rhythm game for one thumb. 24 nights in three chapters, endless play and a daily peal, in English and Turkish. No network score service; play recording goes through `kit/lab.js` (below).

## Acceptance

The delivery is a static page with seeded pure rules, eight completable levels, an endless device-only best, discriminating bot checks, a failing mutation run, passing WebKit iPhone 13 and Chromium Pixel 7 checks, and inspected screenshots. A stranger's wordless first-level completion in under a minute remains a human acceptance test.

## Rules and controls

Each bell is a damped small-angle pendulum. Its angular frequency is `sqrt(470 / length)`, and its angle is `0.68 * sqrt(max(0.015, energy)) * cos(phase)`. Lengths start near 61, 73 and 88; the seed perturbs each by up to one unit. This is an analytic pendulum approximation, not a nonlinear rigid-body simulation.

Tap a swinging bell or its matching thumb pad near either apex. A bright ring marks the accepted window. A successful tap restores 0.12 energy without resetting phase. A miss removes 0.055 energy. The shared 140 ms cooldown and per-apex lock prevent repeated strikes. Each tick accepts at most one bell. The page ignores secondary pointers. Keyboard: 1–3; Space for the single bell; P or Escape pauses.

Recent successful strikes on every bell during an apex overlap light the village. Different lengths preserve phase drift. Each hit adds one light of level progress. The first level has one bell, no timer or passive damping, and a forgiving timing window. Later levels introduce two then three bells. A level ends after reaching its light target and at least one alignment. Later levels end unsuccessfully if any bell's energy falls below 0.16 or the visible timer expires.

| Level | Bells | Target | Apex half-window | Time limit |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1 | 15 | 340 ms | none |
| 2 | 2 | 22 | 280 ms | 60 s |
| 3 | 2 | 26 | 260 ms | 65 s |
| 4 | 2 | 30 | 240 ms | 65 s |
| 5 | 3 | 34 | 270 ms | 70 s |
| 6 | 3 | 38 | 250 ms | 70 s |
| 7 | 3 | 42 | 230 ms | 75 s |
| 8 | 3 | 46 | 210 ms | 75 s |

Endless starts with three bells. Tempo and damping increase to difficulty 1.70 at 126 seconds; the time window narrows with the square root of difficulty. The score rewards timing precision and alignments. Every new best is saved immediately, including an unfinished run. Nothing is shared.

## Page and shared kit

`index.html` and `main.js` provide the tower, ringer, village, pendulum arcs, squash, glow, sound, controls and cards. The three selectable palettes are Amber, Moon and Rose (`?look=amber`, `moon`, `rose`); they share all rules. Amber is the initial palette. Palette preference persists.

Imports: kit `save.js`, `audio.js`, `pause.js`, `zoom.js`, `screens.js`, `hint.js`, plus the actual `/notes/button.js`. No `lab.js`. The kit owns hint delay, dismissal and storage. The normal-motion demonstration is drawn in the game from the actual accepted beat; the generic kit tap animation is hidden locally because its independent cadence would demonstrate mistakes. Reduced motion retains the kit's still hand and short label. Gameplay remains visual with sound off.

Save contract: `night-bells:save`, `{v:1, stars:[eight integers 0–3], best, sound, tries, look}`. Hint key: `night-bells:hint`. Malformed values are sanitized. Storage errors fall back safely through the kit. No existing key or format is changed.

Read-only `window.bellsState()` returns copied state and drawing geometry. Only `?test=1` exposes `bellsAdvance(seconds)` for browser checks; it executes the actual fixed-step update, never grants hits or wins. Ordinary play uses a 1/120-second fixed simulation step and requestAnimationFrame.

## 2026-11-24 — changes and measured checks

Built this new folder only. No shared registry, kit, deployment or other game files changed. No commits or publication.

Decisions that shaped the game:

- Stationary pads provide thumb reach while the moving bell remains directly tappable.
- Successful impulses preserve phase. Alignments result from different periods rather than resetting all bells together.
- First-level errors remain recoverable. Initial target 15, ±290 ms timing and a two-light miss penalty gave the unchanged delayed-response bot 5/32 wins, taking 33.86–87.71 seconds. Target 15, ±340 ms and a one-light penalty gave 32/32 wins in 16.96–49.78 seconds. Rapid tapping stayed 0/32. The first-level bot acceptance threshold was retained; gameplay changed instead.
- Later misses originally cost two lights and gave the delayed-response bot 0/32 on every later level. Reducing that penalty to 0.5 lights gave the results below. Timing, energy penalties and the bot policy stayed unchanged. One candidate penalty was tested. Added a level-2 transition assertion. No check threshold was lowered.
- Independent review found that the generic help cadence could demonstrate invalid taps and that low-energy apex markers could be unreachable. The help now follows actual readiness; marker amplitude now exactly matches the bell. Review also found that seed metadata could make a weak seed-variation assertion pass: the check now compares actual bell motion. Endless best checks include a completed lower-score run.

### Pure rules

Command: `fnm exec --using=26.12.0 node experiments/lab/night-bells/bots.mjs`.

| Level | Careful / 32 | Delayed response / 32 | Rapid tapping / 32 | Careful time |
| --- | ---: | ---: | ---: | --- |
| 1 | 32 | 32 | 0 | 15.10–15.33 s |
| 2 | 32 | 26 | 0 | 11.91–13.05 s |
| 3 | 32 | 19 | 0 | 15.18–15.42 s |
| 4 | 32 | 1 | 0 | 17.45–17.72 s |
| 5 | 32 | 0 | 0 | 13.28–14.27 s |
| 6 | 32 | 0 | 0 | 15.44–15.65 s |
| 7 | 32 | 0 | 0 | 17.00–17.19 s |
| 8 | 32 | 0 | 0 | 18.63–18.88 s |

Careful uses an independent sine-based timing predicate and at least 150 ms between actions, not the presentation's `ready` flag. Delayed response uses 30–450 ms reaction lag and at least 160 ms between actions. It is a difficulty probe, not a model of a person's learning. Final normal run exited 0 with zero failed assertions. Careful: 256/256 wins, zero misses, 2,195 alignment bursts. The scheduler reached 107,163 fixed steps with multiple bells near apex and kept its minimum 150 ms action interval. Idle and rapid tapping: 0/256 wins each. The 8 independent apex-boundary cases pass. Checked analytic damping, phase-preserving impulses, same-apex lockout, finite malformed-input handling, one-action packets, terminal immutability and seeded replay.

Endless idle fades at 45.25 seconds. Careful survives 180 seconds, score 18,407, difficulty 1.70 and ±161 ms timing at level-8 settings. The regular endless button uses the level-1 base timing window.

Mutation command adds `--mutate`: reverses apex acceptance in an in-memory copy of the module. Verified exit 1; eight assertions fail, careful wins 0/256 and independent boundary cases pass 0/8. Source files are not mutated.

### Phone checks and screenshots

Command: `PLAYWRIGHT=<directory containing playwright> fnm exec --using=26.12.0 node experiments/lab/night-bells/check.mjs`.

The default screenshot-enabled command exited 0 with both profiles, sequentially. A final WebKit rerun after the two cosmetic fixes also exited 0; final measured results are below. Each passed all eight campaign levels, pause/resume/blur, campaign and preference reloads, exact endless best storage, a completed lower-score run retaining that best, corrupt JSON, invalid save values, a future-version save, and blocked storage. Each made 110 same-origin GET requests, with zero telemetry, outbound requests, page, console, HTTP or request errors. Minimum control dimension was 48 px.

| Profile | Level 1 wall time from Play | Hits / misses | Endless best | Screenshots |
| --- | ---: | ---: | ---: | ---: |
| WebKit iPhone 13 | 20.489 s | 15 / 0 | 310 | 9 |
| Chromium Pixel 7 | 33.896 s | 15 / 0 | 303 | 9 |

First-level times include 3.3 seconds of idle help. The controller uses one scored native `page.tap`, then synthetic touch PointerEvents dispatched to the real pads in requestAnimationFrame, with at least 150 ms between events. Actual minimum gaps were 632 ms and 235.9 ms respectively. It does not alter simulation time or state. Levels 2–8 use explicitly accelerated fixed-step time through the real input queue and finish/save UI; both profiles completed these with zero misses. These tests establish browser integration, not physical-phone or human-play evidence.

Initial remote-selector tap loops reacted to stale snapshots under concurrent browser load. Moving the timed controller into the page removed that test-runner latency. WebKit also stalled in navigation, compositor capture, and Playwright's stability wait. The harness now captures palettes using the actual palette controls, tests query parameters in separate contexts at the end, and waits for two rendered frames. The control helper explicitly checks visibility, enabled state, a 48 px target, viewport containment and `elementFromPoint` before sending a native forced tap. It waits for the pointer-release active style to clear before measuring baseline geometry. Covered or off-screen controls still fail. The screenshot timeout increased from 30 to 45 seconds to accommodate slow capture. The 60-second gameplay limit and functional thresholds were not relaxed. The default check still requires screenshots; functional-only mode was used only to diagnose the host failures.

Screenshots: `/private/tmp/night-r2-astra1/`, nine per profile: three palette menus, idle help, victory, three gameplay palettes, and endless result. Menu, hint, victory, three-bell Moon/Rose play and endless screenshots were inspected. All controls fit and the three pads remain visible. Final small-phone inspection moved the single-bell ringer left to avoid the swing and hid the menu subtitle below 700 px height to clear the figure. Both profiles passed with these final visual changes. The final WebKit menu, hint, victory, three-bell play and endless screenshots were re-inspected; the ringer clears the bell and the menu title is clear.

The broad shared kit run began before implementation. WebKit passed the kit, Lantern, Ducklings, Fixit, Borrowed, and the two checked ant lab pages, but Ant Promotion and Grapevine timed out waiting for visible buttons. The broad run was stopped without editing those games. A later kit-only invocation briefly failed because another concurrent edit referenced a missing `kit/check/pages.mjs`; after that file appeared, the kit-only run passed Chromium but timed out at 150 seconds on WebKit. These are shared-suite failures, not a green shared-suite claim.

## Unverified

- A stranger learning without reading and finishing level 1 in under a minute. Scripted timing success does not establish this.
- Physical phones, actual one-thumb reach, perceived latency, frame rate or battery use on an older device, and sound by ear.
- Late-level human difficulty: the delayed-response bot wins only 1/32 on level 4 and none on levels 5–8. The careful bot establishes solvability, not enjoyment.
- Production routing, deployment and live integration. The shared catalogue was not edited because writes were restricted to this new folder.

## 2026-11-24 — first-play review

- Rotated the 390 × 664 and 412 × 837 phone profiles during first play. With the finger lifted, the teaching hand reached y=412.30 in the 390 px viewport and y=431.44 in the 412 px viewport. The pad centre now leaves 78 px for the hand and its shadow in landscape, ending its shape at y=385 and y=407. The ringer stands on the gallery, the bell swing clears it, and the landscape menu places its buttons beside the tower. The still hint follows the pad through a rotation.
- Both profiles lost the hint after a reload before the first strike. Starting Endless could also show or retire the campaign hint. The first-campaign completion and existing hint key govern persistence. A fresh player can reload, try Endless, or tap open space and still get the lesson. A WebKit tap in open space had produced one valid ring. Moving-bell tap targets now follow their drawn centres, with hit radii of 37.05, 28.6 and 24 px for one, two and three bells respectively. Native taps still score on the pads and moving bells.
- The lights bar could fill while the level still needed harmony, and the counter kept increasing past the goal. Level 2 now gives the harmony instruction before it is needed. A deliberate one-bell run earns 23 lights against a 22-light target, displays `22 / 22`, leaves the instruction visible and remains in play until a harmony. The goal clears after a credited harmony.
- Native WebKit Level 7 twice timed out at 75.000 s with 148 hits and 5 misses, then 157 hits and 4 misses. Both attempts made zero harmonies. Three-bell campaign levels now credit each bell's previous half-swing strike during a real apex overlap. The recent-hit window per bell is one half-period plus its accepted timing half-window, formerly 0.65 seconds. Apex timing and energy eligibility still apply. The one- and two-bell levels and Endless use their existing rule. The browser regression observes a Level 7 harmony where at least one strike is older than 0.65 seconds, and independently checks the apex overlap for all observed harmonies.

The normal rules run exited 0. Careful won 256/256 with 0 misses and 2,284 harmonies. Idle and rapid tapping won 0/256 each. The delayed-response bot's wins across levels 1–8 were `32, 26, 19, 1, 26, 11, 1, 0` out of 32 each, up from 78/256 to 116/256 overall. The in-memory apex mutation exited 1 with 8 failed checks. No check acceptance threshold changed.

Native touch play reached all eight levels across two passes per profile. The first pass started with an empty save. The second pass started with completed levels 1–4 and used seed 73096 to replay the WebKit Level 7 failure. The controller observed the same readiness used for the visible rings, then sent native touchscreen taps through Playwright at normal animation speed.

| Profile | Level 1 | Level 5 | Level 6 | Level 7 | Level 8 |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebKit iPhone 13 | 18.833 s | 22.758 s | 17.867 s | 23.458 s | 33.092 s |
| Chromium Pixel 7 | 19.917 s | 16.492 s | 32.742 s | 45.625 s | 30.942 s |

Game times are to the first win in the listed pass. WebKit's same-seed Level 7 win was 45 hits, 5 misses and 3 harmonies. Chromium's was 53 hits, 22 misses and 4 harmonies. Chromium previously reached the 70-second Level 5 limit with 98 hits, 26 misses and 0 harmonies.

Both profiles paused, froze, resumed, retried Level 1 with zero attempts and retained its 3 stars, rotated in play, reloaded mid-level, and returned to the menu via browser history after leaving Endless. A background-to-pad drag scored 0 hits and 0 misses on each profile, using native touch in Chromium and a native mouse drag in WebKit. Headless tab focus switching did not pause either profile. The existing blur event check verifies the pause handler. Real-phone touch and app switching, emergent player timing, and sound by ear remain unverified.

The screenshot-enabled phone checks each completed all eight levels and observed zero out-of-apex harmonies. WebKit completed the real-time Level 1 check in 23.354 s and Chromium in 21.708 s, each with 15 hits, 0 misses and a 48 px minimum touch target. The first WebKit rerun reached the end of the campaign, then opened a visible save-fixture page that rendered zero frames. The test now grows the WebKit viewport by 1 px and restores the exact device size before it requires two painted frames. Screenshot timeouts and gameplay thresholds retain their previous values. The artifacts are in `/private/tmp/night-r3-review/bells/`, including 12 check screenshots per profile. Inspected menu, hint, active play, retries, victories, pause and Endless in both orientations, plus the reduced-motion hint.

## Play recording (2026-11-24)

The page sends play records to the lab under the name `night-bells` through `kit/lab.js` (the name is in human-framework `LAB_PROTOTYPES` once its pull request lands; until then every send is refused). The recording notice is on the menu card; the off switch is on the pause card. A run is one try at a night or the endless mode: it starts with Play, a level or Endless, and ends `won` or `lost` (summary: level, hits, harmony, misses, score, stars), or `quit` through Menu or Retry. Events: `level-complete` (level, stars) and `endless-finished`.

`check.mjs` answers the lab address itself (no check reaches the real one), loads the page with `?labRunSource=agent`, and asserts: the notice is on the page before play, a played run sends one run record under `night-bells` with its events record, and after the switch is turned off a further run sends nothing and the player id is removed. Not verified: delivery to the real lab (the Worker does not accept this name yet), a real phone.

## 2026-11-24 — "Good but improve": 24 nights, the village's tune, a daily peal, Turkish

The owner's verdict was "Good but improve". This section supersedes the eight-level table above for nights 2–8 (their targets, windows, damping and clocks were retuned; main's values are kept in `sim.js` `LEGACY` and replayed by `bots.mjs`).

### Five weak things from cold play, before and after

Cold play on main in both phone profiles, before any change (screenshots `/tmp/claude-improve-night-bells/before/`, after `/tmp/claude-improve-night-bells/after/`; not in the repo).

| # | Weak thing on main | Measure before | After |
| --- | --- | --- | --- |
| 1 | The lost card had "Try again" and "Again" doing the same thing and never said why | 2 identical buttons, no reason | one primary "Try again ↻", Again hidden on a loss; a reason line: "Out of time with 0 of 26 lights." or "Bell 2 swung too low…" (checked in both browsers) |
| 2 | Dead stretch: the bar is full, the player waits for swings to line up while the clock runs | delayed-response bot losses on the clock with a full bar, nights 2/3/4: 6/13/23 of 32 | 0 on every night (`hold` rule: the clock waits while the bar is full; the cue says what is still needed). Bot claim `no night is lost on the clock with a full bar` |
| 3 | Difficulty cliff | delayed-response bot wins nights 1–8 (main's open-loop bot): 32 26 19 1 26 11 1 0; with this branch's closed-loop bot on main's rules: 32 24 16 0 24 6 0 0 | 32 31 29 29 26 27 27 26; largest night-to-night drop over all 24 nights is 4 |
| 4 | The village barely answered | a ring lit no particular window; a "together" was a 10% flash for 0.7 s | each ring sends a spark from the bell to one window, which pops on arrival; the end card replays the tune and lights the windows in order, with one dot per note |
| 5 | Three-bell nights: apex rings of neighbouring bells overlapped; the objective ran into the moon | ring overlap at 390×844 from main's formula: 18.6 px on two-bell nights, 35.5 px on three-bell nights | 0: rings sit only on sides that may ring, radius 0.34·size, each swing stays in its column; worst gap −15.1 px on nights 2–8 and ≤ 0 px on 9–24 (measured from `bellsState().markers`). The objective stops 96 px from the right edge |

### 24 nights: one idea each from real pendulums and bells

| Night | Idea | The physics |
| ---: | --- | --- |
| 1 | swing | one bell; ring at the top of the swing (unchanged) |
| 2 | periods | period ∝ √length: two lengths drift in and out of phase |
| 3 | drift | the two swings beat: they drift apart and come back into phase |
| 4 | together | fill the bar, then a full alignment (the held clock makes the wait fair) |
| 5 | three | three lengths; alignment needs all three tops |
| 6 | tight | three bells damp a little faster (0.019 vs 0.018), more lights |
| 7 | tighter | longer night, same three bells |
| 8 | eight | the end of main's campaign |
| 9 | ringUp | bells start near rest (start energy 0.16): ringing up a bell from small swings |
| 10 | handstroke | the second bell rings only on one side of its swing (handstroke/backstroke) |
| 11 | octave | lengths 4:1 give periods 2:1; tops meet every long swing; ring a chord (two tops within 0.32 s) |
| 12 | muffled | a leather muffle on the clapper: that bell damps 3.2× faster |
| 13 | rounds | change ringing's rounds: 1 2 3 in order |
| 14 | beam | two bells on one beam: energy flows at a rate ∝ sin(phase difference) (averaged coupled oscillators), so swing passes back and forth |
| 15 | gust | a gust is a horizontal impulse: change velocity, then read amplitude and phase back; leaves warn 1.2 s ahead |
| 16 | high | finite-amplitude pendulum: period grows about 1 + A²/16, so high swings are slower |
| 17 | hunt | plain hunt on three: swap the front pair, then the back pair; home after six rows |
| 18 | rope | the ringer shortens the third rope at 12 s (length × 0.55): that bell speeds up |
| 19 | triad | lengths 36:16:9 swing 2:3:4; all three tops within 0.6 s ring a triad |
| 20 | sympathy | sympathetic resonance: an unroped twin of the same length on the beam wakes when its energy passes a threshold |
| 21 | chain | three bells on one beam: the swing travels along it |
| 22 | heavy | a heavy tenor: each pull lifts it 0.55 as much |
| 23 | huygens | Huygens' clocks: bells on one frame pull into step (phase pull ∝ sin of the difference) |
| 24 | peal | plain hunt, then rounds, in the wind |

The careful timing bot clears every night on all 32 seeds (7.72–15.38 s). Delayed-response bot wins per night of 32, after: 32 31 29 29 26 27 27 26 · 24 20 21 21 19 16 16 15 · 15 15 14 13 9 8 8 8. Nights 1–8 before: see row 3 above. No night is lower than 2/32 and the bot clears fewer nights per chapter (bot claims).

### What else was added

- **The village plays your tune.** Each strike is one note of `kit/music.js` preset `bell` (`chime(rank)`: the longest bell is the lowest note) when music and sound are on; otherwise fixed C5/E5/G5. A bell voice is three partials. A won night replays the last 24 strikes with the gaps tightened (×0.5, 0.16–0.42 s) and lights windows in order. `music.js` was not edited.
- **Daily peal.** `?day=YYYY-MM-DD` or the UTC date → FNV seed (`dayNumber`) → one of eight three-bell ideas (`dailySpec`), the same on every phone. The result card offers Share: a 1080×1350 PNG drawn from SVG (the peal as dots by bell and time, the date and counts) through `kit/share.js` `shareImage` (the share sheet with the file, else a download of the picture); `kit/room.js` `shareLink` shares the text and URL when there is no picture.
- **English and Turkish** through `kit/i18n.js` words (`words.js`); `?lang=tr`. Catalog entry `tr: true`. Opened from `/small/` the menu and result cards carry a back link, and results reach the home through `kit/home.js`.
- **Chapters**: nights 1–8, 9–16, 17–24 on the menu; a chapter opens when its first night is reached.
- Play recording: the run summary adds `daily`, `chords`; a new event `daily-finished` and `share`.

### Storage

`night-bells:save` is unchanged in format (stars stay eight long), so an old save loads and the shared lab check fixture still passes. New keys: `night-bells:more` `{v:1, stars:[16]}` for nights 9–24; `night-bells:music` `'1'|'0'`; `night-bells:daily` `{v:1, day, plays, best, won, rings, together, misses, peal:[[bell, tenths]…]}`, reset when the day changes.

### Checks

- `bots.mjs`: 0 failed. Parity: with every new field absent the rules hash is `92c13613`, as on main. `--mutate` (apex, 17 failures), `--mutate=order` (1), `--mutate=hold` (3) each exit 1.
- `check.mjs` webkit and chromium: PASS. Changes made on purpose: (1) the accelerated winner skips a free bell, which has no rope and no apex to ring; (2) after night 8 the check taps Next into nights 9–24 instead of stopping, then checks the chapters; (3) a lost endless run is retried through `#next`, because `#retry` is now hidden on a loss; (4) a new block: daily peal in Turkish at 320×568 opened from the home (no screen scrolls, same seed for the same day and a different one for the next day, peal saved, picture 1080×1350, Share in Turkish, old save unchanged except `tries`, a run with `daily-finished`).
- A new assertion: with sound and music on, every strike's pitch comes from `song.chime` (`bellsState().voices`); breaking `song.chime` makes `check.mjs` fail on it (tried).
- `kit/check/phone.mjs lab/night-bells` and `small`: ok in both browsers. `npm test`: 73 pass.
- Frame cost (outside probe timing every requestAnimationFrame callback, careful play of night 8 to the end card, 390×844): branch WebKit p95 1 ms, Chromium p95 0.4 ms; one frame per run exceeds 8 ms in WebKit (10–14 ms) at the moment of winning. Main measured with the same probe has the same one-off spike (WebKit 9 ms; Chromium once 10.2 ms). Timing the parts: `finish()` takes about 1 ms; on the first end-card frame 10–17 ms fall inside `tower()` (pure canvas calls right after the end card's DOM changes); a 5–8 ms play-frame spike falls outside `draw()`. The cause is unresolved. **8 ms: not met on one frame per night in WebKit.**
- The Share picture and text both describe today's best peal (`night-bells:daily`), not necessarily the last run.
- At heights up to 620 px in portrait the menu darkens over the tower so its buttons stay readable; the tower art is mostly hidden there.
- 320×568: no screen scrolls in English or Turkish, menu, pause and result. Landscape (664×390): every menu button fits; the Turkish back link from the home sits 5 px below the fold and the card scrolls to it (the no-scroll rule is for portrait).

### Unverified

- The Turkish wording has not been read by a native speaker.
- Sound by ear: the bell voice, the music preset and the replayed tune.
- Real phones, one-thumb reach and human difficulty of nights 9–24; the bots prove solvability and the shape of the curve, not enjoyment.
- The home card at `/small/` still counts to 8 (`experiments/small/marks.js` `of: 8`, asserted '1 / 8' in `kit/check/pages.mjs`); not changed here.

## 2026-11-25 — the way back to the small games home

Already wired to the home. The way back and the recording notice and switch now follow the page's language when it changes (`lang` passed to `kit/home.js` and `kit/lab.js`). The home shows this game's progress out of the count in `experiments/small/catalog.js`, which `scripts/small-catalog.test.mjs` keeps equal to the game's own.

## 2026-11-26 — feel: timing words, haptics, a quieter menu

- **Timing words.** A strike near the top of the swing says "Perfect" (quality ≥ 0.7) or "Good" (≥ 0.35) above the bell, in the bell's colour with a dark outline, rising and fading over 0.7 s; from a combo of 3 it adds "×n". A strike at the window's edge says nothing. Quality is the sim's own `hit.quality`; the rules did not change. Under reduced motion the word stays still. Turkish: "Tam vaktinde", "İyi".
- **Haptics** through `navigator.vibrate` where the browser has it (Android; iOS Safari ignores it): a short tick per strike (longer for Perfect), a double pulse on together/chord/wake, a thud on a miss, a pattern on a won or lost night. Off with the sound switch and under reduced motion.
- **The menu.** The dashed swing arcs and apex rings are drawn only in play; behind the menu they cluttered the title and buttons.

Checks: `bots.mjs` 0 failed (rules untouched). `check.mjs` PASS on WebKit iPhone 13 and Chromium Pixel 7. A probe on Pixel 7 tapped the pad 260 ms into the ready window and captured "Perfect" above the bell. First minute (Pixel 7, empty storage): menu ready at ~0.1 s, one tap (Play) to the run start, night 1 in about 16 s of play; unchanged by this pass.

Not verified: how the vibration feels on a real Android phone (headless browsers have no motor); whether "Tam vaktinde" reads well to a native speaker.

## 2026-11-29: music louder

The owner heard no music in the small games. Measured offline (kit/music.js alone, calm mid-run mood, RMS above 300 Hz, where a phone speaker plays): Lantern's score at its volume 0.8 is -37.2 dB; this game's was -42.4 dB at volume 0.5. Volume is now 0.9, which puts it at about -37.3 dB, within 2 dB of Lantern's. The worst-case peak stays under 0.3. The effects are now relatively quieter against the bed than the earlier rule ("bed under a quarter of the quietest effect") allowed. Nobody has listened yet: check that the cues still cut through.

## Stable daily (2026-12-03)

Owner, 2026-12-03: "not changing the daily selection and data when adding new games". The daily peal draws from `DAILY_IDEAS` as counted by `IDEA_STEPS` in `sim.js` (8 ideas). A new idea goes at the end with a dated step. Rule and steps: `kit/daily.js`, AGENTS.md "Consistency for players"; checked by `scripts/stable-picks.test.mjs`.

## Review fixes (2026-12-07)

An automated review listed 23 findings. Each fix below was reproduced on main first, with a Node script for the rules and a Chromium page at 390 wide.

- Saves merge across tabs. A write keeps the more stars, the higher best and the larger try count from what is on disk. It keeps the other tab's sound and palette unless this tab changed them. Before, a Sound toggle in an old tab erased a Night 1 star won in another tab (on main the star read 0 after a reload; now 3).
- The daily record is merged with the latest one saved for the same day, and a win outranks any loss. On main, a 153-point loss replaced a 30-point win; now the win stays and plays still counts 2. A tab left open past its day (no `?day=` asked) no longer writes over the next day's record, and a record dated ahead of the clock does not block today's save. The saved best is now the best win's score, so it can go down when a win replaces a higher-scoring loss.
- The first-night hand stays until the first true strike (`manual`). On main, a miss or the X key remembered the hint for good.
- The burst word names the event: a harmony on the 2026-12-07 daily said CHORD and now says TOGETHER.
- Music switched on from Pause starts the song when play resumes. On main, no oscillators were created in 3 s; now 5 are.
- Gust leaves move the way the push swings the bell (Night 15 seed 4: a positive push moves the bell left).
- The finale rings the hunt once and then stays in rounds (`loop`, `orderAhead`), and the preview agrees. Before, strikes 19 to 30 read 123123213231.
- Rule fixes with a dated switch (`RULES_FROM` 2026-12-10). Dailies before that day keep their rules; the campaign and Endless take the fixes now. A full bar holds the clock on the step it fills, so a bar-filling last strike no longer loses on time. Chord windows count whole steps, so equal 72-step triads score alike.
- `bots.mjs --mutate*` loads again (imports made absolute); `--mutate=hold` removes both hold lines.

Deferred to beads: Night 18's rope change (it comes after the careful bot has already won), Night 20 waking without a strike on the twin, coupling that lets a bell's energy pass 1 (the chain daily uses it, so it needs a dated switch), a timing cue for blind players, the home preview's strike timing, rope lengths at narrow widths, the Endless curve, a separate haptics setting, and a stale share picture (not reproduced). The Today-link recording notice is in lab-7rr. The Small Games home findings were routed to the agent that owns the home.

## Tester features (2026-12-22, lab-5aqo, parent lab-l5i5)

From the agent playtest of 2026-12-15. Each claim was read against the code first; all four were still true.

- **Bells: Normal / Slow.** A setting through `kit/settings.js` (`bells`, default `normal`, new key `night-bells:set:bells`), a button beside the palettes on the menu. Slow gives the rules half the real time (`SLOW = .5`): `frame()` hands the fixed-step sim half of each frame's seconds, so `sim.js` and its outcomes are untouched. A run's speed is fixed at its start. `?labPace` (agent runs only, `kit/pause.js`) scales `performance.now()` for the whole page and cannot be switched by a player, so it was not reused; the two multiply.
- **A slow run is practice.** It writes none of `night-bells:save` (stars, best, tries), `:more`, `:daily` or `:hint`; sends no `level-complete`, `endless-finished` or `daily-finished` event; ends its lab record with outcome `practice` (summary `practice: true, won`), so the home counts no win (`hub:results` still gets a finished run, `last: 'practice'`, as a lost run does); and its start record carries `bells` and `pace`. The setting stays on until changed, so a `?daily=1` link opens a practice daily for a returning player who left it on Slow (the HUD and card say so). The HUD says SLOW · PRACTICE, the menu line and the result card say that nothing is saved. After a slow win the primary button is "Normal speed"; a loss at normal speed offers "Try slow bells".
- **The decay rule before the fail card.** Night 2, after its idea (9 to 19 s): "The arc is the bell's swing. Mistimed taps shrink it; if it runs out, the night ends." while the arcs pulse. On any night that can fade, a bell under 2.2 times the night's fade level has a red arc and the cue "Bell n is swinging low" (night 9 starts at .16 with fade .05, so it does not start red). Shown only; no rule reads it. Found while reading: at night 2's decay a bell needs about 115 s to fade untouched, so "swung too low" is nearly always mistimed taps (.055 each); the fail line now says so.
- **The card counts what the HUD counted.** A loss reads "2 / 28 lights · 5 rings, 6 mistimed · 0 together · 21.3 seconds": the HUD's own number first, then what made it. A win's line is as before.
- **The dot and Together.** Each pad has marks where the dot stands at the top of a swing (one mark on a handstroke bell). Night 1 says it after the first ring until the sixth. The first Together of a run has a line under the word. The pause card has "How the bells work" (closed until opened): dot, arc, Together, each with a small picture.
- Also fixed: the first check in `bots.mjs` threw before running (names `finish()` has used since December were missing from its sandbox); a timing word no longer runs off a narrow phone's edge.
- `scripts/night-bells.test.mjs` runs `main.js` without its imports, so `main.js` falls back to a stand-in when `settings` is absent. One line in that test (`settings` in its context) would remove the stand-in; scripts were out of this change's bounds.
- Checks: `check.mjs` block "Tester features" (lessons, low cue, HUD against card, legend, measured half speed, byte-for-byte keys after slow night, daily and Endless, fresh device, Turkish 320 x 568). Not verified: a person learning with the slow bells; whether .5 is the right speed (one value shipped; read the `bells` snapshots before adding more); Turkish by a native reader; WebKit (not installed on the Mac that ran the checks).
- Review round the same day (seven findings): the result card's buttons pass the speed they name to `start()` instead of rereading storage (another tab cannot turn Again into a scored run, or Normal speed into practice); a low bell's warning comes before the night's idea line (night 9 can fade at 4 s); practice leaves the Night 1 hint in place for a normal run (`rangSlow` only hides the hand); the practice line shows on the landscape menu when Slow is chosen; `bots.mjs` runs the page's own `setStar` on a three-star and an empty save, so a dropped call fails; `check.mjs` presses Again and Normal speed after a slow win and measures the next run's speed and what it saves.
- `?labPace` (agent runs only) was scored on main before this change and still is: stars, best and the daily are saved at any `labPace`, and the record's `labPace` field marks the run. "Normal speed" under `?labPace=0.5` is therefore a scored run on a slowed page clock, as Play was on main. Making agent-slowed runs unscored is a rule change for an owner call, not made here.
- Review round 2: one rule for every start. `shown` is the speed the page shows (menu button and practice line); it follows another tab through the `storage` event and a look at the key on `visibilitychange` / `pageshow`; every start (Play, Daily, Endless, a night tile, the card's buttons) passes its speed to `start()`. The run's record writes `bells` from the run's own speed, over the settings snapshot. The low-bell cue names the lowest of the low bells.
