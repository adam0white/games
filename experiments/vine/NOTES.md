# Night Vine

## 2026-11-24 · First glasshouse

The game opens on a potted vine in an engraved glasshouse. A moth flies from the lamp toward the first window. If the player waits, a hand taps the window. The first touch starts growth. A tap places the lamp, dragging moves it, and a quick flick across wood prunes that branch. A successful cut returns the lamp to its previous position. Arrow keys move the lamp. X cuts at the lamp.

The ten beds introduce window, fruit and flower goals. A tendril must catch a marked trellis arm before a bunch can ripen. Ripening needs the lamp nearby. Beds 6, 8 and 10 start with a mature lateral already shading flowers. A flower darkens, droops and shows a stress arc before it wilts. Cutting a fruiting branch costs its bunch. A bud at the cut can grow back. The result appears below the glass so the finished plant stays visible.

The endless arbour has a fresh seed per run, slower extension, successive beds and no timer. Each harvested bed adds one to the score. The device saves the best immediately. The pause card opens the arbour and previously unlocked beds. It also offers two print palettes, Vesper and Cobalt. Vesper is the default.

### Growth and controls

- The pure simulation advances at 30 Hz. Old wood keeps its position. The growing tip turns toward the lamp by at most 0.105 radians per tick. Every 11 units it lays down another internode. A seeded schedule opens lateral buds. Light at the tip controls growth speed. The renderer eases leaf expansion, draws the extending tip between nodes and sways the foliage independently of the simulation.
- An overhead leaf intercepts up to 72% of the light that reaches it. Overlapping leaves compound. Flower stress rises above 38% shade and falls below it. At 38% shade, the footer changes to a pruning cue. A full stress arc ends the bed. Each new fruit needs 1.35 seconds at full illumination after gripping its arm.
- A pruning gesture must travel at least 30 field units in at most 320 ms. The simulation cuts at every stem the stroke crosses and drops all disconnected descendants. On the opening bed, a touch within 36 units of the window places the lamp at its centre.
- Campaign extension has a base rate of 35 units/s. The arbour uses 19 units/s. The board is 360 × 480. The kit supplies pointer ownership, audio, pause, zoom, screens, hint and storage. The page loads the private feedback button. There is no play recorder. The device keys are `night-vine:save` (version, unlocked bed, campaign bed, best, sound and ink) and `night-vine:hint`.

### Seeded bot checks

The tending bot finished **240/240** campaign beds across 24 seeds. The table gives the slowest simulated finish for each bed.

| Bed | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Seconds | 8.00 | 10.00 | 8.13 | 10.70 | 11.60 | 12.07 | 10.27 | 13.80 | 14.97 | 16.20 |

- Holding the lamp at 25 points within a 28 × 28 square around the first window cleared **24/25** within 9.80 s. This tests the raw simulation without the opening touch assist. An untouched simulation stayed on bed 1 for 60 s.
- On beds 6, 8 and 10, the same lamp policy without pruning wilted the flowers **72/72** times. A test flick reduced shade from 0.99 to 0. A separate low cut removed 32 segments, dropped the fruit and released the tendril. The new shoot gripped again, ripened fruit and reached the window at 17.57 s.
- The arbour bot harvested **288/288** beds over 12 successive bed numbers and 24 seeds. Finishes ranged from 14.83 to 33.17 simulated seconds.
- Opposing lamps separated the primary tips by 94.77 units in 2.50 s. Replaying a seed and inputs reproduced the full vine. A different seed changed it. The normal suite exited 0. Reversing the horizontal light response in memory made `--mutate` exit 1 at the opposing-lamps assertion. No acceptance threshold changed.

### Reproduce

Run from the repository root. The phone check finds Playwright through `$PLAYWRIGHT` or `~/code/human-framework/node_modules`, serves the static page locally and writes images to `/private/tmp/night-r7-vine/check/` (before the promotion: `/private/tmp/night-r6-review/vine/check/`).

```sh
fnm exec --using=26.12.0 node experiments/vine/bots.mjs
fnm exec --using=26.12.0 node experiments/vine/bots.mjs --mutate
fnm exec --using=26.12.0 node experiments/vine/check.mjs
```

### Complete campaign through the page

A separate Chromium run used the phone viewport and a virtual browser clock. It opened bed 1 with empty storage and completed all ten built-in campaign seeds through the page controls. It intentionally let bed 6 wilt, replanted it and pruned on the retry. The ten winning simulation times were **8.00, 10.70, 8.13, 11.10, 13.00, 13.30, 11.57, 15.17, 15.40 and 17.90 s**. Completing bed 10 opened the arbour. Reload restored the tenth campaign bed. The loss and final harvest were both inspected.

### Phone checks

Both headless profiles exercised one trusted opening tap, the first harvest, pruning, blur pause, resume, palette and sound settings. The WebKit check used a mouse flick for the cut. Chromium used touch for the cut. Both retained an arbour best of 1 after reload. The shared kit self-test also passed on both profiles before and after implementation.

| Phone profile | Bed 1 wall / sim s | Nodes at window | First fruit / bed 2 win, sim s | Nodes severed by flick | Flower shade before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebKit iPhone 13 | 8.984 / 8.000 | 47 | 4.133 / 10.033 | 20 | 0.4932 → 0 |
| Chromium Pixel 7 | 8.960 / 8.000 | 47 | 4.067 / 10.033 | 20 | 0.4713 → 0 |

Each profile reported 0 browser errors, 0 external requests and 0 telemetry requests. The two-profile check exited 0. All 14 phone-check screenshots were inspected. On a separate Chromium opening, the delayed tap cue landed 2.08 CSS pixels from the window centre. An off-centre touch 32 field units to its right completed that bed in 8.00 simulated seconds.

Unaided first-time play by a stranger, physical-phone performance and sound by ear remain unverified.

## 2026-11-24 · First-play review

- The opening explicitly asks for a tap on the lit window. The first fruit bed names the marked trellis arm as the next place to tap. The delayed hand still points at the target.
- A held contact at field coordinates (230, 390) moved the lamp to (12, 425) when the viewport rotated, although the finger stayed still. The game now discards movement and release from a gesture if the glass moves or resizes by more than 1 CSS px. The phone check holds a contact through rotation and through a same-size horizontal shift, then checks the lamp and cut count.
- Opening the bed picker in landscape used 525.53 CSS px of height and put the sound button's bottom at y=512.53 on both profiles. A two-column pause card now uses 318.39 CSS px. The sound button ends at y=334.19 on the 390 px viewport and y=345.19 on the 412 px viewport. All ten bed slots, settings and pause actions fit without scrolling.
- With the private feedback key present, the feedback link covered 15 × 34 CSS px of the iPhone pause button. Moving the link from y=62 to y=8 eliminated the overlap. The header, glass and pause actions cleared the link in both orientations, as did the landscape result button. The window remained tappable.

Fresh-storage play on both browsers used trusted touch taps, trusted Chromium touch drags and trusted WebKit mouse drags. Both runs paused, replanted, reloaded during growth, navigated away and used browser Back, rotated during growth, and recovered from a wilted bed 6. Back navigation and reload in these headless runs replanted the saved bed. A separate check dispatched blur and verified that the game paused. The first complete real-time pass reached the bed 10 harvest and its arbour button on both profiles.

| Profile | Simulated clear seconds, beds 1–10 | Measured animation callbacks | Callback p95 / maximum (ms) | Interval p95 / maximum (ms) |
| --- | --- | ---: | ---: | ---: |
| WebKit iPhone 13 | 8.00, 10.03, 8.13, 10.80, 11.77, 12.27, 10.43, 13.93, 15.00, 16.10 | 9,841 | 1.0 / 15.0 | 15.0 / 137.0 |
| Chromium Pixel 7 | 8.00, 10.17, 8.13, 10.73, 11.70, 12.87, 10.33, 13.93, 15.20, 16.43 | 8,413 | 0.5 / 26.4 | 16.7 / 83.3 |

The timing probe wrapped animation callbacks during the headless review, including screenshot captures and concurrent browser checks. Both campaigns reported zero page errors. All 20 fruit-target orders across the six multi-arm fixed campaign beds also cleared in isolated simulation. The intact bots cleared 240/240 campaign beds and 288/288 arbour beds. The reversed-light mutation exited 1. No acceptance threshold changed.

After the fixes, both profiles cleared all ten beds again. The final bed took 16.23 s on WebKit and 18.33 s on Chromium. WebKit recorded 10,324 callbacks at 1.0 ms p95 and 7.0 ms maximum. Chromium recorded 8,967 at 0.6 ms p95 and 5.5 ms maximum. The p95 callback intervals were 20.0 and 16.8 ms. Maximum intervals were 184.0 and 3,066.5 ms during the concurrent headless runs. An earlier concurrent Chromium run missed a bed 6 flick and timed out. The repeated run cleared beds 6, 8 and 10 with one flick each. The causes of the missed flick and long callback interval remain unresolved.

The updated phone check exited 0 on both profiles. The opening took 8.00 simulated seconds on each, with 8.960 s wall time on WebKit and 14.618 s on Chromium. Bed 2 finished at 10.033 and 10.100 simulated seconds respectively. Each cut detached 25 nodes and brought flower shade from 0.52673 and 0.53549 to zero. Both retained an arbour best of 1 after reload and reported zero browser errors, external requests and telemetry requests.

Screenshots are under `/private/tmp/night-r6-review/vine/`. The reviewed images include the opening and its delayed cue, both orientations, the open bed picker with the feedback link, reload and browser Back, wilt and retry, pruning and the final harvest. Physical-device rotation, OS backgrounding, audio by ear and unaided play by a new person remain unverified.

## 2026-11-24 · Promoted to /vine/

The lab page moved from `experiments/lab/night-vine/` to `experiments/vine/` and is served at `/vine/` as Night Vine. `/lab/night-vine/` is now a small redirect that keeps the query string and hash. The device keys did not change: `night-vine:save` and `night-vine:hint`.

### What changed

- **Teaching without words.** The instruction sentence under the glass and the help sentence on the pause card are gone. The footer shows a short goal label ("To the window", "Ripen the grapes", "Cut the shade") and a row of pictures: one bunch per fruit arm (filled when ripe), an arrow, the window (lit when reached), and the flowers (red when shaded). The pause card shows two picture rows: tap → lamp → vine, and flick → scissors → flower.
- **A moving finger for every rule.** The kit first-time hint still points at the window on bed 1. After that the game draws its own finger on the canvas. The finger comes from `cue(s)` in `sim.js`, a pure function. It taps the next unripe arm after 4 s without input; before the window is reached it taps the window. It draws a flick across a stem after 1 s of flower shade over 0.3. The flick is chosen by `previewCut`, which tries a cut without changing the bed and keeps the smallest cut that clears the shade without losing fruit. Reduced motion shows a still hand. The finger is the game's own, not a new `kit/hint.js` kind, because the kit hint runs once and adding kinds would change a shared file.
- **Turkish.** `words.js` holds en and tr tables for `kit/i18n.js`. A language button sits in the header and on the pause card; `?lang=tr` works. The title is "Gece Asması"; a bed is "Saksı" and the glasshouse "Sera".
- **Recording.** `kit/lab.js` with slug `vine`. There is no menu, so the unstarted bed is the pre-play screen: the notice sits under the goal until the first touch. The toggle is on the pause card. Each bed starts a run with level, endless, seed and language. It ends with the outcome and time, cuts, ripe and arm counts, node count and score. Events: `touch`, `cut` (position, whether it followed the finger, shade), `cue` (kind), `grip`, `ripe`, `window`, `language`.
- **End of bed.** A win sends light from the window and sparkles up the vine for 1.2 s before the result card; bed 10 adds falling petals. A loss dims the glass for 0.85 s, then the result card shows the scissors and "Cut the shade".
- **Layout.** The language button made the header wrap and the page overflowed by 87 px on a 390 px phone. The sprig is now hidden below 440 px, the title does not wrap and the glass has a 208 px height budget. The page height equals the viewport on iPhone 13 and Pixel 7 in both languages. In landscape the Turkish recording notice ended 26 px below the viewport; the left column now puts the header at the top (`grid-template-rows:auto 1fr` instead of `1fr 1fr`) and the goal label is 22 px there.
- **Notice on every unstarted bed.** The recording notice shows under the goal on every bed until its first touch, not only on the first. The game has no menu, so this keeps the notice in front of any bed a player opens from a link or a reload. The notice wording is the kit's (`kit/lab.js` `NOTICE`); the Turkish follows Follow Me's and names the pause card by its title, "Mola".
- **Shared checks.** The phone-check entry moved from `kit/check/lab-pages.mjs` to `kit/check/pages.mjs` under `vine`. `games.json` lists `vine` as fresh.

### Bots (`bots.mjs`, 60 fresh seeds plus the page seed per bed)

- Careful bot (acts on the cue at once): 100% on all ten beds. The 85% wall line was never crossed, so nothing was retuned. All three bots read the same `cue()` the page draws, so these numbers show the finger is enough to win; they are not an independent measure of difficulty. The older campaign line in the same run (24 wins per bed, scripted marks) is independent of the cue.
- Clumsy bot (reads the cue 150 ms late, at most one input per 0.6 s, 15% of inputs wrong: a tap 90 units off or a flick that only moves the lamp): 100, 100, 100, 100, 100, 100, 98, 100, 100, 100%. The check requires 85% on beds 1–3.
- Naive bot (acts only when the page would show the finger, plus 1 s reaction; after a kind of cue has worked once it acts on that kind after 1 s): 100% on all beds. On the page seeds in order it reached bed 10 of 10 with one try per bed. With the tap cue delayed to 400 s it scored 0% and the reach check failed, so the check depends on the finger.
- Time to wilt with no cut: bed 6 8.03 s, bed 8 8.23 s, bed 10 8.63 s.
- `--mutate` exits 1.

### Page checks

- `check.mjs` passed on WebKit iPhone 13 and Chromium Pixel 7. It now intercepts the lab endpoint and never reaches it. It checks: nothing is sent before bed 1 ends; after bed 1 one `run` record for `vine` with outcome won, level 1 and a `window` event; the tap finger points at arm 0 on bed 2 after idling; a flick along the shown flick cue on bed 3 clears the shade (0.497 → 0 on WebKit); after the toggle is switched off nothing is sent and only `hf-lab-recording-off` remains. A Turkish run opens `/lab/night-vine/?lang=tr`, follows the redirect, and finds no English on the opening, the pause card with the bed picker open, and the first result; the language button switches back to English and sets `?lang=en`.
- `kit/check/phone.mjs vine` passed on WebKit and Chromium.
- A separate throwaway run (`/private/tmp/night-r7-vine/extra.mjs`, outside the repo) on both profiles and in both languages: bed 6 with no cut wilted at 8.03 s, the loss card showed "The flowers wilted" / "Çiçekler soldu" and its button replanted bed 6; bed 10, played by following only the page's finger (5 inputs, 1 cut), was won at 25.97 s on WebKit and 26.23–26.30 s on Chromium, showed "The glasshouse blooms" / "Sera çiçek açtı", and its button opened the endless arbour. In landscape before the first touch and on the pause card with the bed picker open, every button, the goal and the notice were inside the viewport and nothing scrolled. No English on the Turkish loss, final and landscape pause cards. Zero page errors; nothing reached the lab endpoint.
- Screenshots looked at. English: opening, tap cue, flick cue, landscape board, landscape pause card, results, loss and win beats. Turkish: opening (both profiles), portrait pause card, first result, landscape opening, landscape pause card, loss card, final card. Not captured in Turkish: the tap and flick cues (the finger has no words).

### Not verified

- `words.js` and `experiments/lab/night-vine/index.html` are new, untracked files. They must be added with the move, or `/vine/` fails at import and the old address stops redirecting.

- No person has played this version, and no native Turkish speaker has read the Turkish.
- Real phones, audio by ear, and the real flick classifier (30 units in 320 ms): the bots act on the simulation, not through the page's gesture code.
- Bed 6 leaves about 8 s before the first wilt. A first-time player may need a retry there; the bots cannot show that.
- The naive bot assumes a person copies a shown flick within 1 s.
- Production recording: the server accepts only listed games. `vine` must be added to `LAB_PROTOTYPES` in human-framework `apps/site/src/lab/games.ts` and deployed; until then every send is refused.

## 2026-11-24 — Music (kit/music.js)

The owner moved Lantern's music into the kit for this game. Night Vine now has a score made in code that the gardener plays.

**Preset: `flute`.** The kit describes it as "a garden": slow attack, a small vibrato, 80 a minute, key of G. Night Vine is a night glasshouse, so the score starts in minor chords and turns major once four fifths of the bed's steps are done (`turn` 0.8), as the window comes into reach. No kit change; the preset is used as it is (`song.js`, `SONG`).

**Mapping (`song.js`; the page and `bots.mjs` both import it; `sim.js` is unchanged and never calls it):**
- progress: the bed's own steps (tendrils caught, bunches ripe, the window) out of all of them (2 × arms + 1).
- danger: the most stressed flower (0 to 1); the heartbeat starts above 0.15.
- light: 1 − that stress; the thin high note sounds when a flower is about to wilt (stress above 0.72).
- Notes: a tendril catching an eye, a bunch ripening, the window reached, and a cut that takes wood each play the next note of the bed's tune. These steps had no sound before, so with Music off they stay silent; the cut keeps its own snip sound either way.
- A miss: a cut that drops a held tendril (and its bunch) plays no note, and the streak ends (`miss()`).
- A blow: a wilted flower (`hit()`); the bed ends there.
- `on`: Music on, Sound on, the bed in play, started and growing, not paused. Each bed starts its own tune from its seed when the song first hears it.
- Measured rates (scratch script, the finger-following gardener, 100 beds, 19.2 minutes): tendrils 8.3, bunches 8.3, windows 5.2, cuts 2.3 a minute; a bed takes about 11 s, so about four or five notes a bed. This is a sparse melody, by design: a note is something the gardener did.

**Switch.** "Music on / Music off" (Turkish "Müzik açık / Müzik kapalı") on the pause card's settings row, between Sound and the language button. Its own key `night-vine:music`, `'0'` when off; on when the key is missing. The save `night-vine:save` is unchanged. On the 390 px card the four settings buttons wrap to two lines each (screenshot looked at); Turkish passes `check.mjs`'s overflow check.

**Levels** (rendered offline in headless Chromium, peaks of the score alone at volume 1, after a 6 s fade-in): bed peak 0.154, RMS 0.024; one melody note 0.083; heartbeat at full danger 0.165; the kit's worst case 0.292. The game's own sounds (the kit's tone peak is its volume): first touch 0.035, cut noise about 0.040 peak (rendered), wilt 0.06, win 0.085 + 0.045. Criterion written before choosing: (1) bed RMS at most a quarter of the quietest regular sound (0.035); (2) a melody note within half to twice the first-touch tone, the nearest in-play tone (the steps had none); (3) worst case plus the loudest sound under 0.9. Volume 0.3: bed RMS 0.0073 (≤ 0.0088), bed peak 0.046, a melody note 0.025 (in 0.018 to 0.07), worst case 0.088 + 0.13 = 0.22. When the tune's queue is full (four notes waiting) a chord pitch plays at 0.03 instead.

**Checks.**
- `node bots.mjs music`: 240 beds (10 beds × 6 seeds × 4 gardeners: finger-following, a quarter of inputs random, three fifths random, lamp left on the window with no cuts), 130 minutes: 1139 tune notes (8.8 a minute; the random gardeners make long beds), 176 with no note (four waiting), 173 dropped tendrils (missed notes), 18 wilts (blows), 827 heartbeat pulses, 18 high notes; latest note 275 ms after its moment; 0 failures. Claims: one note for each step and cut and none otherwise; a dropped tendril plays no note and is a miss; a wilt is a blow; every note on the grid, in its chord and in the tune's order (`kit/check/music-claims.mjs`); heartbeat only above 0.15 stress, high note only with a flower about to wilt; major chords only past four fifths; a twin bed with no music ends identical (JSON equal).
- `node bots.mjs music --mutate` exits 1: a cut that drops a tendril still playing (270 failures) and notes on a clock (15277 failures) are both caught.
- `node bots.mjs` exits 0 (the music claims now run at its end too); `node bots.mjs --mutate` still fails as before (exit 1, "tips bend toward opposing lamps").
- `phone.mjs vine` passes on WebKit iPhone 13 and Chromium Pixel 7 (both sections): Music on at first, the score scheduling during a bed, the switch off on the pause card saved as `'0'`, nothing scheduled after resuming with it off, off kept after a reload; old saves kept.
- `check.mjs` passes on both phones (English and Turkish).

**Not verified.** Nobody has listened; all of this was measured, not heard. Things to listen for: whether a note on each tendril, bunch and window feels like the gardener playing (or like random chimes); whether a cut's note sits well on top of the snip; whether the heartbeat under a shaded flower helps or nags (it starts early, at 0.15 stress); whether the high note before a wilt is noticed; whether the flute's vibrato is pleasant on a phone speaker; whether the music at 0.3 hides the first-touch tone. The music is quiet on purpose; a phone speaker may lose the bass.

## 2026-11-28 · A night that ends, bindweed, frost, stars (hub-vine)

Asked for: before the game joins the small games, make it a game with a real decision. The review question was "is there a real decision, or does the vine win on its own".

### What a new player decided in the first minute, before this change

Played in a real browser (Chromium, 390x844) and with scripted players on the old rules:

- The vine grew toward the lamp from any distance. One tap on the window won bed 1; the bed-1 tap even snapped to the window. Tapping each marked arm, then the window, won every bed.
- Nothing could be lost on beds 1 to 5. A player who never touched stayed on a still screen for ever. Only beds 6, 8 and 10 could wilt.
- The finger showed every move, so following it was the whole game. The old bots proved the game could be finished, not that a choice mattered.
- Decisions in the first minute: none. The vine won on its own.
- Play records for 23 to 29 November, people only: one run, which ended on the first screen with no game event. Nobody has played past the first screen.

### What changed

Rules (sim.js):

- **The lamp leads.** A tip grows only inside the lamp's pool of light: full inside 66 units, nothing past 118 (drawn as the dashed ring). The lamp has to be carried ahead of the vine the whole way. A lamp parked on the goal lights nothing.
- **The night ends.** Each bed has a night of `slack × par` seconds, where par is the route length at the plant's speed plus ripening time. The moon walks along the shelf to dawn. Dawn loses the bed.
- **Bindweed** (bed 3 on) roots at the edge and runs for the window. It takes free trellis eyes on the way. It runs faster in lamplight, so where the lamp stands feeds it. A flick cuts it back; it rests, then regrows from the cut. Each cut makes it 1.22 times faster with a shorter rest, up to 3 times. Bindweed at the window loses the bed.
- **Frost panes** (bed 6 on) slow a tip to a fifth unless the lamp is within 32 units of it. Ivy ignores frost; bindweed does not.
- **Three plants**: grape (35 units/s), jasmine (47, turns slowly, small leaves), ivy (29, turns sharply, big leaves, hardy).
- **Stars**: one for the window; two with every bunch ripe and every flower alive; three with those before the moon's mark. A wilted flower no longer ends the bed, it costs the stars. **Two stars open the next bed** and count an arbour span; one star offers the same bed again and says why.
- **Fifteen beds**, an endless arbour that ends at the first lost span, and tonight's glasshouse (one generated bed a day, the same for everyone on that date). Generated beds are offered only if the skilled gardener takes two stars on them (`fairSeed`).
- One gradient (`CURVE`, kit/curve.js, half 3) drives the night's slack 2.4 → 1.12 (floor 1.08), bindweed speed 0.6 → 0.9 of 35 units/s, its speed in the dark 0.42 → 0.56 of that, its rest 3.2 → 1.5 s (floor 0.9 s) and wilting 11 → 5.5 s (floor 5 s). Beds read progress `level − 1`, the arbour `span + 1`, the daily bed 9.

Page:

- Opening: within 0.7 s the bed's finger drags from the tip toward the window. The first touch moves the lamp, plays a tone and the vine grows at once. The recording notice now keeps its room when it leaves, so the bed no longer moves under the first drag (before, the book re-centred by 44 px and a first drag was dropped).
- A press anywhere beside the bed is answered: the bed pulses, a tone plays and the finger starts again. Before the first touch it is recorded as `beside`.
- The bed-1 window snap is gone. The moth is gone; the finger replaced it.
- The footer names the next thing: lead the lamp, cut the bindweed, warm the frost, ripen, window.
- Feedback through kit/fx.js: lamp tone, a pluck per new internode (pitch rises with height), sparks at a lit tip, a grey drooping bud out of the light, falling leaves and a shake on a cut, bindweed reddening as it angers, grip, ripe burst, choke, frost crackle, the glass paling toward dawn, star pops.
- Result card: stars, and one line that says why the bed was lost or which star is missing.

Options (kit/settings.js, recorded on every run):

| Option | Values | Default | Why the default |
| --- | --- | --- | --- |
| Night (`pace`) | brisk, calm | brisk | calm multiplies the night by 1.3 and bindweed speed by 0.85; brisk is the tuned game |
| Finger (`guide`) | teach, always, off | teach | teach shows the finger on beds 1 to 7 until each is won once, on the first bed of a player with no stars yet (an older save opens as high as bed 10), and anywhere after 8 s with nothing growing |

Ink, sound and music stay in the save and are reported with `track()`.

Saves: `night-vine:save` keeps its format and its numbers stay within beds 1 to 10, so the page before this change still reads it. `night-vine:garden` (new) holds `{ v, unlocked 1..15, level, stars: { bed: 1..3 }, daily: { date, stars } }`. Settings live under `vine:set:pace` and `vine:set:guide`.

Small games home: `home(lab('vine'), { slug: 'vine', back: ['#pause .pause-actions', '#result'], lang })`. With `?from=small` the pause card and the result card carry the link back; a won bed is written to `hub:results` as a win.

### Reproduce

```sh
fnm exec --using=26.12.0 -- node experiments/vine/bots.mjs                 # every row of the table below; prints "bots ok"
fnm exec --using=26.12.0 -- node experiments/vine/bots.mjs --mutate        # light everywhere: must exit 1
fnm exec --using=26.12.0 -- node experiments/vine/bots.mjs music --mutate  # must exit 1
fnm exec --using=26.12.0 -- node experiments/vine/measure.mjs skilled,casual,cutter:guard=999 12 [--off=light|weed|dawn|anger] [--pace=calm] [--mode=endless|daily]
PLAYWRIGHT=~/code/human-framework/node_modules fnm exec --using=26.12.0 -- node experiments/vine/check.mjs [webkit] [--shots=dir] [--beds=1,3,6]
PLAYWRIGHT=~/code/human-framework/node_modules fnm exec --using=26.12.0 -- node experiments/kit/check/phone.mjs vine
```

check.mjs plays through the mouse in real time. Run it alone: on a loaded machine its quick drags arrive slower than the 320 ms a cut allows and the page, correctly, reads them as lamp moves.

### Pass lines, written before each slice, and what was measured

Scripted gardeners (gardener.js) use the player's two inputs and never read the finger (`cue`). 12 seeds a bed, brisk night. `node experiments/vine/bots.mjs` asserts every row.

| Pass line | Measured |
| --- | --- |
| Idle wins nothing, any mode, either pace | 0 of 12 on all 15 beds; ends dawn or choked. Arbour and daily: 0 |
| One tap on the window wins nothing, bed 1 included | 0 of 12 on all 15 beds |
| Lamp parked on each goal wins nothing | 0 of 12 on all 15 beds |
| Skilled wins every bed, ≥ 2.5 stars, first window ≤ 20 s | 12 of 12 on all 15; bed 1 in 6.5 s; beds take 6 to 19 s of nights of 16 to 34 s |
| Never cutting loses every bed with bindweed | 0 of 12 on beds 3, 5, 7 to 15; 12 of 12 on beds 1, 2, 4, 6 |
| Cutting at once, always, loses the beds with two roots | 0 of 12 on beds 9, 13, 14, 15 (41 to 61 cuts, dawn). With the anger rule off: 12 of 12. So the measure can fail |
| A dash for the window earns one star and opens nothing | 12 of 12 wins, 1.0 star, 0 of 12 open the next bed on every bed with grapes. Without a single cut the dash still reaches the window on beds 7, 9 and 11 to 15 in about 7 s; it opens nothing there either |
| Lamplight feeding bindweed changes outcomes | never-cutter wins 48 bed-plays of 180 with the rule and 77 with it off (beds 3 and 11 turn from 0 to 12 of 12, bed 12 from 0 to 5) |
| Ignoring frost costs more than 1 s | beds 6, 12, 15 lost to dawn; beds 8 and 13 cost 5.0 and 5.8 s |
| Casual gardener (input every 0.55 s, 1 in 8 off target): ≥ 10 of 12 on beds 1 to 10, ≥ 6 of 12 after | 12 12 12 12 12 12 12 10 12 10 · 9 10 8 11 7; opens the next bed 12 12 12 12 12 12 12 10 12 10 9 10 8 11 6; stars fall to 1.3 on bed 15. Long night: 12 on beds 1 to 11, then 11 10 12 11 |
| Something new by bed 3 | bindweed 3, flower under a bough 4, frost 6, jasmine 7, two roots 9, ivy 10 |
| Gradient sound to progress 400, both paces; floors hold | `CURVE.problems()` empty |
| Generated beds fair | skilled takes two stars on 84 of 84 offered arbour spans; casual arbour wins per span 12 12 12 12 11 4 4 3 5 5 3 4 2 4; daily: casual 5 of 12 |
| Following only the finger wins beds 1 to 7 | yes (this found a bug: the finger stopped 18 units short of the window on bed 4) |
| Mutations | `bots.mjs --mutate` (light everywhere) exits 1; `bots.mjs music --mutate` exits 1 |

Cutting late: a gardener who waits until the bindweed is 45 units from the window still wins every bed. At 25 units it loses 5 to 11 of 12 on beds 3, 5, 8, 9, 12, 13 and 15. So the cut has a window: too early and too often runs the night out, too late loses the window.

### Real browser (check.mjs, Chromium, mouse input in real time; phone.mjs on WebKit and Chromium)

- 320x568, 390x844, 393x695, 768x1024, 1280x720: the opening, the first touch, bed 1 won within 20 s, the result card and the pause card fit with no page scroll. Screenshots of each were looked at. Found and fixed this way: the page scrolled 11 px at 320x568 and 21 px at 1280x720, the pause card was wider than a 320 px screen, the bed label ran under the language button at 320 px, the result card scrolled 4 px at 393x695.
- One tap on the window, then nothing: the tap is answered (tone, pulse, finger), dawn at 20.7 s, nothing unlocked. A page nobody touches waits: the night starts on the first touch, so an untouched page earns nothing and loses nothing.
- A slow drag carries the lamp and cuts nothing; a quick drag across the player's own stem dropped 22 pieces (the accidental cut is real and is the cost of the gesture).
- Skilled gardener through the mouse: all 15 beds, three stars each on the first try, 6 to 19 s a bed. (The check may replant a bed twice if it misses two stars, because mouse input arrives late on a busy machine. Earlier runs needed that on beds 14 and 15; the cause turned out to be bed 15's planted seed, below, not the machine.) Never cutting through the mouse: bed 3 choked at 5.9 s. The dash on bed 2: window reached, one star, bed 3 stays shut, the card offers the same bed. One star on bed 15 shows the plain card and the same bed, not the finished card. One star in the arbour is not counted and the card says a bed counts with two stars.
- A press on the page around the book and one on the footer are each answered and recorded as `beside` and do not start the night; the pause button, the pause card and the glass do not count as beside.
- One won run reached a stand-in recorder (kit/check/lab-record.mjs), marked as an agent run, with `pace` and `guide` on it.
- Pause freezes the night; leaving the page pauses; turning the phone to 844x390 and back keeps taps on target.
- An older save (unlocked 10) opens on bed 10, wins it, and the old key still says 10 while the new key holds bed 11 and the stars; all of it survives a reload. Found and fixed this way: the new key's bed was overwritten by the old key's on every load.
- `?from=small` shows the link on the pause and result cards; without it there is none; a win is written to `hub:results`.
- Turkish board, pause and result cards match the table. No console error in any of it.
- `check.mjs webkit --beds=1,3,6`: the same sections pass on WebKit with beds 1, 3 and 6.
- `phone.mjs vine`: ok on WebKit and Chromium, vine and hint.
- `node --test scripts/*.test.mjs` in this sparse clone: 136 of 140 pass. The 4 that fail are about `games/` suites and deploy entries (two stop on a missing `games/rope` file; the clone holds no `games/`). None reads `experiments/vine`. Not compared against a full checkout.

### Review (Codex, one lens: is there a real decision, or does the vine win on its own)

Ran on 1281167c..05057c8a. Findings and what was done:

- One star opened the same next bed as three, and a dash with no cut at all won beds 7, 9 and 11 to 15 in about 7 s, so grapes, flowers and bindweed could all be ignored on the way through. Confirmed with `measure.mjs dasher:cuts=0`. Fixed: two stars open the next bed and count an arbour span. bots.mjs asserts the dash opens nothing; check.mjs plays the dash on bed 2 by mouse.
- A tap on the bright window started the night and grew nothing, with no answer for 2.2 s. Fixed: a lamp set down where it lights no tip gets a low tone, a pulse of the frame and the finger at once. The night still starts on the first touch (the shared phone check and the first-time hand rely on that); bed 1's night is 21 s against 6.5 s of route.
- The demonstrated flick took 418 ms; a cut allows 320 ms. Fixed: the demonstration crosses in 266 ms.
- The flick finger kept its place when the bindweed to cut changed from one root to the other. Fixed: the finger's key includes where it points.
- A frost pane looked thawed when the lamp was near the pane's centre; the rule measures from the tip. Fixed: the pane is drawn thawed only when every tip inside it has the lamp within 32 units.
- Left as it is: on bed 1 the first-time hand (kit/hint.js, 3.1 s) is a tap at a fixed spot; a player who copies only that gets about 2 s of growth, then the finger shows the carry.

### The beds as planted

The page plants each numbered bed with one seed (growth noise; the layout is fixed). The gardener rows above use seeds 1 to 12, so they did not play the fifteen beds a player meets. The mouse check found it: on bed 15's page seed the skilled gardener lost a flower every time, in the simulation too. `sim.js bedSeed` now holds a searched seed per bed and `bots.mjs` holds each to a line: skilled takes three stars at an input every 0.2, 0.3 and 0.45 s on both nights; casual opens the next bed 12 12 12 12 11 12 11 11 12 12 12 10 7 12 9 times of 12; idle and the dash open nothing.

Two stars to open the next bed is a rule decided here, not a setting. The casual numbers above are the evidence that it does not close the game; no person has confirmed it. A one-star win is still recorded as outcome `won` (with `stars: 1`) and written to `hub:results` as a win.

### Tried and dropped

- Anger ×1.14 capped at 1.7: cutting the bindweed at its root every time it moved still won every bed with three stars. Raised to ×1.22 capped at 3, and the rest divides by anger.
- Bindweed keeping 14% of its speed in the dark: it never arrived; never cutting won. Now 42% rising to 56%.
- A third star for speed alone: the window dash took two stars without a single grape. The third star now needs the second.
- Wilting ends the bed: with a night that ends as well, two ways to lose in the first beds read as noise. A dead flower costs stars.
- Frost thawed by a lamp within 50 units: the normal lead of 56 units already thawed it and ignoring frost cost 0.3 s. Now 32 units, and the frost panes sit on the last leg of beds 6, 12 and 15.
- Bindweed roots far from the window on beds 8, 10 and 12 (more than 230 units): never cutting won them. Moved to within 110 to 140 units.
- Bed 14's flower directly under a trellis eye: the skilled gardener lost it 5 times in 12 with no cut that saved both. Moved the flower.
- Bindweed speed limit 1.05 with a 1.2 s rest: the casual gardener won 0 of 12 on beds 13 and 15 and 1 of 12 in the arbour from span 6. Now 0.9 and 1.5 s.
- Hiding the recording notice on the first touch: the book re-centred and the drag was dropped.

### Not verified

- No person has played these rules. Every number above is a scripted player. The casual gardener is a model (0.55 s between inputs, 1 in 8 off target), not a measured person.
- Sound was triggered and logged, not heard.
- Phone hardware: checked in Playwright's Chromium and WebKit with touch emulation, not on a device.

## 2026-11-29: music louder

The owner heard no music in the small games. Measured offline (kit/music.js alone, calm mid-run mood, RMS above 300 Hz, where a phone speaker plays): Lantern's score at its volume 0.8 is -37.2 dB; this game's was -45.7 dB at volume 0.3. Volume is now 0.8, which puts it at about -37.3 dB, within 2 dB of Lantern's. The worst-case peak stays under 0.3. The effects are now relatively quieter against the bed than the earlier rule ("bed under a quarter of the quietest effect") allowed. Nobody has listened yet: check that the cues still cut through.

## 2026-12-03: the daily bed must also pass the casual gardener

The owner called the daily bed impossible: the bindweed reaches the window before the vine can. Measured: on the bed of 2026-12-03 uncut bindweed chokes the window at 4 to 7 s (par 16.4 s); the skilled gardener takes three stars, the casual gardener wins 0 of 12. Over 40 daily beds the casual gardener won 0 of 6 on 13. `fairSeed` asked only the skilled gardener. From local date 2026-12-04 (`DAILY_FAIR_FROM`) the daily bed must also give the casual gardener 3 wins of 4 at the brisk pace (`DAILY_CASUAL`, `dailyBedSeed`). On 60 days, with 10 fresh casual runs each: no day under 2 wins, 45 days at 7 or more. Picking the bed took at most 283 ms in Node. Earlier dates keep their bed. Not changed: the bindweed's speed in the daily (progress 9) and the teaching of the cut.

## 2026-12-08 · Bindweed rest after a cut

The pause menu offers a minimum rest of 0.9 s after each cut. Standard regrowth remains the default. On bed 15 the first cut buys 1.475 s in both settings. After six cuts the rest is 0.60 s on Standard and 0.90 s with the minimum. On beds 9, 13, 14 and 15, cutting as soon as a shoot can be cut won 0/12 on each bed before the change. It still wins 0/12 on Standard and wins 12/12 on each with the minimum (`bots.mjs`). The skilled gardener earned three stars in all 90 runs on each setting across 15 planted beds, two paces and three reaction speeds.

The choice takes effect when a bed starts. The daily uses Standard through the local glasshouse dated 2026-12-11. The option opens on the 2026-12-12 glasshouse, after 2026-12-11 00:00 UTC in every time zone. Both settings draw the same bed. A run records its effective rest setting.

## 2026-12-14 — bindweed is named before it grows; the third-star line reads whole (lab-n60o)

A blind playtest lost bed 3 four times; only the loss card explained bindweed. Before the first touch of a bed with bindweed that has no star yet, the goal line now says "Bindweed grows here. Flick across it" with the bindweed picture. The third-star line read as cut off ("...before the moon passes its star for the third"); it now starts "For the third star, ...". Checked against the session's lab record: the night starts at the first touch, not at page load (first touch at 9.1 s, dawn at 30.0 s, night 20.7), so that finding was not changed. `bots.mjs` and `check.mjs chromium` pass; the new line has no assertion of its own. Not done: a visible cut radius for X, bed 2 counting the win early, straight drags not counting as a flick.
Bed 3 is the first bed with bindweed, so beds 1 and 2 keep "To the window". Looked at on a 360 px phone profile in English and Turkish: the line wraps to two or three lines, clips nothing and overlaps no button.

## 2026-12-21 · Window and bindweed cues (lab-n60o, lab-7xh, lab-fgbc, lab-kg0r)

The simulation counts any vine tip inside the 22-unit window radius. The painted sill ends 19 units below centre. The ring now marks the scoring edge. A wrapping goal can move the glass and cancel a drag, so the goal keeps its height during the stroke. The original tester's gesture timing is unknown.

On the December 4 daily, shade could keep the finger busy until bindweed won. The daily now demonstrates a cut first, until the player cuts bindweed in this page visit. The save has no cut history. `bots.mjs` checks December 3 and 4. `check.mjs` covers a slow drag and retry, bed 3 keyboard reach and the key line. Browser verification pending.

## 2026-12-22 — polish round (lab-79t2): mid-game playtest, bugs, cues, gentle bindweed

No design round. Beds 5 to 15, the daily, the arbour, keys, Turkish, 320x568 and 1280x720 were played in headless Chromium (mouse and keys; at 0.3 to 0.4 `labPace`, because the machine's load delayed real-time input). `bots.mjs` and `check.mjs --only=polish` hold the new claims.

Fixed:
- A quick flick across the trunk and its first side branch left no growing tip three seconds later; the bed stayed "growing" with no finger until dawn (lab-wozb item 2). On the page the bud at a fork is now the leading shoot (`createBed` option `fork: 'lead'`). The default in `sim.js` stays the old rule, because the daily's fairness filter plays beds with the defaults: with the fix unconditional the dailies of 2027-06-06 and 2027-09-19 drew another bed (410 days compared; 0 differ now) and two `bots.mjs` rows moved. `bots.mjs` output is the same as before the round plus one new line.
- A lost replay of a won daily shared "X/3" over the kept stars. Share now gives the night's kept result.
- The daily's and the arbour's result cards had no way back to the beds. The pause button (and Escape) now opens the pause card from a result card; Resume returns to the card.
- In the arbour the ↺ beside "Next bed" started a new arbour and dropped the count. It is hidden there; the pause card still starts a new arbour.
- The third-star line now gives the time: "2.5 s ahead of the moon", "1.2 s late".

Feel (no rule changed): a rose ring closes on the window and two low notes sound when awake bindweed comes within 90 and 45 units; a falling note and sparks when the moon passes its star; two chirps at 4 s and 2 s before dawn. Heard by nobody.

Setting **Bindweed · Standard / Gentle** (`vine:set:weed`, default Standard, applies when a bed starts). Gentle runs bindweed at 0.6 of its speed on the same bed. A gentle run opens the next bed but keeps no star, no arbour best and no daily result or share; the card draws the stars hollow and says so. Uncut bindweed reaches the window (bed 3 / daily of 2026-12-22): Standard 5.9 s with the lamp led, 8.8 s with it left (daily 9.3 / 9.4 s); Gentle 14.6 s with the lamp left (daily 15.8 s), and with the lamp led the vine arrives first (6.6 s, 12.6 s). The owner's question (how long the player should have) stays open; the default is unchanged.

Review fixes, same day: the daily plays the old fork rule until `FORK_FROM` 2026-12-26 and the new one from it, so one shared bed gives one result before and after a deploy (campaign and arbour take it at once). The bed a day draws is still chosen under the old rule (`gardener.js` untouched); `bots.mjs` block 23 covers the gate and vets the played rule on 60 dailies from the switch. An arbour with one gentle span carries the gentle note on every later card. The moon-star cue asks `thirdStarOpen` (no dead flower, no choked eye). Lab queries must filter on the run's `weed` setting: `rec.end` still sends the stars a gentle run earned. `check.mjs` takes `--only=1..10` and `--only=polish1|polish2|polish3`.

Not done: the full `check.mjs` (it runs longer than the five-minute browser slot allowed today); a person's ears on the new cues; keys play of bindweed beds at real speed.
