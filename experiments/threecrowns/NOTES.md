# Three Crowns

One supper table grows from the well across a valley. People answer when it reaches them, and they can say no.
Win when enough crowns sit at it. One line of table and one answer a turn. Unlisted at `/threecrowns/`.
Rules: `sim.js`. What people are told: `people.js`. Human Framework 4.18.0 decides every answer. No person has played this.

## The map
- 7 wide, 9 high. The well is in the centre. Three halls near the edges, one crown each. Nine homes, three for each people.
- Ground costs planks: meadow 1, rock 3, stream 2, a cleared lane 0, a home or hall 1.
- A house shows at most three marks: what it lacks, and two of the other three.
  - lacks an EMPTY CHAIR (wants company) or a HOLE IN THE ROOF (wants shelter). Halls show this too.
  - an oven clock: busy until that turn (a third of homes)
  - a thread to an enemy, single or double (levels 5 and 6)
  - a kept thing on the neighbouring cell that faces the well: bees, a bath or hens (60% of homes with room, never on a house with both a clock and a thread)
- A board is dealt again unless some order of the crowns can work: with three crowns, one hall has a stranger's home within 3 cells and another has two. So the last crown can be planned for.
- "Steps" are always steps along the table, with your new line counted as laid.

## The flags: one principle each
| People | Principle | In numbers |
|---|---|---|
| Laddermen | "Give me elbow room." | will not sit if any guest sits within 4 steps |
| Dampfeet | "I hate a draughty end." | will not sit unless a guest sits within 2 steps |
| The Late | "Never before the others." | will not sit unless each other people has more guests seated than they have |

The flag also shows what your word is worth to them: warm, even or cool. This is HF's own trust.

## A turn
1. Draw one line of cells from the joined table. It ends at the first home, hall or kept thing it meets. An empty line is legal.
2. If it met somebody, they answer. Yes: they sit. A home that sits brings 1 plank.
3. No: choose one reply. The turn ends whatever happens.
4. Dusk: rain if due, ribbons checked, crowns checked, then 2 planks arrive. You can hold 8.

A guest who sits takes the kept thing indoors: that cell is ordinary ground again. Their own idea does the same. Until 2026-12-23 it only made cells free, and in 254 of 254 blocked cases it opened no way.

## What makes them say no, and their own idea
Each person has each idea once. It is offered, and HF is told of it, only when it can really be done.

| They say | When | HF | Their idea: it costs the turn and changes the map |
|---|---|---|---|
| Not through the bees | your line crosses their kept thing | no | They take it in: the kept cell is open and the cells round the house cost 0. 1 plank |
| I do not dine alone | a crown with fewer than 2 joined guests of its own people. Guests this same line rejoins count | no | He summons his nearest waiting cousin: no clock, no principle, free ground round the house |
| You said that last time | you broke a promise to their people | no | You say sorry. It clears this for the whole people |
| Not next to him, double thread | enemy seated within 6 steps | no | A curtain at the gate. Steps are never counted through a curtain, for guests or crowns. 1 plank |
| Not next to him, single thread | the same | not now | The same |
| I was asked after him | a second or third crown, unless guests of other peoples sit within 3 steps of him: one for each crown already seated. The crown with the fewest strangers near should sit first | not now | A rescue: he has the nearest waiting stranger's house carried to 2 cells from his hall, but only if no waiting stranger lives within 3 cells. It loses its clock and its kept thing, and he is content after that |
| Elbow room | a Ladderman, see the flag | not now | He carries his house up to 3 cells off, to a free spot near his own hall. The porch stays: 4 planks. He never asks for room again |
| A draughty end | a Dampfoot, see the flag | not now | He lends his bench: free table from your line's end to the nearest waiting neighbour's gate, up to 6 cells, over any ground. All of it is new table, never the line just drawn |
| Never first | the Late, see the flag | not now | "Take them instead." They change houses with a waiting home of the emptiest other people. That home has no clock and no principle now |
| The bread is in | before their clock | not now | Take the door: 4 planks |

With several reasons, the one highest in this table speaks, unless its idea is spent: then the next idea is offered.
"No" is firm: only their idea, or another line or another order, helps. One firm reason makes the whole answer firm.
"Not now" can be answered with a gift. Two reasons at once cannot be bought: that is HF's answer, not a rule of ours.

## Replies
| Reply | Costs | What you get |
|---|---|---|
| Their idea | the line up to their gate, this turn | the change in the table above |
| Mend (homes only) | the line and 2 planks | they sit now |
| Ribbon (homes only) | the line and a debt: seat their friend within 4 turns | they sit now, and the friend's chair is saved: no clock and no principle holds the friend while the ribbon is open |
| Lay the table only (`stop`) | the line up to their gate, this turn | table there; they stay home |
| Cancel (×), or another name | nothing | the drawn line goes |

What moves them, for a single "not now" (HF's answers, asserted in `check.mjs`):
| House lacks | even flag | warm flag | cool flag |
|---|---|---|---|
| chair | ribbon | either | nothing |
| roof | mend | mend | nothing |

Somebody whose idea is spent or impossible is easier: either gift moves a chair house at an even flag, and the right gift works even at a cool flag.
A gift is offered only when Human Framework says it would move them. The game asks first, so no button is a trap.
A crown takes no gifts: only his own idea, another way, or another order.
The answer is shown while the line is drawn. Nothing is spent until a reply is pressed.

## Promises
- How many ribbons can be open is in the level table. No new one in the last two turns. A win waits until every ribbon is closed.
- The friend is of another people, never the enemy, and lives at least 4 planks from the table with your new line counted, and at most 14 (more could never be paid for in time; 14 does not promise that a way exists). No such friend: no ribbon.
- Each house keeps one friend in mind. At dusk, a friend who has sat down or come nearer than 4 planks is replaced by the next one who fits. The game shows the friend before you promise.
- Kept: the friend is seated and joined to the well by the due turn. The person's people warm to you.
- Broken: they leave and take their piece of table. That cell is a hole for the rest of the game.
  Every home seated within 3 steps goes home too, even past a curtain. You lose up to 2 planks. All three flags fall.

## Rain (levels 4 and 6)
Forecast from turn 1: at the end of turn 8 every piece of table over a stream floats off, unless a seated home is next to it.

## Winning and losing
- Win: the level's number of crowns seated and joined, no open ribbon. Each crown needs 2 guests of its own.
- A crown gets up if it falls below 2 joined guests.
- Lose: the turns run out first. `lostAlready(s)` in `sim.js` is a plain count of people and turns. The page uses `doomed(s)` in `ways.js`: that count, plus the strangers the last crown must still get, plus on the last turn every line that could win. It speaks only when a loss is certain, so its silence is not a promise. In 1080 bot games it never spoke in one of the 410 that were won.

## Levels
| | Name | Crowns | Turns | Ribbons | Planks | Adds |
|---|---|---:|---:|---:|---:|---|
| 1 | A Place for One | 1 | 5 | 0 | 4 | the three principles, chair and roof |
| 2 | Bread and Bees | 2 | 9 | 0 | 4 | clocks, kept things, a proud second crown |
| 3 | The Saved Chair | 3 | 12 | 1 | 4 | ribbons, all three crowns |
| 4 | Rain by Eight | 3 | 12 | 2 | 4 | the forecast, rougher ground |
| 5 | Two Who Don't Speak | 3 | 12 | 2 | 4 | threads and curtains |
| 6 | A Lean Year | 3 | 11 | 2 | 6 | all of it, one turn fewer |

## What HF is told
A fresh HF run for each ask: trust from that people's ledger, needs from the chair or the roof, the reasons as norms, and their idea only if it exists.
Convictions: clock, single thread, pride and the three principles .45. Double thread .8, broken word .7, kept thing .9, lonely crown .95.
Offers: sit, stay home, their idea. A ribbon adds belonging to sitting. A mend adds safety.

## Save
`{v:1, setup:{level, seed, over?}, moves:[{line, reply}]}`, replayed on load. `storage.js` drops a damaged slot, and any slot with `over` (that is for experiments in Node; a bad one never finishes the deal), and keeps the rest. Replies: '' (they sat, or nobody was asked), theirs, promise, mend, stop.

## The page
- One save, `threecrowns:table`, with a slot each: `current` (campaign), `dailyRun`, `puzzleRun`. Before writing, the page merges the stored save, so two tabs keep each other's stars, levels and settings. An unfinished supper is not merged: the tab that moved last wins.
- "Back N turns" (campaign only) takes back at least three turns, and as many more as it needs to reach a position from which `findWin()` plays a line to a real win. If none is found, only "Start again" is offered. A win after that earns the first star only. There is no one-step undo: nothing is spent before a press, and presses are ignored for 400 ms after a turn. "Rest this turn" stands where the answer buttons stood, so it ignores presses for about a second and is dimmed meanwhile. A lost campaign supper is kept in `lost` until the next campaign supper starts, so the offer survives a reload. The menu opens on the last unfinished game (`at`). Starting over an unfinished supper takes a second press.
- What the page tells (`hushed()`): in levels 1 to 3 it says who would sit now. From level 4 on, and in the daily and puzzles of those levels, it repeats what each person said when asked, and after a turn it names those who have changed their mind and marks them `?` (`doubt`, saved with the run). It does not say to what. They must be asked again. The reason: when the page announced every yes, turns 3 to 8 were one button; when every mark went out each turn, three testers spent most of their time asking everybody again.
- Before the press (`aftermath()`): one line says whom the rain cuts off tonight (guests, and crowns who keep their chair) and which crown gets up for it; else when seating somebody turns a known yes into a no by every way the page knows, leaves a crown short of strangers, or takes the last stranger a crown could send for. It plays the turn on a copy and asks again; it invents nothing.
- Under every reply and Rest stands what dusk brings (`forecast()` in `ways.js`): planks tomorrow, a promise kept or broken, rain, the win, no win left (not in puzzles, where it gave the answer away). It plays the turn on a copy, so it cannot differ from what happens. Gold seats somebody, green is their idea, dashed only lays table or would not help, dark red breaks a promise or loses.
- A door that costs more than the planks in hand opens on the first part of the way. "Other way" then offers other starts (`partWays()`). The cheapest gives the distance; the others give the price of that way.
- A tap on a house beside the table opens the same way as its name. Before 2026-12-24 it drew the one step from there, which could be the way that gets a no.
- From four turns before the end the bar says "No win was found from here" as soon as the search finds none, so it never counts turns to a win that an answer calls gone. The search for how far back a win lies waits for the first press on "Back some turns".
- "Other way" (`approaches()` in `ways.js`) goes round other lines to the same door, free, and keeps the hand-drawn one. The list is not complete. When the line drawn gets a no and another way a yes, the button is gold and says so, and the tick stands. It is hidden in puzzles, because in The Long Way Round one press was the solution. A hand-drawn line that costs more than a cheaper equal one says so; the page never swaps it.
- A tapped name opens on the cheapest way, unless another way wins and it does not, or another brings a yes and it does not (`opening()` in `ways.js`). The price, the tick and the strangers beside the name follow that way, and a note says what the cheapest way would do. Never in puzzles, and never over a line the player drew: with such a line on that door, the name leaves it alone, and the door itself still gives the cheapest way.
- "Then no win is left" (2026-12-23): when no reply on show keeps a win, one line above them says so, with "Take the line back" when there is room. It speaks of these replies only, because another way may win. If the search finds no win at all in the last four turns, "Back N turns" stands there too, on a second press. Marks on single replies are a setting (`lossMarks`), off by default. Over 120 bot suppers of levels 3 to 6 (seeds 1 to 30), 287 asks had replies on both sides, and in 253 of them only one reply was left without a mark: the mark picks the answer. "Supper is lost" on the last turn, Rest's own line, rain and promises always show.
- In the same games no reply along the cheapest way kept a win in 109 of 132 asks on the last turn, and in 38%, 31% and 27% of asks with 1, 2 and 3 turns left after it. So the tester was right that the end goes slack in lines of bots that play loosely. The rules for that are unchanged.
- The numbers 1 to 9 press the replies. They show on the buttons once a key was used.
- The names stand in a row directly under the board (`#folk`) and stay there while somebody answers. Tapping another name replaces the question. The row does not move under the thumb, and no reply appears where a name was. On a landscape phone the row is under the board, and the flags and the lost bar hide while somebody answers.
- `lessonNow()`: threads, ovens, hens and rough ground are each explained once, one a turn, from level 2 on.
- Tried and dropped: one button that calls all the remaining crowns down. Where every order wins it never came up in 300 bot games; where the order matters it would take the decision away.
- A mark in the row speaks for every way the page knows (`any()`). In a puzzle only for the shortest way and for ways the player drew. The row's order is fixed for the turn: cut off, crowns with two of their own, changed minds, known yes, then price.
- The ending. Lamps hang round the valley, and each crown lights its share (`lamps`). It gets dark over the last three turns (`late`). The last turn has its own header, words and three strokes of a bell. When the crown who is asked would win, everybody stands, he has his own line (`lines.finale`) and the button says so. His press runs 3.6 seconds: he comes down, the rest of the lamps light, then fireworks and the supper. All of it comes from the state, so a resumed last turn shows it. Only the bell waits for a new turn or a resume.
- `map.js` is the paper map: a flat second board in Settings that also takes over without WebGL. The same canvas takes the input for both.
- The lab recorder (`lab.js` in the kit) records turns and results. Its notice is on the menu, its switch in Settings.
- Boards come only from seeds the `short` bot wins: 12 a level, 120 daily, then they repeat. `node boards.mjs check` replays the lists in `main.js`; run it after every change to a rule number, and search again (`node boards.mjs 160 write`) if a board is lost. It also holds the order:
  - Levels 2 and 3 begin with four boards that at least five of the six map-only habits win too. On all twelve of level 5 a bot is refused over a thread.
  - Level 6: five of the twelve have both rain and a thread that matter, and it opens with seed 129, where the rain threatens two guests. Before, rain mattered on none of the twelve. The price: no third star was found on those five (53, 61, 115, 129, 148).
  - Level 4: on all twelve, in the game of at least one of two careful bots, the cheap way to somebody who ends up seated crosses a stream no guest holds, and the dry way costs 2 to 3 planks more. Only 23 of 121 won boards do this.
  - Levels 3 to 6 prefer a win without a carried house and the third star in reach. The five boards above are the only exceptions, for the star. The five-turn planner wins every listed campaign board but does not aim for that star, so a wider search looks for it. Not found does not mean impossible.
- Puzzles: `node puzzles.check.mjs`, all twelve checked again after the rule changes of 2026-12-23. Ten positions are new. No position was found that turns on a kept thing.
- Stars: win, win with a turn to spare, two guests more than the crowns needed. They add up over several suppers. The bot does not aim for the third.
- The board's rectangle must not change while a line is drawn, so the panel under it has a fixed height. At 360x640 the card scrolled a little on 10 of 256 asks; a ▾ at its corner shows it. Longer words need a check at 360x640 with three and four replies.
- `node page.check.mjs`: six auto suppers, keys, drags, resume, four replies, damaged saves, with a stub page. It proves no layout, drawing or sound. `SECOND.md` is another model's critique and what was left out of its pass.
- On a slow phone `scene.js` lowers its pixels, then its shadow, once.
- `?auto=1&level=0..5` plays through the real buttons (`seed`, `bot`, `stop` optional). It turns motion and saving off, so it proves neither.

## The gate
`node check.mjs 8301 8400`, output in `check.txt`, run again on 2026-12-23 after the fix to the kept thing. Wins of 100 fresh games a level:

| Player | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---:|---:|---:|---:|---:|---:|
| Careless (random legal play) | 0 | 0 | 0 | 0 | 0 | 0 |
| Careful, two turns ahead | 100 | 92 | 86 | 80 | 66 | 43 |
| Best habit that plans the map and ignores the people | 84 | 29 | 19 | 15 | 12 | 6 |
| Careful until turn 7, then ignores the people | | | 55 | 40 | 37 | 26 |

Measured on seeds 1000 to 1099, before and after the first rule changes of 2026-12-23 (levels 3, 4, 5, 6). Not measured again after the fix to the kept thing:

| | Before | After |
|---|---|---|
| Wins of the careful bot in which a crown had a house carried, % | 85, 86, 92, 80 | 41, 43, 49, 28 |
| The same for a five-turn planner, % | 83, 82, 92, 85 | 42, 38, 43, 33 |
| Wins of the five-turn planner, % | 99, 96, 88, 71 | 100, 98, 95, 84 |
| Planks to the friend when a ribbon is tied | 2.4, 2.8, 2.5, 2.9 | 4.7, 5.1, 5.0, 4.7 |
| Ribbons kept by the careful bot, % | 100, 98, 91, 93 | 99, 100, 96, 94 |
| Careful bot with ribbons / without, % | 91/74, 74/55, 62/36, 40/22 | 80/76, 83/70, 59/39, 43/28 |
| Late turns in which the four likeliest moves end differently, % | 37, 40, 44, 33 | 35, 43, 36, 30 |

- Level 1 is a lesson: ignoring the people still wins most games there.
- Line e on level 1 depends on the seeds. Elbow room is the largest cause of a no there: 35% of 77 on 8301 to 8400, 51% of 81 on 9001 to 9100. The line allows 45%, so `quick` on 9001 to 9020 fails it (7 of 13). Three blocks of 100 together: 41%.
- A broken promise was followed by a win in 5 of 582 games.
- Weak spot: a fixed rule for the reply does as well as looking ahead, so the choices are whom, when and by which way.
- Not fixed, from three testers' notes of 2026-12-23: level 1 can be won without solving a refusal, and level 2 can end on people who already say yes. Due Tonight is an easy first puzzle on purpose. A seated crown changes nothing on the board, and an open ribbon costs nothing until it breaks.
- Late turns, measured 2026-12-24: of the tight positions with 4, 3, 2 and 1 turns left, 73, 78, 85 and 92% had an answer that loses, and the page used to stamp every one of them. In 253 of 287 asks with mixed answers the stamps left exactly one button without a mark, so the page played the turn. The stamps are now a setting, off. One sentence says it when no answer on show keeps a win. The cause of the tight turns is the last crown, who wants the most strangers near.
- Level 4 opens with the eight boards on which a good plan made without the rain is washed, blocked or lost by it. The list was reordered one day after release, so a player with 2, 3 or 8 to 11 tries there meets a board again.
- Not fixed, from a blind player of 2026-12-24 (suppers 1 to 5 won): the last four turns are flatter than the middle, planks sit at 7 or 8 from the middle on, and one Dampfoot sounds like another.
- Not fixed: late slack. On turns 8 to 12 only 16 to 22% of turns meet a no (it was 26 to 32%, mostly the last crown's), and planks are hardly ever what stops a line. Tried: a cap of 5, 6 or 7, income 1 or 3, no plank from a seated home, dearer mending, cheaper doors, rougher ground, later ovens, one turn fewer. None made more late turns matter without losing too many games. Level 3 starts with 4 planks because that helped a little there.

## Tried and dropped
- Crowns bought with 2 planks: every game ended on the same small fee.
- One stranger for every later crown: 333 of 334 later crowns took offence whatever you built.
- A soup pot, a goat and an odd-number rule: the reply became a picture to match.
- A council of three speakers: halls accepted harm and refused being left alone.
- Serve now or push on for one more guest (2026-12-24): in a tight supper every win falls on the last turn, so the choice comes too late. The share of stamped turns did not move, and a real choice appeared in 12 to 13% of late turns where 30% was the aim.
- A guest already seated moves over for a crown (2026-12-24): it loses 12 of the 192 listed boards, breaks 4 of 12 puzzles, and gives planners who ignore the people more wins (3 to 11 of 25 on level 3).
