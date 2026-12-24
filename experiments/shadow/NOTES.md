# My Shadow Has Plans · first build and repairs · 2026-12-22

Unlisted at /shadow/. Puzzle rooms: you walk, your shadow (Shade) is asked to
copy you, and she decides. Get yourself to the door and her to the dark door
inside the move limit. One person has played the first five rooms (before 2026-12-23).

## Rules (all in `sim.js`, pure, runs in Node)

- Six buttons: four steps, Wait, and "Shade goes" ("Your turn" until 2026-12-23; `GO` in the code; asks her to follow her own
  plan; off when she has none left). You move first; a switch you land on changes
  the light before she answers.
- Each turn `people.js` describes her moment to Human Framework 4.17.0: what
  you asked (copy, stay, her plan), what else she could do (stay, step to her
  plan, step out of light), her trust in you (bond 0 to 3) and how much she
  longs for her plan (patience 0 to 3). HF's answer is what she does.
  The game writes only her lines.
- What HF's answers come to, as a player meets them:
  bond 3 brave ("trusting" until 2026-12-23): copies you, even into lamp light. bond 2 careful: copies, but
  refuses light (stays, or heads for her plan). bond 1 stubborn: also wanders
  to her plan when patience is 1 or less. bond 0 sulking: never copies.
  Patience 0 at any bond: her plan first. Standing in light below bond 3: she
  leaves it whatever you ask.
- Bond +1 when she reaches a plan (the moth). Bond -1 each time she refuses
  light (you pushed). Patience -1 when a copied step takes her further from her
  plan, +1 when any step takes her nearer.
- Things in rooms, one new kind per chapter: lamp light, her plan, lamp
  switches (yours), gates opened from her plate, a lighthouse beam that moves
  each turn, mirrors that flip her left and right. The Bedroom goes in smaller steps (below).
- Stars: got out; within best+1 moves (on screen "moves star"); Shade is happy (plans done, trust not
  lower than at the start). Stars add up over tries. A star that cannot be won
  is never shown: room 1 has two (`h0`).
- There are 627 situations, so every HF answer is worked out ahead into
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
(43 house rooms, 120 dailies, 162 walk rooms). Room 1 is by hand. The pool
folder is gone. Never run `pick.mjs` again: it would drop the rooms below and
move the pinned lists.

Six rooms were added by hand, at places 3, 5 and 7 of the Living room and the
Kitchen (49 then). None can be won inside its limit without "Shade goes"; before
them no room in those two chapters needed it. Ideas: her plan first, then
she trusts you through light; stand still and let her go; two plans on two sides
of a lamp; she opens and shuts your gate on her way; a slanting fence, plate
twice; both plans, then into light together. 4.3 has the tip. After the first
way out of each she says "You waited for me."

### Sixteen rooms and a new order, 2026-12-23 (65 rooms: 9 11 8 10 9 6 6 6)

The places in this part (2.3, 4.4 and so on) are those of that morning. Chapters 2 to 8 were sorted again the same evening, see
"Sorted by difficulty". Ids are right in both.

Why: the first person to play stopped at the fifth room of the Bedroom. Measured with bots, that room was the step: the only one
of the first six that a player who knows only light cannot win, and its star way has two pushes, so it ends in a sulk.

`newcomer` in `bots.js` is a careful first player: sees what one press does, plans as if a no were free and her patience had no
end, presses something else one time in ten, and half the time does not dare a press that costs trust. A lost room costs
one try and the last move is taken back. It is a guess at a person, not fitted to one. Plays of 100 with at most one lost try:

| | rooms, in order |
| --- | --- |
| Bedroom before | 75 99 93 88 **38** 65 |
| Bedroom now | 75 99 100 93 96 88 99 65 **38** |
| Hallway now | 100 100 99 99 100 97 92 42 99 98 98 |
| Stairs before | 89 31 98 90 91 96 2 0 |
| Stairs now | 89 31 98 90 91 0 96 2 |

The check asserts 60 or more for the first eight rooms and that each asks for at most one idea more than those before it; the old
order fails the first of these. The old fifth room is the last of the Bedroom: three solved rooms open the Hallway, so nobody has to
win it. 2.8 is a step of the same size. After it come three small rooms, one for each thing Stairs 1 used to bring at once: at once: the blue stone,
patience that runs out, a Shade who starts stubborn. They have no paper. The check asks 90 or more of them.
In the Stairs places 1 and 2 are fixed. The three rooms that stop the newcomer are now at 2, 6 and 8 with easier ones between, and the one with
the most pieces and a long way (`e1t0qr`, 7 before) is last.

The first two chapters as a player meets them, of the six first presses. "Lost at" is the earliest and the median move that loses the
room when the buttons that cost trust are never pressed and the rest is random. A dash: the room uses only what was needed before.

| Room | First presses that lose | that cost a ♥ | Lost at, first/median | Needed for the first time |
| --- | ---: | ---: | --- | --- |
| 1.1 | 0 | 0 | 2/4 | no |
| 1.2 | 0 | 3 | 2/4 | a block stops you (star) |
| 1.3 new | 0 | 0 | 2/6 | a block stops her |
| 1.4 | 0 | 1 | 5/6 | - |
| 1.5 new | 0 | 2 | 4/6 | - (one no, alone) |
| 1.6 | 0 | 0 | 5/6 | - |
| 1.7 new | 0 | 0 | 4/7 | sulk (star) |
| 1.8 | 0 | 1 | 4/5 | - |
| 1.9 | 0 | 1 | 5/6 | - |
| 2.1 | 0 | 1 | 4/5 | moth |
| 2.2 | 1 | 1 | 3/5 | into light at ♥♥♥ |
| 2.3 new | 0 | 0 | 3/6 | "Shade goes" |
| 2.4 | 1 | 0 | 1/3 | - |
| 2.5 | 0 | 0 | 3/5 | - |
| 2.6 | 3 | 3 | 3/5 | - |
| 2.7 new | 0 | 0 | 2/5 | - (a no on purpose, then the moth) |
| 2.8 | 1 | 1 | 7/8 | - |

2.9 to 2.11 are not in this table.

So 1.4, 1.5, 1.6 and 1.8 add nothing new: 1.5 gives the no of room 1 a room of its own. The bot has no memory: whether 1.5 and 1.7 prepare a person
for 1.9 is not measured.

`IDEAS` and `without` in `bots.js` find the shortest way out that never does one thing. Each new room has no way out inside its
limit without its idea (`NEW` in `check.mjs`, by id; 1.5 and 1.7 only lose the moves star). Known-bad old rooms fail the same test.
Places are the new ones.

| Room | Id | Idea |
| --- | --- | --- |
| 1.3 | 1f2v8ob | A block stops her while you walk: that is how you two get apart |
| 1.5 | 1m4dfs1 | One no holds her where you want her (star) |
| 1.7 | 1e2c03q | She sulks on her door and stays there while you walk on (star) |
| 2.3 | 9z5j7b | "Shade goes", in four moves |
| 2.7 | 12anqo9 | Lose a heart on purpose; her moth gives it back |
| 2.9 | c3t5rq | The blue stone is a thing she wants too; with it she trusts you enough for the light. Without it in the room there is no way out |
| 2.10 | e0eq3o | Each step away empties her patience, then she goes to her moth herself. With patience 3 at the start it takes 8 moves, not 6 |
| 2.11 | 4gb4mw | She starts at trust 1 and goes to her moth first, whatever you press. At trust 2 it takes 6 moves, not 4 |
| 3.3 | jwymmh | She goes to her moth by herself while you walk your way |
| 3.4 | 1ytduug | The same, but first you must bring her out of line |
| 4.4 | 1n52wjf | Turn the lamp on over her: she jumps to where she has to be |
| 5.8 | 65rxd1 | You cannot send her to the plate; she wanders over it and opens your gate |
| 6.3 | 1oe9fdd | The beam pushes her along |
| 7.3 | 1pnca28 | Trade places: each starts beside the other one's door |
| 8.3 | yp8ljd | She opens your gate from the plate, then your lamp makes her jump |
| 8.5 | 4nr79p | Make her sulk: now she does only what she wants, and that opens the gate |

Found by random search and hill climbing for one needed idea, then every wall, light and block that changed nothing was taken out
(not in 1.5 and 7.3, where some keep a shorter way shut or show the idea), and chosen by hand. All have a happy star inside the limit.
The other rooms keep their text and chapter. After the first two places the Stairs, Porch, Mirror and Attic go roughly from easy to hard by the
same bot, and in the Living room `ktpw82` and `f8etwb` changed places (now 4.6 and 4.9) and `1xljkbi` went last (4.10). The later chapters are not even: the newcomer loses 0 to 12
tries (12 is its end) from one room to the next.

Tried without a result: a room that needs Wait (bumping a wall does the same), a sulk that only the moth of the Hallway
ends, a no and a mirror in one room, a stubborn start that has no way out in time at trust 2 (44,000 small grids).

An old save keeps what it had: rooms count by id and none left its chapter, so every open chapter stays open. The new rooms are
simply unsolved, and Play goes to the first of them. The check pins the 49 old ids to their chapters.

### Sorted by difficulty, 2026-12-23 evening

An outside playtest found the first Hallway room hard and the third easy, the first Stairs room a cliff, and the first Living room easier than
any Stairs room. `difficulty` in `bots.js` is now one number for a room: the shortest way out minus 1, plus squares / 4, plus the number of ideas
its door needs (`IDEAS`), plus a tenth of the newcomer plays of 100 that lose the way twice or more. The weights are a choice, not fitted.

Each chapter after the Bedroom goes up by it. Exceptions, pinned in `check.mjs`: `7phsrk` opens the Living room and `6rvx0e` the Porch, since
they show the lamp and the beam; and the three small rooms that end the Hallway stay last, as the way into the Stairs. The Bedroom is unchanged.

| | first | last |
| --- | --- | --- |
| Hallway | 9z5j7b 9.1 | 1njz6zp 23.8, then c3t5rq 8.3, e0eq3o 13.2, 4gb4mw 10.2 |
| Stairs | jwymmh 13.2 | e1t0qr 31.3 |
| Living room | 7phsrk 16.8, then 1n52wjf 15.3 | 18jwwu2 37.7 |
| Kitchen | pzf7n 20.1 | 17w9xas 38.8 |
| Porch | 6rvx0e 16.9, then 1oe9fdd 15.6 | ke1bf5 35.7 |
| Mirror | ub1srb 16.7 | 1e7hf21 37.0 |
| Attic | yp8ljd 25.8 | 4zgpyu 38.9 |

- No room was made: the Stairs had a gentle one (`jwymmh`, 4 by 4, the newcomer wins 98 of 100), it was only third.
- The old rule that places 1 and 2 of a chapter may not change is gone. It never protected a save: stars, pages and hints are kept by id, a
  chapter opens by the number of solved rooms before it, and the diary by the number of pages found. `check.mjs` pins every old id to its
  chapter; `page-check.mjs` opens an old save and compares stars, pages and open doors.
- The measure and the playtest disagree once: the player found `iesbio` easier than `emeusf`; the newcomer wins 31 and 89 of 100. `iesbio` stays later.
- Lessons (`TIPS`, `LESSONS`, `waited` in `main.js`) go by room id, so they move with their room.
- A room that a player went past without opening it has a dot in the list (`isFresh`). Opened rooms are kept in `shadow:met`, not in the save.

Saves are keyed by a hash of the room's text, never by position. The daily is
`DAILY[(days since 2026-12-22) mod counted length]` on the UTC day; add
dailies only at the end with a step in `DAILY_STEPS` (AGENTS.md).

## Gate (`node experiments/shadow/check.mjs`, Node 26.12.0)

| Player | Rooms won of 65 |
| --- | ---: |
| Careful (knows her) | 65 (100%) |
| Blind (treats her as a plain shadow) | 3 (5%), all in the Bedroom |
| Careless (100 random runs a room) | 0 of 6,500 |
| Knows only light (reported, not asserted) | 21 (32%); by chapter 8/9 1/11 0/8 2/10 1/9 4/6 3/6 2/6 |

Her own decisions on the careful path, by third of a room: 20%, 20%, 26%. The
Porch falls to a player who knows only light in 4 of 6 rooms: too easy there.
Careful = shortest way out under the real rules; blind = plans for a shadow that
always copies, a step at a time; careless = any button. The check also proves every third
star, every daily and every walk room, and that Hint and the
"room is lost" warning are right at every step of every best path. It also
checks the warning against an unbounded search in random play, the logic in
`play.js` (hint, end card, pushes, save merge, builder), the walk (below), and
runs `page-check.mjs`: the real `main.js` on a stand-in browser. About 78
seconds of processor time; `CHECK_ALL=1` plays 60 walks a player, not 16.
The blind row holds by construction: `pick.mjs` drops rooms a blind solver wins.
The bots play a room without undo, hints or the preview; a person has all three,
so a person can hardly lose a room, only miss stars. A run where Hint showed a button cannot earn the moves star, also after
Restart; "Try again" or opening the room anew is a new run.
Bot results say nothing about fun.

## Hint in two steps (`hintWay`, `nextGoal` in `play.js`)

The cost line shows only when there is a star to lose: not when it is won already
or out of reach.

First press in a position: Shade says what comes first (moth, button, plate,
mirror, a push, her own way, a jump from light, or both doors) and the square
glows. Free. Second press: the button, and the moves star is gone for the run.
A move, Undo or Restart clears it. Of two ways just as short Hint takes the one
that keeps her happy. From the Stairs on the first thing is 2 moves away
(median); in 11 of 45 rooms it is the next move, so there "where" gives it away.

## Shade's diary (`diary.js`, `pages.js`, words `page0` to `page7`, `pageEnd`)

52 of 65 rooms have a paper on one floor square; only Shade picks it up, and it
counts when both get out in that run (a way out with it costs 2 to 5 moves
more). The nth paper found in a chapter is that chapter's page n, whichever
room it was in, so the story reads in order. All 52 open the last page and one
medal. No stars, no hats. The story: she hints at a secret plan; it is a small
soft night sky of moths and blue stones, so that you can turn off the lamp.
`build-pages.mjs` chooses squares and keeps those already chosen: run it after
adding rooms, then add words in both languages. The check proves: plain floor,
not on the way that keeps her happy, never on Hint's way, not by luck (1 of
10,400 random runs), as many words as papers.
No paper: 1.3 1.5 1.7 2.3 2.9 2.10 2.11 (one new thing each, on purpose); no good square: 1.1 1.4 2.1 2.5 2.8 3.4.
Room 1.2 has a paper but opens with the tip about light, so its end card is silent
about a page left behind until the player has been told what a page is (the next room with a paper, 1.6,
a tap on the paper button, or 1.2 again). All Attic rooms have a lamp, so no page
may say there is none; the check reads the pages of each chapter for that.

## Colours and the daily's word

`looks.js` has a floor, block and sky set for each chapter; pieces keep one
colour. The check keeps the distance (CIE Lab) of floors and blocks from every
piece. The daily and the walk go through the sets in turn. Until 2026-12-23 the daily said easy
(shortest way up to 9), medium (10 to 12) or hard: 30, 48 and 42 days. A bot
that slips on 20% of its moves wins 75%, 71% and 64% of them, so the word told length more than difficulty. Now
`hardness` in `play.js` has a letter for each daily, from the tries a beginner bot loses, the length, mirrors and beams; a daily with a piece
the player has not met is never called easy. It is a bot's measure too. The letters (`HARD`) stand in the order of `DAILY`, so that order must not
change; how they were made is in the comment beside them.

## Night walk (`walk.js`, pure; `RULES` has every number)

One candle, always written as the picture and a number: 18 at the start. A move
burns 1, a moth or blue stone brings 4 once, Undo burns 1 more, each press of Hint
burns 2. Undo and Hint are refused when they would put it out, and Hint also
when too little would be left to get out. A room brings its shortest count *at
trust 2*, less 4% for each room behind you. So a Shade who trusts you (shorter
ways) saves candle and a stubborn one costs it.

After each room: saved, then two doors with their shortest way, candle and
pieces. A door the candle cannot pay for (`pays`, moths counted) says so and
stays shut; with two of them the walk ends there and says so. Before this, a
walk without slips always ended inside a room that was lost on entry. A dead
end in a room is told with the number of Undos that repair it, or as the last
room when the candle is too short.

A sulk is lifted to trust 1. "Sit together" (2 candle, trust +1) shows only at
trust 1 and only when a room can still be paid for afterwards. Each door then
shows its shortest way now and after sitting, before the player pays.

The walk is kept in `shadow:run` after every move and at every choice of doors
(`packWalk`, `openWalk`): the room, the moves so far, the candle, and
`hint`: a clue that was paid for in this position and how far it was shown. The menu says
"Night walk · room 3" and goes on. A reload gives nothing back. End walk or a
candle that is out clears it. "Menu" in the options and between rooms leaves
with the walk kept. One walk for a browser: with two tabs the last write wins.
Doors come from the seed and the room number, so a kept walk meets the same ones.

`best.js` holds the shortest count of 162 rooms at trust 0 to 3, made by
`build-best.mjs`; run it again after WALK grows. The check works all 648 out.

Rooms cleared, 10th / 50th / 90th and mean of 60 walks, played by bots:

| Bot | Rooms | Mean |
| --- | ---: | ---: |
| never slips, plans moths and doors | 22 / 23 / 25 | 23.2 |
| 15% slips, plans moths and doors | 11 / 15 / 19 | 14.8 |
| 15% slips, plans doors only | 9 / 13 / 16 | 12.6 |
| 15% slips, plans moths, any door | 6 / 9 / 14 | 9.3 |
| 15% slips, shortest way, any door | 5 / 9 / 12 | 8.3 |
| 30% slips, plans moths and doors | 2 / 7 / 11 | 6.7 |
| 30% slips, plans doors only | 2 / 6 / 10 | 5.8 |
| 30% slips, plans moths, any door | 2 / 4 / 7 | 4.3 |
| 30% slips, shortest way, any door | 2 / 4 / 7 | 4.3 |
| shows the move every time | 0 / 0 / 1 | 0.3 |
| plain shadow, or random | 0 / 0 / 0 | 0 |

Door choice carries most of the gain; the moths add about 2 rooms at 15% slips
with planned doors. For a player who slips 30% and takes any door they add
nothing. Moths brought 3 before; then they added 1.2 rooms there (100 walks),
at 5 they add 3.7 but walks grow long. The check asserts the two gains apart.

The best door is nearly one sum of what is printed on it (candle, less the
shortest way, plus the moths): a reviewer's bot that only adds came within half
a room of a full planner (measured before these changes). Kept on purpose: a
beginner can choose well by reading, and the puzzle is inside the room.

Sit together, rooms gained over never sitting, 200 paired walks (seeds 101 to
300): planners +0.2 (standard error 0.1) at 15% slips and +0.5 (0.1) at 30%;
players who read the two numbers +0.2 (0.1) and +0.1 (0.05). Small, and never a
measured loss. For planners it is right in about 3 of 4 offers; it shortens the
next room by more than it costs in about 1 of 5. At 1 candle it was nearly
always right, at 3 it was worth less.
Records from the older walks stay; moths that bring 4 make walks 1 to 2 rooms longer.

## Modes

House (chapters open when three rooms of the one before are solved), Daily
room (the first win of a day is the one kept and shared), Night walk (below), Build a room (tap pieces, Shade
tests it with the solver, share by link `?room=`), Scrapbook (11 stickers, 8
medals, 4 hats for Shade by stars). Room maker needs a room that differs from
the sample. Settings: show what she will do (default on), tell me when a
room is lost (default on), motion, sound. Lab events: `move` (her verdict and
reason each turn), `stuck` (once per dead end), `undo`, `restart`, `hint`, `build`, `setting`. A run's start has her trust
(`bond`), and the room text for a built or friend's room; its end counts undos.

`play.js` holds what happens around a turn, with no page in it: the hint, when
the end card may come, the save merge and the builder's plot. "Room is lost"
searches only as deep as the moves left and drops states too far from a door:
exact unless it hits 12,000 states, then it says nothing. Test and room links
share one cap (200,000 states); past it the page says "not sure".

Two tabs share one save: every write first merges what is stored (`mergeSave`).
A tab writes its builder draft only when it saves a builder edit.

Key `shadow:run`: the Night walk in progress (above). Key `shadow:save` (v1): `rooms{id:{s,m,p,h,k}}`, `days{day:{s,m}}`,
`pages{id:1}`, `walk`,
`made`, `stickers`, `medals`, `draft`. Settings under `shadow:set:*`.

## What a press costs, lost rooms and the menu (2026-12-23)

A move that would cost trust (`costs` in `play.js`: she refuses the light) is marked before it is pressed: striped button with −♥, a cross on the
square. The first press only asks: she shakes her head and says why, and nothing is counted, no candle burnt. The same direction pays after
0.5 s; counted from the first press; a sooner press does nothing, so a double tap never pays. Any other move clears the question. Buttons, keys and swipe share
this. Setting `ask` (`shadow:set:ask`, default on).

A no on her dark door is asked in other words (`askHere`): there it helps, because she stays where she has to be.

A lost room stays on screen with one sentence on what went wrong and a bar over the buttons: "Take back N moves" (`takeBack` finds the
smallest N with a way out) and Restart. The buttons stay, so while moves are left a player may play on. Out of moves says who is still how far
from the door (`short`, walls only). Being out of moves opens no end card; the run ends as `lost` on Restart or on leaving. Restart after the
last move is the same try: a shown move still costs the moves star. The bar ignores presses for 350 ms. Hint in a lost room takes the moves
back first. From the second loss Hint is offered, and the rooms in `IDEAS` name their idea. The early word that a room is lost waits until two
rooms are solved. In the walk, taking back burns as much candle as that many Undos, and End walk asks once while rooms are ahead.

What is explained when: one line a move. The lesson of the room (`TIPS`, `LESSONS`, by id) goes first, then the rule of a trust or of patience
the first time it changes, then her own words; a quiet move explains what is on screen and was never explained. Kept in `shadow:met`, apart from
the save. With the Hallway open and none of it solved, Play and "next" go to the first Hallway room and the bedrooms that are left stay open.
The end card says what is still missing, and the replay button names it.

Menu: Daily from 4 solved rooms, Night walk from 6, Build from 9, or as soon as a save shows it was used. These numbers and the 0.5 s are choices,
not measured. New lab events: `ask`, `back`, `out`. Runs lost before and after 2026-12-23 are not comparable, since a lost room can be continued.

## The picture (2026-12-23)

- The camera looks from one fixed height (`SIN` .9 in `view.js`): a height of 1 covers .48 of the square behind. It used to turn with the room.
- The two doors lie flat on their own squares: one arch, a picture of the one who has to stand there, a green rim for you and a purple one for
  her. The rim turns white and glows while the right one stands on it. Nothing stands behind the mat any more.
- Nothing hides the square behind it: `check.mjs` puts a box round every piece, both figures (she in her crown) and the paper in all house,
  daily and walk rooms, and compares each with everything one or more rows behind. At most 16% of a square and 11% of a thing on it is
  covered; the limits are 20 and 12. The old standing door fails. `furnish` lowers a piece that would hide more. Figures are measured
  standing still, not in the middle of a jump.
- One plain slab a square, light and dark in turn, and one dark line round each, drawn over the light. No planks or patterns, so every line is a
  border. The wall and what hangs there are darker, and the window is at most one square wide.
- At her feet two bars, as on a pause button, when she sulks, waited, or said no. Out of moves: she sinks down with her eyes shut.
- Motion off: a no is one held picture. The dark dot shows on a beam square that goes out next. The title scene is made once and used again.

The pieces of the room maker and the walk doors are drawn in `style.css` (`.ic[data-p]`) after these models, and the goal lines say "green door" and
"dark door": change both when the doors, Shade or the colours change.

`models.js` builds furniture, doors and figures, `title.js` the menu scene, `looks.js` the colours; everything that stands still is merged
into a few meshes and the light pools are painted once a room. The numbers of draw calls were not measured again. `check.mjs` does not test where
the light is painted: look at a picture after changing it. Sounds are made in `sound.js`, never heard by anyone yet.

## The paper room (`flat.js`, `cut.js`, 2026-12-23)

A browser without WebGL used to show a red bar and an empty box. Now the same room is drawn as a paper-cut picture on a 2D canvas. It starts when
`view.js` cannot, when `?flat=1` asks for it, and when the 3D picture was lost and has not come back after two seconds in sight (then on a new
canvas, at the move where the player is). `nogl` is said only if there is no 2D canvas either. Options has the choice too (`picture`: `3d`, the
default, or `paper`; coordinator's yes, 2026-12-23), also in the middle of a room. Each picture has its own canvas and is made once. The choice is not offered
where 3D has failed. A run's start record has `picture` (the setting) and `drawn` (what was really on the screen: `3d`, `paper` or `none`), so a browser
without 3D is not counted as a player who chose paper; each change is a `setting` record.

- `stage()` in `flat.js` has the members of `stage()` in `view.js`, the same times and the same signs. A new member there needs one here:
  `check.mjs` compares with what `main.js` asks for. Colours come from `looks.js` for both. `cut.js` has the shapes: child, Shade, furniture, doors, pieces.
- What stands still is painted once on a second canvas; a frame draws that picture and what moves, back row first. The light of lamps and beams is painted once for each state of them.
- The rules of "The picture" hold here too: one plain sheet a square, doors flat on their own square, a window at most one square wide, at most 20% of the
  square behind hidden. A square is .86 as high as wide (`K`).
- `parts.seen` lists what the last frame drew. The checks ask that list; they do not see the picture. Look at it after a change.

## Small repairs after the outside playtest (2026-12-23)

- A no that also carries her to a moth says −♥ +♥ on its button (`swaps`). Before, it said nothing about the heart.
- Steps to her dark door go around light below ♥♥♥ (`herWay`); with no way around, the text says that light is in the way. The beam moves on, so it blocks nothing.
- A lamp that is off is read as "Lamp, off". English says "blue stone" everywhere; ids and keys in the code still say gem.
- G is "Shade goes", Space stays Wait. Both are shown only where a mouse is the main pointer.
- The first time ever that a piece is explained, the line begins with "New: Mirror" and two of its squares glow; the daily's button in the menu says
  it before. Kept in `shadow:met`. No daily was changed.
- The medal says "A win without a push in 5 rooms": it counts best results, so rooms that were pushed in at first count too.
- "Pervane" stays the Turkish word for the moth; "gece kelebeği" has an adult slang meaning.

## Two first-time players (2026-12-23)

Two agents who read no code played by pictures and touches: 24 rooms, the daily, the walk and the room maker each. The first would have stopped at
Bedroom 6 (a door hid a square) or Stairs 1; the second at Stairs 1 or 2, "tired but pleased" after Stairs 8. Best liked by both: using her refusal
or her sulk to park her on her door, the diary, Take back. Changed after the second: a hint on the square she stands on says to lead her off first;
a turn that costs a ♥ and wins one says both; a lost room says "3 moves ago", not "after move 6"; walk doors are a real choice. Both plan more
than a person does, so their tries say little about difficulty. The jump at Stairs 1 is gone since the evening order.

## Checked, and not

Opened in Chromium at 360 by 660: menu, room list, room 1, six rooms from
later chapters at start and mid-way, the end card; console clean. `?auto=1`
plays four rooms through the real buttons and ends at `body[data-auto=won]`.
The repairs of 2026-12-22 (round 2), Hint in two steps, the walk, the
diary, the six rooms and the colours ran only on a stub page and a stub renderer
in Node, not in a browser:
the bump and the door moment are unseen.
Seen on 2026-12-23 in Chromium at 360 by 640: the start of the new rooms 1.3, 1.7, 4.4, 5.8, 7.3 and 8.5 (whole room and all buttons on screen);
the other new rooms were not seen then.
Later that day, at 360 by 640 and 390 by 780: 1.6 1.8 2.9 2.10 2.11 3.6 3.8 4.2 5.4 6.3 7.3 8.5 at the start; at 360 by 640 also a win, a no, a sulk,
out of moves, a press that only asks (motion on and off) and the menu again after two rooms. Then the merged page, at both sizes and in both languages: the menu (new, used), 1.1 1.2 1.6 2.1 2.9 2.10 2.11 3.1, a lost room with a move left and with none,
three end cards, the daily, the first walk room, the doors of a walk, the room maker with a test. Playing the later rooms by hand: not done. The scripts that searched for the new rooms were not kept.
The paper room, evening of 2026-12-23, Chromium with WebGL off and `--disable-gpu` (16.7 ms a frame): at 360 by 640 the menu, room 1 from the first tap to the end card (Hint, a no, both leaving through the doors),
one or more rooms of all eight chapters, a daily with a mirror and one with a beam, the first walk room, the room maker, the scrapbook, a hat in the menu and in a room, −♥ +♥ on its button, the "new" dot; at 1280 by 800 the menu, 1.1, the room list
and G in the Attic. English and Turkish were mixed over these. With WebGL on, a context taken away by script: paper took over at the same move, and a tap still walked. A made room played on paper, and a context lost by a real device: only on the stub page or not at all.
The headless shell takes no screenshot with `--disable-gpu` on the Mac mini, not even of an empty page; full Chromium (`channel: 'chromium'`) does.
Not done: a person playing past the first five rooms, or in the new order; sound heard; a real phone; WebKit; the Turkish
text read by a native speaker; the room builder beyond loading (no scripted
run); the glow of Hint, the door screen of the walk, the paper and the diary seen by anyone; `phone.mjs shadow` (left to hosted CI, the Mac was
overloaded). The lab Worker needs a deploy from `lab/` before plays record.

Known weak spots: rooms are machine-made and can feel samey; the new order and the three rooms before the Stairs were measured on bots only; with "show what she will do" on, the next step is given away and the
puzzle is in the two or three steps after it; the walk is tuned on bots only.

The Human Framework bundle shared with The Substitute is `../kit/people/`
(`hf.src.mjs`, built by `build.mjs`); Bucket Line keeps its own copy.
