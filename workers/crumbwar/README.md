# Crumbwar and Haul

One Worker serves Haul and the three Crumbwar modes on `pocketpicnic.party`.

- Haul: `/haul/`. The lobby offers Coach, bot challenges, ranked duels and private invites. The play page at `/haul/play/` also offers an unrated match against a person or Rival. Each colony starts with 20 ants foraging. The slider assigns ants to the cracker one at a time. Spend banked sugar to get haulers to the rope faster or strengthen the ants already pulling. Sugar banked in the middle of the round earns triple. The first-round clock starts at 45 seconds. Once the cracker is home, the remaining sugar runs play out at 8× speed. Rematches have shorter clocks.
- Classic: `https://pocketpicnic.party/crumbwar/`. Four colonies carry food home and bite each other.
- Feast: `https://pocketpicnic.party/crumbwar/feast/`. Eat crumbs and smaller ants. Grow through six ranks.
- Rush: `https://pocketpicnic.party/crumbwar/rush/`. Two-minute colony rounds with goals, golden crumbs, seeds, a hill and frenzy.

One Durable Object runs each room. Casual Haul admits up to two human seats. Practice has a separate directory and one human seat per table. Both use Haul's order protocol. The other modes stream individual ant movement. Modes have separate rooms and directories.

**Owner decision (2026-11-23).** The owner asked for this game: massively multiplayer, built on Cloudflare with Durable Objects, with bots to fill rooms. That is the owner decision that `AGENTS.md` requires for multiplayer and for new server infrastructure. It covers this Worker only. Crumbwar and Haul allow indexing on `pocketpicnic.party`. Haul’s carry page sends `noindex`.

This is a technical base. The design choices and their costs are in [DECISIONS.md](DECISIONS.md). Art and game feel come later.

## Layout

- `public/haul/` holds the Haul lobby and `play/` holds the gameplay page.
- `public/crumbwar/` holds the Crumbwar pages. `shared/` holds the code that the page and the server both run: constants, movement, the wire format and prediction.
- `src/sim.mjs` is the game. It is pure and seeded. `src/bots.mjs` drives bots. `src/net.mjs` writes messages.
- `src/room.mjs` is the `Room` Durable Object. `src/directory.mjs` is the `Directory` Durable Object, one per region, which picks a room. `src/index.mjs` is the Worker.
- `test/` are unit tests. `loadtest/bench.mjs` times the room pipeline in Node. `loadtest/load.mjs` connects simulated clients to a running server.

## Commands

Run these from `workers/crumbwar`.

```sh
node --test test/                       # unit tests
node loadtest/bench.mjs                 # all modes: 12, 60 and 240 people, no network
node loadtest/bots.mjs                  # seeded behavior targets, ten-second bot warmup
node loadtest/repeat-bench.mjs --out /tmp/crumbwar-bench --assert-targets # three counterbalanced repeats
node loadtest/bots.mjs --classic-regression # retained six-minute Classic comparison
echo "LOADTEST_KEY=$(openssl rand -hex 16)" > .dev.vars
npx wrangler dev --port 8799            # local server at http://localhost:8799/crumbwar/
node loadtest/load.mjs --url ws://localhost:8799/crumbwar/play --key <key> --clients 20 --seconds 15
npx wrangler deploy                     # deploy (first deployed 2026-11-23)
```

The production `LOADTEST_KEY` is a Worker secret. A copy is in the owner's macOS Keychain: `security find-generic-password -a crumbwar -s crumbwar-loadtest-key -w`.

```sh
node loadtest/load.mjs --url wss://pocketpicnic.party --key <key> --clients 60 --seconds 60
```

`GET /crumbwar/api/metrics?lt=<key>` returns hourly totals for the last 14 days, per region: joins, refusals and kicks by reason, room-minutes, peak people. See [DECISIONS.md](DECISIONS.md), "Metrics read path".

**Awake room time.** Crumbwar and Haul share admission limits of **60 room-hours per UTC day and 550 in any 31 UTC days**. Joins immediately use the last verdict in the Worker isolate. A cold isolate starts open. The first request on a cold or stale cache starts a background read with a two-second deadline. The cache goes stale after 30 seconds or at UTC midnight. Failed reads keep the previous verdict. Closures expire at `until`. Usage can exceed these limits.

Existing reservations can start and Haul rounds can finish. Rooms decide from their own reports. A unanimous Haul vote starts the rematch immediately if the room is open. A closed room refuses a fresh seat and checks for raised limits in the background. An open reply lets the next attempt in. At expiry the lobby refreshes a refused bot rematch offer.

Rooms checkpoint cumulative awake time each minute and on stop. The ledger charges increases to the UTC day it receives them. After a failed final report the next run includes the saved time. See [Shared room budget](DECISIONS.md#shared-room-budget-2026-12-22) for reset, stall and retention limits.

[Workers Paid](https://developers.cloudflare.com/durable-objects/platform/pricing/) includes 400,000 GB-s of Durable Object duration and 1 million Durable Object requests per month. All Workers on the account share both allowances. Cloudflare rounds each overage up to the next million units. Even 1 GB-s over the allowance costs $12.50.

Each awake room uses 128 MB for billing. One room-hour uses 3,600 × 0.128 = 460.8 GB-s.

Account analytics checked on 2026-12-22 covered 2026-11-22 to 2026-12-23. The account used 3,562 GB-s, under 1% of the allowance. This Worker used 2,268 GB-s of that total. The busiest day used 737 GB-s.

We reserve 100,000 GB-s for other Workers and planned club rooms. We keep another 40,000 GB-s as margin. That leaves 260,000 GB-s, or 564 whole room-hours. The admission limit is 550 room-hours (253,440 GB-s) in any 31 UTC days, because the allowance resets on the subscription's renewal date and not on the 1st. That averages about 18 room-hours a day. The daily limit allows 60 on a busy day.

The ledger does not limit Durable Object requests. Each incoming WebSocket message counts as 1/20 of a request. Heavy use can add $0.15 per started million excess requests. The ledger also excludes Worker requests and CPU even for refused joins, duration outside measured intervals, storage, logs, traces and other Workers.

The owner can set an account-wide Durable Objects spending limit or email alert under [Billing → Spend Management](https://developers.cloudflare.com/billing/manage/spend-management/). This change sets neither.

- Read `budget` on authenticated metrics or single-room status for global UTC room-hours, limits, `open`, `reason` and `until`. The expiry is UTC epoch milliseconds or `null` while open. Regional status keeps its list and returns the same JSON in `X-Room-Budget`. Each answer reads the ledger again and is `null` if that takes over two seconds.
- To raise the limits, edit `DAY_ROOM_HOURS` or `MONTH_ROOM_HOURS` in [src/budget-limits.mjs](src/budget-limits.mjs) and redeploy. Set either to zero and redeploy to close new online play while the ledger is reachable.

**Before a deploy that changes `public/crumbwar/shared/` or `src/net.mjs`:** a test fails until you decide whether old pages and new rooms can still play together. If they cannot, raise `PROTO` in `shared/config.js`, then record the new fingerprint the test prints. The Worker then reloads old pages and stops sending people to rooms still running the old code. See [DECISIONS.md](DECISIONS.md), "Version check".

A load test names its own room (`--room`, sent as `lt-<name>`), may raise the room's cap (`--cap`) and may overload the room on purpose (`--burn`). Both need the `LOADTEST_KEY` secret. `lt-` rooms never appear in the directory, so no player is sent to one. `GET /crumbwar/api/status?lt=<key>&room=<name>` returns a room's counters, and without `room` it lists the region's rooms.

First-time hint: `public/crumbwar/client.js` loads the shared kit hint (`/kit/hint.js`, kind `stick`, key `crumbwar:hint`) from games-static. The hint appears when that file is available. The kit uses a constructed stylesheet under the page's `style-src 'self'` policy.

Lab recording: the page loads the shared kit recorder (`/kit/lab.js`) the same way, and records nothing where it is missing. The notice and the off switch are on the start card. What is recorded and when is in [DECISIONS.md](DECISIONS.md) under "Telemetry". The slug `crumbwar` is in `LAB_PROTOTYPES` in human-framework.

Picnic's Continue row reads a start from `hub:results`. Haul writes at the first live frame of a round, and Crumbwar writes when a new seat is admitted. Agent runs skip the write, and blocked storage does not stop play. The local Worker asset root links to the shared `home.js` and its `save.js` dependency.

Crumbwar's invite sits above the canvas minimap. The map is 16% of the shorter viewport dimension, with room below it for Sprint on touch screens.

## Host move

Deploy `games-crumbwar` before the games-static guard and watch changes. Its new-host routes are `/haul`, `/haul/*`, `/crumbwar` and `/crumbwar/*`. Old game pages reach the games-static handoff. On the old host, the Worker keeps the two Arena API route families, the carry page and its modules, and Crumbwar health for the previous watch job. Open old tabs can lose their connection or fail to load match assets. Reload to go through the site handoff.

Both games share an automatic transfer that retries a failed or unfinished attempt on the next eligible visit at least an hour later. `/haul/carry/` exchanges a Haul guest cookie for a short-lived token tied to the new tab and copies explicit recording opt-outs. It returns directly to the original game URL, including its invite, even after a bridge reload. Saves and ordinary settings go through the site handoff when arriving from the old host. See [DECISIONS.md](DECISIONS.md#hauls-guest-cookie-across-hosts) for the carry and retirement steps.

## Roll back

Watching it: `GET /crumbwar/api/health` lists rooms that were lost or ran slow in the last 6 hours, and the workflow `.github/workflows/crumbwar-watch.yml` turns new entries into a GitHub issue labelled `crumbwar-alert`. Joins are limited to 60 a minute per address. Both are described in [DECISIONS.md](DECISIONS.md) under "Alerts" and "Rooms and scaling".

`npx wrangler rollback` returns to the previous version, but Cloudflare refuses to cross a Durable Object migration. It cannot go back past `v3-room-ledger` (2026-12-22). To undo something from before that, deploy forward: keep the `RoomLedger` class, its migration and the other migrations, and revert only the other code. To switch off the room limit alone, remove only the `ROOM_LEDGER` binding and deploy. A missing binding admits play. To remove the game, run `npx wrangler delete`: the routes go with the Worker, and `/crumbwar/` then falls through to the static site, which has no such path. The Arena ladder persists ranked profiles and results. Preserve its bindings and migrations. A deploy does not close open sockets at once: an occupied room can run the old code for minutes (seen 2026-11-24). Pages and rooms of another `PROTO` are kept apart by the version check. A rollback past the version check removes it.

## Mode checks

`node --test test/` covers Classic, Feast, Rush, Haul, protocol decoding and mode isolation. The Durable Object base is mocked in routing tests. No test here proves a live Cloudflare integration.

`node loadtest/bots.mjs` uses seeds 1, 7 and 42 with one and twelve scripted people per mode. It warms bots for ten seconds before the people join. `--warmup 0` gives a cold-room comparison. The script follows visible food, retreats from larger Feast ants, and follows Rush hill and golden goals. It reports behavior, not enjoyment.

`node loadtest/bench.mjs` includes decisions, simulation, per-client snapshots, scoreboards and event fanout. It reports both elapsed tick time and process CPU time. Use elapsed time for the one-millisecond gate. Byte totals exclude WebSocket framing, pings and the one-time welcome. They include scoreboard and targeted death notices.

Metrics and status accept `mode=classic`, `mode=feast`, `mode=rush`, `mode=haul` or `mode=haul-practice`. For example, `/crumbwar/api/metrics?mode=feast&hours=24&lt=<key>` reads Feast totals. Alerts include their mode. The visible room names stay in the form `enam-0` in every mode.

### Haul verification

From this directory, run `node measure.mjs haul --check` and `node loadtest/haul-bench.mjs`. Adding `--off` disables sugar purchases in the simulation and must make the balance check exit 1. [NOTES.md](NOTES.md) has the pass line and results.

Start a fresh local Wrangler instance on port 8799 with a local `ARENA_SECRET`. Run `node loadtest/haul-walk.mjs /tmp/crumbwar-haul-shots` with `PLAYWRIGHT` pointing to a directory containing the Playwright package. The walk drags the slider, buys Sprint, checks both colonies reached the rope, and replays the accepted decisions against the room’s deposits and score. It compares those decisions with the intercepted recording. It writes five numbered PNGs per viewport and language. The local receiver keeps the agent's records in memory.
