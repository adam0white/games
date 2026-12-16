# The Glance

[Play The Glance](https://pocketpicnic.party/glance/).

You work at the river authority’s night desk for one week: five nights, Monday to Friday. Keep the water below the top of the dam. Keep the town dry, or warn people before it floods. The week ends at Friday’s dawn, or when water comes over the dam.

The water you leave behind the dam at dawn is there the next night. By day the keeper lets out only what comes in. A watch saved by an earlier version of the game cannot continue; the page says so and offers a new game.

Every reading on the board is a keeper’s report. It can be wrong. “Read” is the time he wrote down, including any mistake. “Reported” is when his report reached you.

## How to play

- Tap Level, Gate or River to see what you know and to choose a job. Tap a job to ask. Hold it to insist.
- An order is done or refused aloud. A new order takes the place of the last one, and the keeper says so.
- Opening the gate lowers the water behind the dam. It raises the river in the town about forty minutes later.
- From Tuesday, call Nerys at the Bridge Inn and ask how high the river is. Hold Warn Mill Lane to send the warden. People need about half an hour. If the river stays low, they were got up for nothing, and next time they are slower.
- A standing order tells a keeper to open the gate further when he reads a certain level, also while the radio is out.
- Time runs by itself and stops while a sheet, the information or the menu is open. Skip ⏩ goes on to the next event.
- At dawn, compare the real water with what you were told. “This week’s mornings” in the game menu keeps the earlier pages.

A wrong reading counts as caught when you ask for the same gauge again within twenty minutes, when lightning shows the wall within twenty minutes, or when you marked it as doubted. Dawn practice runs a separate branch and changes nothing in the week.

The menu offers Automatic / Slow / Steady / Fast pace, Resume, Feedback, Full screen, All games, one recording switch and New game with confirmation. “Help and version” holds the download of the run, the saved-file page and the version. The chosen pace stays in this browser.

## Saves, recording and replay

The game saves progress in this browser. If saving fails, keep the page open while it retries. New game replaces the saved week only after the new week is ready. A save holds the seed, the player's inputs and the game's state. It leaves out the person engine's history, which the seed and inputs rebuild, because that history would fill the browser's storage.

Recording links recorded play across games on this device. Use “Record play for the lab” in the menu to switch it off. Feedback sends a note; it is separate from saving progress. Feedback includes “I’m stopping” and “I’m confused”. Selecting either sends nothing; use Submit to send it with your optional verdict and note. A note receipt does not prove that optional run chunks arrived.

Ordinary new chapters check the five cast identities through the public SDK. Unsupported arrivals are skipped and named separately. The published SDK binds all five canonical Glance roles. Valid version2 inputs become actual mapped openings in the one public Run. Complete native preparation is committed and read back before the shelf claim; acknowledged claims are committed and read back before installation. Unknown outcomes keep the previous watch and their recoverable reservation. Every outgoing person publication is refused before writes; a complete native run remains available. This is a local HF4 foundation, not an executed residency or cross-host journey.

The browser worker owns the complete Run. A saved file replays the complete source and rejects modified state or unknown ownership; a late one can take more than a minute. Resume in the same browser goes on from the worker's own copy of the run and checks that it reaches the saved state. It replays the whole run only when no copy fits. Cancel discards only the candidate and retains the held watch and original file. File play stays in a disposable in-memory session and retains exact selected original bytes and provenance. Capacity refusal keeps the accepted snapshot; it never truncates a history. See [current bridge limits](docs/hf48-bridge.md).

## Human Framework and development

The [Human Framework](https://github.com/adam0white/human-framework) supplies the people’s bodily state, fatigue, perception, fear, trust and responses to requests. Glance uses those states to produce uncertain keeper reports. Glance owns the water model, weather, gauges, dam, jobs, town warning and outcomes.

The exact package pin is `@adam0white/human-framework@4.8.0`. Glance’s package version is `0.1.0`, distinct from its export edition. The immutable lab artifacts are client `0.5.6` and kit `0.5.24`.

Use the shared Node 26.12.0 runtime (`.node-version` and `.nvmrc`), pnpm 12.16.1 and TypeScript 7 or later. Run `pnpm install --frozen-lockfile` before the commands below.

- `npm run dev`: play locally.
- `npm run check:lane`: run this repository’s full lint, typecheck and test lane without the shared suite lock before a commit.
- `npm run measure`: run headless policies over seeded weeks.
- `npm run deploy`: check, build and deploy to Cloudflare.

Design: [docs/design.md](docs/design.md). Playtests: [docs/playtests/](docs/playtests/). Framework requests: [docs/hf-requests.md](docs/hf-requests.md). Delivery evidence and limits: [HANDOFF.md](HANDOFF.md).

MIT licence. The water model also preserves the [Sun fdlibm notice](public/THIRD-PARTY-NOTICES.txt).

Dependency changes use pnpm and the committed `pnpm-lock.yaml`. The npm lock was imported with exact dependency versions preserved. Do not regenerate an npm lock or install a separate runtime per worktree. The pnpm policy uses strict engines/peers, no hoisting, hardlinks, a 24-hour third-party release delay and a scoped exemption for owned `@adam0white/*` packages.
