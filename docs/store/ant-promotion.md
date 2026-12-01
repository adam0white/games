# Ant Promotion: store page drafts

Drafts for the owner to paste when the accounts exist (see `docs/income.md`). Facts come from the game's menu, its
how-to-play page (`experiments/ant-promotion/words.js`) and `experiments/ant-promotion/NOTES.md` on 2026-11-30, and from
the portal copy played locally. Check each claim against the live build before posting.

## Portal copy

`node scripts/portal-zip.mjs ant-promotion` (itch, about 0.2 MB zipped) and `--portal=strict`. Checked 2026-11-30: the copy
served from its own root loads the menu, Play starts a meadow, and it asks nothing of any other address (only the
browser's own `favicon.ico` request is unanswered). The game has no links out and no shared board, so both copies are the
same game; play is not recorded on a portal.

## itch.io

- **Title:** Ant Promotion
- **Short description (one line):** Start as an ant, eat weaker animals, and pick what you become next.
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
  > - Wild or Classic rules, five looks, ant skins, and a practice meadow for each skill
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
  2026-11-30). The menu is mostly flat green; a finished cover needs a scene with animals.
- **Category:** Casual; tags: animal, evolution, io-like, mobile.
- **Description:** the itch body.
- **Audience:** not aimed at children. Basic Launch content must fit PEGI 12 (CrazyGames requirements page, read
  2026-11-30).
- **Monetisation:** none in the basic launch.
