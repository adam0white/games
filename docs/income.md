# Income readiness

Owner, 2026-12-22 at 01:01 UTC (working assumption, lab-f83 stays open) — "Let's assume we got the clear and proceed with all the rest of tasks."
Agents may prepare for public sharing and turn on indexing for pocketpicnic.party.
Only the owner posts publicly or messages people outside the lab. Income stays off until the owner records a decision in `INCOME.cleared`.

The owner's analysis of the employment and IP check stays private. Platform facts below were read on 2026-11-30 from the pages linked beside them, unless marked "from memory";
read each provider's page again before signing up.

## The switch

`experiments/kit/income.js` holds one switch, `INCOME.on`, the decision that allowed it (`INCOME.cleared`) and the owner's
itch.io username (`INCOME.itch`). While the switch is off, every helper draws nothing and links nowhere. When it is on:

- `supportUrl(game)` is `https://<itch>.itch.io/<game>`; `ITCH_PAGES` lists the slugs whose itch.io page name differs
  (`kitchen` is `sky-kitchen`).
- `tipsUrl()` is `INCOME.channels.tips` when set, else the itch.io profile, and `incomeOn('tips')` is true.
- The about page (`/about/`) shows its "Support the games" block with a link to the profile; a game that calls
  `supportButton(el, { game })` shows a link to its own page. A portal copy (`window.PORTAL`) shows neither.

`scripts/income.test.mjs` fails if the switch is on without `cleared` naming the owner's lab-f83 decision, if an on
link is not https, if `income.js` loads a script, or if any served file (experiments, games, Worker static files, the
site Worker) names a known payment, ad or portal-monetisation script host, whether the switch is on or off. There are no
ads on the own site; a portal SDK belongs only in a portal copy under `dist/`.

## Order to turn it on

1. The owner clears lab-f83.
2. The owner uses the existing itch.io account to create one page per game from `docs/store/<slug>.md`, uploading the zip that page
   names, and chooses the payout mode (below).
3. One change sets `on`, `cleared` and `itch` in `experiments/kit/income.js` (and fixes `ITCH_PAGES` if a page name
   differs). Nothing else changes: the about page and the games that call `supportButton` pick the links up.

## Standing rules

From the earlier plan, [publishing and earning (2026-10-20)](https://github.com/adam0white/human-framework/blob/main/docs/lab/publishing-and-earning-2026-10-20.md)
in the human-framework repo, which this page follows: itch.io pay-what-you-want first, then a supporter link (Ko-fi or
itch.io), and every option keeps these rules:

- No ads during play. Portal ads only at natural breaks (between rounds or runs), never inside one.
- No loot boxes, gacha or random paid rewards; no energy timers or paid waiting; no pay-to-win; no selling data.
- Faith content is never behind a paywall and never a selling point.

## Channels, in the order that fits browser games

| Order | Channel | How money comes in | Fits because | Needs from the owner |
| --- | --- | --- | --- | --- |
| 1 | itch.io page per game, "$0 or donate" | Optional payments on the page; itch.io's share is 10% by default and the seller can set 0% to 100% ([payments](https://itch.io/docs/creators/payments)) | Free to play stays free; use a link or a supported ZIP (`scripts/portal-zip.mjs`) | Payout setup |
| 2 | Supporter link on the own site | A link to the itch.io profile, or a Ko-fi page set as `channels.tips`; no script in the game | Zero code risk; players who finish and like a game are the audience | Nothing beyond 1, or a Ko-fi account |
| 3 | Portal revenue (CrazyGames) | Ads the portal runs, shared with the developer, only in its Full Launch | Largest audiences for no-install games | Account; the portal picks the game for Full Launch; an owner decision on where ad breaks go (natural breaks only) |
| 4 | Cosmetics (colours, lantern skins) | One-time unlock through a portal's payments or a code from itch.io | Only once a game has returning players | A decision on what is cosmetic and never pay-to-win |
| 5 | Steam (desktop wrap of the best game) | Sales | Only with a game that has proven pull | Steamworks account and the app fee; spend cap applies |
| 6 | Faith-adjacent products | Separate shop: printed or digital items, for example devotional-themed art from the games | The owner's long-term goal | Owner decision: selling faith-themed items sits against the standing rule that faith is never a selling point; how the two fit is the owner's to settle. Also the children note below |

Not planned: ads on the own site, loot boxes, anything aimed at children.

**Children.** Nothing here is aimed at children: CrazyGames' Basic Launch asks for PEGI 12 content
([requirements](https://docs.crazygames.com/requirements/intro/)), and a product for families with young children would
bring US COPPA rules into play (from memory). Any family product in row 6 needs its own COPPA review before it is built.

### Platform facts

- **itch.io** ([payments](https://itch.io/docs/creators/payments)): two modes. "Direct to you": the seller's payment
  account is the merchant of record and the seller handles VAT. "Collected by itch.io" (payouts): itch.io is the merchant
  of record and collects and remits VAT. Recommended: payouts. Minimum payout $5.00. The tax steps are the owner's.
- **CrazyGames** ([requirements](https://docs.crazygames.com/requirements/intro/)): Basic Launch earns nothing; the SDK
  is optional there. Revenue needs Full Launch, which happens when CrazyGames selects the game, and then needs their SDK
  with the GameplayStart event. In-game purchases go through Xsolla, for selected games only. Initial download 50 MB or
  less, 1,500 files or less. A reviewer also read a 13+ rule for the main site; not confirmed on this page.
- **Poki** ([deal types](https://developers.poki.com/guide/revenue-deal-types)): the revenue-share deal is web-exclusive
  (browser, Discord and YouTube Playables) and runs 5 years by default. That rules out the own site and itch.io for the
  same game. The non-exclusive deal is a one-time flat licence fee with no revenue share.
- **Steam** ([Steam Direct](https://partner.steamgames.com/steamdirect)): $100 per product, recouped after the product
  has $1,000 adjusted gross revenue; a 21-day wait between paying the fee and releasing, and a "coming soon" page for at
  least two weeks before release. Steam's 30% revenue share is from memory; that page does not state it.

### Per game: where it can go

| Game | Own site | itch.io | Newgrounds | CrazyGames Basic | Poki |
| --- | --- | --- | --- | --- | --- |
| Lantern | Live | `lantern-itch.zip` | same zip | `lantern-strict.zip` | No: exclusivity |
| Ant Promotion | Live | [Build blocked](store/ant-promotion.md#portal-copy) | Same | Same | No: exclusivity |
| Sky Kitchen | Live | `kitchen-itch.zip` | same zip | `kitchen-strict.zip` | No: exclusivity |
| Cinderhill | Live | `cinderhill-itch.zip` (solo; no friends' rooms) | same zip | `cinderhill-strict.zip`; best on a computer | No: exclusivity |
| Haul | Live | Link out only (needs its server) | No | No | No |
| Crumbwar | Live (listed on the site, `noindex`) | Link out only (needs its server) | No | No | No |
| Exile | Live, publication on hold | Not now (on hold; see `docs/store/exile.md`) | No | No | No |

The zips come from `node scripts/portal-zip.mjs <slug>` and `--portal=strict`; each game's page is `docs/store/<slug>.md`.

## Text ready for the on state

For the about page's support block and the itch.io pages, once on:

> Tips are handled by itch.io, a separate company, under its own terms and privacy policy. Payment details go to
> itch.io and its payment providers and never reach this site. A tip is a gift: it buys nothing in the games, and it is
> final; ask itch.io about a payment made by mistake.

## Business and tax

The owner's business and tax steps are kept in a private document.

## Pages and assets

| Piece | State |
| --- | --- |
| Terms of play, privacy summary, credits | `/about/`, linked from the foot of the all-games page and `/today/` |
| Privacy notice | `human.adamwhite.work/lab/privacy/`; one open point for public traffic, see `docs/publishing.md` |
| Store page text | `docs/store/<slug>.md` for seven of the 15 main games |
| Covers 1920x1080, 800x1200, 800x800, 630x500 | Raw menu captures in `docs/store/<slug>-covers/` for the four portal games; finished covers not made |
| Zips for portals | `node scripts/portal-zip.mjs <slug>` (itch) and `--portal=strict` |
| Analytics without consent prompts | The lab recording has a notice and an off switch; portal copies record nothing |

## Blocked on the owner vs ready

| Item | State |
| --- | --- |
| lab-f83: employment and IP check | Open; owner working assumption 2026-12-22 that it is clear; income waits for a recorded decision |
| lab-0fv: recording on by default with notice and switch, or wait for a yes, for public traffic | Open, owner's choice. The about page describes today's behaviour and does not change the default or the 180-day retention |
| Governing law and liability wording for /about/ | Owner decision. The page says only "provided as is, no warranty" |
| A contact address for privacy and removal requests | Owner. Until then the about page points to GitHub's private report form (Security tab), not a public issue (2026-12-02) |
| Business and tax setup | Owner (private document) |
| itch.io account | The owner has an account. |
| CrazyGames and Newgrounds accounts | Owner |
| First public post (lab-t64) | Owner |
| Switch, about page, store text, zips, covers, tests | Switch, about page, store text and tests ready. Ant Promotion ZIPs blocked. Covers are drafts. |
