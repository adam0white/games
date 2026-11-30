# Lantern: store page drafts

Drafts for the owner to paste when the accounts exist (see `docs/income.md`). Facts come from `experiments/lantern/NOTES.md`
on 2026-11-30. Check each claim against the live build before posting.

## itch.io

- **Title:** Lantern
- **Short description (one line):** Carry a small flame down a dark river to dawn. One thumb, no install.
- **Kind of project:** HTML, played in the browser. Upload `dist/portal/lantern-itch.zip` from `node scripts/portal-zip.mjs lantern`; set a portrait embed size and turn on the fullscreen button.
- **Pricing:** No payments while lab-f83 is open. After it clears: "$0 or donate", suggested $2.
- **Genre / tags:** Action; arcade, one-button, relaxing, mobile-friendly, short, atmospheric, river, light.
- **Body:**

  > The river is dark and your flame is small. Steer with one thumb, gather embers to keep the light alive, and reach dawn.
  >
  > - Story nights that grow faster, with drifting ice and swinging rocks
  > - An endless river and a daily river everyone shares
  > - Dare a friend by link to beat your score on the same river, no account
  > - Embers buy packs of boats, waters and flames
  > - English and Turkish
  >
  > Made in spare time by one person, with help from AI tools. Plays on a phone or a computer.

- **Screenshots:** five portrait phone captures (menu, first night, ice, dawn card, shop). Not made yet.
- **Cover:** 630x500. Not made yet; `experiments/lantern/share.jpg` (1200x630) can be cropped.

## CrazyGames (basic launch)

- **Build:** `node scripts/portal-zip.mjs lantern --portal=strict` (no links out).
- **Covers:** 1920x1080, 800x1200, 800x800. Raw menu captures at those sizes are in `docs/store/lantern-covers/` (portal copy, 2026-11-30); a finished cover needs the title art laid over a river scene.
- **Category:** Casual; tags: one button, river, mobile.
- **Description:** the itch body without the dare line (the strict copy has no dare button).
- **Audience:** not aimed at children; the portal refuses child-directed games.
- **Monetisation:** none in the basic launch. Their SDK and ad placements come only after lab-f83 clears, in the portal copy only.
