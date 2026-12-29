# Did you put the wool back?

[The Borrowed Coat](../../../experiments/exile/frontier/story/coat-scenes.js) · [Run the comparison](wool.mjs)

Rowan owes the stall at Lambing Hill 2 wool. At 09:18 Aster takes
the keys, the pack and the debt. The family story jumps 22 years.
The valley clock still says 09:18.

Aster catches the 09:32 cart and reaches the stall at 09:48.
**Trade → Market → Return 2 wool** clears the debt. Selling those same
rolls earns 10 crowns and leaves the bill open.

## Who supplies the wool?

Either way, Aster has 8 wool and the stall has 5. Dena uses one to make
3 rope. By the time Reed takes over, the stall has 4 wool and 7 rope.

| Aster’s choice | Aster’s crowns | Reed’s choice | Reed spends | Rope on sale | Still owed |
| --- | ---: | --- | --- | ---: | ---: |
| Return 2 | 35 | Make rope | 2 barley | 10 | 0 |
| Sell 2 | 45 | Make rope | 2 barley and 1 wool | 10 | 2 wool |
| Sell 2 | 45 | Keep the sleeve | Nothing | 7 | 2 wool |

Dena supplies wool only in the first case. Making rope leaves the debt
unchanged. Even if Aster pays first, Rowan’s answer in the chest stays
the same. “When I gave you the keys, I still owed 2 wool.”

## When does Dena check?

Dena plans to finish by 10:01. Rowan’s loan leaves her just the two rolls
she keeps in reserve. In all three paths above, Rowan sells one back at
09:00. We tried waiting one tick. The clock read 09:01. Dena had stopped.

Both sales left 3 wool on the shelf by 09:01. In each run Aster repaid
the loan at 09:48. At 10:01 the stall had 7 rope after the early sale and 4
after the late sale. We waited. Dena finished a new shift at 11:31 and the stall
caught up to 7 rope.

## New Game+

Making rope unlocked **Split payments**. We used it to return one roll
on a new two-roll loan. Keeping the sleeve offered only **The passenger’s
account** here. Ivo’s scene opened with a clue about the passenger.
Each new household started with 15 crowns and no debt. The old bills stayed
with their households.

## Reproduce

```sh
node docs/research/exile-2.2/wool.mjs
```

Run from the games repository with Node 26.12. The [fixture](../../../scripts/exile-coat-fixture.mjs)
stages the founder’s supplies and positions for conversations in a solo
Hearth valley, seed 258. Trades set the stock. Both carts and Dena’s
shifts use the game clock. This checks New Game+ in memory. A
[separate journey](../../../scripts/exile-new-game-journey.mjs) checks
export and replay with **Travel stitch**.
