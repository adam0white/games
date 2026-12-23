# Splitlight

## 2026-12-22 — round two (branch polish/tf2-splitlight): picker on pause, colour numbers, receivers in words

No plate, daily, par, score rule or existing key changed; `bots.mjs` output is byte-identical. No person has played it, and no screen reader has been run on it.

- **Choose plate on a plate's pause card** (lab-l5i5), in the row of Hint and Skip, so no row was added. `openPicker()` fills the list each time it opens (`plateMarks()`), from the pause card and from the result. Choosing opens that plate as a restart does: the run left behind ends as `quit`; nothing is marked, skipped or scored. Escape and P belong to the open picker, not to the pause card under it. Not on the daily or the free bench.
- **Colour numbers** (setting `marks`: `off` default, `on`; new key `:set:marks`). 1 red to 6 violet, in the ring beside each coloured receiver (which then fills along its edge), on the colour filter (plate 10), coloured lamps, the free bench's colour button, and outside the rail where each colour lands. Numbers, not letters: Mavi and Mor share a letter. `cues.js` `rayMarks` keeps the numbers apart: a neighbour moves aside by up to 8 bench units, and ends closer than that share a label (1–6 is a beam not split). White receivers keep their six dots and no number; the share picture has none. The button sits beside Music and Free bench on every pause card, because a sixth option row does not fit a plate's card at 360 × 640.
- **Receivers in words** (lab-aby). A visually hidden list (`#lights`, named Receivers): "Red receiver: lit" or "no light", never where to turn. Not live. `#light-say` says what changed once a move has rested 0.5 s (`cues.js` `lightNews`); a sweep, an opening plate and a receiver that swings by itself say nothing. The count (`#captured`) is no longer live, or each change would be spoken twice. `#say` is unchanged.
- **568 × 320.** The side column takes the width the bench leaves free (it was 182 px) and the way back stands in the row of buttons, so every result fits, the recording notice included.

Checks: `check.mjs chromium review 'round two'` (five steps), and `logic.test.mjs` for `cues.js`.

## 2026-12-22 — polish round (branch polish/tf-splitlight)

One builder, after a cold first play at 360 × 640, 360 × 740 and 844 × 390 in both languages. No plate, daily, par, score rule or existing key changed; `bots.mjs` output is byte-identical before and after. No person has played any of it.

| Slice | Pass line | Result |
| --- | --- | --- |
| Every screen on one screen | pause card, result, free bench: no scroll, nothing off screen | Before: landscape result 577 to 681 px tall in 390, free bench 483; pause card 683 in 614 at 360 × 640. Now all fit at 360 × 640, 320 × 568, 844 × 390, EN and TR (check `polish: ... fit`). |
| One line at the moment it matters | plate 1 opens with nothing to read; each line once | Turn line on plate 2, over-par line, free bench pointer after plate 3, what the daily is, what the next bench does to a run of one. |
| Keys | play without Tab | Arrows with nothing focused, Shift = 10 ticks, 1 and 2 choose the part. Before: Tab to the dial first, then one tick of 1000 per arrow press (700 ticks from plate 2's start to its answer). |
| Closing moment | inside the 1.4 s the bench already holds | Spectrum runs round the rail, the chord's notes follow one by one; the finished spectrum does it wider and names the plates at par. |
| Wildcard | free bench only, off by default | Long exposure: the bench keeps the light that crossed it (`film.js`). |

- **Layout.** In landscape the dial's row was a `1fr` row, so a taller row (result, free tools) doubled into the row above it. Now three rows of their own height between two shared ones. The landscape result hides the counts (they are in its own line). The pause card is compact under 700 px, loses its title under 600 px, and has two columns on a phone on its side. At 360 × 640 the seven free tools share one row at 39 × 44 px (the last two were off the row); at 320 × 568, and on its side under 385 px tall, the row scrolls sideways at 38 px a tool. On its side from 350 px tall, the part chips of a two-part plate take their own row (the dial was 81 px wide at 667 × 375). (568 × 320: round two.)
- **Focus ring.** The page moves focus itself (Next, the dial). After a touch or click that focus has no ring (`body.by-pointer`); any key but a modifier brings it back. Before, every result and every new plate showed a brass rectangle on a phone.
- **Lines** (`coachLine`, `optics()` in main.js; new key `night-splitlight:told` `{ turn, over, free }`, a lost write only shows a line again). Plate 2 or later, once: "Each drag is one turn. Par is the fewest." First time over par with Turn counts on moving, once, never on plate 1 (nothing has said what a turn is there): "Over par. To look before a turn counts: Pause, Turn counts." A line stays 8 s or until the plate is exposed. The plate-2 line is not added to the read-aloud region (`#say` keeps the plate's name and dial, as `check.mjs` playtest pins); the over-par line is read aloud. Result of plate 3 or later, once, never for a player who has opened the free bench: "New under Pause: the free bench" in place of the next plate's name. Daily with no run record: "One bench a day, the same for everyone." (reads `:streak` only, never `:daily`). Daily result with a run of one that storage holds for today: "Daily run: 1 day · the next bench makes it 2", and `kit/tomorrow.js`'s line for when the next daily comes.
- **Count feedback.** A counted turn lights the count once and ticks quietly. When every receiver has its light a tone rises for the 0.42 s the charge takes.
- **Bests.** A replay's result says "new best" or "Best: N turns." The finished spectrum's teaser is "At par: N of 18" or "Every plate at par".
- **Keys.** `keys` line rewritten. The dial's own arrows are the browser's; Shift+arrow and arrows with nothing focused go through `setControl` as the ±1 buttons do, so a run of keys is one turn as before.
- **Bugs.** A language switch on plate 1 left the hint's words and the read-aloud line in the old language. A tool pressed during a carry is now pinned by a check (below).
- **Long exposure** (setting `trails`: `off` default, `on`; free bench only; in the `free-bench` event). Each change of the trace adds the last leg of every beam to a film; the film fades over about 9 s in half-second steps (a smaller step rounds to nothing in 8 bits). Reset bench clears it. Drawing only.

**Review 3 (same day), fixed.** `check.mjs chromium review` runs its steps alone; `tester` runs them last.

- One press that moved two parts (hold the dial, press 2, move on) counted one turn: plate 8 and the daily could be saved at 1 for par 2. `turns.js` now counts a press once for each part it moves in a row, under both Turn counts rules. A key that moves the same part during its drag leaves the rest of that drag uncounted when Turn counts is On moving, as before.
- Every key that moves or chooses a part settles a waiting drag before it acts (`turns.claim`, and `interrupt()` in the key handler). No key acts on an exposed plate; the dial stays off when the game is paused and resumed during the reveal.
- Gold pips and "At par: N of 18" use the plate's real par (`platePar`). Plate 17 has two parts and par 1, so 2 turns there no longer shows gold. The saved best is untouched.
- What the result says is decided once (`card`, in `finishPlate`) and put in words by `resultWords()`, which a language switch runs again.
- A `:told` flag is written by the first frame that has the line on screen.
- The film fades by the time it is painted (45 s), not by the clock, also with reduced motion; what 8 bits cannot fade is taken off at the end.
- A best or a run is announced only when it is read back from storage. A stored run day one day ahead of the clock is left alone and shown; one further ahead counts as no run, with its best kept.

Checks (`check.mjs chromium tester` runs them after the tester steps): `polish: a tool ends a carry`, `... fit short and sideways phones`, `one line each ...`, `bests on the result, the sweep, the finished spectrum`, `long exposure on the free bench`, `keys from anywhere`, `focus ring for keys only`.

Known bad cases run on 2026-12-22: the free-bench "carry ends when another part is chosen" step fails (receiver at 149.3, not 35) with two edits of review 2 removed together (the tool click's `endCarry()` and `downAt.spent = true`), and with `downAt.spent` alone removed. It passes with the tool's `endCarry()` alone removed and with the `pointermove` guard (`free.index() !== downAt.part`) alone removed, so it pins `spent` only; the `pointermove` guard is pinned by no step. The new Remove-during-carry step fails without the tool's `endCarry()`. The fit step fails on the old stylesheet (683 in 614). The focus-ring step fails without the `pointerdown` listener (it first passed without it: the step now solves the plate with no pointer, as a key player would). The plate-1 over-par assertion fails without the `state.id > 1` gate.

Review 3: every `review` step was run on the page as it was before the fixes and failed there (the language step on that page with the hint's translation line removed as well). The new cases of `logic.test.mjs` fail on the old `turns.js`, `film.js` and `streak.js`.

Tried and dropped: hiding "Choose plate" on the first result (an existing check opens it; kept). A sixth option row on a plate's pause card for the wildcard (the card would not fit 360 × 640; the wildcard lives on the free bench). Film alpha .1 (white blob after one sweep; .05 kept). New plates (no time to measure them against the floor of 35 winning ticks).

Not judged by a person: whether the lines help or nag, the tick and the rising tone, the sweep, Long exposure, Turkish. Not verified: sound (headless), real phones, WebKit.

## 2026-12-22 — tester features (lab-epab): turns on release, daily run, free bench, exact colour

Checked first, and already there: the beam follows a drag live; a drag costs one turn; a move that changes nothing costs none; the slider's number (`#dial-value`); a drag on the bench turns the part; ±1 nudges (Dial: ±1); a 44 px thumb (Dial: Large).

- **Turn counts** (setting `turns`: `move` default, `release`). On release: the beam as it stood before the drag stays as a dashed ghost (`art.js` `was`), the drag is counted when the pointer lifts, and a drag that ends on the tick it began on puts the part back exactly and costs nothing. A plate exposed mid-drag counts that drag at once (`settleTurn`), so a best is never 0. One drag waits at a time (`turns.js`); a key that moves a part, choosing a part, the pause card, a lost pointer or blur settles it first. Shift and other keys that move nothing leave it alone (`DIAL_KEYS`). Keys and ±1 count as before. The daily always counts on moving and does not offer the setting (one bench, one score for everyone). It is a setting because a free look eases par; every run's start record has it.
- **Daily run.** New key `night-splitlight:streak` `{ last, run, best }`. A finished daily writes `:daily` exactly as before, then the run (`streak.js` `saveDaily`). A credit needs the bench exposed on its own UTC day, at most one a day; `best` never falls. `:daily` is never read as a credit (it cannot say when its bench was finished), so every player's first run starts at 1. A run write that fails changes nothing: the next credit is 1 unless the stored record holds yesterday. Shown at the top of the daily bench and on its result ("Daily run: 4 days"). A stored day one ahead of the clock gives no credit (review 3). A stored day that is not a real date counts as no run and its best is kept (review 4). A run that is not alive shows nothing; `best` is kept and not shown. A shared past bench changes nothing.
- **Free bench** (`free.js`; pause card button, or `?free`). Up to 3 lamps, 3 prisms, 3 mirrors, 6 receivers. Drag a part to carry it, the dial turns it (a receiver travels the rail), arrow keys on the bench carry it; tools add, pick the next part, change a lamp's or receiver's colour, remove. Its own key `night-splitlight:free` `{ v: 1, items }`, read again each time the free bench is entered unless this page's last write failed (then the layout in memory stays for the session). A carry that is interrupted, or during which a tool or key is used, is saved where it stands and its press moves nothing more. No clock, charge, turns, par, run or result: `advance` returns early, and one lab event `free-bench` marks an opening. Parts stay inside the rail (`REACH`) because the tracer's rail exit needs the beam to start inside it. The pause card shows Receivers, Finish and Dial there, and the campaign options on a plate.
- **Exact colour** (setting `receivers`: `any` default, `exact`; free bench only). A coloured receiver lights only when its colour is in its window and no other colour is. `bench.js` `fed`, the plates and the daily do not use it.

`check.mjs chromium tester` runs these steps alone (own page; it leaves the Mac-only aborted `/lab/api/linked` request out of its error list). Not judged by a person: whether On release reads as a preview, the run's wording, the free bench's tools at 360 px, Turkish. Older sections were shortened on this date; the full text is in git history.

## Earlier rounds (full text in git history)

- **2026-12-21, playtest follow-up** (lab-nq0n, lab-l5i5, lab-jtkx). A bench drag or daily can put a part between ticks: compare native input with the tick on display before moving the part (rounding the part would move the starting beam). ±1 buttons use the arrow keys' turn grouping. The result strip opens unlocked plates; check the skipped list before clearing a skip so the last gap completes the spectrum. Plate 17 accepts red from white light by design (`bench.js` `fed`).
- **2026-12-15.** A dial value set while the game cannot take it does not stick (thumb and prism never disagree). "Start over from plate 1". `check.mjs chromium` fails on this Mac at its last "browser errors" assertion with aborted requests to `/lab/api/linked`, also on unchanged main (lab-lzwr, cause unresolved).
- **2026-12-14, blind playtest** (lab-b38c, lab-ufm4, lab-oh4z, lab-f5ta). The count follows the light in the task that moves the dial. A ring beside each receiver (empty, dot, filling); all fill together (chord rule; `FILL`, `DRAIN` unchanged). Bench clock also on a 250 ms timer. The dial carries its name; a plate that moves another part pulses the label; the moved part is ringed. Hint after 60 s, Skip after 120 s (`kit/stuck.js`), both on the pause card, neither in the daily; `:skipped` key. Wide plates (2, 3, 4, 5, 6, 10, 11, 16 moved; winning ticks 34 27 19 28 33 26 22 32 → 156 60 36 52 47 43 43 43); `bots.mjs` pins a floor of 35 (`FLOOR`). Settings: Plates (Wide, Classic), Finish (Nocturne, Oxide). Plate 8 unchanged (two controls). Whether 60 s and 120 s are right needs people.
- **2026-12-07, review fixes.** An old tab never writes over a later day's daily. Lost `:best` or `:done` shows the session notice. A press under 6 px is a tap. Long frames expose in 1/60 s steps (`exposeFor`). Par follows the play rule (`solver.playPar`) from `PLAY_PAR_FROM` 2026-12-10; earlier days keep their par. Drawing trace of 16 or 26 lights. Reduced motion paints only on change. Share falls back to a box to copy.
- **2026-12-03, stable daily.** Family and cuts drawn from `FAMILIES` and `CUTS` as counted by `FAMILY_STEPS` and `CUT_STEPS` (`daily.js`); the generator is pinned on days players saw (`scripts/stable-picks.test.mjs`); a change needs a dated switch.
- **2026-11-26.** Sparks and a buzz when a colour lands; flash, 30 sparks and a ring per receiver on exposure; pips row (lit, gold at par, ringed now) and "Next: <plate>".
- **2026-11-25.** Way back to the small games home; notice and switch follow the language.
- **2026-11-24, bench v2.** `bench.js` tracer (mirror, filter, lens, grating, several lamps, sliding parts) calling `sim.js` `transmit` unchanged. 18 plates (`levels.js`), receivers placed by tracing a hidden answer. Daily: `?daily`, `?day=YYYY-MM-DD`, FNV-1a of `splitlight <day>` into mulberry32, four families, par 2, share picture and link; a bench of another day is "Shared" and saves nothing. A turn is one gesture or a run of keys with gaps of 700 ms or less. Records under `night-splitlight` (`kit/lab.js`): one run per plate, from the first turn.
- **2026-11-24, first exposure.** The bet: the sudden change of exit face makes a player stop, back up and repeat the split. Test with three first-time phone players, sound off; fails if any needs text or 60 s on plate 1. Human results pending.

## Rules and storage

Optics: six parallel rays, Snell's law with indices 1.47, 1.49, 1.52, 1.55, 1.58, 1.61 (large dispersion on purpose), total internal reflection, rays cut at a rail of radius 146. A receiver needs 0.42 s; a miss drains 1.65 a second.

Keys (formats never change): `night-splitlight:plate` (highest unlocked, a number), `:sound`, `:hint`, `:best` (turns per plate), `:daily` (today's result), `:parts`, `:done` (read by `experiments/small/marks.js`), `:skipped`, `:streak` `{ last, run, best }`, `:free` `{ v: 1, items }`, `:told` `{ turn, over, free }`, one `:set:<id>` per setting (plates, look, dial, beams, turns, receivers, trails, marks).

## Run locally

```sh
node experiments/small/night-splitlight/bots.mjs            # also --mutate, --mutate=<fault>: these must fail
node experiments/small/night-splitlight/logic.test.mjs
PLAYWRIGHT=<dir with playwright> node experiments/small/night-splitlight/check.mjs chromium [tester|review]
```
