# Otterbend

Unlisted until Adam plays. No person has played this build. The question for Adam is
whether Mina's first refusal gave you a better idea for the park and whether you
still wanted to manage it at ten minutes. A bot cannot answer either.

## Run

Serve the experiments directory at the root with the usual game server. Open
`/otterbend/` or `/otterbend/?lang=tr`. No npm install in this folder. Use
`/otterbend/?auto=1` for scripted play through the actual buttons. It leaves
the park save alone, mutes sound and starts no lab run. At the end look for
`document.body.dataset.auto === 'won'`. Only the script paces the moves.

From this directory on the pinned Node version:

- `node check.mjs` plays four policies from both investments in every campaign park,
  a sandbox closed after week 14, and four UTC dates. It replays the JSON move
  records, compares full states, and prints refusal reasons separately from changes.
- `node check-view.mjs` compares enabled buttons to legal moves in both languages
  and checks scene transforms and colors. No GPU or browser involved.
- `node hf/build-hf.mjs` rebuilds the distributable ESM from the frozen workspace
  install. Resolve HF 4.17.0 via the existing Rope dependency and esbuild 0.28.2
  via Vite. Same license notices and bundling method as Exile. Runtime imports
  only local code, kit, this bundle and Kitchen's vendored three.js r187.

## Decisions

- The opening purchase includes a public feed. It goes straight to a keeper.
  Both keepers oppose a crowd at a new habitat. Derya also objects to feeding in
  gusts without a windbreak. Visitors have a group budget. These are authored
  held norms and tagged offers. HF resolves the ordinary suggestion, scores
  alternatives and requests the chosen action. Removing Mina's principles in
  the control changes the opening verdict from refused to assented.
- The UI translates the HF reason or comparative score term and adds a line
  about the action. Funding a counteroffer buys permanent gear at a discount.
  Another tour adds five walk-ins, stress and a trust cost. Groups that pass on
  tickets can still join a free event or buy something on the bank.
- HF models people. Each ask is a fresh decision snapshot. The park carries
  keeper trust, facilities, sightings, reputation and stress across weekends.
  HF has no ongoing biography here. One leader decides for a group. Animals
  follow deterministic sighting rules in sim.js. There are two rare moments
  per animal. The visible models illustrate them, without simulating animal minds.
- The first park has 14 weekends, 81 moves on the scripted route. Other parks
  change weather, festival crowds, costs, price response and targets. Sandbox
  has free building and no deadline. The seven-week daily uses the UTC date
  and the same unlocked roster for everyone. Preserve dated seeds and the v1
  rules when extending the daily. No waiting, purchases or streaks.
- `otterbend:v1` holds move lists by park, sandbox and daily date, the last
  finished run, unlocks, best attendance by date, sound and lighting. Use
  `replay(save(state))` from sim.js. Kit language, lab and music use their
  existing shared keys. Day is the default. Sunset is in Menu.
- Codex built the game. GPT-6.2 Astra's second pass named residents in the
  bids, gave the walk specific tracks and recalled the last sighting per habitat.
  I kept all three. The parks still share a layout and most economic rules.

## Evidence and remaining checks

- 2026-12-22, Node 26.12.0. The pre-scene gate passed. Final suite produced
  64/64 finishes and identical replays, 64 immediate refusals. Keepers refused
  84/672 (68 settling, 9 gusts, 7 overload), leaders 189/672 (budget).
  Total 273/1,344 (20.3%). Campaign wins 5/24, daily wins 5/32. These are
  policy tests, not estimates of a person's odds.
- The lead inspected software projections at 390×245, then corrected the hut,
  tracks and keeper positions. The mock DOM test exercised resume and auto.
  No browser, actual WebGL, console, phone, live recording or sound check yet.
- At 360×660 and 390×844, check both languages and first purchases. Read the
  objection and find the tracks before moving on. Check the counteroffer
  buttons, keyboard focus, scroll, ledger, daylight and sunset, four sites,
  frame rate and console. Try a $5 opening with the walking club. Confirm the
  free event and sales lead to different accounts. Reload mid-refusal, test
  storage off and sound after backgrounding, and finish a full auto run.
- The slug is in UNLISTED and LAB_PROTOTYPES. Deploy the lab before testing
  live sends. The requested kit freeze leaves the SLUGS entry in kit/move.js
  pending (scripts/move.test.mjs fails), as well as kit/games.json and phone
  check coverage. Do not put the game on the hub before Adam plays.
