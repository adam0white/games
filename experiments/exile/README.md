# Exile 2.4.0 · Alder Valley

[**Play Exile**](https://pocketpicnic.party/exile/) · [Mara’s errand](https://pocketpicnic.party/exile/?lesson=ride) · [Pocket Picnic Party](https://pocketpicnic.party/)

Explore Alder Valley, trade, learn skills and make a home. Play alone or share a valley with up to five friends.

[Controls](#first-morning) · [Saves and parties](#returning-to-a-valley) · [Trading](TRADE.md#a-day-of-trade) · [Combat](FEEL.md#reading-a-fight) · [Release notes](NOTES.md) · [Roadmap](#roadmap)

## Tutorial

Ride to market for Mara. This lesson uses a separate valley and leaves your household untouched. Open **Menu** to replay a chapter.

<a href="https://pocketpicnic.party/exile/?lesson=ride"><picture>
  <source media="(max-width: 575px)" srcset="../../docs/screenshots/exile-opening-phone.webp">
  <img src="../../docs/screenshots/game-exile.webp" alt="A traveller faces Mara’s camp in the riding tutorial.">
</picture></a>

## First morning

Choose **Begin your exile** for a solo household or **Play with friends → Host a party** for a shared valley.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move and look | WASD and drag, or Alt or Y for mouse look in 3D | Left stick and drag on the right |
| Run | Hold Shift while moving | Push the stick to its edge |
| Interact | E | Tap the action |
| Map or journal | M or N | Tap Map or Journal |
| Call or mount a horse | H or G | Call or Mount |

For toggle-to-run, choose **Options → Controls → Keyboard run → Tap Shift**. To find gathering spots, turn on **Options → Access → Guide to gathering spots**, then choose **Pack → Find supplies**.

**Options → Picture → Auto** tests the scene after it warms up. Pick a manual level to set resolution. Standard and High also offer shadow and scenery controls.

## Returning to a valley

This browser keeps up to three solo households. On the title screen, choose **Households → Export** to take a file to another device. If signed in, **Households → Account copy** can also copy one household. Copy it again after playing to update it. Use a file if the household exceeds the [account limit](../../workers/exile/README.md#solo-households).

Parties from 2.3 onward take ten minutes of play per day. Solo households and 2.2 parties take five. Party time runs while you read. A private party pauses when its last traveller leaves and retires after 30 days without a visit.

## What changes with practice

After a walk, open **Skills → Practice**. Rowan walked for 38 in-game minutes and rode for 36. Both activities count toward the 90 minutes needed for Horse whisperer. [See Rowan’s record](../../docs/screenshots/exile-practice.webp) and [how Exile counts practice](hf/KERNEL.md#traveller-practice).

## Trace one decision

Try [The fifth bundle](https://pocketpicnic.party/exile/?lesson=barley). Buy five barley and watch Dena and Lev plan their shifts. Sell one back. [Compare both outcomes](hf/ENSEMBLE.md) or [follow the markets over years](ALMANAC.md). In a new household, visit the siblings the next day. Someone who was at the stall may remember the baking.

## Run and inspect

Serve the browser games with Python 3 from the repository root.

```sh
python3 -m http.server --bind 127.0.0.1 --directory experiments 8000
```

Open [Exile](http://127.0.0.1:8000/exile/) or [Mara’s errand](http://127.0.0.1:8000/exile/?lesson=ride). For multiplayer, run the [local party Worker](../../workers/exile/README.md#local-checks).

New valleys use Human Framework 5.3.1 for residents and travellers. Exile defines their opportunities. Existing valleys keep their own rules. See the [actor host](hf/KERNEL.md) for what people can know and the [engine notes](hf/NOTES.md) for version pins and build checks.

[Display modes](NOTES.md#display) · [Local checks](NOTES.md#reproducing-the-checks) · [Party operations and recovery](../../workers/exile/README.md)

## Roadmap

These are proposals after 2.4. The [Lab tracker](../../docs/todo.md) holds the work and acceptance decisions.

1. **Return to a job.** Can a returning player tell whom they promised to help, find the next step and turn comfortably? Check this on a physical phone and a multiplayer host. Measure input delay separately from frame time and network delay.
2. **Follow one winter shortage.** Try letting a neighbour give up sleep to tend a crop, or a trader save enough for two meals. Compare the same [valley](ALMANAC.md#where-food-gets-stuck) with and without the change. Look for a difference in meals, wages or supplies that someone in town can explain.
3. **Carry a decision forward.** Let a later household discover who received help and what it cost. Check which [witnesses](frontier/story/README.md#when-a-witness-is-unavailable) would know. Keep family history distinct from elapsed time. [Eight valley years](ALMANAC.md#what-runs) give a resident 128 days of experience.
