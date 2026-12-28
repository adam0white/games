# Guard, aim and recovery · 2026-12-28

The [Second Nature patterns](https://raw.githubusercontent.com/threepointone/second-nature/main/skills/second-nature/SKILL.md) prompted three checks. Can the player see the threat while defending? Does a deliberate press survive the end of an action? Do sound and the HUD identify the same threat?

| In a local seed 42 encounter | Before, f854991c | After |
| --- | --- | --- |
| Desktop sword guard, 1084 px wide | Both flankers left the screen | Both stay at x 233 and x 843 |
| Phone sword guard, 390 px wide | Right flanker moved from x 352 to x 602 | Stays at x 352 |
| Space on tick 9 of an 11-tick swing | Refusal | One roll starts at tick 11 |
| Arrows starting 1.2, 2.7 and 4.3 m away | Predicted contact at ticks 2, 4 and 6 | Predicted and actual contact at ticks 1, 3 and 5 |

## Controls

Tab favours a visible foe near the centre. Tap a foe or its marker to face it. Drag to look away. Cover, passing the foe and opening a menu release the lock. Players cannot lock onto other players. A bow sight uses the same aim cone as a new strike. Its solid ring marks the current focus. A dashed ring shows free aim. The projectile can still miss. Reduced motion keeps the chosen lens while aiming.

The newest roll or strike can wait through the final three ticks of combat recovery. A roll retains the direction at the press. A strike uses the latest aim. The press expires after 200 ms, a change of action or a control reset. Commands still carry a direction. Only the simulation admits the action, spends stamina and resolves hits. Holding strike waits for enough stamina and arrows.

The warning follows the first incoming attack. Simultaneous attacks favour higher declared damage. A single short sound gives its side. Repeated snapshots of the same wind-up stay quiet. The HUD includes direction, guard status and a countdown. Arrow timing assumes a stationary player and estimates first horizontal contact. Terrain, movement and other bodies can still interrupt flight.

## Local checks

Run from the games root. Set `PLAYWRIGHT` to the checkout with the installed test browser package. Use a loopback site serving the experiments.

```sh
node --test scripts/exile-{input,cues,guard}.test.mjs
for engine in chromium webkit
do
  node workers/exile/check-feel.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-cues.mjs "$engine" http://127.0.0.1:4563
done
```

The browser fixture uses a real local game with three stationary foes. It combines keyboard and pointer input with synthetic touch holds and a controlled two-tick recovery. The audio check measures both browser output channels before the speakers. These checks cover local solo play and phone emulation. They do not measure live room latency, physical devices or human preference.

## Reading while the world moves

An open menu should tell the player what the next press does, what it costs and when that offer changes. A shared valley can change during a single decision.

| Reproducible case | What a player can observe |
| --- | --- |
| A passenger watches South Roads while the helm sails 80 m | The chart moves. The bearing changes from 000° to 227°. The selected island, keyboard focus and scroll position stay put. The footer changes from South Roads to The Straits. |
| A workshop leaves in two seconds | Its line changes from a countdown to a destination. The row stays in place even if someone else moves closer. |
| The carrier sells out and reloads two timber at the same price | Both workshop pages refresh. A second press on the old offer cannot buy from the new lot. |
| A rank-one granary holds 16 barley | The button offers three. If another traveller takes three from a store of four, the old offer fails without spending the daily claim. The new button offers one. |
| A worn sword breaks at sea | Take it off. Equipment shows the way back to a market. An old repair price cannot charge the player after the smithy changes. A land trade note can be dismissed on board with all goods intact. |
| A companion stands 19 m from the camp centre | The menu names the 18 m starting circle and waits. Inside it, both seats see how long each vote has left. |

WebKit could retain the sidebar grid after the player switched to a conversation. In a local 844 × 390 test, this left a 133 px reading column where the conversation had 513 px available. The renderer now declares the layout directly. Serving the old CSS in the same test reproduces the failure.

The [control tests](../../scripts/exile-controls.test.mjs) send the actions rendered on projected seats to a local authority. The [browser check](../../scripts/check-exile-readings.mjs) uses the game renderer with synthetic room states. It checks seven layouts at five screen sizes in each engine, including keyboard focus and journal scroll. It reads only checked-out files. Use the Lab Playwright installation or set `PLAYWRIGHT` to a checkout containing the package.

```sh
node --test scripts/exile-controls.test.mjs
node scripts/check-exile-readings.mjs webkit
node scripts/check-exile-readings.mjs chromium
```

## Challenges at Greywood

The following results describe the December 27 game, before live HF residents.

[The trial runner](../../scripts/bench-exile-trials.mjs) drives a new
character using ordinary inputs every 150 ms. It restores a checkpoint at
11 seconds. It compares running with riding from the start.
For defence it tries starting equipment, then a fixed harvest spent on a
tower or kept for repairs. Both preparations take the same time and begin
the fight from the same spot. The guard faces a threat, blocks, heals,
repairs and closes on archers and torch bearers. These policies measure
the game against a repeatable opponent. They cannot estimate player win
rates. An idle character must lose.

On 2026-12-27, before scoring the other five worlds, we fixed the policies,
durations and pennant times on seeds 7, 17, 31, 381, 87201 and 4294967295.
The last five seeds are the five consecutive unsigned 32-bit words of the
HF 5 merge commit `7a7702901a0af2214b3747b5f4a2a03b4ac993b9`. Run from
the games root with

```sh
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-trials.mjs \
  7,17,31,381,87201,4294967295,2054619792,436924961,1261914037,4104298555,1254724537
```

The mounted policy finished all 44 relays in a median 47.5 seconds. The runner finished 10/11 on Hearth and 0/11 on the other three settings. During a flood both finished on all 44 maps. Median time fell from 36.8 seconds on foot to 17 on horseback.

| Defence | The road, six tuning worlds | The road, five unseen worlds | Iron oath, six tuning worlds | Iron oath, five unseen worlds |
| --- | ---: | ---: | ---: | ---: |
| Starting equipment | 4 | 2 | 0 | 0 |
| Supplies held for repairs | 6 | 2 | 1 | 2 |
| Same supplies spent on a tower | 6 | 5 | 2 | 1 |
