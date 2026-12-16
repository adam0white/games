# The Stairwell

You are the building’s caretaker at Lale Apartments, a seven-flat block with five occupied flats in Istanbul. Rıza left you his notebook. Deliver bread, shopping and parcels, do small jobs, and take down the bins through Saturday. On Sunday, residents vote on your tea money, the extra pay for your work. Three yes votes of the five win it.

[Play The Stairwell](https://play.adamwhite.work/stairwell/).

## How to play

- Tap an order, a resident’s name or a place on the building to preview a trip. Choose **Go** to walk there. You pick up and deliver items automatically on arrival. You cannot turn back during a walk.
- Ask residents for news. Nobody repeats what a neighbour has already told you. Choose **Tell…** to repeat a story and say whether you are certain. You can also sit together or make up stories. Residents remember what you do and say. From Thursday, you can ask for support for your Sunday raise.
- Read the notebook and orders during play. **Clock speed** offers Automatic, Slow, Steady and Fast. Reading and conversations pause the clock. Manual speeds stay selected for this tab, including after reload. Slow is always the slowest speed. Skip advances to a decision and pauses there; it passes over talk you have heard before and stops about ten minutes before a job has to start. While you stand free, Automatic waits for you; a trip, work, a break, Skip or Resume moves time on. When only the bins are left, one button takes them out and ends the day. Resume clock starts the selected speed again. On phones, **Show map** expands the building during a conversation. Scroll buttons appear when more conversation text or choices are out of view.
- The title notebook shows the current week’s work and tips. **Continue** opens the saved week or month and holds the clock until you act or press **Go**. New game replaces the notebook after confirmation.
- The first choice between two neighbours comes on Monday morning: two versions of one notice, and a frame for one sheet. From Tuesday, two residents sometimes leave competing requests. Either choice takes time and goes against one of them. No kind of request comes twice in a week. On Friday the street door and on Saturday the pump money come out of the week’s own stories, and each resident’s vote rests on the answer. Tarık’s private offer, carried to Burak in time, settles the pump without a loser.
- A promised vote is taken back when you decide a request against that resident afterwards, when they find out a lie, or when you miss one job after another. The game says so at once, and the request says so before you choose. Settling a request for them can win it back, if the rest of their week was good.
- The night page leads with the day’s main consequence. It gives a reason for everybody who is sore, tomorrow’s work, where the five votes stand, and the question that is still open.

The main button begins a week with new people. **Other ways to begin** includes a week with people you know from other games, both four-week options, and file play. The optional month includes private work, a storm, Sunday seating,
sealed-parcel custody and private dues payments. Invitations need the people’s agreement;
parcel handovers need an actual trip and both people’s consent. Dues payments transfer
actual cash before reporting payment. Four weeks end with a vote on renewing your work.

## Recording, files and continuing people

Feedback offers **I'm stopping** and **I'm confused**. Choosing or clearing one sends
nothing and leaves your edited note intact. **Submit** includes the selected words,
optional verdict and current note.

Recording links recorded play across games on this device. The menu has one Recording switch. Feedback can include the available run when Recording is on or you choose Share; otherwise it sends the note, answer and optional name.

File controls are public. The Game menu and ending offer **Download this run**. Feedback offers **Keep a copy of this run**. On the title page, **Other ways to begin → Play a saved file** opens the isolated `/stairwell/file/` page. File play never replaces the local notebook or changes shared people. Its download keeps the inputs, their result and the provenance. Cancel or an invalid file keeps the current file run available. Native downloads contain the edition, seed, timed inputs, minute and pinned continuity data; they omit the derived `state` summary. **Other ways to begin** also exposes eligible morning returns and accepted local recovery copies. Append `?lab=1` to show **Debug** beside **Lab privacy**.

There is one edition. The week, month and fresh-cast month are `stairwell@35`, `stairwell@36` and `stairwell@37`. A rule change needs new numbers, and then saves made before it get one plain page with a button to begin on Monday.

A save holds the building and a copy of the Human Framework run, taken at the same instant (`src/sim/hf-run.ts`, `state`). It opens at once and plays nothing again. The run keeps only its recent past. A downloaded game holds the seed, the inputs and their result instead. The game checks it by playing it again, which can take a minute. The lab receives only the inputs, a short summary and the version (`src/ui/lab-record.ts`). A save never leaves the browser.

## Framework and development

[Human Framework](https://github.com/adam0white/human-framework) supplies the simulated people: their beliefs, trust, relationships, memory and decisions. Stairwell supplies the building, errands, schedules, stories and consequences. The workspace pins `@adam0white/human-framework` to `4.17.0` and the released lab client and kit in its lockfile. App version `0.1.0`, notebook editions and engine version are separate identifiers. The package requires TypeScript 7 or later; this repository uses `7.0.2`.

From the [games workspace root](../../README.md), use its pinned Node and pnpm versions. Run `pnpm install --frozen-lockfile`, `pnpm --filter ./games/stairwell dev`, and the root and game `check:lane` commands. Full suites use the shared suite lock. The workspace owns complete builds and deployment; the game deploy commands forward to it. The scoped game path is `/stairwell/`, with file play at `/stairwell/file/`.

Design and open work: [docs/design.md](docs/design.md). HF requests: [docs/hf-requests.md](docs/hf-requests.md). Historical playtests: [docs/playtests/](docs/playtests/). Technical delivery does not establish owner acceptance. Owner review remains 2026-11-03.

MIT licence.

Dependency changes use pnpm and the committed `pnpm-lock.yaml`. The npm lock was imported with exact dependency versions preserved. Do not regenerate an npm lock or install a separate runtime per worktree. The pnpm policy uses strict engines/peers, no hoisting, hardlinks, a 24-hour third-party release delay and a scoped exemption for owned `@adam0white/*` packages.
