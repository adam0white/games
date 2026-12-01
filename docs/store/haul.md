# Haul: store page draft (link out, no portal copy)

Facts from `workers/crumbwar/README.md` and the Haul lobby (`workers/crumbwar/public/haul/`) on 2026-11-30.

## Why there is no portal copy

Every Haul match, practice against a bot included, is played in a room on the Crumbwar Worker (Durable Objects): the play
page opens a WebSocket to this site (`play/transport.js`, practice mode included) and the ranked ladder uses this site's
API and a guest cookie. `scripts/portal-zip.mjs` copies only `experiments/<slug>/`, and a copy on another site could not
reach the rooms (the Worker checks the page's origin). A portal copy would need the game sim run in the page for practice
and a cross-origin room server for the rest; not planned.

So Haul goes out as a link to the own site: an itch.io page of the kind "HTML, external link" (or a plain project page
with a "Play" link), and no CrazyGames, Newgrounds or Poki entry.

## itch.io (external link page)

- **Title:** Haul
- **Short description (one line):** Split 20 ants between pulling a cracker home and gathering sugar.
- **Kind of project:** a page whose main link is `https://play.adamwhite.work/haul/?src=itch` (the visit count keeps
  the `src` tag only if `itch` is added to the list in `src/visit.mjs`; today it counts as "other").
- **Pricing:** No payments while lab-f83 is open. After it clears: "$0 or donate" on the page itself.
- **Genre / tags:** Strategy; ants, duel, multiplayer, short, real-time.
- **Body:**

  > Twenty ants, one cracker, a pile of sugar. Every ant you put on the rope pulls the cracker home; every ant you leave
  > out gathers sugar. Sugar buys faster haulers and stronger pulls, and sugar banked mid-round earns triple.
  >
  > - Practice against a bot coach, climb the bot challenges, or play a ranked duel
  > - Invite a friend with a private link
  > - Short rounds: the first clock starts at 45 seconds, rematches are shorter
  >
  > Plays in the browser at play.adamwhite.work; no install, no account (ranked play keeps a guest alias in a cookie).

- **Screenshots:** none made; the lobby and a match need the live server.
- **Cover:** 630x500, not made.
