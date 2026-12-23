# Murmur: Two Voices

[Play Two Voices](https://play.adamwhite.work/murmur/). You suggest what Dilan should do during an ordinary week. She can agree, refuse or choose another action. Her other inner voice offers its own advice.

Application 0.16.0 uses HF 4.17.0, client 0.5.21 and kit 0.5.38. New weeks start in edition 0.16.0. Saved 0.15.0 weeks keep their rules and words through the third Saturday. Logs from 0.14.0 replay in 0.15.0 unless people from other games are in them. Any other earlier week cannot continue; its page says so and offers a new week. Eligible people carry between games automatically. People who cannot join stay at their source.

## How to play

1. Choose **Start**, or **Resume** to open the week saved in this browser. Starting a new game asks before replacing a saved week.
2. Read the scene and the other voice’s pencil handwriting. Tap a choice to suggest it. Press and hold to insist; this can cost trust and counts for less when she trusts you too little. Keyboard players can use Shift+Enter to insist on the selected choice.
3. Choose **Say nothing** to let her decide without your advice. The words below each choice describe her feelings, not numerical odds. Each choice allows 64 real seconds. The clock above the choice shows when the scene opened. Time passes faster between choices.
4. Read her response and journal. Each evening shows what she kept, missed and intends to do. Saturday closes the week. **Another week** continues with the same Dilan when the selected story has another week.

Open **Information** for help with the current screen. It pauses the choice countdown. **Game menu** pauses play and offers Feedback, Full screen, New game, All games and the recording switch. Ordinary play uses automatic pace.

## What Human Framework contributes

HF models the person making the decision: bodily needs and fatigue, trust in the two voices, commitments, promptings, learned responses and evening review. Murmur supplies the scenes, available actions, timing, journal and three-week story. The framework predicts each option’s lean and resolves her response; the player does not directly control her.

The canonical cast is Dilan (33, revision 2), Aylin (36), Ece (24) and Murat (27). Canonical profiles come from the released lab client. Private discoveries require actual choices.

## Saves, recording and lab tools

The current week is saved in two parts (`src/ui/week-save.ts`). localStorage holds a small log, written after every answer: the version, the seed, the choices and the time. IndexedDB holds a compressed copy of her present state, with the newest part of the past only, made at the end of each day and when you leave. Resume opens the copy, checks it with the framework’s `restoreRunCopy`, and plays the choices made after it. If the copy is missing, the week is played again from its choices. If the copy is refused, or the week comes from an earlier version, one plain page says so and offers a new week. The old week stays stored until the new one is.

A run opened from its copy has no complete past. Her evening page and the recap read `src/sim/activity.ts`, which is saved beside the run. A downloaded run (`src/ui/week-file.ts`) holds the seed, the choices and a check; loading it plays the week again and compares. A Saturday checkpoint that needs the complete archive also plays the week again first (`wholeWeek`).

The lab receives the version, the seed, the choices and a short summary (`src/ui/lab-run.ts`), never the copy. Complete source notebooks use IndexedDB; source receipts enter localStorage only after their transaction commits. Loading a file does not grant ownership of a shared continuation.

The first-visit notice explains recording and linked play across games on this device. One menu recording switch controls both. Explicitly turning it on opts in despite DNT/GPC. Character analysis has its own opt-in. With recording off, feedback offers an unticked choice to share this play; leaving it unticked sends the note without the saved run or linked history. See [Lab privacy](https://human.adamwhite.work/lab/privacy/).

Current source Feedback offers **I'm stopping** and **I'm confused**. Selecting or
clearing one sends nothing and leaves your edited note unchanged. **Submit** combines
the selected words, optional verdict and current note. This is source behavior; its
CI repair and live-delivery status are recorded in HANDOFF.

Gameplay is public. **People across games** links to the central page. Other ways to begin offers a start at the second week. The menu offers pace, New game and Download this run. Slow changes gaps between choices, not the 64-second choice window. Debug starts collapsed beside Lab privacy and contains seed, provenance, run loading and replay verification. Cross-game people carry over automatically through the central shelf; cast controls live there. Downloaded runs preserve pinned inputs. Loading validates exact replay and never claims the latest shared heads.

## Supported continuation routes

Default fresh play prepares applicable people together and validates retained portable-person v2 admission before the atomic cast claim. Source identity, revision, captured life clock, norms, duties, calendar and reference mappings remain part of admission. Local places have declared host meanings. Foreign historical places and actions retain explicit namespaces; they do not assert physical presence here. Incomplete or unsupported passports refuse without acquiring ownership.

Completed Saturday checkpoints observe an idle person through public inspection. They do not advance the run, clear responsibilities or grant another person's assent. Complete source custody commits before publication. Parent conflicts require an explicit alternate branch for the selected person. Imported files keep file origin through reload; loading them never claims the latest shared heads. Cross-game controls remain on the central **People across games** page.

## Development and delivery

Use shared Node 26.12.0 (`.node-version` and `.nvmrc`) and pnpm 12.16.1 with `/opt/homebrew/bin` first on PATH. Install with `pnpm install --frozen-lockfile`; run `npm run dev`. HF is pinned to registry package 4.17.0. Client 0.5.21 and kit 0.5.38 use exact GitHub release tar URLs in package.json; neither SDK pin claims npm publication or npm provenance. TypeScript 7 or later is required; this checkout pins 7.0.2. SDK archives remain immutable release artifacts.

Before each commit, run the normal lane directly:

```sh
npm run check:lane
```

App deployment uses the monorepo root `pnpm deploy` command. Deploy only clean signed exact main with exact green CI. Verify the resulting live `/murmur/release.json`. Source-only docs need no deployment. See [AGENTS](AGENTS.md) for delivery rules and [HANDOFF](HANDOFF.md) for the current receipt, browser limits and remaining owner acceptance. [Design](docs/design.md) records design history; it is not a current delivery receipt. Follow the [plain-English rules](docs/lab/plain-english.md).

Dependency changes use pnpm and the committed `pnpm-lock.yaml`. The npm lock was imported with exact dependency versions preserved. Do not regenerate an npm lock or install a runtime per worktree. The policy uses strict engines/peers, no hoisting, hardlinks, a 24-hour third-party release delay and an owned `@adam0white/*` exemption.
