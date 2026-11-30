# Income readiness

Written 2026-11-30 for the owner's ask: be fully ready to earn from the games, while nothing earns until the employment
and IP check (todo item `lab-f83`) is cleared. The owner's private analysis of that check is kept outside this public
repository. Portal and payment facts here are from memory or from the 2026-11-27 portal read in `docs/publishing.md`;
read each provider's own page before signing up.

## The switch

`experiments/kit/income.js` holds one switch, `INCOME.on`, and the link for each channel. While it is off, every helper
draws nothing and links nowhere. `scripts/income.test.mjs` fails if the switch is on without `INCOME.cleared` naming the
owner's lab-f83 decision, or if any file under `experiments/` loads a payment, ad or portal-monetisation script while it
is off. The about page (`/about/`: terms of play, privacy, credits) already has a "Support the games" block that appears
only when the switch and the `tips` link are set.

Order to turn it on: (1) owner clears lab-f83, (2) owner creates the payment account (below), (3) one change sets
`on`, `cleared` and the channel link, (4) the about page and the games that call `supportButton` show the link.

## Channels, in the order that fits browser games

| Order | Channel | How money comes in | Fits because | Needs from the owner |
| --- | --- | --- | --- | --- |
| 1 | itch.io page per game, pay-what-you-want with $0 minimum | Optional payments when a player downloads or opens the page; itch takes a share the seller chooses | Free to play stays free; the zip already exists (`scripts/portal-zip.mjs`) | Account, payout method, tax interview |
| 2 | Tip link on the own site (`INCOME.channels.tips`) | A link to the itch page or a tip page; no script in the game | Zero code risk; players who finish and like a game are the audience | The page the link points to |
| 3 | Portal revenue share (CrazyGames, later Poki) | Ads the portal runs around or inside the game, shared with the developer | Largest audiences for no-install games | Account; SDK added only in the portal copy (`strict` zip); ad placements are a design decision |
| 4 | Cosmetics (colours, lantern skins) | One-time unlock through the portal's payments or a code from itch | Only once a game has returning players | A decision on what is cosmetic and never pay-to-win |
| 5 | Steam (desktop wrap of the best game) | Sales | Only with a game that has proven pull; the fee and the wrap work are the cost | Steamworks account and fee; spend cap applies |
| 6 | Faith-adjacent products | Separate shop: printed or digital items (for example a calm game for families, or devotional-themed art from the games) | The owner's long-term goal | Product picks; a separate brand page |

Not planned: ads on the own site (they cost players more than they earn at this traffic), loot boxes, anything aimed at
children (CrazyGames refuses child-directed games; US COPPA rules apply).

## Business setup (owner's steps; an agent cannot create accounts)

1. Decide the form: a sole proprietorship needs no filing; an LLC separates liability and costs a state filing fee.
   At hobby-income scale a sole proprietorship is the usual start.
2. An EIN from the IRS (free, online) keeps a personal tax number off portal and payout forms.
3. A separate bank account or a separate payout account for the games' money.
4. Tax: payouts above the platforms' reporting thresholds come with a 1099; self-employment income goes on Schedule C
   with self-employment tax. Keep the spend log (`docs/spend-log.md`) as the expense record.
5. Payment accounts in the order of the table above, each in the business's name where the provider allows.

## Pages and assets

| Piece | State |
| --- | --- |
| Terms of play, privacy pointer, credits | `/about/` (this change) |
| Privacy notice | `human.adamwhite.work/lab/privacy/`; one open point for public traffic, see `docs/publishing.md` |
| Store page text, Lantern | `docs/store/lantern.md` (this change): itch.io and CrazyGames drafts |
| Covers 1920x1080, 800x1200, 800x800 | Raw menu captures in `docs/store/lantern-covers/`; finished covers not made |
| Zip for portals | `node scripts/portal-zip.mjs lantern` (itch) and `--portal=strict` |
| Analytics without consent prompts | The lab recording already has a notice and an off switch, and portal copies record nothing |

## Blocked on the owner vs ready

| Item | State |
| --- | --- |
| lab-f83: employment and IP check | Open. The owner's check of their own agreements |
| Recording consent form for public traffic (lab-0fv point) | Open, owner's choice |
| Business form, EIN, bank or payout account | Owner |
| itch.io, CrazyGames accounts | Owner |
| First public post (lab-t64) | Owner |
| Switch, about page, store text, zips, tests | Ready (this change) |
