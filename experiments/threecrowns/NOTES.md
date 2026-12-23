# Three Crowns: The Long Table, second version (tableA). Rules as the prototype runs them

One supper table grows from the well. Win when three crowns sit at it. Twelve turns. One drag and one answer a turn.
Rules: `sim.js`. What people are told: `people.js`. HF 4.18.0 decides every answer. No person has played this.

## The map
- 7 wide, 9 high. The well is in the centre. Three halls near the edges, one crown each. Nine homes, three for each people.
- Ground costs planks: meadow 1, rock 3, stream 2, a cleared lane 0, a home or hall 1.
- A house shows at most three marks: what it lacks, and two of the other three.
  - lacks an EMPTY CHAIR (wants company) or a HOLE IN THE ROOF (wants shelter). Halls show this too.
  - an oven clock: busy until that turn (a third of homes)
  - a thread to an enemy, single or double (levels 2 and 3)
  - a kept thing on the neighbouring cell that faces the well: bees, a bath or hens (60% of homes with room, never on a house with both a clock and a thread)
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

A guest who sits takes the kept thing indoors: that cell is ordinary ground again.

## What makes them say no, and their own idea
Each person has each idea once. It is offered, and HF is told of it, only when it can really be done.

| They say | When | HF | Their idea: it costs the turn and changes the map |
|---|---|---|---|
| Not through the bees | your line crosses their kept thing | no | Come round the back: the cells beside them cost 0. 1 plank |
| I do not dine alone | a crown with fewer than 2 joined guests of its own people. Guests this same line rejoins count | no | He summons his nearest waiting cousin: no clock, no principle, free ground round the house |
| You said that last time | you broke a promise to their people | no | You say sorry. It clears this for the whole people |
| Not next to him, double thread | enemy seated within 6 steps | no | A curtain at the gate. Steps are never counted through a curtain, for anybody. 1 plank |
| Not next to him, single thread | the same | not now | The same |
| I was asked after him | a second or third crown, unless guests of other peoples sit within 2 steps of him: one for each crown already seated | not now | He has the nearest waiting stranger's house carried to 2 cells from his hall. That house loses its clock and its kept thing |
| Elbow room | a Ladderman, see the flag | not now | He carries his house up to 3 cells off, to a free spot near his own hall. The porch stays: 4 planks. He never asks for room again |
| A draughty end | a Dampfoot, see the flag | not now | He lends his bench: free table from your line's end to the nearest waiting neighbour's gate, up to 6 cells, over any ground |
| Never first | the Late, see the flag | not now | "Take them instead." They change houses with a waiting home of the emptiest other people. That home has no clock and no principle now |
| The bread is in | before their clock | not now | Take the door: 4 planks |

With several reasons, the one highest in this table speaks, unless its idea is spent: then the next idea is offered.
"No" is firm: only their idea, or another line or another order, helps. One firm reason makes the whole answer firm.
"Not now" can be answered with a gift. Two reasons at once cannot be bought: that is HF's answer, not a rule of ours.

## Replies
| Reply | Costs | What you get |
|---|---|---|
| Their idea | the seat, this turn | the change in the table above |
| Mend | 2 planks | they sit now, if the gift moves them |
| Ribbon (homes only) | a debt: seat their friend within 4 turns | they sit now, if the gift moves them |
| Close (x) | nothing | the line stays, up to their gate |

What moves them, for a single "not now" (HF's answers, asserted in `check.mjs`):
| House lacks | even flag | warm flag | cool flag |
|---|---|---|---|
| chair | ribbon | either | nothing |
| roof | mend | mend | nothing |

Somebody whose idea is spent or impossible is easier: either gift moves a chair house at an even flag, and the right gift works even at a cool flag.
A crown takes no ribbon. So a crown who lacks a chair and comes second or third costs you his idea first: seat him first if you can.
A gift that fails ends the turn, and that home will not hear the same kind of gift again.
Push through is gone. Careful play never used it.

## Promises
- One ribbon can be open on level 1, two on levels 2 and 3. None after turn 10. A win waits until every ribbon is closed.
- The friend is one of the six nearest homes of the other peoples, never the enemy. The game shows him before you promise.
- Kept: the friend is seated and joined to the well by the due turn. The person's people warm to you.
- Broken: they leave and take their piece of table. That cell is a hole for the rest of the game.
  Every home seated within 3 steps goes home too. You lose 2 planks. All three flags fall.

## Rain (level 3)
Forecast from turn 1: at the end of turn 8 every piece of table over a stream floats off, unless a seated home is next to it.

## Winning and losing
- Win: three crowns seated and joined, no open ribbon. Each crown needs 2 guests of its own, so nine people must sit.
- A crown gets up if it falls below 2 joined guests.
- Lose: turn 12 ends first. `lostAlready(s)` is true only when a win is impossible: more people still to seat than turns left, or too few homes left. Guests cut off by rain do not count as people to seat, because one line can rejoin several.

## Levels (all start with 4 planks)
| | Name | Ribbons | Clocks | Threads | Rock and stream, each | New |
|---|---|---:|---|---|---:|---|
| 1 | Bread and Bees | 1 | a third of homes, turn 7 to 11 | none | .05 | flags, chair and roof, clocks, kept things, ribbon |
| 2 | Two Who Don't Speak | 2 | a third, turn 8 to 11 | about 70%, half double | .08 | threads, curtain, a second ribbon |
| 3 | Rain by Eight | 2 | a third, turn 8 to 11 | about 70%, half double | .10 | the forecast |

## What HF is told
A fresh HF run for each ask: trust from that people's ledger, needs from the chair or the roof, the reasons as norms, and their idea only if it exists.
Convictions: clock, single thread, pride and the three principles .45. Double thread .8, broken word .7, kept thing .9, lonely crown .95.
Offers: sit, stay home, their idea. A ribbon adds belonging to sitting. A mend adds safety.

## Save
`{v:1, setup:{level, seed, over?}, moves:[{line, reply}]}`. `over` holds changed numbers. Replies: '' (they sat, or nobody was asked), theirs, promise, mend, stop.

## Checked
`node check.mjs 6001 6060` prints the table (`check.txt`); `node show.mjs 2 5009` prints one game. One pass line fails: noes on turns 8 to 12 are 42, 46 and 46%, not 50%.
`OVER='{"court":1}'` passes every line (`check-court1.txt`), but no home starts beside a hall, so then practically every later crown takes offence,
whatever you built (333 of 334 asks). It is a toll, so it is not the default.
