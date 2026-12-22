# My Shadow Has Plans · first build · 2026-12-22

Unlisted at /shadow/. Puzzle rooms: you walk, your shadow (Shade) is asked to
copy you, and she decides. Get yourself to the door and her to the dark door
inside the move limit. No person has played it.

## Rules (all in `sim.js`, pure, runs in Node)

- Six buttons: four steps, Wait, and "Your turn" (asks her to follow her own
  plan). You move first; a switch you land on changes the light before she answers.
- Each turn `people.js` describes her moment to Human Framework 4.17.0: what
  you asked (copy, stay, her plan), what else she could do (stay, step to her
  plan, step out of light), her trust in you (bond 0 to 3) and how much she
  longs for her plan (patience 0 to 3). HF's answer is what she does.
  The game writes only her lines.
- What HF's answers come to, as a player meets them:
  bond 3 trusting: copies you, even into lamp light. bond 2 wary: copies, but
  refuses light (stays, or heads for her plan). bond 1 wilful: also wanders
  to her plan when patience is 1 or less. bond 0 sulking: never copies.
  Patience 0 at any bond: her plan first. Standing in light below bond 3: she
  leaves it whatever you ask.
- Bond +1 when she reaches a plan (the moth). Bond -1 each time she refuses
  light (you pushed). Patience -1 when a copied step takes her further from her
  plan, +1 when any step takes her nearer.
- Things in rooms, one new kind per chapter: lamp light, her plan, lamp
  switches (yours), gates opened from her plate, a lighthouse beam that moves
  each turn, mirrors that flip her left and right.
- Stars: got out; within best+1 moves; Shade is happy (plans done, trust not
  lower than at the start). Stars add up over tries. A star that cannot be won
  is never shown: room 1 has two (`h0`).
- Situations are few (627), so every HF answer is worked out ahead into
  `answers.js` by `build-answers.mjs`. The page reads the table and does not
  load the HF bundle. `check.mjs` asks live HF every situation and fails if
  one differs. Rebuild after any change to `people.js`.

## Rooms and how they were made

`gen.mjs <tier> <count> <seed> [seconds]` drafts random rooms and keeps one
only when: the real solver gets out; removing any kind of thing changes the
answer; the tier's own demand holds (for example "the first ask is refused",
"she reaches her plan and then walks into light"). It measures each room:
shortest way out, her own decisions on that path, share of trap states,
whether a shadow-blind solver gets out, random-play wins in 40.
`pick.mjs <pool folder>` chooses rooms spread from easy to hard by that score,
keeps only rooms where the happy star is winnable, and writes `rooms.js`
(43 house rooms in 8 chapters, 120 dailies, 162 walk rooms). Room 1 is by hand.
The pool folder was a temp folder and is gone; rerun gen to add rooms.

Saves are keyed by a hash of the room's text, never by position. The daily is
`DAILY[(days since 2026-12-22) mod counted length]` on the UTC day; add
dailies only at the end with a step in `DAILY_STEPS` (AGENTS.md).

## Gate (`node experiments/shadow/check.mjs`, Node 26.12.0)

| Player | Rooms won of 43 |
| --- | ---: |
| Careful (knows her) | 43 (100%) |
| Blind (treats her as a plain shadow) | 2 (5%), both in the Bedroom; 0 of 37 after it |
| Careless (100 random runs a room) | 0 of 4,300 |

Her own decisions on the careful path (a refusal, going her own way, her
plan, or walking into light on trust), by third of a room: 16%, 19%, 29%.

The three players: careful = shortest way out under the real rules; blind =
plans for a shadow that always copies, takes a step, looks, plans again;
careless = any button (100 seeds a room). The check also proves every third
star, every daily and a fifth of the walk rooms, and that Hint and the
"room is lost" warning are right at every step of every best path.
Read the blind row with care: `pick.mjs` drops rooms a blind solver wins, so
that row holds by construction. And the bots play without undo, hints or the
preview; a person has all three, so a person cannot really lose a room, only
miss stars. A run that used Hint cannot earn the best-count star.
Bot results say nothing about fun.

## Modes

House (chapters open when three rooms of the one before are solved), Daily
room, Night walk (endless; one candle of spare moves, her trust carries from
room to room, no undo), Build a room (tap pieces, Shade tests it with the
solver, share by link `?room=`), Scrapbook (10 stickers, 8 medals, 4 hats for
Shade by stars). Settings: show what she will do (default on), tell me when a
room is lost (default on), motion, sound. Lab events: `move` (her verdict and
reason each turn), `undo`, `restart`, `hint`, `stuck`, `build`, `setting`.

Key `shadow:save` (v1): `rooms{id:{s,m,p,h,k}}`, `days{day:{s,m}}`, `walk`,
`made`, `stickers`, `medals`, `draft`. Settings under `shadow:set:*`.

## Checked, and not

Opened in Chromium at 360 by 660: menu, room list, room 1, six rooms from
later chapters at start and mid-way, the end card; console clean. `?auto=1`
plays four rooms through the real buttons and ends at `body[data-auto=won]`.
Not done: a person playing; sound heard; a real phone; WebKit; the Turkish
text read by a native speaker; Night walk and the room builder beyond loading
(no scripted run); `phone.mjs shadow` (left to hosted CI, the Mac was
overloaded). The lab Worker needs a deploy from `lab/` before plays record.

Known weak spots: rooms are machine-made and can feel samey; the Attic has
4 rooms; with "show what she will do" on, the next step is given away and the
puzzle is in the two or three steps after it; the walk's difficulty curve is
a guess.

The Human Framework bundle shared with The Substitute is `../kit/people/`
(`hf.src.mjs`, built by `build.mjs`); Bucket Line keeps its own copy.
