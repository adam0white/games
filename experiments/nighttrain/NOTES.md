# The Night Train

Unlisted at `/nighttrain/`. Fourth build of the Human Framework round (2026-12-22), from the
large concept card "The Night Train". Built in the big-leap lane: rules in Node first, then the
page.

## The game

You are the engineer of a railway built at night. Four gangs (Maren track, Hale bridge, Rook
tunnel, Isla haulage) each take one job a night: lay track, build the bridge, cut the tunnel,
haul rails, timber the rock, or rest in camp. Each foreman answers before you send them. A no can
be met three ways: accept it, promise something (a night off tomorrow, or a bonus on the next
payday), or insist. Promises come due. A broken one leaves that gang owed, and they will not work
until it is made good; the other gangs hear of it. Finish every stretch before the last night.

- Six lines in order of difficulty. Each adds one thing: meadow (rails and rest), river (a
  bridge, rain, lamps), hill (a tunnel that needs timber), frost, gorge (storms), coast (all of it).
- Each evening: one job per gang, one promise or insist per gang, the shop (rails, lamps, timber,
  a feast), settling a broken bonus, and sitting at one gang's fire (free; they talk, and it
  counts with them). A crew that has nothing to do walks back and rests.
- Besides the lines: four short puzzles in order of difficulty (one to three nights, fixed
  weather and stock, saved apart from the campaign), the daily line (one seed and one middle line for everybody, changes at
  00:00 UTC), stars that unlock wagon gear, trust that carries from line to line, the crews' book
  (what each foreman remembers and how they stand with you), and "ride the line" after a win.

## Who decides

Human Framework 4.18.0 decides every answer. `people.js` only states the situation. The package is
installed under the alias `@adam0white/human-framework-4-18`, because the story games' saves need 4.17.0.

- Memory: every kept promise, broken promise and felt act is a ledger entry per gang. `standing()`
  replays the ledger into a fresh HF run as `voice.promise-received` and `voice.evidence-received`
  inputs and reads HF's trust in the engineer's voice.
- Answer: `answer()` opens a fresh HF run for one ask, with that trust, the gang's exertion and
  needs (rest wanted after nights in a row, esteem lowered by being pushed or owed, safety lowered
  by an accident), the job as the suggested option, camp as the alternative, and the foreman's
  principles as norms (`spent`, `risk`, `owed`) with authored convictions. HF returns assented,
  refused or deferred; `insist` turns a deferral into compliance and never turns a refusal.
- Nothing overrides HF's verdict. The rules then apply consequences HF does not model: output,
  accidents (34% when the job is dangerous, or when a tired gang is pushed), pay and weather.

The numbers in this paragraph were measured under rules 1 on 4.17.0 and 4.18.0, and were not measured again for rules 2 (even trust .5, mid exertion): three nights freely; a fourth for a bonus;
more only for a promised night off; below trust .44 a bonus stops working; conviction .6 or more
on `risk` or `owed` cannot be insisted past. Trust after one broken promise .375, two .281; after
one kept .55, four kept .672.

Two things learned on the way:

- HF 4.17.0 moved trust on a promise without emitting its `voice-promise` event (lab-4l39, fixed in
  4.18.0). The adapter now reads trust from the last promise or evidence event.
- One persistent run per gang gave near-uniform assent (reason `curiosity:unknown`), because the
  person's needs did not change between asks. Hence a fresh run per ask with authored needs.

`hf/crew-hf.js` is a bundle of `hf/crew-hf.src.mjs`; rebuild with `node hf/build-hf.mjs`.

## Rules 1 and rules 2

`setup.rules` says which rules a line is played under. A setup without it is rules 1, so every save from
before 2026-12-23 replays to the same state; `old-saves.json` holds 15 such saves with their final states and
`rules.test.mjs` replays them. New lines and puzzles use rules 2. The daily changes on 2026-12-27 (`RULES_FROM`).
Trying an old campaign line again starts it under rules 2.

Rules 2, against the habit "bonus on the first no, otherwise the default plan", which won the early lines:

- A bonus works once. Until it is paid, another one to that crew changes nothing.
- A truly tired crew (four nights in a row, or almost no energy) does not work for coin. Only rest helps.
- A kept night off earns more trust than a paid bonus. A broken word costs trust with every crew.
- A crew with nothing to do rests in camp (`said[i].idle` says why) and is owed nothing for it.
- On the last night no rest can be promised, and a bonus only with the coin in hand.
- The works are longer, and the first line opens with one tired crew, not two.

- A night off promised on the finishing night is given before the train runs. It takes one spare night (`waited`,
  `spare()`), so it can cost the third star. Before, that promise was free.

What beats the habit is mostly the longer works and earlier tiredness.

Tried on 2026-12-24 and dropped: **a foreman asks for one named night off**, some nights ahead, in the second half of
a line. Measured on 20 seeds of five lines in four versions (a no costs more or less trust, one or two nights off, a
rested crew works harder afterwards). Always yes, always no and three rules a player could follow from the screen
(is the work ahead of plan, will they be tired by then, how much of their trade is left) ended within noise of each
other, so the answer would be a coin flip. On the longer lines most asks changed nothing.

`suggest.js` is the plan each evening opens with. `why()` in `sim.js` names the fact behind a no for the
crew's words (it explained 477 of 496 noes in ordinary play, 181 of 244 in wild play). It explains only: the page
asks HF before it shows any offer. `puzzles.search.mjs` counts clean solutions and is run by hand: under rules 2
delivery has 2, downpour 26, rock 12, crossing 60.

## The gate

`node check.mjs [runs] [--line=meadow,river] [--mutant=loose|bonus|kind]` runs the rules tests and then ten bots on
every line. It asserts only with 20 or more runs a line; below that it prints. `NT_CACHE=<file>` keeps HF answers
between runs (delete it after any change to `people.js` or the adapter); `NT_FAST=1` skips the mid-game switches.

The whole gate passed on 2026-12-24 at 20 runs on every line, with the switches and the browserless tests, in 74 seconds
on the Mac mini. The coast failed first ("too quiet": eight evenings in a row with nothing to settle). Its rules 2 plan
went from twelve nights to eleven, with shorter works and more frost, and the check stayed as it was.

Wins of 20 (careless, rota, driver and breaker win 0 everywhere):

| line   | habit, rules 1 | habit, rules 2 | thrift | careful | careful with three stars |
|--------|---:|---:|---:|---:|---:|
| meadow | 20 | 10 | 0 | 20 | 5 |
| river  | 17 | 1 | 1 | 18 | 8 |
| hill   | 20 | 0 | 2 | 20 | 3 |
| frost  | 19 | 0 | 0 | 20 | 16 |
| gorge  | 7 | 1 | 0 | 19 | 14 |
| coast  | 13 | 4 | 5 | 16 | 12 |

The same runs, all the other bots:

| line   | appease | habit | thrift | shopper | restful | careful | cold | spare nights |
|--------|---:|---:|---:|---:|---:|---:|---:|---:|
| meadow | 0 | 10 | 0 | 0 | 15 | 20 | 5 | 0.75 |
| river  | 0 | 1 | 1 | 2 | 6 | 18 | 5 | 0.45 |
| hill   | 0 | 0 | 2 | 4 | 1 | 20 | 0 | 0.55 |
| frost  | 0 | 0 | 0 | 0 | 3 | 20 | 10 | 0.85 |
| gorge  | 2 | 1 | 0 | 2 | 2 | 19 | 9 | 0.65 |
| coast  | 4 | 4 | 5 | 9 | 11 | 16 | 6 | -0.05 |

- careless: random jobs. rota: every crew on its own trade, every night. driver: insists on everything.
  breaker: promises whenever refused and never keeps a night off. appease: promises whenever refused and keeps what it can.
  habit: a bonus on every no. thrift: habit, only with the coin there. restful: a night off on every no.
  careful: takes a no, promises what it can keep, visits whoever trusts it least. cold: careful without rest promises.
- Restful wins meadow 15 of 20 and is not gated. Careful play that never buys wins 10, 0, 0, 2, 2 and 4 of 20.
- Coin may turn at most 75% of plain noes; real play measured 52 to 58%, the `bonus` mutant 79 to 81%.
- The mutants `loose` (old work lengths), `bonus` and `kind` each fail the gate on the lines they were run on.
- Not measured with wagon gear or carried trust.

## The picture

- `scene.js`: the valley in 3D, three.js r187 from `../kitchen/vendor/r187`, all drawn in code.
- `flat.js`: the same valley from the side on a 2D canvas, with the same `draw(state, options)`.
- `night.js`: one night as a timeline of up to 5 s (who walks where, what each crew adds, dawn), used by both.
  `node night.test.mjs` checks 3496 bot nights against the rules.

The page tries 3D, then the flat picture on a fresh canvas. If 3D draws fewer than about 15 frames a second for 2.5 s, as
software WebGL does, the page changes to the flat one. `?picture=flat` or `?picture=3d` keeps one. `body[data-picture]` says
which is drawn. Keep the picture no wider than 4.2 to 1: the 3D one cuts off the camp beyond that.

Frame times in headless Chromium on an M4: 3D under 1 ms on the graphics card and 47 to 131 ms in software; flat 1 to 13 ms.

## The page

- `main.js`: every tap goes through `attempt()`, which puts back a move the rules refuse. `offers()` shows only
  offers that turn a no into a yes for work that adds something. The Send button says what sending costs: somebody hurt,
  a broken word, 0 yards, a lost line.
- `report.js`: the sentences for the night, for dawn, and for the ride (one true moment a stretch, read from the replay).
- The first campaign line opens the page step by step: night 1 has only Send, night 2 the offers, night 3
  jobs and payday, night 4 everything. `taught` (0 to 4) in the save keeps how far it got. A save without it, any other line, a puzzle or a daily
  has everything. `?hint=0` does not change this, because it is the game's own text. On night 1 a crew that would refuse is already in camp.
  In a bot trial of this opening (12 seeds) careful play still won 12 of 12.
- A won wagon item is put on when the wagon is empty.
- Keys: 1 to 4 crews, T B U H R C jobs, F M I V offers and the visit, Enter sends. `?keys=1` shows them.
- Save key `nighttrain:works`, format `{v:1,…}`; a line in play is its setup and moves, replayed on load.
- `?auto=1` plays a line through the real buttons with the careful bot, with every control open, and sets `body[data-auto]`
  (`&level=`, `&seed=`, `&stop=<nights>`, `&bot=`). It throws if the buttons cannot make the bot's move. `breaker` always stops there, and
  `shopper` can, because they ask for offers that the page does not show.
- `page.check.mjs` plays nights 1 to 3 of the first line with taps, with and without WebGL, at 390x844, 360x660 and 1440x813, and
  looks at overlap, cut text, the Send button, the picture's pixels, an old save, a strike, the ride, keys, reduced motion and auto. `--break=picture` and
  `--break=blank` take the picture away and must fail.
- At 360x660 a night with two broken promises is taller than the screen; it scrolls under the Send button.

## What nobody has checked

- No person has played rules 2 or this page. One tester played an earlier build without WebGL and
  found a good puzzle that looked like a form; this version answers that, and nobody has said yet whether it does.
- The whole gate at 20 runs (above).
- Sound has not been heard by anyone. No real phone, no Safari, no Firefox. 60 frames a second on a real display.
- Memory over a long session. English only.

## Who made what

One lead wrote the rules, the people, the bots, the gate and the first page. A second model then
had one pass with the same licence (SECOND.md is its critique, unedited). Kept from it: the fix
for a shared answer naming the wrong job, danger fixed at dusk, the four puzzles, yard previews on
each card and on Send, trust shown on each card, shorter words, and crews drawn where they
actually went. Dropped from it: recovery code for saves from before its fix, since nothing had
shipped. Its remaining worry, that offering a bonus first wins the early lines, is
what rules 2 answers.

The third pass (2026-12-23) had three owners in turn: the rules, the picture, the page.

## Second blind player (2026-12-24, 54 evenings)

Finished lines 1, 5 and 6 (two, three and three stars); always promising rest lost line 5 by 2 yards, always insisting
lost line 6 by 14. Best evenings: planning around a coming storm. Dull: the last two evenings of a line that is already won.
Fixed: cards that moved when a hurt crew was picked, a last tap that opened "More games", a wet bridge that nobody
explained, stars shown on a lost line, trust and frost missing from How it works, an injury that hid a broken promise.
Not built: they rarely weighed a promise, since a night off fits most plans. Their idea is a rule: let a promised night
fall on a night that crew is badly needed, and show what breaking it would gain. The free nightly visit is a chore.
They found line 6 easier than line 5 (one run, no storm fell); the bots say the opposite, 16 against 19 of 20.
One fixed habit is still too good: always promising rest wins 15 of 20 on line 1 and 11 of 20 on line 6.
