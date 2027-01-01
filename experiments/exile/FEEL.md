# Guard, aim and recovery · 2026-12-29

The [Second Nature patterns](https://raw.githubusercontent.com/threepointone/second-nature/main/skills/second-nature/SKILL.md) prompted three checks. Can the player see the threat while defending? Does a deliberate press survive the end of an action? Do sound and the HUD identify the same threat?

| In a local seed 42 encounter | Before, f854991c | After |
| --- | --- | --- |
| Desktop sword guard, 1084 px wide | Both flankers left the screen | Both stay at x 233 and x 843 |
| Phone sword guard, 390 px wide | Right flanker moved from x 352 to x 602 | Stays at x 352 |
| Space on tick 9 of an 11-tick swing | Refusal | One roll starts at tick 11 |
| Arrows starting 1.2, 2.7 and 4.3 m away | Predicted contact at ticks 2, 4 and 6 | Predicted and actual contact at ticks 1, 3 and 5 |

## Reading a fight

- On **The road**, marking the den on your first solo journey points to **Esc** or **Menu**. Pause there to read how to face a foe, block, strike or retreat. A visible approach or an announced attack can bring up the shortcuts even without a route. The first reminder lasts up to eight seconds of play. Turning off key hints or attack warnings hides it.

- Check distance before looking for a target on screen. Beyond 32 m, **Foe** reports **No targets nearby**. Turn for a nearby foe behind you. Walk around cover for one behind a wall.
- Hold one finger on Guard while the horse arrives. The Call button changes to Mount. Pointer capture stays on the controls through the redraw. Releasing the finger ends the guard once. A second finger can still steer.
- A hit shows health lost. A defeated field opponent falls over one second and stays down until the host removes or returns them. Reduced motion skips the fall. A raid ending or a confirmed resident death can remove a figure earlier.
- An award goes straight to the victor’s pack. If the same hit earns a level, show the receipt first. A second player can see the fall without receiving the private receipt.
- Solo play pauses when the window loses focus. A party keeps its shared clock.
- In 3D tap Alt or Y to turn with the mouse. Tap again or press Escape to release it. Opening a menu releases it too. Alt-drag and keyboard shortcuts leave capture alone. Drag still works if the browser refuses mouse look.

These checks extend the [Second Nature](https://github.com/threepointone/second-nature) review to releases and interruptions. In the failing touch case, a held shield dropped on the redraw and a blow took 22 health. In the corrected run it stayed up and the traveller kept all 100. See [the held input check](../../workers/exile/check-held.mjs) and [the field encounter](../../workers/exile/check-aftermath.mjs).

## Controls

Tab favours a visible foe near the centre. Tap a foe or its marker to face it. Hold comma to turn left or period to turn right. These keys use Look sensitivity, 180° per second at Normal. Like dragging, a turn releases the road and the foe. Cover, passing the foe and opening a menu release the lock. Players cannot lock onto other players. A bow sight uses the same aim cone as a new strike. Its solid ring marks the current focus. A dashed ring shows free aim. The projectile can still miss. Reduced motion keeps the chosen lens while aiming.

**Face** or **R** sets the heading for the compass, forward input and guard immediately. The view turns at most 6 radians per second and 0.2 radians per frame. A drag, comma or period takes over from the current view. Reduced motion goes straight to the new heading. See the [turn checks](../../scripts/exile-turn.test.mjs).

At Greywood on Road seed 258, set a route to Lambing Hill, turn northeast and tap **Face**. On a 390 × 844 display, High trail used to lose the traveller near the end of that turn. The [camera check](../../scripts/exile-camera.test.mjs) measures the traveller’s position on screen at maximum zoom. The camera now turns about the traveller before limiting its remaining travel.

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
  node workers/exile/check-look.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-held.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-damage.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-aftermath.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-feel.mjs "$engine" http://127.0.0.1:4563
  node workers/exile/check-cues.mjs "$engine" http://127.0.0.1:4563
done
node workers/exile/check-look.mjs chromium http://127.0.0.1:4563 unity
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

| Road | Distance | Fare | Ticks | Arrival on a 5-minute day | Arrival on a 10-minute day |
| --- | ---: | ---: | ---: | ---: | ---: |
| Via King's Ford | 312 m | 3 crowns | 265 | 09:03 | 08:31 |
| Over the new bridge | 125 m | 2 crowns | 105 | 08:25 | 08:12 |

The valley clock runs at 20 ticks per second. A ferry or tow takes 30 game minutes. That takes 125 ticks in solo households and earlier parties, or 250 in new 2.3 parties. The day changes at 08:00. If a ferry leaves at 07:54 both passengers and friends on shore see the next day begin during the crossing. They see an arrival time of 08:24. If a passenger disconnects for 12 game minutes, their new arrival time is 08:36. The others keep playing. The world pauses when the last player leaves.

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
| [Kingdom Come Deliverance II](https://www.kingdomcomerpg.com/) develops skills through use. | What did the last hour at the bench earn? | [Five batches of bread](../../scripts/exile-practice-batches.test.mjs) earn 43 minutes of Craft on a five-minute day and 22 on a ten-minute day. Cancelling a cast earns none. |
| [Stardew Valley](https://www.stardewvalley.net/) makes neighbours part of a working life. | Can the player visit a partner who also offers work? | [Household → Visit](../../scripts/exile-attendance.test.mjs) opens the personal conversation when it is available. The player can still ask about work. |

## Hold the road at the grain cart

A portrait player lost the cart while **Foe** reported no one in sight.
Reproduced on Road seed 87201. Begin the challenge at spawn, wait for
the first throw, turn south and press Foe. In the old build the second
raider stood outside the frame with an open line to the traveller.
The button left the view facing south.

Foe and Tab prefer the visible target. With none, they can turn to
a recent personal attack, a throw at the cart or a raider within 7 m
of it. The traveller must have a clear path. A second press or drag
cancels. The bearing changes by at most 0.2 radians per frame.
A tap in the scene still needs a visible target. The
[browser check](../../workers/exile/check-feel.mjs) drives both controls
and measures each step. [Target selection](../../scripts/exile-input.test.mjs)
also covers a hit behind cover, another traveller’s attacker and an
expired warning.

On 2026-12-30 the HF 5.2.0 Road guard on 2054619792 stopped 2.763 m
from the second wave’s last bowman. The arrow fits between the crate
and cart. The guard cannot take the last 16 cm straight ahead. Every
steering probe failed at its first 35 cm sample, so the runner kept
pushing forward and guarding. Both the original cutoff and the sword’s
actual 2.6 m reach timed out at 155 s with a pristine cart. Reusing the
road finder to circle won in 52.6 s. Switching to the starting bow on
a clear shot won in 49.6 s with two arrows spent. Both earned red.
These four runs diagnose a steering failure on one seed.

Run the [matched tactics](../../scripts/bench-exile-trials.mjs) with

```sh
node lab/scripts/suite-lock.ts -- node scripts/bench-exile-trials.mjs --current 2054619792 road raid guard classic,reach,circle,bow
```

All four keep the original guard timing. For players, the shield cue
now checks where the torch crosses a stationary shield. Standing at the
fire and facing the thrower did not intercept it. A repair can restore
100% and preserve a win. One hit still costs the red flag. See the
[shield](../../scripts/exile-guard.test.mjs), [reach](../../scripts/exile-input.test.mjs)
and [repair](../../scripts/exile-controls.test.mjs) checks.

## Challenges at Greywood

See the [2.0 guide](GREYWOOD.md#challenges-at-greywood) for the objectives
and rewards. These benchmarks describe the December 27 game, before live HF residents.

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
