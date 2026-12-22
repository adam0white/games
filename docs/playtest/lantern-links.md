# Lantern invite links

One link per channel, each with its own tag. Written 2026-12-07; none has been posted (see [README.md](README.md)). The tag is a
few letters in `?src=`, which the visit count already reads; since 2026-12-07 `experiments/kit/lab.js` also puts it in every
lab record's `env.src`, so the gate can count runs and dawns per channel.

On 2026-12-22 the invite links moved to pocketpicnic.party because the old host serves the move page at game addresses.

| Channel | Tag | Link | Counts toward the gate |
| --- | --- | --- | --- |
| Forward chain: each current tester sends the link to one person who knows neither owner | `fw` | `https://pocketpicnic.party/lantern/?src=fw` | Yes |
| itch.io page (its main button links out to the full game; nothing uploaded) | `itch` | `https://pocketpicnic.party/lantern/?src=itch` | Yes |
| itch.io community board, playtesting thread | `itb` | `https://pocketpicnic.party/lantern/?src=itb` | Yes |
| Reddit r/playmygame | `pmg` | `https://pocketpicnic.party/lantern/?src=pmg` | Yes |
| Reddit r/WebGames | `wg` | `https://pocketpicnic.party/lantern/?src=wg` | Yes |
| Reddit r/DestroyMyGame | `dmg` | `https://pocketpicnic.party/lantern/?src=dmg` | Yes, if the subreddit accepts a link (see the drafts) |
| CrazyGames basic launch | `cg` | none: CrazyGames hosts its own copy | **No.** See below |
| Playtest swap with other jam entrants (itch.io playtest-exchange jam) | `jam` | `https://pocketpicnic.party/lantern/?src=jam` | Yes |

Each link opens the menu of a new player: the short practice offer, then night 1. English or Turkish follows the browser; no
`?lang=` is in the links.

## How a tag travels

1. A stranger opens `.../lantern/?src=pmg`. The visit beacon counts one page open for `pmg` (anonymous; `scripts/referrals.mjs`).
2. `kit/lab.js` reads `src` (and `via`, below) from the address: letters only, 1 to 10. Every record of that page load
   carries `env.src: 'pmg'`. The first channel a browser came from is also kept once in its localStorage (`kit:src`).
3. The stranger dares a friend. The dare link is `.../lantern/?dare=...&src=friend&via=pmg` (`kit/friend.js` `withSrc`; the
   same for Pass the Flame, race rooms, clubs and day cards). The friend's records carry `env.src: 'friend', env.via: 'pmg'`,
   and the friend's own shares carry `via=pmg` again.
4. `node scripts/playtest-gate.mjs` counts the friend as a recommendation for `pmg` when the arrival comes within 7 days of a
   `pmg` sharer's first session and after a share.

Only the channel tag travels in a link. No player id, name or time is added.

## Not a channel: `src=home`

Since 2026-12-08 Lantern has a web app manifest (`experiments/lantern/manifest.webmanifest`) whose `start_url` is
`/lantern/?src=home`, so a launch from a home-screen icon is recorded as `env.src: 'home'` and counted as `home` by the visit
count. It is a player coming back, not a way in: `kit/lab.js` never keeps `home` as the browser's first channel (`kit:src`), so it
never travels as `via=`, and `scripts/playtest-gate.mjs` never counts a browser whose first record says `home` as new. Both are
tested (`scripts/friend-link.test.mjs`, `scripts/playtest-gate.test.mjs`).

## Channels that cannot feed the gate

- **CrazyGames.** It runs the `strict` copy from `node scripts/portal-zip.mjs lantern --portal=strict`, and a portal copy
  records nothing (`window.PORTAL`, [publishing.md](../publishing.md#a-copy-on-another-site)). CrazyGames does not allow links
  to a playable web version from the game. Its basic launch reports its own play time and day-1 retention after at least
  7 days and 500 plays; read those apart from the gate. The `cg` tag is kept for any page of ours that links there.
- **An itch.io upload.** An uploaded copy also records nothing. That is why the itch.io page links out instead.

## Checked on 2026-12-07

- Unit tests: `scripts/friend-link.test.mjs` (tags kept once, `via` added to shared links, a friend's friend keeps the channel)
  and `scripts/playtest-gate.test.mjs` (counting, exclusions, the 7-day window, the verdicts).
- In a browser on this checkout with the lab endpoint answered locally: the run record of a page opened with `?src=pmg` carried
  `env.src: 'pmg'`, and the dare link it made ended in `&src=friend&via=pmg`. See the PR for the live check.
