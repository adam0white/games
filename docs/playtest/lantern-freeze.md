# Freezing Lantern for the stranger playtest

Written 2026-12-07. Strangers' first sessions are compared with one another, so they must all play the same game. This page is
the procedure the lead follows; it was written before the freeze, which the lead makes once the last planned change has landed.

## Which commit

The freeze commit is the `main` commit that the lead names after all of these are live:

1. the end-of-session question (`experiments/kit/ask.js` and its use in Lantern);
2. the channel tags in lab records and shared links (`kit/lab.js` `env.src`/`env.via`, `kit/friend.js` `via=`);
3. any Lantern tuning landing the same day (the retune pass lists Lantern as frozen afterwards).

The freeze commit itself makes one change: Lantern's recorder gets a build label, so every record says which build made it.

```js
// experiments/lantern/index.html, the line that makes the recorder
const rec = lab('lantern', { version: 'pt1' }), recording = ...
```

`kit/lab.js` puts `version` in each record as `build.a` (it accepts letters, digits, `.`, `+` and `-`, up to 20). Before the
freeze Lantern passed no version, so its records have an empty `build`, and the time of a record was the only way to tell
builds apart.

After merge, wait for push CI and Deploy on that commit, then record in the log below: the commit, the Deploy run, the time
Deploy finished (UTC), and a live check that a record from a fresh browser carries `build.a: 'pt1'` (send a run with
`&labRunSource=agent` and read it with `node scripts/lab-mine.mjs <day> --game=lantern --agent`).

## How the frozen build is named in records and in the gate

- Records: `build.a` is `pt1`, or `pt1.N` after an allowed change (below).
- Gate: put `"build": "pt1"` in the private gate config. `scripts/playtest-gate.mjs` then counts only first sessions on
  `pt1` or `pt1.N`, and prints how many new browsers it left out for playing another build.
- A later playtest (after a rework) is `pt2`, with the gate's `opens` moved to its first invitation.

## What "no changes during the run" excludes and allows

The run lasts from the first invitation to the 29th new browser, or to a stop at 10.

**Not allowed** (each would make early and late strangers play different games):

- anything a player sees or feels in Lantern: tuning, difficulty, nights, unlocks, prices, words, menus, cards, the practice,
  the first-run lessons, looks, sound;
- the same through shared code Lantern imports (`experiments/kit/*.js` files listed in Lantern's imports);
- new review rounds, blind pairs or modes (the stop rule in [README.md](README.md)).

**Allowed**, each with the label raised to `pt1.1`, `pt1.2` ... in the same commit and a line in the log below:

- a fix for a crash, a page error, or a screen a player cannot leave;
- the one fix the stop rule earns when two people stall at the same place, followed by a retest;
- a fix to recording or counting that changes nothing on screen (a record refused, a tag lost);
- a security or privacy fix.

**Not a change to the build** (no new label): other games, docs, scripts, Workers whose answers Lantern does not use, and the
daily rivers that follow their dated rules (`AGENTS.md`, "Consistency for players").

To undo the freeze after the run, nothing needs reverting: the label stays as the record of what was played.

## Log

| Date (UTC) | Label | Commit | Deploy run | Live check | Why |
| --- | --- | --- | --- | --- | --- |
| 2026-12-08 | pt1 | 0a7af949 (PR 815) | 48030675082 | Live page carries the label at 09:36 UTC. A fresh WebKit phone browser reached a dawn in 172 s from the invite link with 0 lost runs; its agent-marked records read back with `build.a: pt1`. | the freeze |
| 2026-12-08 | pt1.1 | 77f21b47 (PR 821) | 48088941854 | Deploy finished 15:05 UTC (games-static 97f58e46, rollback 845e7f16); the live page carries the label. A fresh WebKit phone browser reached a dawn in 172 s from the invite link with 0 lost runs; its agent-marked records read back with `build.a: pt1.1`. | brand mark on the result card (the site's "night picnic" wordmark under "More games", the owner's pick of three), landed before the first invitation |
| 2026-12-10 | pt1.2 | c06740e5 (games PR 842) | 48452812818, finished 2026-12-10T02:00:42Z | Live `pocketpicnic.party/lantern/` carries `version: 'pt1.2'`; a fresh WebKit run of Today's river (`?daily=1&labRunSource=agent`) showed the line "New daily in about 22 h · Today's dailies →" above the site mark, and its record, read from the request the page sent (answered 200), carries `build.a: 'pt1.2'` and the agent mark. `lab-mine` had no index for the day yet, so the record was not read back from storage. | one line on the result card of Today's river saying when the next daily arrives, linking to /today/ (`kit/tomorrow.js`); the owner's yes on 2026-12-09 23:01 UTC ("Yes, we'll freeze lantern later"), before the first invitation |
| 2026-12-10 | pt1.3 | 4afb5e04 (PR 849) | 48477001329 | 2026-12-10, Chromium, agent-marked: live page serves pt1.3; daily start card at 844x390 fits (Start and Back on screen, no scroll); first screen at 360x640 fits. Dawn card at 360x640 covered by CI phone checks only, not live | cards that no longer fit a phone (a screen a player could not fully see): Today's river's start card at 844x390 since its day-boat line switched on (2026-12-10 UTC, round fifteen's dated `DAILY_SET`), 417 px in 390, with Start under the Back bar for a fresh player from a link; and a won night's card at 360x640 since the site mark (pt1.1), 662 px in 640. On its side the start card is wider with Start and Back on one row; upright on a short phone the result card has tighter gaps and the landscape-size sunrise. Same words, rows and order; no tuning. |
| 2026-12-22 | pt1.4 | 43bf07dc (PR 1062) | 50958877985 (commit 89fc26a5), finished 2026-12-22T03:00:01Z | Live `pocketpicnic.party/lantern/` carries `version: 'pt1.4'`. Fresh phone browsers from `?src=fw` reached a dawn with 0 lost runs: WebKit 166 s, Chromium 174 s, 5 records sent each. Read back from storage with `lab-mine --agent`: 2 browsers, 4 runs, 2 dawns; the stored records carry `build.a: pt1.4` and `env.src: fw`. | 3ff359e3 and f3ac6c41 (2026-12-16) updated the site name, addresses and privacy link. More games now follows its link without `history.back()`. Both landed before the first invitation while the freeze was lifted (owner, 2026-12-18). No tuning. |
| 2026-12-22 | pt1.5 | b29469c4 (PR 1090) | 50993733703 | Live `pocketpicnic.party/lantern/` carries `version: 'pt1.5'`. Fresh phone browsers from `?src=fw` reached a dawn with 0 lost runs: WebKit 179 s, Chromium 178 s, 5 records sent each. Read back from storage with `lab-mine --agent`: the two runs' stored records carry `build.a: pt1.5` and `env.src: fw`, with 2 dawns. Not checked: sound on a real phone, a really stalled upload. | First-time players see the same opening choices, practice and night 1. Holding P or Escape now toggles pause only once. Blocked audio drops old effects and can play one cue from the unlock gesture if audio resumes within 150 ms. A stalled recording retry lets other runs through after 30 seconds. On short portrait screens, Today’s river pairs Play again with Dare a friend and Menu with More games to fit the name question and next daily link. The kit also preserves rapid taps on summaries, rejects impossible calendar dates and updates an existing `lang` parameter on language changes. Lantern still removes that parameter after a switch. |
| 2026-12-22 | pt1.6 | cd0affa0 (PR 1139) | 51160384873 (at 0d7cd826) | Live `pocketpicnic.party/lantern/` carries `version: 'pt1.6'`. Fresh phone browsers from `?src=fw` reached a dawn with 0 lost runs: WebKit 171 s, Chromium 179 s, 5 records sent each (agent-marked; the stored records were not read back this time). Sound on a real phone is unchecked. | The result card says “Pocket Picnic Party” in every language. Unlock keeps one cue. Releasing previously running audio keeps the whole synchronous group. Each cue plays once if audio starts within the same 150 ms window, even if the first resume fails. Go on wakes audio during the gesture and keeps output muted through the countdown. Failed audio setup closes the context so the next tap can retry. The recorder retries queued uploads when the browser comes online. No tuning. |
| 2026-12-24 | pt1.7 | b048b642 (PR 1202) | 51491623917, finished 02:29 UTC | Not checked by the author of this row (written afterwards by another thread). Replaced by `pt1.8` about 05:03 UTC the same day. | Changes players see and feel: a third heart until the first dawn, the rock line before the first rock, and a practice that says what was not done. Details in `experiments/lantern/NOTES.md`. |
| 2026-12-24 | pt1.8 | 34c7bfda (PR 1213) | 51514094230 (at c4aba158) | Live `pocketpicnic.party/lantern/` carries `version: 'pt1.8'`. Fresh phone browsers from `?src=fw` reached a dawn with 0 lost runs: WebKit 165 s, Chromium 168 s, 5 records sent each (agent-marked; the stored records were not read back). A name typed in Paper Pitch showed in Lantern Race. Sound on a real phone is unchecked. | Lantern Race only: the name box starts with the player's one name across the friends' games, and names at the start line are clear of the boats. The same label carries PR 1211 (Turkish percent signs and wording). No tuning. |
| 2026-12-24 | pt1.9 | fc47397f (PR 1230) | 51566364058 | Live `pocketpicnic.party/lantern/` carries `pt1.9` and its `words.js` matches the commit. No run was played on the live page. | Changes players see: a heart picked up with three in the boat feeds the flame on nights, tower levels and dares; the board question stops after three times without an answer. |

**State on 2026-12-24: not frozen; the live build is `pt1.9`.** The owner lifted the freeze on 2026-12-18 and said not to refreeze yet. No invitation has gone out. Proposed to the owner, not in force: freeze again at the live label when the first invitation is sent. Until the owner answers, a change that players can see in Lantern or in the kit files it imports gets a new build label in the same commit, so the records keep builds apart; coordinate it with the playtest lead. `docs/retune-frozen.json` still lists Lantern. The private gate config's `opens` stays empty until the first invitation. A dry run of `scripts/playtest-gate.mjs --agent` on the two fresh-browser runs counted a `fw` start, a first-session dawn and an answered question.

Live at the freeze, for reference: `games-lab-ai` version 932e17df (deployed 2026-12-08 07:05 UTC; a race room now admits a 7th and
8th friend on the same Wi-Fi), the result-card line about when the river changes and the home-screen support of PR 812. The iPhone
simulator was not available on the build machine (no full Xcode), so phone checks ran on Playwright WebKit and Chromium.

Shared files changed under `pt1.5` without a new label (2026-12-22, games PRs 1111 and 1114, beads lab-igx, lab-30s, lab-b6r): `games-lab-ai` version 9682e843 (deployed 18:33 UTC from 573ecb11; Lantern and Sling sim and policy files unchanged) and `experiments/kit/club.js`, plus one line in `kit/room.js` that Lantern does not use. Lantern's behaviour did not change: `clubScore`, `clubForget` and `shareLink` send the same requests and give the same results as before for every answer (compared by an independent reviewer), and Lantern's own browser check (`phone.mjs lantern chromium`) passed on this code at bf15f9e4, run on the Mac before the last rebase onto main; that rebase added only what main already carried (games PRs 1110 and 1113). What changed is for the clubs page: club codes travel in request bodies, and a leave made offline is finished later.

Also 2026-12-22 (bead lab-b6r): `experiments/kit/room.js` changed in `relay()` only, which Lantern never calls (Thumb Duel is its one user). `shareLink`, `linkFor` and the code helpers Lantern imports are unchanged.

Known limits of the frozen build:

- 2026-12-08: iOS keeps a home-screen web app's storage apart from Safari's (from documentation read from memory; not checked
  on a real iPhone). A player who adds Lantern to the home screen by hand from Safari's share menu opens the icon to an empty
  save: night 1, no embers, the first-run practice again, a new player id and no channel tag. So the game offers the home screen
  only where the browser itself offers an install (Chromium, `kit/homescreen.js`), and never on iOS. A home-screen launch is
  recorded as `src=home`, which the gate never counts as a new browser. Todo item: "iOS home-screen save carry-over" (label
  `playtest`).

- 2026-12-09 (bead lab-ad73, games PR 837): every page address now runs the games-static Worker first, on both hosts,
  so Lantern's HTML is a Worker answer that passes the asset through (`env.ASSETS.fetch`). No Lantern file changed and the
  "we moved" notice is not added on `/lantern/` (`noticeSkip`), so the label stays `pt1.1` (lead's decision, no bump).
  Checked: on the last Deploy artifact every page the Worker now sees is handed to the assets unchanged (a script over all
  1008 files); after deploy, live `/lantern/` bytes on the second host equal the artifact's and a fresh WebKit run
  reaches a dawn with records on `pt1.1`. Live result, 2026-12-09 after Deploy of 8068a898 (games-static
  a6eeaebb, rollback f3b5e971): `/lantern/` on both hosts equals the Deploy artifact byte for byte apart from Cloudflare's
  analytics beacon line (as before), and so carries `version: 'pt1.1'`; a fresh WebKit run from
  `pocketpicnic.party/lantern/?src=fw` reached a dawn in 168 s and from `play.adamwhite.work/lantern/?src=fw` in 164 s,
  0 lost runs each, 5 agent-marked records sent each (the records were not read back). From the handoff date
  (`handoffFrom`), Lantern on the first host is replaced by the move page, as every page there is; on the second host it
  is unchanged.

- 2026-12-09 (bead lab-wece): pocketpicnic.party has a site service worker for offline play (`experiments/kit/sw.js`),
  but **registration is off by default** (`kit/offline.js` `DEFAULT_ON = false`; only browsers with localStorage
  `kit:offline` = `1` register). Reason, measured by the 2026-12-09 review in Playwright WebKit only (Safari not checked): a Lantern page merely
  controlled by any service worker, even an empty one, loads Lantern's 67 files in full (200) on a repeat load instead of
  304s. Turn it on after the playtest. Where it is on, while its `LANTERN_FROZEN` is true it answers nothing under
  `/lantern/` and nothing a Lantern page asks for: all of it goes to the network, with no copy and no offline fallback.
  No Lantern file changed, so no label bump. `scripts/offline.test.mjs` pins both switches.

- 2026-12-10 (bead lab-wece): registration is **on by default in Chrome-family browsers only** (Chrome, Edge, Samsung Internet, Brave;
  `kit/offline.js` `DEFAULT_ON = true` and `byDefault()`; localStorage `kit:offline` = `0` opts a browser out, `1` opts
  any other browser in). So a tester on an iPhone, iPad, Safari or Firefox gets Lantern exactly as before, with no
  worker. In Chrome-family browsers, Lantern pages on pocketpicnic.party are now controlled by the site service
  worker, which passes every Lantern request through unanswered: it remembers each `/lantern/` navigation's client and
  calls no `respondWith` for that client's requests, nested kit imports included (checked in Chromium: 0 of 67
  responses from the worker; both engines: every script reached the server with `Sec-Fetch-Dest: script`). Only after
  the browser stops and restarts the worker while a Lantern page is open (after it sits idle, say) does the worker
  answer that page's later requests, such as a lazy import: it must call `respondWith` before it can learn which page
  asked, then passes the request on with `fetch(request)` and keeps no copy. The server then sees `Sec-Fetch-Dest:
  empty` instead of `script`, and WebKit sends no `If-None-Match`; the file is the same.
  `LANTERN_FROZEN` stays true. No Lantern file changed; no label bump. Commit 1a2e0bfa (games PR 853); Deploy run 48668957688, finished 2026-12-10T23:06:45Z. Live checks after it (agent-marked,
  2026-12-10): Chromium registers the worker on `/` and a Lantern load under it had 0 of 69 responses from the worker,
  label pt1.3; WebKit registers nothing. Fresh first sessions from `/` then the invite link reached a dawn with 0 lost
  runs in both: Chromium (worker on) 179 s, WebKit (no worker) 175 s, 5 records sent each.
  Measured cost (independent review, Playwright WebKit, iPhone 13 profile, local server throttled to 150 ms per request
  and 1.6 Mbps, ETag/304 headers): Lantern repeat load with gzip 2.64 s without the worker, 3.20 s with it (+0.55 s),
  because WebKit sends no `If-None-Match` from a controlled page, even under a worker with no fetch handler, so every
  file comes back in full; uncompressed 4.27 s and 6.04 s (+1.77 s); Chromium 1.94 s and 1.92 s. Real Safari, Firefox Nightly
  and Chrome were then probed on the lab Mac (2026-12-10, a local page with ETag files under a worker with no fetch
  handler, reloaded three times): Safari sent no `If-None-Match` once controlled (every file 200) and did send it with
  no worker (304s); Firefox and Chrome kept their 304s under the worker. That is why WebKit is left out. Firefox is left out because `check/offline.mjs firefox` fails two steps, not yet explained. `/move`, `/move/` and `kit/move*.js` stay passed through, and
  nothing registers on play.adamwhite.work (`scripts/offline.test.mjs`, `check/offline.mjs`).

Observations to read in the playtest (not changes):

- 2026-12-08: the first screen still offers two choices, "Show me how" and "Skip, just play". Kept as is on purpose; watch how
  many strangers take each and whether either group reaches a dawn less often.
- 2026-12-08: the force-field practice repeats when the player steers away from the rock. That is the lesson (hit the rock with
  the field), not a bug; it is capped at six tries, with Skip from the third (`experiments/lantern/tutorial.js` `LESSON_CAP`).
