# Podwire

Pull the copper winding down and let go. The wave travels the wire, turns over at a fixed end and strikes a seed pod from below. Eighteen botanical plates, a plate of the day, sound from the string itself. Served at `/small/night-podwire/`.

No person has played the 2026-12-22 round. The fuller notes of earlier rounds (daily, recording, burst, measurements) are in `git show 38cef969:experiments/small/night-podwire/NOTES.md`. Earlier rounds: the owner played and said "podwire good but improve/extend" (2026-11-24) and picked the full burst (2026-11-26).

## Files

| File | What it holds |
| --- | --- |
| `sim.js` | The wire (53 nodes, 240 Hz), the eighteen plates, pars, the daily pick. Plates I–VI run the shipped "plain" path; VII on run the "rich" path. |
| `solve.js` | The look-ahead player (par, bots, daily par in the page) and `followCue`, a player who copies only the drawn finger. |
| `art.js` | The drawn plate, wire, pods, the teaching hand, the beat ring, the miss marks, the long-exposure band. |
| `main.js` | Input, saves, sound, haptics, result, book of plates, options, lab record. |
| `bots.mjs` | Node claims: physics per idea, parity with the shipped I–VI physics, pars, 30 dailies, clumsy-player table. `--mutations` runs 13 mutations that must each fail. |
| `check.mjs` | Browser check (WebKit iPhone 13, Chromium Pixel 7). |

## Rules that must not move

- Plates, their physics, `PARS` and the daily pick are fixed. The daily is one of plates II–XVIII (`DAILY_PLATES` in `sim.js` keeps the count at 17; a new plate joins only by a dated step, `kit/daily.js`). `scripts/stable-picks.test.mjs` pins it.
- Saves: `night-podwire:progress` `{v:1,next 1–6,complete,sound}` (shipped format; a finished one continues at VII), `night-podwire:book` `{v:1,reached,done,best}`, `night-podwire:daily` `{v:1,days:{date:{plucks,par}}}` (last 40 days), `night-podwire:next-hint` (kit). Options since 2026-12-22: `night-podwire:set:look`, `:set:impact`, `:set:exposure` (kit/settings.js). Each write merges with what another tab wrote.
- The first result of a day stands; a replay is practice and writes nothing.
- A run in the lab record is one plate from first pluck to win (`won`) or leaving (`quit`): `plate, plucks, opened, pods, secs, playSecs, mode, par`. `secs` is the whole sim clock; `playSecs` (2026-12-22) counts from the first release.

## The plates

Reflections invert at a fixed end: the finger pulls down, the crest that comes back stands up. Par is the look-ahead player's pluck count on the plate's seed (`level * 417`).

| Plate | Idea | Par | Plate | Idea | Par |
| --- | --- | ---: | --- | --- | ---: |
| I Poppy | the release | 1 | X Squirting cucumber | pump in time (beat ring) | 3 |
| II Honesty | far-side strike | 1 | XI Hop | heavy stretch, slower wave | 1 |
| III Flax | one crest, two pods | 1 | XII Rattlebox | no third harmonic at a third | 1 |
| IV Milkweed | two windings | 2 | XIII Job's tears | bead reflects part | 1 |
| V Love-in-a-mist | three windings | 2 | XIV Lupin | sprung bridge, two spans | 1 |
| VI Columbine | four pods | 2 | XV Cotton | felt soaks the crest | 1 |
| VII Bladder campion | no even harmonics at the middle | 1 | XVI Quaking grass | swinging pod, timing | 1 |
| VIII Sweet pea | free end, crest returns upright | 1 | XVII Wallflower | fret clamps the wire | 2 |
| IX Spanish broom | two crests within 1.2 s | 2 | XVIII Peony | fret, tuned pod, swinging pod | 1 |

Physics notes kept from earlier rounds: pods hang above the wire (a pod below tests the static shape, not the wave); live plates (IX, X) keep ringing under the finger and add the pull on release; the look-ahead player holds each live pull 0.25 s so it cannot stack instant pulls.

## History in short

- **2026-11-24** first version (six plates), phone review (landscape layout, a tap on a ringing wire no longer plucks, stale-tab save merge), then eighteen plates, today's plate with par and share line, string-true sound, English and Turkish. Lead's review lowered the pods on IV–VI (clumsy-player cliff), moved the pump plate to X and added the beat ring. Clumsy table (16 seeds, aim ±16, depth −20, timing ±0.2 s) falls from 16 to 5 with no step over 3; `bots.mjs --report` asserts it.
- **2026-11-25** way back to the small games home (`kit/home.js`). **2026-11-26** the burst: hit-stop, slow motion on the last pod, shake, ring, haptics (owner picked the full version). **2026-12-03** stable daily. **2026-12-07/15/22** review and playtest fixes (keys reach every winding and peg, keyboard pull survives resize, short-wave line, key guide, PR 796, 964, 1064).
- Earlier evidence: a wordless synthetic first play opened plate I in 56 s from pictures alone; a pixel-copying bot opens it 0.7 s after load; `followCue` opens at least one pod on all 18 plates.

## 2026-12-22 — full-treatment round

### Before: what the player decides, and the five weakest things

| The player decides | The game makes it matter by |
| --- | --- |
| Where on the winding to grip | The crest lands at the mirror point; harmonics, beads, felt and frets move or kill it. |
| How far to pull | Height of the crest. Past plate VI nearly every plate needs the full pull. |
| When to let go (IX, X, XVI, XVIII) | A second crest in 1.2 s, the wire's own beat, a swinging pod. |
| Whether to clamp the peg (XVII, XVIII) | The short span rings alone and an octave higher. |

| # | Weakest thing | Seen |
| --- | --- | --- |
| 1 | No way back to a plate. Next only goes forward, the 3 px marks are not buttons, Restart hides on the pause card, the last plate's own result is replaced by "All eighteen plates collected". Nothing invites a second try for fewer plucks. | browser, 390×844, plates III and XVIII |
| 2 | A miss says one line and shows nothing. A full pull that fails says "No pod opened."; a timing miss one unit short of full says "Pull farther". The player cannot see how close the crest came. | browser, plates X and XVI |
| 3 | The result is a flat line: "1 pluck · par 1" looks the same at par, over par and on the last plate. | browser, plates I–XVIII |
| 4 | Thumb traps. Rattlebox's drawn finger points at the exact end of its winding (x 72); a press one pixel out does nothing and says nothing (my first script did exactly that). Only 3 of 73 grips clear XII and 7 of 57 clear VII, and VII, VIII, XII, XVI clear only at the full pull, which nothing on screen marks. | browser (XII) and Node sweep `probe2.mjs` |
| 5 | Small defects from the tracker: the beat ring stays full while a pull is held (lab-6tw5 F4), Quaking grass's hand vanishes before its lift (lab-yoip F13), `?date=2026-02-30` keeps its own result (F7), the hand is drawn on 2027-09-11 although its gesture opens nothing (F8), `secs` includes idle time (F16), Blueprint is reachable only by URL (F15). | code and Node; F8 reproduced: 1 of 400 days from 2026-12-22 |

### What was built (pass line → measured)

Honest order: the first slice was built before this table and its pass lines were written down; they were written the same hour, from the notes of the first play.

Three choices are on for everyone, not options, and are the builder's decisions: the 9-unit snap at a winding's end, the miss marks and cause lines, the stop bar. Long exposure is a view, so play with it on still sets bests and the daily.

1. **A press past a winding's end takes it.** Pass: on XII a press 5 units past the end grips node 8 (x 72); 14 units past grips nothing. Measured in Chromium (`check.mjs`), and a pull at x 68 cleared XII at par at 360×740. `EDGE` is 9 board units, page only; `grab` in `sim.js` is unchanged.
2. **Miss marks and causes.** Pass: after a full pull on IV that leaves a pod shut, a tick stands under that pod below its tip and the line is about place, not depth. Measured: tick at 21.1 of 47.6 units, line "The crest did not reach. Try another place on the winding." Six lines by cause: short (the pull was not at the stop), two crests, beat, swinging pod, tuned pod, near (85% of the height) or place. A dull knock sounds with the line. Tuned pods already show their own rings.
3. **The stop.** A bar under the finger shows how far the wire pulls and turns solid, with a buzz, at the full pull. Pass: `stop` false at 40 units and true at 86 (`check.mjs`).
4. **Result against par.** Under the result: "At par ◆", "Under par 2 ◆◆" or "Par is 2. Fewer plucks?"; a seal is pressed on the plate and three notes of the wire sound at or under par; over par the card has an Again button (↻) and Next shortens to "Next →" so the row fits 360 px. The last plate shows its own result and "collected" beside it. Pass: IV in 4 plucks shows "Par is 2" and Again restarts IV with 0 plucks; IV in 2 shows "At par ◆", the seal and no Again. Measured in Chromium.
5. **Book of plates.** The book button in the header (or the marks strip) opens all eighteen plates: reached ones open, each with ◆, ◆◆ or best/par, and "At par or better: n of 18". A tap plays that plate. Uses `book.best`; no new storage. Pass: 18 buttons, 13 locked on a save at V, a tap starts that plate, Escape returns to the result. Measured in Chromium.
6. **Options on the pause card** (kit/settings.js, spread into `rec.start`): Print (Herbarium default, Blueprint; `?look=blueprint` still works for a visit), Burst (Full default, Calm: no freeze, slow motion or shake). The pause card scrolls when the options are open at 360×740.
7. **Fixes.** Beat ring reads the ringing wire (`beatOf`; under a held pull it now runs 0 to over 0.5, was pinned at 1). Quaking grass's hand shows its lift after the release. A date the calendar lacks maps to the real day (`2026-02-30` → `2026-03-02` in Chromium; WebKit's date parsing was not run). On a daily board where the plate's gesture opens nothing, no hand is drawn (`cueBad`). `playSecs` added to the run record.

**Wildcard: Long exposure** (option, off by default). A pale band shows the highest the wire has stood at each place since the pluck, like a long-exposure photograph: a travelling crest leaves its skyline, a standing wave shows its still points. Drawn only; remove by deleting the `exposure` option and the block in `art.js wire()`.

### Found and left as it is (owner's balance questions)

- **Under par exists.** On Wallflower (XVII, par 2): clamp, pluck at x 72–102, free the peg 0.2–0.3 s later; both pods open in one pluck (12 of 220 tries in Node). The par search never frees a peg mid-wave (lab-6tw5 F10). `PARS` unchanged; the result card and book now show ◆◆ for it.
- **Narrow plates.** Share of the winding that clears in one full pull: VII 7/57 grips, XII 3/73, XVIII 10/21 (half of release times), XVI all grips but 38% of release times. At 90% pull: VII, VIII, XII, XVI clear nowhere; XIV 2/29; XV 6/25. Plates unchanged (lab-hp9s names VII).
- The clumsy-player curve and pars were not touched.

### Tried and dropped

- A substituted, solver-made gesture for the hand on a bad daily board: converting a timed plan to the hand's timeline is fiddly for one day in 400; hiding the hand is honest and cheap.
- Long exposure with the lower half too: the pull's own triangle filled the board.
- The verdict in the existing `#feedback` line: an existing check needs that line empty on a win, so it has its own line.
- A streak for the daily and a week row in the book: not built.

### Review of the round (same day)

An independent review found eleven faults; all were real. Each has a sub-check in the last block of `check.mjs`
(`ONLY=review` runs that block alone, `SUB=<pattern>` one sub-check); every one failed on the old code first, except
where noted.

| # | Fault | Fix |
|---|---|---|
| 1 | At 320 and 360 wide a two-line miss line was cleared on the next press; the footer shrank, the board resized, and the resize cancelled the grip. | The line is no longer cleared or shown while the wire is held; it goes at the release. Height is not reserved: a two-line reserve costs 40 px of board at 320×568. |
| 2 | Turkish daily result row crowded Share and Plates at 320/360. | Under 420 px the count and verdict take their own row and the buttons wrap below. The geometric check passed before the fix too (the row squeezed without overlap); judged from screenshots. |
| 3 | `?look=blueprint` drew blueprint while the panel and the run record said herbarium, and tapping Herbarium did nothing. | The panel marks the print in use, a tap always applies, and `look` in the record is the print in use. |
| 4 | A tab holding an old daily entry (`par: null`) overwrote the par another tab saved. | The saved entry stands; this tab only fills a par the saved one lacks. |
| 5 | A par that arrived while the book was open left the result card showing the pod count and no verdict or seal. | The footer is redrawn when the book closes; the seal is awarded when the par arrives. |
| 6 | XVIII: with the peg clamped so the wave cannot reach the swinging pod, the line blamed timing. | Timing is named only if the wire rose to the pod's height somewhere along its swing (`reach.span`); otherwise a peg line (`missPeg`) or the place line. |
|   | Node, 26 release times each: XVI from three grips always gives the timing line on a miss; XVIII unclamped and clamped at 168 never does; XVIII clamped at 198 opens 8 and gives the timing line on the other 18. | |
| 7 | IX: "pluck again sooner" could be the wrong direction (too soon also fails). | The line names no direction: pluck twice; if it stays shut, change the gap. |
| 8 | The stop bar called 85.5 a full pull. | Full means the maximum (less 1e-6 for the key pull's arithmetic); a pull past it is held there. |
| 9 | A result saved under `2026-02-30` was not seen once the page read that date as 2 March. | It counts as that day's first result unless the real day already has one. Nothing is written until the next save. |
| 10 | The seal's notes kept playing on the next plate. | Each note checks that its seal is still the current one. Read in code only; sound is not observable in the check. |
| 11 | The seal's landing was over before the result card appeared. | Its clock starts on the first frame of the result card. |

Also added: a pointer step for a timed plate (IX, second release 0.85 s after the first). The Turkish footer lines
looked run together after a full stop ("gerek.İkinci"): the space was there. Two causes, seen in screenshots: Gill Sans kerns the stop against
the next capital, and it draws the dot of a capital İ to the left of the stem, so the dot touches the stop. The miss
and verdict lines now have `word-spacing: .08em` and `font-kerning: none`, and the IX line no longer starts a sentence
with İ. Other Gill Sans lines that contain İ (found by `grep İ words.js`) still show the shifted dot.

### Not verified / no person has played this

- No person has played any of this round. Whether the tick, the stop bar and the cause lines are read, and whether the seal and notes feel like a reward, is unknown.
- Sound and vibration were not heard or felt (headless browser).
- The timing plates were played once by a real-time pointer script at 360×740 after the load fell: IX won at release gaps 0.70, 0.86 and 1.01 s and not at 1.17; X won in 4 plucks at 1.58 s; XVI and XVIII won on the timed release. `check.mjs` now has one timed step (IX); X, XVI and XVIII have none.
- WebKit was not run this round (Chromium only on this Mac).
- Turkish was written by the builder and not read by a native speaker; older uncertain plant names stand (Ay otu, Çıngıraklı bakla, Gözyaşı otu, Titrek ot, Gıvışkan otu).
- Still open from before: frame time on a mid-range Android phone; the fret peg's 24-unit reach under a thumb; the daily par checked against Node for two dates only.

### Checks

```sh
node experiments/small/night-podwire/bots.mjs            # add --report for 16 seeds, --mutations for the 13 mutations
PLAYWRIGHT=<node_modules with playwright> node experiments/small/night-podwire/check.mjs chromium
node scripts/i18n.test.mjs && node scripts/stable-picks.test.mjs && node scripts/small-catalog.test.mjs
```

`check.mjs` has a 60 s wall-clock limit on the first win and an 8 ms frame budget; both can fail from machine load alone. Results of this round's runs are in the round's report.
