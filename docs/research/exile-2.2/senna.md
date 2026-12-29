# One axe, two roads

[Play Exile](https://pocketpicnic.party/exile/) · [Trade](../../../experiments/exile/TRADE.md) · [Repeat both mornings](senna.mjs)

At 08:45 Senna the joiner offers to teach you to make a hinge axe.
On one morning she takes the short road to Bell Ferry. On another
she heads for Lambing Hill. What changed?

![Rowan follows Senna up the hill. They have walked 22 of the required 52 metres together. Senna is four metres ahead.](../../screenshots/exile-senna.webp)

## The price at Greywood

Start twice in the same Hearth valley, seed 135. Sell a bottle of
medicine at Greywood Camp for 11 crowns at 08:06. Pay 17 to buy one back.
In both games you stand beside Senna with the same pack and nine crowns
at 08:45. Only the time of your second trade differs.

| When you buy again | 08:10 | 08:20 |
| --- | --- | --- |
| At 08:15 | Senna pays 36 crowns for two bottles. | Her 36-crown offer fails. The price is 35. |
| At 08:30 | She has her load. | The price is back to 36. Her 35-crown offer fails. |
| At 08:45 | She asks 23 per bottle. | She buys two timber for 8 and asks 5 each. |
| How far she travels | About 80 m to Lambing Hill | About 42 m to Bell Ferry |
| How far to stay within 12 m of her | 52 m | 27 m |

Senna can try the lower price because she can still afford two bottles
and a meal, expects a profit and has time before departure. Each attempt
takes fifteen minutes. Once both offers have failed she won't try either
again today. No branch of the dialogue chooses her destination.

## Walk with Senna

Use Node 26 in the games root. The default run follows both traders into
the afternoon. Add `--morning` to end at 08:45. Add `--saves` to write the
two playable morning files in a new `senna-135/` folder. If that folder
already exists, the command stops before writing either file.

```sh
node lab/scripts/suite-lock.ts -- node docs/research/exile-2.2/senna.mjs --morning --saves
```

1. Open [Households](https://pocketpicnic.party/exile/?households=1) in
   2.2. Choose **Import household** and one file. Both previews say
   **Rowan · Day 1 · Hearth**, valley 135. Use **Import to household** in
   an empty slot. If you see only **Replace**, cancel and use a new browser
   profile. **Continue** opens the last household you played.
2. Press Q or **Next** until **Talk to Senna** appears. Press E or tap
   the centre prompt. Solo time pauses. Open **Buy goods** to check her
   pack. There's no need to buy anything.
3. Choose **Walk together → Walk with Senna**. She leaves in about
   50 seconds. When she gets five metres ahead, press R to face her and
   walk with W. Press R again at each bend. Stay with her until you arrive,
   even after the counter fills.
4. The lesson earns 22 XP. Open **Pack → Craft → Patterns** to inspect
   the hinge axe. You still need one iron to make it. If you missed her, use
   **Skills → Workshops → Senna → Find** and ask about her next walk.

Three Chromium runs used the distance on the HUD to catch up. Each
reached the end of Senna's story. On the way to the ferry, walk east past
the crate before turning northeast.

| Display | Controls | Destination | Largest distance shown |
| --- | --- | --- | ---: |
| Unity | R and W | Lambing Hill | 5 m |
| Live map | R and W | Bell Ferry | 5 m |
| Three.js, 320 by 568 | Face and stick | Bell Ferry | 6 m |

The third run used emulated touch. The controller checked the displayed
distance several times a second. It used neither the coordinates nor the
destination to steer. After each walk it checked the pattern and XP in
the household.

## Who gets paid?

Senna trades even if you lose sight of her. On the ferry road one traveller
caught on the crate, heard the first half of her story and missed the lesson.
She still sold both logs. The prices below are what the destination paid her.
The prices at Greywood above are what she asked you for.

| Walk | Arrival | Senna receives | Metres credited | Story lines heard | XP from lesson |
| --- | --- | ---: | ---: | ---: | ---: |
| Lambing Hill | 16:00 | 50 | 80 | 2 | 22 |
| Bell Ferry | 14:28 | 12 | 41 | 2 | 22 |
| Bell Ferry, cut the corner | 14:28 | 12 | 20 | 1 | 0 |

Run the command above with `--walk` in place of `--saves` to check all three.
The scripted traveller reads Senna's position once per second and walks in one
of eight directions when she's more than 4.5 metres away. The two ferry walks
differ in the direction of the camera. Facing east clears the crate. The
runner checks each arrival and replays the result from the opening.
Both successful walks also earn 8 XP for discovering a new destination.

## What the game knows

[HF](../../../experiments/exile/hf/KERNEL.md#when-a-workshop-loses-its-quote)
chooses among the jobs the game offers. When a price changes during a
purchase, the trader can learn the new local cost without receiving
a fresh estimate of the destination price. The game still checks both
markets when it first offers a route and again before payment. A workshop
has access to more market information than a player.

The [runner](senna.mjs) sends ordinary movement and trade commands.
It compares every movement input and both trades, checks the traveller’s
position and inventory, and replays each export through the lesson offer.
It reads the route and asking price through the player’s view. The failed
offers and Senna’s purse come from the host. The scripted walks start from copies.
In live play ten in-game minutes pass in about two seconds.
