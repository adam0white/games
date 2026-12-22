# Crumbwar: store page draft (link out, no portal copy)

Facts from `workers/crumbwar/README.md` and `workers/crumbwar/public/crumbwar/` on 2026-11-30. Crumbwar is listed on the site's
all-games page (`MAIN` in `experiments/experiments/catalog.js`) but sends `noindex`; listing it on another site is the
owner's call.

## Why there is no portal copy

Crumbwar is a many-player game: one Durable Object runs each room, bots fill empty seats, and the page streams ant
movement over a WebSocket to this site. There is no offline mode, and the page is not in `experiments/`, so
`scripts/portal-zip.mjs` cannot copy it. A portal copy is not possible without a cross-origin room server; not planned.

## itch.io (external link page), if the owner lists it

- **Title:** Crumbwar
- **Short description (one line):** Eat food to grow, then hunt smaller ants and dodge the bigger ones.
- **Kind of project:** a page whose main link is `https://pocketpicnic.party/crumbwar/feast/?src=itch`.
- **Pricing:** No payments while lab-f83 is open.
- **Genre / tags:** Action; multiplayer, io, ants, online.
- **Body:**

  > Start in Feast or switch to a colony game. Bots fill the room when few people are on.
  >
  > - Classic: four colonies carry food home and bite each other
  > - Feast: eat crumbs and smaller ants, grow through six ranks
  > - Rush: two-minute colony rounds with goals, golden crumbs, seeds, a hill and frenzy
  >
  > Play in English or Turkish in the browser. No install or account required. Player names are made up by the game.

- **Screenshots and cover:** not made; they need the live server.
