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
  counts with them).
- Besides the lines: four short puzzles in order of difficulty (one to three nights, fixed
  weather and stock, one clean solution each, saved apart from the campaign), the daily line (one seed and one middle line for everybody, changes at
  00:00 UTC), stars that unlock wagon gear, trust that carries from line to line, the crews' book
  (what each foreman has said and how they stand with you), and "ride the line" after a win.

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

Measured against 4.17.0, and unchanged on 4.18.0 (even trust .5, mid exertion): three nights freely; a fourth for a bonus;
more only for a promised night off; below trust .44 a bonus stops working; conviction .6 or more
on `risk` or `owed` cannot be insisted past. Trust after one broken promise .375, two .281; after
one kept .55, four kept .672.

Two things learned on the way:

- HF 4.17.0 moved trust on a promise without emitting its `voice-promise` event (lab-4l39, fixed in
  4.18.0). The adapter now reads trust from the last promise or evidence event.
- One persistent run per gang gave near-uniform assent (reason `curiosity:unknown`), because the
  person's needs did not change between asks. Hence a fresh run per ask with authored needs.

`hf/crew-hf.js` is a bundle of `hf/crew-hf.src.mjs`; rebuild with `node hf/build-hf.mjs`.

## The gate

`node check.mjs [runs]` runs `rules.test.mjs` (hand-worked cases) and then six bots on every line.
With 20 or more runs a line it asserts the gate; `NT_CACHE=<file>` keeps HF answers between runs
(delete the file after any change to `people.js` or the adapter); `NT_FAST=1` skips the mid-game
switch runs.

Wins of 20 per line, 2026-12-22:

| line   | careless | rota | driver | breaker | appease | careful |
|--------|---------:|-----:|-------:|--------:|--------:|--------:|
| meadow | 0 | 5 | 0 | 9  | 20 | 18 |
| river  | 0 | 3 | 0 | 5  | 18 | 19 |
| hill   | 0 | 0 | 0 | 7  | 20 | 20 |
| frost  | 0 | 0 | 0 | 10 | 17 | 19 |
| gorge  | 0 | 0 | 0 | 2  | 7  | 17 |
| coast  | 0 | 0 | 0 | 4  | 9  | 12 |

- careless: random jobs. rota: every gang on its own trade, every night. driver: the same eye
  for the works as careful, and insists on everything. breaker: promises a night off whenever
  refused and never gives it. appease: promises whenever refused and keeps what it can; it never
  reads ahead. careful: asks, takes a no, promises only what it can keep, sits at the fire of
  whoever trusts it least.
- Appease is allowed to win. It respects the people; it is only wasteful. The policies that must
  lose are careless, rota, driver and breaker.
- Mid-game: careful play that hands over to careless at night 2 or 4 wins 0 or 1 of 20 on every
  line; handing over to driver at night 2 wins 0 to 4, at night 4 wins 3 to 13 (most on the
  easiest line), at night 6 wins 5 to 18. So the middle nights decide the line, and a good opening
  does not carry bad play home.
- Something is said, kept, broken or refused on most nights: 1.2 to 1.9 events a night for
  careful play; the longest quiet run is 1 night on meadow and 8 on coast.
- A mutant in which gangs never tire of work fails the check (2026-12-22).

Coast is meant to be hard for a fresh start: careful play with no gear and even trust wins half.
Gear and carried trust are there for it. Not measured with gear.

## The page

three.js r187 from `../kitchen/vendor/r187`, everything drawn in code as instanced batches
(`scene.js`). Sound in code (`sound.js`). Two looks (night, ember), sound and motion settings.
Save key `nighttrain:works`, format `{v:1,…}`; a line in play is saved as its setup and moves and
replayed on load. `?auto=1` plays a line through the real buttons with the careful bot and sets
`body[data-auto]` (`&level=`, `&seed=`, `&stop=<nights>`, `&bot=`); it throws if no foreman
objects on the first evening or the buttons fail to reproduce the bot's move.

## What nobody has checked

- No person has played it. Every number above is from bots.
- Whether it is fun, whether the first evening is understood without reading the rules, and
  whether the lines are in the right order for a person.
- Sound has not been heard by anyone. No real phone; Chromium at 360x660 and 390x844 only.
- English only.
- The second pass changed the page a good deal after my last full look: only the menu, one
  evening, one puzzle and one ending were looked at in a browser afterwards.

## Who made what

One lead wrote the rules, the people, the bots, the gate and the first page. A second model then
had one pass with the same licence (SECOND.md is its critique, unedited). Kept from it: the fix
for a shared answer naming the wrong job, danger fixed at dusk, the four puzzles, yard previews on
each card and on Send, trust shown on each card, shorter words, and crews drawn where they
actually went. Dropped from it: recovery code for saves from before its fix, since nothing had
shipped. Its remaining worry stands: offering a bonus first wins nearly every early line
(the `appease` column), so the habit may make early lines routine for a person.
