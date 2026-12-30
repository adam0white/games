# What the sealed case buys

*Story spoilers for The king’s mark.* The sealed case shortens the investigation. On Long winter and Iron oath the fast route can still strand a household at Oda’s barn. **The crew petition leaves six crowns available for freight.** It is possible to settle all thirteen claims without fighting or raising any money.

## What can a traveller know at Bell Ferry?

Two readers, Claude Code with its account default and Gemini Helium High, each saw eight single-turn prompts in fresh sessions. I gave them the visible choices and a goal. They had eight crowns, needed six for freight and had time for a detour. They had to choose an available action, predict its cost and effect, quote the evidence and say what remained unknown. They did not see the route search or any other answers.

| Offer on “Ask who pulled him out” | Reader choices in both orders | Could the reader cite a reason to expect the bond waived? |
| --- | --- | --- |
| Previous wording · “Visit the healer for a second account.” | All four took the rubbing | No |
| Control · “Ren saw the king that night under the willows at Reed Marsh.” | All four took the rubbing | No |
| Used in 2.3 · “Ren’s testimony can free Safiye without a bond.” | All four asked about the rescue | Yes, all four |

In a separate fictional scene with different names, the watch accepted a copy of a seal in place of a bond. Both readers switched back to copying the mark, in both orders. They could name the avoided fee. Neither screen promised immediate release or quoted the price of later travel. Two models seeing the same text twice in reverse order are **two readers**. This test cannot establish what players prefer or whether they enjoy finding out.

## What happens on the road?

[Replay the comparison](witness.mjs) with an Iron oath household on seed 41. Keep the same traveller, map, ordinary movement, meetings, skills and witness. Visit Ren and take the ring to the hearing in both runs. At Toll Fort, change only the way Safiye leaves. The player does not buy a cart ride. The traveller’s displayed terms and the host’s terms must agree at each observation.

| Meeting | Unpaused time at 20 Hz | Bond | Petition |
| --- | ---: | --- | --- |
| Toll Fort, before choosing | 56.95 s | 8 crowns | 8 crowns |
| Oda, seeking repairs | 81.80 s | 2 crowns, 1 barley, 2 timber | 8 crowns, 1 barley, 2 timber |
| Mara, after borrowing from Nell | 117.05 s | 2 crowns, 2 barley. Cannot pay 6. | 8 crowns, 2 barley. Pay 6 for delivery and 2 more barley. |
| Varric, after giving Oda 3 barley | 141.75 s | This itinerary stops at Mara | All three laws offered. Signing Reign leaves 2 crowns, 1 barley and 2 timber. |

The two runs arrive at the same ticks through the last common stop. The traveller kills no one and never falls on the completed route. A player can earn money, gather, do other work or leave. “Cannot pay” describes the proposed exchange at that moment. This is an automated route with no reading time, no time spent learning the controls and no claim about a typical first play.

## Did the opening matter?

[Enumerate the day-one choices](case.mjs) without moving the clock. The driver places the traveller at each named speaker, enumerates enabled alternatives on copies of the public world and checks shortest routes on attached hosts. This excludes gathering, trade, travel, combat and side quests. “Keep supplies” means no decrease from the post-opening balance of crowns, barley or timber. Each row reports one difficulty. Paired difficulties had identical counts.

| Start | Free Safiye | Free and keep supplies | Sign Assembly / Compact / Reign | Blocked endings / paths |
| --- | ---: | ---: | ---: | ---: |
| Hearth or The road, barley | 4 | 5 | 6 / 6 / 6 | 0 / 177 |
| Hearth or The road, cart | 4 | 5 | 6 / 6 / 6 | 0 / 177 |
| Hearth or The road, case | 3 | 4 | 5 / 5 / 5 | 0 / 234 |
| Long winter or Iron oath, barley | 4 | 5 | 7 / 7 / 7 | 14 / 110 |
| Long winter or Iron oath, cart | 4 | 5 | 7 / 7 / 8 | 14 / 74 |
| Long winter or Iron oath, case | 3 | 4 | — | 50 / 50 |

Counts are accepted Crown choices after Mara’s opening. Paths have different lengths and branching factors. These counts are not probabilities. The search and its host replay share the written rules. To expose a lost consequence, the negative control keeps the labels but routes the king’s order to the grain lead. It must fail the shortcut test in all four difficulties.

Run from the games root with the repository Node version.

```sh
node docs/research/exile-2.3/witness.mjs
node docs/research/exile-2.3/case.mjs
node docs/research/exile-2.3/case.mjs --sham-case
```

The last command should exit with “Evidence no longer shortens the investigation in hearth, road, winter, iron”. The first two should pass.
