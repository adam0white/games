# Cinderhill: store page drafts

Drafts for the owner to paste when the accounts exist (see `docs/income.md`). Facts come from the game's menu and
`experiments/cinderhill/NOTES.md` on 2026-11-30, and from the portal copy played locally. The game is in active work;
read the menu again before posting.

## Portal copy

`node scripts/portal-zip.mjs cinderhill` (itch, about 0.34 MB zipped since the screenshots left, 2026-12-01) and `--portal=strict`.

- Until 2026-11-30 the script refused this page (its module script is loaded by `src`); fixed generically.
- **Solo only.** The friends' rooms need this site's links and the room server at `games-cinderhill.adamwhite.workers.dev`.
  On a portal copy (`window.PORTAL`) `war/main.js` removes the "With friends" block and ignores `?room=`.
- Checked 2026-11-30: the copy served from its own root shows the mission list, Play starts The Crossing with its first
  guide card, there is no "With friends" block, and it asks nothing of any other address.
- **Size:** the six PNG screenshots no page loads (`nest1.png` to `nest5.png`, `narrows.png`, about 5.5 MB) moved
  intact to `docs/store/cinderhill-screens/` on 2026-12-01, so neither the site nor the zip carries them.
- The copy also carries the unlinked trail painter, determinism check and one-colony page; nothing links to them.

## itch.io

- **Title:** Cinderhill
- **Short description (one line):** Dig a nest, draw scent trails to food, and outlast a rival ant colony.
- **Kind of project:** HTML, played in the browser. Upload `dist/portal/cinderhill-itch.zip`; landscape embed (for
  example 1280x720), fullscreen button on. Best on a computer; works by touch.
- **Pricing:** No payments while lab-f83 is open. After it clears: "$0 or donate", suggested $3.
- **Genre / tags:** Strategy; real-time strategy, ants, colony, simulation, singleplayer.
- **Body:**

  > Two hills. One creek. Not enough food for both. Draw scent trails and your ants follow them to food; dig rooms for
  > stores and rest; raid and rally against the rival colony before dusk.
  >
  > - A run of missions, from The Crossing to The Wall, each with its own goal
  > - What you dig stays: the next mission on the same hill starts in your nest
  > - Choose a third caste, a way of living and a craft as missions open
  >
  > Made in spare time by one person, with help from AI tools. Free, no account, saves on your device. English only.

- **Screenshots:** menu captures in `docs/store/cinderhill-covers/`; add a trail to food, the nest view and a raid.
- **Cover:** 630x500. Raw menu capture: `docs/store/cinderhill-covers/menu-630x500.jpg`.

## Newgrounds

- **Entry:** HTML5 game, upload the itch zip. Pick the rating on upload. Upload rules not read.

## CrazyGames (basic launch)

- **Build:** `node scripts/portal-zip.mjs cinderhill --portal=strict`. Under the 50 MB and 1,500-file limits.
- **Covers:** 1920x1080, 800x1200, 800x800. Raw menu captures in `docs/store/cinderhill-covers/` (portal copy,
  2026-11-30). The menu fills the frame; a finished cover needs the field with trails and the title.
- **Category:** Strategy; tags: ants, RTS, colony.
- **Description:** the itch body.
- **Audience:** not aimed at children. Basic Launch content must fit PEGI 12 (CrazyGames requirements page, read
  2026-11-30).
- **Monetisation:** none in the basic launch.
