# Night Bells

Served at `/small/night-bells/`. A visual rhythm game for one thumb: 24 nights in three chapters, Endless and a daily peal, in English and Turkish. Play recording goes through `kit/lab.js` under the name `night-bells`.

## Rules and controls

Each bell is a damped small-angle pendulum: angular frequency `sqrt(470 / length)`, angle `0.68 * sqrt(max(0.015, energy)) * cos(phase)`. Lengths start near 61, 73 and 88; the seed moves each by up to one unit. This is an analytic approximation, not a rigid-body simulation.

Tap a swinging bell or its pad near either top of the swing (the bright ring marks the window). A true ring restores 0.12 energy and keeps the phase; a mistimed tap takes 0.055 energy and part of a light. A shared 140 ms cooldown and a per-top lock stop repeated strikes; one bell per step; secondary pointers are ignored. Keys: 1 to 3; Space for a lone bell; Space or Enter on a focused pad; P or Escape pauses.

A night ends when its lights reach the target and its other need is met (a Together, chords, or the third bell awake). A full bar holds the clock. A night is lost when a bell's energy falls under its fade level or the clock runs out. Endless starts with three bells; tempo and damping rise to difficulty 1.70 at 126 s. The daily peal is one three-bell spec and seed per UTC day (`dailySpec`, `dayNumber`), drawn from `DAILY_IDEAS` as counted by `IDEA_STEPS` (8 ideas; a new idea goes at the end with a dated step: AGENTS.md "Consistency for players").

`sim.js` holds the pure seeded rules (fixed step 1/120 s). `LEGACY` keeps main's first eight nights of 2026-11-24 and `bots.mjs` replays them (rules hash `92c13613`). `RULES_FROM` 2026-12-10 dates two rule fixes; dailies before it keep their rules.

| Night | Idea | The physics |
| ---: | --- | --- |
| 1 | swing | one bell; ring at the top of the swing |
| 2 | periods | period goes with √length: two lengths drift in and out of phase |
| 3 | drift | the two swings beat |
| 4 | together | fill the bar, then a full alignment |
| 5 to 8 | three, tight, tighter, eight | three lengths; faster damping, longer nights |
| 9 | ringUp | bells start near rest (energy 0.16, fade 0.05) |
| 10 | handstroke | the second bell rings on one side of its swing only |
| 11 | octave | lengths 4:1 swing 1:2; two tops within 0.32 s ring a chord |
| 12 | muffled | one bell damps 3.2 times faster |
| 13 | rounds | ring 1 2 3 in order |
| 14 | beam | two bells on one beam trade energy at a rate that goes with sin(phase difference) |
| 15 | gust | a horizontal impulse; leaves warn 1.2 s ahead |
| 16 | high | finite amplitude: period grows about 1 + A²/16 |
| 17 | hunt | plain hunt on three |
| 18 | rope | the third rope is shortened at 12 s (length × 0.55) |
| 19 | triad | lengths 36:16:9 swing 2:3:4; three tops within 0.6 s ring a triad |
| 20 | sympathy | an unroped twin wakes when its energy passes a threshold |
| 21 | chain | three bells on one beam |
| 22 | heavy | each pull lifts the tenor 0.55 as much |
| 23 | huygens | bells on one frame pull into step |
| 24 | peal | plain hunt, then rounds, in the wind |

## Storage (keys and formats never change)

- `night-bells:save` `{v:1, stars:[8], best, sound, tries, look}`; `night-bells:more` `{v:1, stars:[16]}` (nights 9 to 24); `night-bells:music` `'1'|'0'`; `night-bells:hint`; `night-bells:daily` `{v:1, day, plays, best, won, rings, together, misses, peal}` (reset when the day changes; a win outranks a loss; merged across tabs).
- Settings (`kit/settings.js`): `night-bells:set:bells` normal | slow (default normal); `night-bells:set:tick` off | on (default off, 2026-12-22); `night-bells:set:buzz` follow | on | off (default follow, 2026-12-22; an unknown value reads as follow).
- 2026-12-22: `night-bells:streak` `{v:1, day, n, best}` (UTC days in a row the daily was won at normal speed); `night-bells:records` `{v:1, combo}` (longest unbroken run of true rings at normal speed).

## Slow bells (2026-12-22, PR 1124): rules that must hold

- `shown` is the speed the page shows; every start passes its speed to `start()`; a run's speed is fixed at its start; the start record's `bells` and `pace` come from the run's own speed.
- A slow run is practice: it writes none of `:save`, `:more`, `:daily`, `:hint`, `:streak`, `:records`, sends no `level-complete`, `endless-finished` or `daily-finished`, and ends its record `practice`.
- `?labPace` (agent runs only) scales the whole page clock and is still scored, as on main. Making agent-slowed runs unscored is an owner call, not made.
- `scripts/night-bells.test.mjs` and `bots.mjs` run parts of `main.js` without its imports: a new import needs a stand-in, and a new name used by `finish()` goes into the `bots.mjs` sandbox.

## Polish round (2026-12-22, branch polish/tf-bells)

Pass line for the round: a first-time player at 360x640 and 844x390 meets no overlapping or unexplained thing; every result of a tap answers by eye, ear and hand; no rule, level, daily or old key changes (`bots.mjs` output identical before and after: it is).

Cold play (Chromium, 360x640, 844x390, 320x568, both languages; screenshots looked at):
- Play was a bare ▶; it now names its night. The level labels say "Night", as the HUD does.
- Timing words stacked on one bell and ran into the neighbour's on three-bell nights (Turkish "Tam vaktinde ×19"). One word per bell at a time; the middle bell's sit a row higher.
- The cue crossed the belfry beam with no backing; it has one now.
- Landscape: Together was drawn over the ringer; it sits to the right of the belfry. The result card's main button is in view without scrolling.
- The win card showed "✦ ✦" with no third slot and no reason. It shows three slots and the line "n mistimed. A night with none earns all three ✦."

Bugs fixed, each with a check step:
- Space on a focused pad on a night of two or three bells rang when the key came up: late, and a mistimed tap (reproduced on main: hits 0, misses 1; now hits 1 on key-down, misses 0).
- A menu left open past 00:00 UTC kept yesterday's peal line; it follows the day when the page comes back.
- A tab hidden during the end card's tune played every missed note at once on return; late notes now only light their dots (not covered by a check).
- Ring effects of the last run were drawn behind the menu for a moment.

Feel: a mistimed tap gives a dull knock (98 Hz and a short noise; before, a 130 Hz tone at 0.015 that could not be heard), jars the bell and its pad, shows in red the piece of arc it took, and buzzes twice when a light was lost. A bell going low sounds one falling tone and a buzz; its pad reads "2 · low" in red; the cue says "Ring it at the top of its swing." Reduced motion gets the colours and no jar; all of it is off with Sound off, as before (since round two the Vibration setting can say otherwise for the buzzes).

Depth:
- Stars on the menu tiles (✦✦✧) and the third-star line: a reason to replay a rung night.
- A run of days for the daily (`:streak`): shown on the menu from two days and on the daily card. A day asked for by `?day=` and a slow run do not count.
- Longest run of true rings (`:records`): on every card from a run of three, with "your best n" or "a new best".
- The daily card and the share line are graded like a night: ⭐⭐⭐ for no mistimed tap, ⭐⭐☆ under four, ⭐☆☆, and ☆☆☆ for a lost peal (before: one square). The daily saves no stars; they are read from the day's saved `misses`.

Wildcard: **Ticking bells** (pause card; `night-bells:set:tick`, off by default). A soft tick at the top of every swing a bell may ring on, one pitch per bell, so the beat can be heard as well as seen. It reads no rule and changes none (the check compares four seconds of bell motion with it on and off). Runs with it are scored; the setting is in every start record, so its runs can be told apart. It also answers the deferred "timing cue for blind players" in part.

Measured: nothing here changes a rule, so the bots cannot rank these choices. `bots.mjs` is byte-identical to main's output (0 failed; careful 768/768; delayed-response wins by night unchanged).

Review fixes (2026-12-22, nine findings and four weak checks, each with a check step):
- The run of days counts a won daily for its own UTC day and judges it against that day, so a peal begun before 00:00 and finished after it follows yesterday's (it saved 1). A record dated ahead of the clock counts as absent and keeps its `best`.
- A card says a run of days or "a new best" only after the write was read back; otherwise it shows what is stored.
- `padKey` clears on pause, blur and a hidden page (a key let go on a hidden pad left assistive clicks dead). The card focuses its main button once, only while focus is on the page or the play surface.
- Ticking bells ticks only for the bell whose turn it is on an ordered night; the setting follows another tab; the silent preview tone is gone. The menu lists are rebuilt only when the UTC day changed.
- Checks: slow daily with no `?day=`; the jar read from the canvas; exact tick count; the share line from the saved best after a loss and a lost replay.

Run of days, the one rule (review 2): for a win credited to day D (the day the run was started for) against the stored `{day, n}`: D equal to `day` or earlier leaves the record untouched (a replay, an older day or a clock put back never reduces a run); D = `day` + 1 gives n + 1; anything else starts at 1. A stored record counts as absent only when its day is more than one day ahead of the clock (its `best` is kept). Accepted limit: with two tabs, winning the 24th and then finishing a paused 23rd keeps the run the 24th started (1), not the longer one. The menu's line re-reads the run on `storage` and `visibilitychange` without rebuilding the lists; a run's start record carries the ticking value it uses, read once at start.

## Round two (2026-12-22, branch polish/tf2-bells): lab-g86j, lab-c8ly

No rule, level, daily or old key changes; `sim.js` is untouched and `bots.mjs` output is identical.

- Cue line: `role="status"` (polite). It stays in the page, empty when there is nothing to say; a pause makes it transparent instead of clearing it, so Continue does not say it again. The low-bell line still changes when another bell becomes the lowest, so a reader may speak over the beat.
- Home preview (`../art.js`): the finger presses at the top of the swing, where play counts a ring (before: with the bell hanging straight down). The look is the owner's call (lab-36bg).
- Rope lengths: one limit per night (the tightest bell's), given to the longest rope; the others hang shorter by their offsets. Before, each bell was limited alone and phones drew 4:1 lengths the same. Offsets come from the lengths the night began with, so on night 18 only the third bell's rope gets shorter. The order holds, with 17 px or more from the shortest to the longest, at 320, 360, 390 and 844x390; true proportions do not fit. Up to 600 px wide the cue box is tighter (it was 340 until the 2026-12-23 review), so it covers the target rings the shorter ropes lifted no more than before: measured against the old page at 320 to 480 wide, 568 to 844 high, every night and every daily idea, both languages.
- Timing words: with shorter ropes they met the cue line, so while a cue hangs there they come up from below the bells on an upright phone, and stop under the cue sideways.
- Vibration (pause card): with sound (as before) | on | off. On is the player's own word: it holds with Sound off and under reduced motion. The button is not shown where the browser has no vibration (Safari). The value at the start of a run is in its record as `buzz`. When storage refuses the write, the choice (this one, Ticking bells and the speed) holds for the page; a sync takes a stored value only when it has changed since the page last looked.
- A mistimed tap says Early or Late (Erken, Geç) when the timing was the fault. "Mistimed" stays for another bell's turn, the wrong side of a handstroke, a top already rung, and taps near the middle of the swing: past halfway from the edge of the bell's timing window to 0.5 of a half swing, and never under 0.4 (a fixed 0.4 left almost no room late in Endless, where the window reaches 0.397). Same colour, sound and cost. Whether a mistimed tap should feel like a penalty is an open owner question.

## 2026-12-24: which way the taps leaned (lab-c8ly)

The result card shows a night's mistimed taps on one strip, on the scale of the glow, with one sentence: "Off the beat: 5 early, 2 late. Wait for the glow." On a phone held sideways the card shows the sentence alone. The idea in the bead was to replay one missed swing and offer that swing again. One swing is an accident and a night is a habit, so the card shows the habit; the replay and the repeated swing are not built.

- `timing.js` (pure): a tap is its distance from the top in half-widths of the glow (-1 to 1 is the glow). Only taps whose timing was the fault count (`tapSide`); another bell's turn or a rung top does not. The sentence gives no total, because the line above it counts every mistimed tap. Under three of them the card says nothing, and a night won at normal speed says nothing: with the stars line it was two lines about the same taps on the fullest card. Three in four to one side is called a lean; less is given as two numbers.
- No rule, save or key changes. A run's lab record gains `early` and `late` (counts), so a player's second try can be compared with the first.
- Not known: whether a player who reads it does better. No person has played it.

### Tried and dropped

- A line on a first daily win asking the player back tomorrow: the kit's "new daily in n hours" line already says it, and the Turkish card ran long at 320x568.
- "A new best" on a device's first run: true and empty; the first run shows the count alone.
- A Ticking bells button on the menu: no room beside Bells and the palettes at 360 wide.
- Reusing `?labPace` for the slow bells (tester round): agent-only and scales the whole page.
- Two-light penalty on later nights (2026-11-24): the delayed-response bot won 0/32; 0.5 lights shipped.

## Checks

- `node experiments/small/night-bells/bots.mjs` (rules, parity with main, the page's `finish()`); `--mutate`, `--mutate=order`, `--mutate=hold` each exit 1.
- `PLAYWRIGHT=<dir> SHOTS=<dir> node experiments/small/night-bells/check.mjs chromium`: campaign, pause, saves, daily, Turkish 320x568, the "Tester features" block, the "Round two" steps (alone: `CHECK_PART=round2`), the "Polish" block (play label, mistimed knock and jar, one word per bell, star slots and pips, longest run, pad keys, key focus, low pad, ticking bells, run of days, day change, share line), play recording.
- `node --test scripts/night-bells.test.mjs` (daily saves across tabs and midnight), `scripts/daycard.test.mjs`, `scripts/i18n.test.mjs`, `scripts/stable-picks.test.mjs`.
- `window.bellsState()` is read-only; `?test=1` adds `bellsAdvance(seconds)`, which runs the real fixed-step update.

## Unverified

- No person has played this round's changes. By ear: the knock, the low tone, the tick, and whether the tick's pitch sits well against the bells and the music. By hand: the new buzz patterns on an Android phone.
- Whether ticking makes scored play easier, and by how much (read the `tick` snapshots before deciding whether its runs should count).
- The cue line in VoiceOver or TalkBack (the check reads the markup and its text changes only).
- Turkish by a native reader ("Erken", "Geç", "Titreşim: sese bağlı", "alçak", "Tik tak", "gündür aralıksız", "hatasız seri").
- WebKit: not installed on the Mac that ran the checks; hosted CI runs Chromium for this game.
- Older items still open: a stranger finishing night 1 wordlessly in under a minute; real phones; human difficulty of nights 9 to 24; the one-frame spike over 8 ms in WebKit at the moment of winning (cause unresolved).

## Deferred (beads)

Night 18's rope change comes after the careful bot has won; Night 20 can wake without a strike on the twin; coupling lets a bell's energy pass 1 (the chain daily uses it: needs a dated switch); the Endless curve; a stale share picture (not reproduced). The Today-link recording notice is lab-7rr.

## Earlier rounds, in short

- 2026-11-24: built (eight nights, Endless, three palettes). Same day, "Good but improve": 24 nights, the village plays the tune back, the daily peal with a share picture, Turkish, chapters; the `hold` rule ended losses on the clock with a full bar; difficulty cliff removed (delayed-response wins 32 31 29 29 26 27 27 26 on nights 1 to 8).
- 2026-11-26: timing words, haptics, a quieter menu. 2026-11-29: music volume 0.9.
- 2026-12-03: stable daily (`IDEA_STEPS`). 2026-12-07: 23 review findings (saves merge across tabs, a daily win outranks a loss, dated rule fixes).
- 2026-12-22: tester features (slow bells, the decay rule taught in play, the fail card counts what the HUD counted, the legend on the pause card). Full text of every round: `git log -p -- experiments/small/night-bells/NOTES.md`.
