# Alder Valley parties

`games-exile` owns `pocketpicnic.party/exile-api/*`. The static game is still part of
the complete games deploy. The [Worker configuration](wrangler.jsonc) declares one SQLite
Durable Object class, `Valley`, and the `JOIN_LIMIT` binding. There is no room browser or
account. Solo play makes no request to this service.

## What a party shares

A person chooses Party, then creates a world, follows an invitation or returns. The invitation
is a ten-character code. A link carries it after `#party=`. The game clears the fragment and
sends a code only inside a same-origin JSON request. It never stores the code in the solo save
or includes it in the optional Lab events. Invitation holders can claim an unused seat. Share
it only with intended companions. There are six seats including the host.

The service issues a random seat ticket to the browser as a path-scoped, HTTP-only, SameSite
Strict cookie, Secure on HTTPS. The cookie remembers up to six parties. A fresh label on
each socket selects one of the tickets in the cookie. The label alone grants no access.
A lost cookie cannot recover an earlier seat. Opening one seat in another tab closes its
previous connection. The room name uses a digest of the invitation. The internal hop uses
a masked Authorization header. See the [observability measurements](../OBSERVABILITY.md)
for the request metadata Cloudflare logs. Never log headers, tickets, room codes, body content
or player identifiers.

The object keeps the world, ticket table and expiry. Its world holds the seed, clock, generated
sites, built works, residents and their experiences, wildlife, equipment, inventory, quests,
households, exchanges and progress. The server accepts movement and choices. It calculates
hits, eligibility, trades and outcomes. No endpoint accepts a save or user-written speech.
Each connection receives the world after [projection](../../experiments/exile/frontier/protocol.js).
Companions see places, appearance, public actions, visible kit, party status and shared world
effects. Listing a piece shares its condition, maker, fittings and four latest sales. An unlisted
pack, journal, private contracts, choices and relationships remain on the owning projection.
A choice can still change what everyone sees in the valley.

The simulation advances at 20 Hz, with up to five catch-up steps after a delay. Each socket
keeps its own reference snapshot. Movement uses sparse updates between projected snapshots.
A missing reference closes the connection and causes a fresh snapshot. The client never
automatically repeats a purchase or another action whose result it did not receive. The
server saves durable actions before sending the acknowledgement. The object keeps the default
[write confirmation](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/). Movement, strikes, mounting,
rolls, cancelling and reeling use a 20-second checkpoint. A sudden loss of the process can
discard those recent changes. The last departure or pause saves and stops the clock.
A returning socket releases absent peers from duels and separates boats that lost their crew.
Clearing the interval allows [hibernation](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/).
A storage alarm removes the world after 30 days without a visit. A visit refreshes the room
period. Browsers refresh the cookie on successful entry.

Entry and upgrades share a limit of 30 per minute per network address at the edge. The room
limits each socket to 55 messages and 16 actions a second. It forgets held movement after
420 ms. A connection silent for 25 seconds leaves play. A paused tab stops sending movement.
When a tab returns it waits for a fresh world before accepting input. A wake message may
predate a request already in flight. Keep that request’s sequence until the server answers.
If a receipt arrives just before a disconnect, show the reply after restoring the world.
If only the sequence survives, ask the player to check their pack and journal. Never infer
success or repeat the action. A room expiry refresh must still allow the next broadcast.
World admission checks the complete snapshot on restart. Revisions must match. Keep the same
wire version on the page and the service.

## Local checks

Use the root Node and pnpm versions. From the games root run `pnpm install --frozen-lockfile`.
The two browser contexts also require the `lab/` installation and its Playwright Chromium.
Keep simulations under the machine lock.

```sh
node lab/scripts/suite-lock.ts -- node --test workers/exile/test/
EXILE_SAIL=1 node lab/scripts/suite-lock.ts -- node --test workers/exile/test/
node lab/scripts/suite-lock.ts -- node workers/exile/bench-room.mjs
```

The client tests run the game client and Valley together with a local clock, in-memory
storage and simulated sockets. They hold back updates across pauses, reconnects and an
interrupted passage to sea. See `test/client.test.mjs`. The six-household story control
in `scripts/exile-crossroads.test.mjs` checks the room commands and projected updates.

The workerd test launches a local server in temporary storage, accepts a trade, kills the process,
then rejoins both seats. It fills all six seats and races five buyers for one bow. The sailing variant
drives a pair to Long Quay, sails, transfers the helm and interrupts both sockets at sea.
Both tests discard only their own temporary room data. The local benchmark compares two
orders of plain and incremental state for one simulated day, with 1, 2 and 6 travellers. It
validates world hashes, checkpoint admission and every projected update. It measures Node
time and JSON bytes. It cannot measure Cloudflare billing, network overhead or actual latency.

In a paired local run on 2026-12-27, the six-traveller stream used 4,382 bytes a
second per seat after the first snapshot. Full projections used 22,024. The two
orders agreed on all 6,000 frames. Encoding each incremental update averaged
0.046 to 0.047 ms and the initial snapshot used 28,250 bytes. Profile again on
Cloudflare before drawing conclusions about the CPU cost of a live room.

For a manual browser run, keep one local server open while testing from another terminal.

```sh
pnpm exec wrangler dev --local --config workers/exile/wrangler.jsonc --assets experiments --ip 127.0.0.1 --port 4564
node workers/exile/check-room.mjs http://127.0.0.1:4564 --sail
PLAYWRIGHT=$PWD/lab node workers/exile/check-browser.mjs http://127.0.0.1:4564
```

For local browser checks, serve the same experiments directory on loopback. The
Wrangler command above works. A static server suffices for these solo controls.
Install the three Playwright browsers matching the Lab lockfile. Use the same
address in each process.

```sh
for engine in chromium webkit firefox
do
  PLAYWRIGHT=$PWD/lab node workers/exile/check-desktop.mjs "$engine" http://127.0.0.1:4564
done
PLAYWRIGHT=$PWD/lab node workers/exile/check-transfer.mjs http://127.0.0.1:4564
```

Each fresh context must open in third person, move the actor, cycle through
the other two cameras, return to third person, make an opening decision and
recover it after reload. The transfer control buys a load at Greywood, downloads
the save, rejects a damaged copy in a second engine and admits the original.
It repeats in both directions between Chromium and WebKit and checks the
inventory, market, story and course. A WebKit run does not certify iPhone Safari.

The ordinary party browser check intercepts the two test guests’ optional Lab requests.
On loopback it uses the kit’s local test switch. It decodes the gzip bodies and requires
an agent summary for each visitor before checking that the invitation stayed out. A
steered crossing uses developer mode and sends no end summary. Add `--mixed` to either
local browser check to put the second visitor on the live map with WebGL unavailable.

For the additional checks beneath, point `site` at the running local server.

```sh
site=http://127.0.0.1:4564
for engine in chromium webkit
do
  for check in atlas paths album cues portraits
  do
    PLAYWRIGHT=$PWD/lab node workers/exile/check-$check.mjs "$engine" "$site"
  done
  PLAYWRIGHT=$PWD/lab node workers/exile/check-start.mjs "$engine"
done
```

The map check forces a null context in Chromium and a thrown error in touch WebKit.
It uses the opening controls, changes scale, moves, inspects eleven scenes on a copy
and reopens the household in 3D. The paths check covers a phone held both ways, an
opening decision, two errands with one resident and an overnight stay on an island.
The field album check uses 12 overnight stays and two concurrent writes. The sound
check reads both output channels of Web Audio in a new context. It needs no microphone.
The portrait check renders the fitting room with six complexions under three skies.
It reads the same patch over the nose and cheeks every time. On 2026-12-27 the old
camera light and shader put 3,323 of 4,810 samples above 250 on the red channel
for the lightest face in River light. The revised render gave zero in Chromium
and WebKit, with distinct medians across all six faces. The check compares
relative exposure and tolerates small device differences.
The startup comparison runs its own loopback server. Every arm must present the same
world and offer the same three choices to the browser.

## Delivery and recovery

The root [deploy runbook](../../docs/development.md#production-deployment) governs the page.
The standalone Worker requires a separate upload from the exact clean, pushed, green revision
on main. Check the standalone tests and the local page against the same source first. Keep
`--assets` out of the real upload. Record the previous deployment version when one exists.

```sh
pnpm exec wrangler deploy --dry-run --config workers/exile/wrangler.jsonc
pnpm exec wrangler deploy --config workers/exile/wrangler.jsonc
curl --fail --silent --show-error https://pocketpicnic.party/exile-api/status
node workers/exile/check-room.mjs https://pocketpicnic.party --sail
PLAYWRIGHT=$PWD/lab node workers/exile/check-browser.mjs https://pocketpicnic.party
```

Compare status with the uploaded version and the page revision. Verify two-way settlement and
reload through the rendered UI. Keep the destructive restart and capacity fixtures local. On a
first-deploy failure remove the Exile API route to halt new connections while preserving room
storage and the local game. On a later code regression restore the recorded compatible Worker
version and verify status, room entry and the page again. Keep the original namespace and
migration. Never delete the class or its saved worlds to revert code.
