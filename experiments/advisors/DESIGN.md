# Two Advisors — first slice design (2026-12-01)

Source: the owner's own game idea, catalogued in `docs/ideas/pkm-scan-2026-11-30.md` (C1, build pick 1). The owner's
surviving words are only the seed: "Religion inspired game. Delayed gratification, where the rewards aren't
immediately clear...". His idea note (as rewritten) adds: a right and a left advisor give conflicting guidance; they
start as different voices and colours and gradually become indistinguishable; you can play nicely or brutally and
both can be fun; no visible score, only a "how your character feels" gauge; the end reveals a place shaped by your
choices that you can walk in, not a cutscene.

His standing taste (same catalogue, "His taste"): thoughtful, not twitchy; deep inside, simple outside; a bored
player must not be able to finish it like homework by tapping at random; show, don't name; progressive disclosure;
no scroll on phone; choices stick; a consistent world revealed slowly.

## Tone and care

Faith-inspired, not preachy, and never a claim about the hereafter. The two advisors are two honest lights: giving
and keeping, a sun and a moon at your shoulders. Neither is evil: the moon may be wrong but is never cruel and never
lies (STORY.md, the moon rule). No scripture, no religious names, no symbols of
any faith on screen. The ending is "the garden of your heart": a place grown or walled off by what you did. Both
endings must be beautiful enough to look at; the hard one is quiet and lonely, not gory or punishing. The game never
says "good" or "evil". Players work it out.

## The slice

One season of sixteen days as the keeper of a small hill village (twelve before round 3), about 8 to 12 minutes; four
seasons make a year, and year two goes on in the same village.

**Each day**: one situation, shown as a picture first (drawn in code) and one short line ("A stranger at the gate
at dusk."). Two advisors speak, one at each shoulder: right (a warm light) and left (a cool, attractive light). Each
offers a short course of action (≤ 8 words) with a small picture of its immediate effect. You pick by tapping a side
or dragging the day's card toward it.

**Immediate vs delayed.** The left course almost always gives an immediate, visible gain (grain, coins, comfort,
quiet). The right course usually costs something now. The world remembers: most choices schedule a consequence 2 to
6 days later (a traveller returns with seeds; a cheated neighbour stops helping at harvest; a rumour spreads). The
consequence arrives as its own small event so the player can connect it back ("The stranger from day 2 returns.").
Some right choices pay back more than the left gained; some never pay back in the world at all, only in the heart.
That is the delayed gratification, and the rewards are not immediately clear.

**No score.** The HUD shows only the village (drawn: fields, houses, people who stay or leave, a store of grain)
and a small heart gauge that shows how the keeper feels (calm, uneasy, heavy, light), drawn as a lantern or
flame, never a number. The heart does not track the store: you can be rich and heavy, poor and light.

**The blur.** The two advisors start clearly different (colour, voice tone, side, wording). Each time you follow the
left one, the two drift toward each other: colours converge, the right one's line gets shorter and fainter, the
pictures of effects stop showing the delayed cost. Following the right one sharpens them again. At full blur they
look alike and the sides may swap. Since round 3 the sun stands at the right shoulder on every card while the lights
are clear; from mid blur the shoulders are dealt per card, and a swap is shown (the two lights cross over). This is the core mechanic and must be visible within the first five days for a
player who keeps choosing left. A player who keeps choosing right keeps clear advisors and a harder outer life.

**Random tapping.** Because advisors may swap sides once blurred, and consequences chain, a random tapper drifts to a
muddy middle. That is allowed, but the ending must make it plain that the keeper did not choose: the garden is
overgrown and unplanned. A bot that taps at random must almost never reach either of the two most complete endings:
at most 1 season in 5000 (a random run of legal choices can, rarely, be a coherent one; check.mjs sweeps 30000).

**Both ways are fun.** The left path has its own pleasures: the village grows fat and loud, coins pile up, a feast.
The right path has quiet friends who return, a garden of gifts. Neither is a lose screen.

**The ending: the garden of the heart.** After day 12 the screen opens into a small place you can walk (drag to
move a figure) for as long as you like. What stands there is built from your choices: each kept promise is a tree,
each person helped walks there and says one line about the day you met (tap them), each wrong is a wall or a closed
door with a short line behind it. The heart gauge becomes the light of the place. There is no score and no grade.
A "Begin another season" button sits in the corner.

**Choices stick.** No restart inside a season. Leaving the page saves the day; coming back continues.

## Words and look

English and Turkish through `kit/i18n.js`. Drawn in code on a canvas, like the other small games; warm dusk palette
to match the lab. Sound through `kit/audio.js` and `kit/fx.js` (every action answered with sound and motion). Options
via `kit/settings.js` (hints on/off, pace). First-time help via `kit/hint.js`. Lab recording via `kit/lab.js`
(`lab('advisors')`) and `kit/home.js` for the way back to /small/.

## Pass lines (write the checks before tuning)

1. First choice inside 20 s for a first-timer (measured in the browser).
2. A whole season in 5 to 10 minutes at a careful pace.
3. Bots in Node (`bots.mjs` over `sim.js`): always-right, always-left, random, alternate, "left then repent" (left for
   6 days then right). Their endings must differ. Round 3 (the sun fixed at the right while clear): always-left (the
   moon) reaches the court; a careful reader the orchard; always-right (the sun, blindly) an open garden, because some
   cards make blind giving cost a family; tapping the right side stays under 1 season in 100 at a complete garden;
   random almost never reaches either (at most 1 in 5000); repent shows the walls turning to gates.
4. Blur: always-left reaches full blur by day 6; always-right stays at zero; the check fails if the blur is removed.
5. Delayed consequences: at least half of the day-1 to day-8 choices schedule a later event; every scheduled event
   names its source day; a test fails if a consequence fires without its cause.
6. Layout: every screen fits with no scroll and no overlap at 320x568, 390x844, 768x1024 and 1280x720.
7. The save format is versioned from day one (`advisors:season:v1`).
