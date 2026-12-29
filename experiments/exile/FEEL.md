# Guard, aim and recovery · 2026-12-29

The [Second Nature patterns](https://raw.githubusercontent.com/threepointone/second-nature/main/skills/second-nature/SKILL.md) prompted three checks. Can the player see the threat while defending? Does a deliberate press survive the end of an action? Do sound and the HUD identify the same threat?

| In a local seed 42 encounter | Before, f854991c | After |
| --- | --- | --- |
| Desktop sword guard, 1084 px wide | Both flankers left the screen | Both stay at x 233 and x 843 |
| Phone sword guard, 390 px wide | Right flanker moved from x 352 to x 602 | Stays at x 352 |
| Space on tick 9 of an 11-tick swing | Refusal | One roll starts at tick 11 |
| Arrows starting 1.2, 2.7 and 4.3 m away | Predicted contact at ticks 2, 4 and 6 | Predicted and actual contact at ticks 1, 3 and 5 |

## Reading a fight

- Check distance before looking for a target on screen. Beyond 32 m, **Foe** reports **No targets nearby**. Turn for a nearby foe behind you. Walk around cover for one behind a wall.
- Hold one finger on Guard while the horse arrives. The Call button changes to Mount. Pointer capture stays on the controls through the redraw. Releasing the finger ends the guard once. A second finger can still steer.
- A hit shows health lost. A defeated field opponent falls over one second and stays down until the host removes or returns them. Reduced motion skips the fall. A raid ending or a confirmed resident death can remove a figure earlier.
- An award goes straight to the victor’s pack. If the same hit earns a level, show the receipt first. A second player can see the fall without receiving the private receipt.
- Solo play pauses when the window loses focus. A party keeps its shared clock.

These checks extend the [Second Nature](https://github.com/threepointone/second-nature) review to releases and interruptions. In the failing touch case, a held shield dropped on the redraw and a blow took 22 health. In the corrected run it stayed up and the traveller kept all 100. See [the held input check](../../workers/exile/check-held.mjs) and [the field encounter](../../workers/exile/check-aftermath.mjs).

## Controls

Tab favours a visible foe near the centre. Tap a foe or its marker to face it. Hold comma to turn left or period to turn right. These keys use Look sensitivity, 180° per second at Normal. Like dragging, a turn releases the road and the foe. Cover, passing the foe and opening a menu release the lock. Players cannot lock onto other players. A bow sight uses the same aim cone as a new strike. Its solid ring marks the current focus. A dashed ring shows free aim. The projectile can still miss. Reduced motion keeps the chosen lens while aiming.

The newest roll or strike can wait through the final three ticks of combat recovery. A roll retains the direction at the press. A strike uses the latest aim. The press expires after 200 ms, a change of action or a control reset. Commands still carry a direction. Only the simulation admits the action, spends stamina and resolves hits. Holding strike waits for enough stamina and arrows.

The warning follows the first incoming attack. Simultaneous attacks favour higher declared damage. A single short sound gives its side. Repeated snapshots of the same wind-up stay quiet. The HUD includes direction, guard status and a countdown. Arrow timing assumes a stationary player and estimates first horizontal contact. Terrain, movement and other bodies can still interrupt flight.

**Low stamina** means the guard faces the attack but the current reserve falls short of a block outside the parry window. Stamina can change before contact. The warning uses the tick of a melee strike or an arrow in flight. The archer’s draw only tells you when the arrow leaves. A shield can catch a torch even if the catch exhausts its bearer.

In the [seed 42 captain check](../../scripts/exile-guard.test.mjs), guard starts on tick 2. With 6.7 stamina on tick 18 the old cue read **Guard**. It now reads **Low stamina**. Both runs lose 22 health on tick 19. With 81.7 stamina the block costs 20.7 and preserves all health. A local comparison against `6b6501df` found identical player, attacker and event histories across 90 combinations of timing, skill, facing and stamina. Only the guarding player receives the guard start tick in [room motion updates](../../scripts/exile-stream.test.mjs).

## Local checks

Run from the games root. Set `PLAYWRIGHT` to the checkout with the installed test browser package. Use a loopback site serving the experiments.

```sh
node --test scripts/exile-{input,cues,guard,stream,turn,aftermath,sparring}.test.mjs
for engine in chromium webkit
do
  node workers/exile/check-turn.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-held.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-damage.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-aftermath.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-feel.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-cues.mjs "$engine" http://127.0.0.1:4563
done
```

The [keyboard check](../../workers/exile/check-turn.mjs) turns towards a rear wolf, locks and guards without moving in the live map and Three.js. It varies stamina during a fixed wind-up. The [timing check](../../scripts/exile-turn.test.mjs) samples all three sensitivities at 30, 60 and 144 Hz. The separate combat fixture combines keyboard and pointer input with synthetic touch holds and a controlled two-tick recovery. The audio check measures both browser output channels before the speakers. These checks cover local solo play and phone emulation. They do not measure live room latency, physical devices or human preference.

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

## Cart journeys

Map and Journal show the fare and arrival before boarding. The driver follows the road between visited stops. Floods can force a detour or close the route. New tickets take time in every household. Journeys completed in older editions stay in the past.

On seed 258 the first traveller leaves Greywood at 08:00 for Barley Mill.

| Road | Distance | Fare | Ticks | Arrival |
| --- | ---: | ---: | ---: | ---: |
| Via King's Ford | 312 m | 3 crowns | 265 | 09:03 |
| Over the new bridge | 125 m | 2 crowns | 105 | 08:25 |

The valley clock runs at 20 ticks per second. A ferry or tow takes 125 ticks, or 30 game minutes. The day changes at 08:00. If a ferry leaves at 07:54 both passengers and friends on shore see the next day begin during the crossing. They see an arrival time of 08:24. If a passenger disconnects for 12 game minutes, their new arrival time is 08:36. The others keep playing. The world pauses when the last player leaves.

The driver holds one crown per 120 m or fraction, less any discount. Repairing Mara’s wheel gives free trips back to camp. Ridge guide covers every fare. Get off on safe ground and pay for the fraction of the scheduled ride you used. The driver rounds that share up to a whole crown and returns the rest. The rider gains no trail practice, riding practice or discoveries from the cart.

* Press **E** or tap to get off. A fallen companion up to four seconds ahead can become the next stop. The driver checks again on approach. Giving aid still takes a separate action in reach.
* Open Map in solo play to pause the trip. **Resume cart** returns to the road. A party keeps moving while the map is open. A dropped connection pauses only that passenger's trip.
* A passenger cannot fight or draw an attack. Hunger and cold still matter. If danger reaches the landing after departure, a warning gives the traveller five seconds of cover.

After a fall, the cart comes for you in nine seconds. Choose **Return to camp** for a one-second pickup. A friend can help you up for free until the cart arrives. The cart takes its fare on arrival. You stay sheltered at camp until you move or act.

The [authority tests](../../scripts/exile-cart-road.test.mjs) exercise six seats and a saved ride, including forged quotes and an obstruction built during a disconnect. The [browser check](../../workers/exile/check-passage.mjs) rides to the mill, exports the file and reopens it in a fresh browser. Serve `experiments` on loopback port 4563.

```sh
node --test scripts/exile-{cart-road,party-travel,shelter,journey-history}.test.mjs
node workers/exile/check-passage.mjs webkit
node workers/exile/check-passage.mjs chromium
```

## What a player can change

Three RPGs suggested questions for this pass. These are design references.
The last column links to Exile's own checks.

| Reference | Question | Check in Exile |
| --- | --- | --- |
| [Kenshi](https://store.steampowered.com/app/233860/Kenshi/) gives a building a use after construction. | Can two players leave a project half done and finish it together? | [The town retains fitted parts](../../scripts/exile-construction.test.mjs). The longhouse improves rest once the last part fits. |
| [Kingdom Come Deliverance II](https://www.kingdomcomerpg.com/) develops skills through use. | What did the last hour at the bench earn? | [Five batches of bread](../../scripts/exile-practice-batches.test.mjs) earn 43 minutes of Craft after time passes. Cancelling a cast earns none. |
| [Stardew Valley](https://www.stardewvalley.net/) makes neighbours part of a working life. | Can the player visit a partner who also offers work? | [Household → Visit](../../scripts/exile-attendance.test.mjs) opens the personal conversation when it is available. The player can still ask about work. |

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
