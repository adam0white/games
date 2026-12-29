# Exile 2.0.1 · Alder Valley

[**Play Exile**](https://pocketpicnic.party/exile/) · [Try one trade](https://pocketpicnic.party/exile/?lesson=barley) · [Browse Pocket Picnic Party](https://pocketpicnic.party/)

Your brother says you killed the king. A carter has found a case with your father’s seal. To claim it you must give up the grain and the cart.

[![Mara at Greywood Camp offers a choice between the seven sacks, her cart and the sealed case.](../../docs/screenshots/exile-mara.webp)](https://pocketpicnic.party/exile/)

## First morning

Talk to Mara by the fire. **Journal → News** shows who needs help. **Map → Trade map** compares prices and stock. At a stall, **Trade → Trade routes** lets you buy a load and mark a destination. You carry the goods yourself. The buyer’s bid can change before you arrive.

| Action | Keys and mouse | Touch |
| --- | --- | --- |
| Move and look | WASD and drag | Left stick and drag on the right |
| Interact | E | Tap the action |
| Next action | Q | Tap the arrow beside the action |
| Map or journal | M or N | Tap Map or Journal |
| Call or mount a horse | H or G | Call or Mount |
| Follow the road to a marker | R, then hold W | Face, then push the stick forward |
| Find someone nearby | M, then Q to cycle and Enter to face | Map → Nearby |
| Eat or use salve | 1 or 2 | Eat or Heal |
| Switch weapon or face a foe | F or Tab | Bow or Sword, Foe |

**Buy & mark** and **Follow road** set your heading. Hold forward to follow the bends. You can stop, turn or take a shortcut at any time. A red crossing means a swim. Dismount first.

After a night at Greywood, check **Journal → History**. Mara can write back about what you saved. Open the letter and visit her before the next dawn.

Choose **Hearth** or **Long winter** to play without combat. In Long winter you’ll need to carry food and keep warm. For a shared world, choose **Play with friends**. Each traveller has a private pack and journal. A party of up to six shares the market, public works and the effects of its decisions.

Solo households stay in this browser. From the title, choose **Households → Export** before moving to another device. A private party pauses when the last traveller leaves. Return in the same browser to reclaim your seat. The server retires a world after 30 days without a visit.

## Trace one decision

1. [The fifth bundle](hf/barley.js) opens a separate morning at Lambing Hill. Buy five barley. Oda takes one for breakfast. Dena and Lev now need one more for both shifts.
2. [The actor host](hf/KERNEL.md) offers work, rest and errands to the people in the valley. Human Framework 5 tracks each person’s needs, experience and commitments. Exile checks the stall again when work starts.
3. Sell one barley back. [Compare the two shifts](hf/ENSEMBLE.md) to see why Dena can now make three lengths of rope while Lev still bakes two flatbreads. The [market notes](TRADE.md) explain the prices. The [almanac](ALMANAC.md) follows shortages over years.

## Run and inspect

From the repository root, run `python3 -m http.server --bind 127.0.0.1 --directory experiments 8000`. Open [the practice valley](http://127.0.0.1:8000/exile/?lesson=barley). The solo worker runs in the browser.

- [Play and progression](NOTES.md) · [Campaign scripts](frontier/story/README.md)
- [Build the HF modules](hf/NOTES.md) · [Save and restore](../../workers/exile/README.md#solo-households)
- [Run a local party](../../workers/exile/README.md#local-checks) · [Check the game](NOTES.md#reproducing-the-checks)
- [Compare Unity, Three.js and the live map](NOTES.md#display) · [Scene bridge](frontier/unity/bridge.js)
