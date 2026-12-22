# Hold Still · first build, 2026-12-22

Owner, 2026-12-22: "Hold still is fun but not a game. I don't see the point of it being standalone. We can use parts of it in other games to get players to connect characters further." Its faces and kept portraits were folded into The Night Watch (games PR 1107).

## Reproduce

From the repo root with the existing frozen pnpm install and Node 26.12.0, run
`node experiments/holdstill/check.mjs`. The shipped ESM bundle runs in Node and on the page.
`node experiments/holdstill/hf/build-hf.mjs` rebuilds it with workspace HF 4.17.0 and
esbuild 0.28.2, including the lockfile's HF patch and both upstream notices.
Three.js comes straight from Kitchen's r187 vendor directory.

The pre-scene run counted 172 refusals in 316 suggestions. Making the twins' rule
reciprocal changed that to 174 (55.1%). Final sweep of 48 commissions, 48 free rolls
and 28 UTC dailies finished 124/124 and reproduced every shot on JSON replay.
124 first asks refused, 24 asks changed company. HF returned 118 assents,
8 modifications and 16 deferrals separately. The bot varies every opening partner.
These are scripted frequencies, not an estimate of player behaviour.

| HF refusal reason | Count | What they object to |
| --- | ---: | --- |
| norm:school | 70 | Nene spent forty years posing for school photos |
| norm:gossip | 43 | Can's mother reads lips |
| norm:tease | 43 | Ece's last silly face ended up on a mug |
| norm:twins | 12 | Cem and Can want separate portraits |
| norm:beard | 6 | Leyla won't whisper against Cem's beard |

A separate bot found matching exposures for all 12 commission requests and 28 dailies.
Wrong lens and wrong time fail. Setting Nene's conviction to zero changes the same
opening request to assent. No fallback verdicts.

## Rules and limits

Each sitting starts independent HF decisions. The game authors relationships as expected
benefits of company, describes offers and tags, and submits an ordinary suggestion.
Only the lead gets the suggestion and chooses the front pair. The partner chooses
a response pose. The other three choose poses and whom to turn toward.
HF's settled action drives the model. The bilingual lines paraphrase the reason codes.
The first ask deliberately conflicts with the lead's held norm. You choose the company.
Rearrange opens all poses. Free photography also opens every lead.
They remember no earlier sitting. The small cast and repeated dialogue are the thin parts.

A 5.6 s loop gives unlimited attempts. The first pose window narrows across venues
using kit grade and toward. After a refusal the pair shares another gesture around
4.8–5.1 s. A commission's last picture needs that gesture. Green corners require both
front people clear. The lens and brief also matter. No penalty for keeping a miss.
The daily uses kit utcDay and dated content counts. Existing dailies are untouched.
`holdstill:album` holds roll inputs, film unlocks and preferences. Replay uses the
original day, request, exposure millisecond, lens and film. Resume a partial roll
in Album. Preserve these rules for v1 prints if the sim changes.
The game sends actions and outcomes through kit/lab.js. Prints stay local until Share.

The lead wrote the first build. GPT-6.2 Astra's isolated second pass observed that
watching the green corners outweighed watching the family. Kept its three candid
gestures, timing cues and captions. The lead added the last-shot commissions.
Inspected CPU projections of the Three.js meshes and exercised the controls in Node
with a mocked renderer. Neither verifies a browser. Turkish needs a native read.

## Browser check still required

- Serve experiments/ as the root. Open /holdstill/?auto=1 and repeat with &lang=tr.
  Expect three birthday prints, the fan, beard joke and late dance,
  then body[data-auto=done]. Auto skips recording, game saves and sound.
- At 360×660 and on a real iPhone, check the notice, language, Play, all four partners,
  instant readable objection, new pose and camera controls. Inspect clipping, skin tones,
  blinks, the cat, timing at slow pace, frame rate, console and WebGL errors.
- In manual play check music, shutter, pause on hide, resume and opt-out. Check all
  gatherings, both lenses, earned film colours, reload, partial rolls and UTC rollover.
  Compare the proof, album and exported PNG. Check the native share sheet and download.
- The lab Worker needs deployment before live recording. No deployment attempted.
  Kit edits were excluded. The move test needs holdstill in kit/move.js SLUGS.
  The phone suite also needs kit/games.json and a phone check entry before release.
