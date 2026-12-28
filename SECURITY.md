# Security policy

## Reporting a vulnerability

Report a vulnerability privately through GitHub: open this repository's **Security** tab and choose
**Report a vulnerability**. Please do not describe a security problem in a public issue. If the button is
missing, open an issue titled "Security report" with no details, and the maintainer will reply with a private
way to send them.

Include what you found, how to reproduce it, and what an attacker could do with it. The project is maintained
by one person; expect an acknowledgement within a week. There is no bug bounty.

## Scope

- The site at https://pocketpicnic.party, its previous address https://play.adamwhite.work and the Worker
  that serves both (`src/`).
- The Workers in `workers/`, including the multiplayer rooms for Exile, Crumbwar, Haul and Cinderhill
  and the shared boards in `workers/lab-ai`.
- This repository's GitHub Actions workflows.

Out of scope: code under `archive/` (not built or served), Cloudflare's own infrastructure, and findings that
need a compromised browser or device. The game pages run in the player's browser and anyone can edit them, so
the server must not trust what they send. A cheat that changes only your own local game is not a vulnerability;
one that changes a shared board, ladder or room for other players is.

## Supported versions

Only what is deployed from `main` receives fixes.
