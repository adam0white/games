# Sky Kitchen: store page drafts

Drafts for the owner to paste when the accounts exist (see `docs/income.md`). Facts come from the game's menu,
`experiments/kitchen/words.js`, `art.js` and `experiments/kitchen/NOTES.md` on 2026-11-30, and from the portal copy played
locally. The slug here is `kitchen`; the itch.io page name is `sky-kitchen` (`ITCH_PAGES` in `experiments/kit/income.js`).

## Portal copy

`node scripts/portal-zip.mjs kitchen` (itch, about 2.0 MB zipped, 6.2 MB unpacked: 3D models with their .glb.gz copies, and three.js; 2026-12-01) and
`--portal=strict`. Until 2026-11-30 the script refused this page (its module script is loaded by `src`); it now sets
`window.PORTAL` before the first module script of either kind. Checked 2026-11-30: the copy served from its own root draws
the 3D kitchen and menu, Play opens the first story day, and it asks nothing of any other address. The game has no links
out, so both copies are the same game. It needs WebGL.

## itch.io

- **Title:** Sky Kitchen
- **Short description (one line):** Catch falling food on a tray, cook it, and serve your guests.
- **Kind of project:** HTML, played in the browser. Upload `dist/portal/kitchen-itch.zip`; landscape embed (for example
  960x600), fullscreen button on, mobile-friendly.
- **Pricing:** No payments while lab-f83 is open. After it clears: "$0 or donate", suggested $2.
- **Genre / tags:** Simulation; cooking, restaurant, casual, 3D, mobile-friendly, singleplayer, cute.
- **Body:**

  > In Puddleford, breakfast falls from the sky. Grab the tray, catch what the guest ordered, then chop, fry, microwave or
  > blend it and ring them up at the register.
  >
  > - Story days that grow a food cart into a five-star restaurant, then ranks above the clouds
  > - Rush hour: twelve shifts with stars to earn
  > - Spend coins on a wider tray, a faster knife and new kitchen gear
  > - Eight looks, from the diner to clay and night
  > - English and Turkish; drag on a phone, mouse or arrow keys on a computer
  >
  > Made in spare time by one person, with help from AI tools. Free, no account, saves on your device. Models: Kenney
  > (CC0). Engine: three.js (MIT).

- **Screenshots:** menu captures in `docs/store/kitchen-covers/`; add a catch, a chop and the register. Not made yet.
- **Cover:** 630x500. Raw menu capture: `docs/store/kitchen-covers/menu-630x500.jpg`.

## Newgrounds

- **Entry:** HTML5 game, upload the itch zip. Pick the rating on upload. Newgrounds' upload rules not read.

## CrazyGames (basic launch)

- **Build:** `node scripts/portal-zip.mjs kitchen --portal=strict`. 301 files (2026-12-01), under the 1,500-file and 50 MB limits.
- **Covers:** 1920x1080, 800x1200, 800x800. Raw menu captures in `docs/store/kitchen-covers/` (portal copy, 2026-11-30).
- **Category:** Casual (cooking); tags: cooking, restaurant, 3D, mobile.
- **Description:** the itch body.
- **Audience:** not aimed at children. Basic Launch content must fit PEGI 12 (CrazyGames requirements page, read
  2026-11-30).
- **Monetisation:** none in the basic launch.
