# Community and income model for the hub (2026-11-30)

Input for the hub branding deep dive (bead lab-6al, Wed 2026-12-02). Research by an Opus subagent on 2026-11-30. Labels: **[opened]** = page read; **[snippet]** = search snippet only; **[memory]** = unchecked.

## What the comparables show

| Site | Ritual | Identity | Social | Off-site | Share artifact | Income | How it felt alive early |
|---|---|---|---|---|---|---|---|
| Wordle (pre-NYT) | one word a day | none, local stats | none | group chats, Twitter | emoji grid, no URL | none; sold to NYT, "low seven figures" | 90 players in the creator's family chat (1 Nov 2021) to 300k+ (2 Jan 2022) [opened] |
| NYT Games | daily set | accounts, synced streaks | WordleBot, Crossplay vs friends or computer | editors on social | grids | $30/mo bundle; 11.2B plays in 2025 [opened] | n/a |
| Puzzmo | daily set, a new game each quarter | accounts | boards, percentiles, streaks, clubs with invite links, custom boards | Discord, club posts to Discord/Slack, newsletter | results, club invite | free + ads, Plus ~$40/yr (2023), licensing to 50+ Hearst papers and Polygon [opened] | 500 keys a day for those who solved the daily; newsletter got a 5-minute warning [opened] |
| eieio.games | one-off shared-state toys | none | the shared state | player-made Discord | the toy, press | unmonetized by choice; Substack 2,000+ [opened] | Discord of under 20 that the creator joined [opened] |
| neal.fun | one-off toys | none | few | creator's X following | screenshots | ads gave a full-time living [opened]; Buy Me a Coffee [snippet] | not documented |
| Lichess | puzzles, arenas | accounts | ratings, tournaments, forums | forums | game links | donations, patron badge, no ads [opened] | bots carry a fixed BOT title [snippet] |
| GeoGuessr | daily challenge | accounts | duels | Reddit, streamers | streams | free tier later made Pro-only, with backlash [opened/snippet] | Reddit feedback post |

Counter-evidence: Adrian Hon found Puzzmo's percentile graphs discouraging ("bottom 20%") and suggests personal trend lines instead [opened](https://adrianhon.substack.com/p/puzzmo).

## Recommended model for play.adamwhite.work

A Wordle/Puzzmo daily ritual on top of the existing typed-name boards, made lively by labeled bots and true activity, with a small real group (testers, friends) as the first players. Money later through a tip jar, then itch.io and licensing; ads last. Promise now that the daily and the share card stay free.

Build order:
1. Today page: one daily per game, day-scoped boards. **Built** (2026-11-30; polished after the second visitor review, 2026-12-01).
2. Spoiler-free share card per daily. **Built** (PR 571, `kit/daycard.js`; Sling in PR 612).
3. Labeled bots that really play today's seed, as par lines. **Built** for Lantern's and Sling's dailies (PRs 551, 573, 576).
4. True activity: new bests feed; human counts only. **Built** (PR 572: distinct people, not bests).
5. Device streaks and personal trend. **Removed** by owner rule (2026-11-30): no streak and no day count; only each daily's own ✓ and today's best.
6. Tables by link (Puzzmo clubs) + a name-claim token. **Built as friends' clubs** (PR 564; a link asks before joining, PR 611). Called clubs because /today/ already calls the public boards "Today's tables". Name-claim token not built.
7. Follow channel: Atom feed (**built**), Discord **built** 2026-12-01: server "Lantern & Friends" (owner Adam's account), never-expiring invite https://discord.gg/nrGeCnhXFH linked from /today/; channels welcome (read-only rules), chat, today, lantern, seed-sling, other-games, clubs-and-friends, ideas-and-feedback, language-requests; default notifications @mentions only, verification Medium, media filter for all members, AutoMod on mention spam, spam and flagged words; Community mode on (Adam accepted the guidelines 2026-12-01; rules channel #welcome). Daily posts to #today come later, as the community grows (Adam 2026-12-01); newsletter (needs storage of emails and a sender; switched off).
8. A weekly limited shared-state event (eieio style), rate-limited, with a kill switch. **Built as "Light the long river"** (PR 561), Lantern's weekly co-op distance.

## When logins exist (Adam, 2026-12-01)

Once players can sign in, the default page for a signed-in player is a home that shows today's dailies and "your communities" (your clubs first, then the public tables). Until then /today/ stays the public page and clubs live in the device's storage.

Income to prepare, switched off (kit/income.js): tip jar; a cosmetic supporter badge (reserve a board field, no gameplay edge); itch.io mirror with devlogs; embed/licensing build; paid archive later (needs accounts); ads last. Skip merch.

## Sources opened
- https://www.gamedeveloper.com/design/puzzmo-co-creator-zach-gage-on-building-newspaper-games-that-can-last-forever
- https://techradar.com/gaming/zach-gage-is-letting-500-people-into-his-new-puzzle-app-each-day-but-theres-a-catch
- https://aftermath.site/new-york-times-wordle-connections-puzzmo-games/
- https://blog-puzzmo-com-staging.vercel.app/posts/2024/07/24/groups-to-clubs
- https://adrianhon.substack.com/p/puzzmo
- https://en.wikipedia.org/wiki/Neal_Agarwal
- https://eieio.games/whats-my-deal
- https://eieio.games/essays/the-secret-in-one-million-checkboxes/
- https://eieio.substack.com/
- https://www.gamedeveloper.com/marketing/josh-wardle-reflects-on-the-the-unconventional-road-to-wordle-s-success
- https://en.wikipedia.org/wiki/Wordle
- https://ny1.com/nyc/all-boroughs/ap-top-news/2026/01/21/this-just-in-from-the-new-york-times-its-first-2-player-game-and-an-evolving-business-model
- https://en.wikipedia.org/wiki/Lichess
- https://en.wikipedia.org/wiki/GeoGuessr
- https://itch.io/docs/creators/payments

Gaps: no Puzzmo player or subscriber numbers; neal.fun's income beyond ads unconfirmed; lichess.org returned 403; free-tier limits are from memory.

## Owner taste that shapes this (from the 2026-11-30 ideas scan, games PR 543)
- Social play yes, compulsion loops no: gentle streaks, no loss-aversion copy, no push prompts.
- Co-op over competition: grow friends' tables by link before public ladders.
- Publish ideas and devlogs openly, failures beside successes, raw prompts kept: a public ideas page with "build from this" fits the community.
- Audience: itch.io experimental studios, incremental/idle, minimalist narrative, programming-puzzle and science games.
