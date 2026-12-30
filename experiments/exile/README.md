# Exile 2.4.0 · Alder Valley

[**Play Exile**](https://pocketpicnic.party/exile/) · [Mara’s errand](https://pocketpicnic.party/exile/?lesson=ride) · [Pocket Picnic Party](https://pocketpicnic.party/)

Explore Alder Valley, trade, learn skills and make a home. Play alone or share a valley with up to five friends.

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

Solo households save in this browser. On the title screen, choose **Households → Export** to take a file to another device. If signed in, **Households → Account copy** can also copy one household. Copy it again after playing to update it.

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

New 2.4 valleys use Human Framework 5.3.1 for residents and travellers. The host keeps 2.3 valleys on HF 5.2.0 and earlier full valleys on HF 5.1.3. Price appraisal uses the read-only Human Framework 5.3.0 experience module. Exile defines the people and their opportunities. See the [actor host](hf/KERNEL.md) and [engine notes](hf/NOTES.md) for the details.

[Controls and progression](NOTES.md) · [Display modes](NOTES.md#display) · [Save and restore](../../workers/exile/README.md#solo-households)
