# Game Lab

This folder is the Lab workspace in `adam0white/games`. Read [the repository rules](../AGENTS.md),
[the runbook](README.md), [current evidence](HANDOFF.md) and [owner directions](docs/owner-directions-2026-10-18.md).
The December 15 move preserved the earlier repository history. The November 14 game direction
and the owner's December 27 permission for Exile multiplayer apply here.

## Where work belongs

| Change                                                   | Location and acceptance                                                                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lab site and recordings                                  | `lab/apps/site`, `lab/apps/site/worker/lab.ts`, `lab/scripts` and the Worker configuration here. Run Lab checks. Verify the served manifest and headers after deployment. |
| Lab client and kit                                       | `lab/packages/lab-client` and `lab/packages/lab-kit`. Test consumers of the packaged releases. Keep published source trees unchanged through merge.                       |
| Guided play and notes                                    | `lab/packages/playtester`, `lab/docs/lab`, `lab/scripts`. The cast registry holds cross-game identities. The shared tracker is at the games root.                         |
| Standalone games                                         | `games/<slug>` and `games.json` at the repository root. Each owns its rules, replay and save policy. Use the root prepare and check commands.                             |
| Experiments                                              | `experiments/<slug>` at the root. Reuse `experiments/kit` for controls, recording, preferences and sound. Keep each game's recording and storage local to its path.       |
| Person, research, benchmarks, home page and npm releases | `adam0white/human-framework`. Follow that repository's rules there. A game may use a pinned, published engine. A game can also run without HF.                            |

Keep one authoritative owner for each piece of state. A deterministic game records the seed
and its input sequence. Keep exact replay and negative controls for supported versions.
Change a scenario's edition when its rules change outcomes. An old file either follows its
recorded rules or receives a clear explanation. Keep the original file on the player's device.
A consumer's engine pin can differ from the Lab site's or a reading tool's pin.

## Work and verification

- Use a branch or a separate worktree. Preserve local changes. Coordinate across this workspace and the root.
- Use the pinned Node and pnpm versions. Run `pnpm install --frozen-lockfile` here. After manifest changes use `pnpm install --lockfile-only`, commit the lockfile and install frozen again. Declare dependencies directly.
- Run `npm run check:lane` in this directory before committing. The lane selector sends the client, kit, Worker, shared manifests and delivery changes through the full check. Also run the games root lane for a games commit.
- The full test command acquires the machine's suite lock. For another heavy command run `node scripts/suite-lock.ts -- <command>` here. Acquire the lock once. Focused checks stay small.
- Use a real consumer and an independent control for a consequential change. Verify incomplete input, interrupted work, re-entry and replay. A simulated playthrough can expose defects. Only a person can judge fun.
- Resolve open work in [beads](../docs/todo.md). Pull before reading or changing the tracker. Push after edits. Give remaining work an owner, evidence and a dated next check. Keep private test evidence out of git and the public tracker.
- Combine related work into one PR in games. A behaviour-changing HF release requires hosted review in the framework repository. Use the root review rule for changes to shared builds, deployment and signing.
- Match the agent to the task. Use the least expensive capable model for focused work. Reserve the strongest available models for core game design, hard implementation and final judgment. The [daily playtester](docs/lab/wai-playtesters.md) owns its budget and stop conditions. Preserve those limits.

## Recording and privacy

The Lab Worker owns the recording endpoints, R2 objects and one linked-record ledger per
receipt day. The [privacy text](docs/lab/privacy.md) describes the notice, device linkage,
retention, optional feedback, browser privacy signals and recording control. Keep the live
notice, client and recording service consistent. Preserve the separate opt-in for character
analysis. Respect the owner's specific exclusion of Well suggestion speed from all records.
Never put invitations, secrets, play records, contact details, player identifiers or free text
in logs. Use synthetic records for tests.

Keep logs, traces and Issues on for every Worker that runs code. Keep the policy equal in
`cloudflare.config.ts` and `wrangler.jsonc`. The [observability record](../workers/OBSERVABILITY.md)
describes request metadata, trace keys, retention and issue reporting. Update the public privacy
page in the same PR as any change to what is logged. Turning off any of these facilities requires
the owner's decision. Keep Cloudflare Web Analytics and the corresponding CSP permissions.
Exile's party Worker belongs in `workers/exile` at the root. The Lab does not store game rooms.

## Faith

- Model a person's understanding of a norm. Never compute divine acceptance or assign quantities to the ruh. Never name a random generator or scheduler after divine attributes.
- Use the framework repository's `research/decisions.md` and `research/provenance.md`. Keep revealed sources, interpretation, findings and assumptions distinct. Where schools differ, preserve the owner's recorded post-sectarian choice of the most common position overall. Never invent rulings.
- A game can make faith a theme, goal or stake, including a goal a person can fail. By default prayer and fasting remain quiet parts of life. Death is permitted where the design calls for it.

## Taste and lab

Build games people choose to play, with decisions and consequences. Retain the setting and
names. Use [plain English](docs/lab/plain-english.md) and make each sentence understandable
without Turkish. Show changes through action and allow time for decisions. Player words
take precedence. Follow the [cast registry](docs/lab/cast-registry.md) before connecting
people across games. Keep diagnostics separate from public play.

The [harness](docs/lab/playtest-harness.md) and [personas](docs/lab/lab-personas.md) support
twelve standing testers, two cold slots and three reviewer roles. This panel is optional.
The owner lifted the earlier pause on outside playtests and Show HN. A public post or a
message to an outside person still needs explicit authorization.

## Delivery

Use the [Lab workflow](../.github/workflows/lab.yml) and its `lab-ci` aggregate. Merge after
the exact PR revision passes the required checks. Deploy from fetched `origin/main` using
`npm run deploy` here. [The deploy script](scripts/deploy.ts) checks the newest first-parent
revision affecting Lab or its workflow, builds the selected checkout in isolation and verifies
`https://human.adamwhite.work/lab/release.json` and frame protection. Use `npm run deploy -- --wrangler`
to restore the Wrangler upload path. Keep credentials outside source, builds and logs.

Preserve the `human-framework` Worker name, its bucket, its ledger and path routes. The framework
home page owns the bare address and `/release.json`. The root games deploy is separate.
Follow [the release procedure](README.md#releasing-the-lab-client-and-kit) for the two Lab
packages. The nested workflow under `lab/.github` does not run in this repository. The historical
owner notes and earlier HF release targets remain available via `git show 80a7e2f6:lab/AGENTS.md`.
