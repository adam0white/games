# Ant Promotion: store page drafts

Drafts for the owner to post (see `docs/income.md`). Facts come from the game's menu, its
how-to-play page (`experiments/ant-promotion/words.js`) and `experiments/ant-promotion/NOTES.md` on 2026-11-30, and from
the portal copy played locally. Check each claim against the live build before posting.

## Portal copy

**Browser check pending (2026-12-22, lab-299h).** Both `node scripts/portal-zip.mjs ant-promotion` and its
`--portal=strict` variant bundle Three.js under `vendor/r187/`. `scripts/portal-zip.test.mjs` checks Garden's
dependencies in both extracted archives. Before uploading, serve each copy in isolation with WebGL 2 enabled.
Confirm Garden renders on the title screen and during play without requests outside the copy.

## itch.io

- **Title:** Ant Promotion
- **Short description (one line):** Start as an ant, eat weaker animals and choose what you become next.
- **Kind of project:** HTML, played in the browser. Upload `dist/portal/ant-promotion-itch.zip`; set a landscape embed
  (for example 960x600), turn on the fullscreen button and mobile-friendly.
- **Pricing:** No payments while lab-f83 is open. After it clears: "$0 or donate", suggested $2.
- **Genre / tags:** Action; arcade, animals, evolution, casual, mobile-friendly, singleplayer, cute.
- **Body:**

  > You are an ant in a walled meadow. Every animal has a power number: green ones you can eat, red ones eat you. Sneak up
  > from behind, fill your bar, and get promoted: each time you pick one of three new animals.
  >
  > - 51 animals to become after the ant, each with its own skill on one button
  > - An animal book keeps the ones you have been
  > - Animals see in their own shapes and hunt each other; the one that kills you becomes your rival
  > - Wild or Classic rules, six looks, ant skins, and a practice meadow for each skill
  > - English and Turkish; drag on a phone, arrow keys or WASD on a computer
  >
  > Made in spare time by one person, with help from AI tools. Free, no account, saves on your device.

- **Screenshots:** the menu captures in `docs/store/ant-promotion-covers/`; add three in-play shots (a hunt, a promotion
  choice, the animal book). Not made yet.
- **Cover:** 630x500. Raw menu capture: `docs/store/ant-promotion-covers/menu-630x500.jpg`.

## Newgrounds

- **Entry:** HTML5 game, upload the itch zip. Title and one-line as above; pick the rating on upload.
  Newgrounds' own upload rules were not read (the page refused an automated read on 2026-11-27).

## CrazyGames (basic launch)

- **Build:** `node scripts/portal-zip.mjs ant-promotion --portal=strict`.
- **Covers:** 1920x1080, 800x1200, 800x800. Raw menu captures in `docs/store/ant-promotion-covers/` (portal copy,
  2026-11-30). Garden is now the default. A finished cover needs a scene with animals.
- **Category:** Casual; tags: animal, evolution, io-like, mobile.
- **Description:** the itch body.
- **Audience:** not aimed at children. Basic Launch content must fit PEGI 12 (CrazyGames requirements page, read
  2026-11-30).
- **Monetisation:** none in the basic launch.
