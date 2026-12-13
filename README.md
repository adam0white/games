# Games

Small, original browser games for a phone or a computer. Nothing to install: open a link and play.

**Play now: [play.adamwhite.work](https://play.adamwhite.work/)**

![The all-games page at play.adamwhite.work, showing Lantern](docs/screenshots/hub.webp)

## Main games

| | Game | What you do | Players |
| --- | --- | --- | --- |
| <img src="docs/screenshots/game-lantern.webp" width="90" alt="Lantern"> | [Lantern](https://play.adamwhite.work/lantern/) | Steer a little boat down a dark river and keep its flame lit until dawn. Start here. | Solo, two on one phone, friends by link, online |
| <img src="docs/screenshots/game-haul.webp" width="90" alt="Haul"> | [Haul](https://play.adamwhite.work/haul/) | Two colonies, one cracker: split 20 ants between pulling it home and gathering sugar. Climb a ladder of Elo-rated bots. | Solo, a friend by link, online |
| <img src="docs/screenshots/game-crumbwar.webp" width="90" alt="Crumbwar"> | [Crumbwar](https://play.adamwhite.work/crumbwar/) | Lead a colony in a busy room: carry food home, bite rivals, grow. Three modes; bots fill an empty room. | Online |
| <img src="docs/screenshots/game-kitchen.webp" width="90" alt="Sky Kitchen"> | [Sky Kitchen](https://play.adamwhite.work/kitchen/) | Catch falling food on a tray and cook it to fill guests' orders. | Solo |
| <img src="docs/screenshots/game-cinderhill.webp" width="90" alt="Cinderhill"> | [Cinderhill](https://play.adamwhite.work/cinderhill/) | Dig a nest, draw scent trails to food, and outlast a rival ant colony. | Solo, a friend by link |
| <img src="docs/screenshots/game-ant-promotion.webp" width="90" alt="Ant Promotion"> | [Ant Promotion](https://play.adamwhite.work/ant-promotion/) | Start as an ant, eat weaker animals, and pick what you become next. | Solo |
| <img src="docs/screenshots/game-exile.webp" width="90" alt="Exile"> | [Exile](https://play.adamwhite.work/exile/) | Build a forest camp, fend off a raid, then march on your brother's keep. | Solo, on a computer |
| <img src="experiments/all/previews/defence-s.webp" width="90" alt="Body Defense"> | [Body Defense](https://play.adamwhite.work/defence/) | Hold five places in one small body with immune cells you open, grow and signal. | Solo |
| <img src="experiments/all/previews/fox-s.webp" width="90" alt="The Fox Ate the Moon"> | [The Fox Ate the Moon](https://play.adamwhite.work/fox/) | Tell one tale with a paper moon, teach it to a friend, and grow a theatre around your own hands. | Solo |

## Small games

[play.adamwhite.work/small/](https://play.adamwhite.work/small/) holds 24 short games, most of them a few minutes a level, in English and Turkish. Each night the page picks three: a quick one, one to think about and one to end on.

<img src="docs/screenshots/small.webp" width="640" alt="The small games page with tonight's three games">

- **Quick:** [Night Bells](https://play.adamwhite.work/small/night-bells/), [Pour](https://play.adamwhite.work/small/wild-pour/), [Podwire](https://play.adamwhite.work/small/night-podwire/), [Face Shift](https://play.adamwhite.work/small/wild2-face-shift/), [Fix-It Stall](https://play.adamwhite.work/fixit/), [Follow Me](https://play.adamwhite.work/ducklings/), [Harvest Morning](https://play.adamwhite.work/harvest/), [Thumb Duel](https://play.adamwhite.work/duel/), [Know Each Other](https://play.adamwhite.work/pair/).
- **Think:** [Night Channels](https://play.adamwhite.work/small/night-channels/), [Night Sand](https://play.adamwhite.work/small/night-sand/), [Splitlight](https://play.adamwhite.work/small/night-splitlight/), [Firefly Ring](https://play.adamwhite.work/small/ring/), [Paper Pitch](https://play.adamwhite.work/small/pitch/), [Alibi](https://play.adamwhite.work/alibi/), [Grapevine](https://play.adamwhite.work/grapevine/), [Borrowed Time](https://play.adamwhite.work/borrowed/), [Night Flock](https://play.adamwhite.work/flock/), [Night Vine](https://play.adamwhite.work/vine/), [Two Advisors](https://play.adamwhite.work/advisors/).
- **Calm:** [Saltplate](https://play.adamwhite.work/small/night-saltplate/), [Carbon Cabinet](https://play.adamwhite.work/small/night-rubbing/), [Thankful Garden](https://play.adamwhite.work/small/thankful/), [Seed Sling](https://play.adamwhite.work/sling/).

## Story games

These games use [Human Framework](https://github.com/adam0white/human-framework) (HF), a TypeScript library for simulated people who weigh a suggestion against their own needs, habits, duties and trust, and may refuse it. Their source lives in `games/`; the full list is on [human.adamwhite.work/games/](https://human.adamwhite.work/games/).

| Game | What you do |
| --- | --- |
| [The Two Voices](https://play.adamwhite.work/murmur/) | Spend a week as one of two voices in a woman's head; each evening she reflects on her choices. |
| [The Stairwell](https://play.adamwhite.work/stairwell/) | Be the caretaker of a seven-flat building and decide what to share about the residents. |
| [The Pass](https://play.adamwhite.work/pass/) | Run a small kitchen for four weeks; your staff can disagree with you. |
| [The Glance](https://play.adamwhite.work/glance/) | Run the night desk at a dam during a stormy week while tired keepers read the gauges. |
| [The Warren](https://play.adamwhite.work/warren/) | Mark where a village digs its refuge; the villagers decide when to come. |
| [The Rope](https://play.adamwhite.work/rope/) | Lead five people up a mountain and back. Every one of them can say no. |
| [His Word](https://play.adamwhite.work/word/) | Settle a tailor's conflicting promises by asking what each person needs. |
| [The Left Hand](https://play.adamwhite.work/lefthand/) | Carry help through a snowy village over three nights. |

<img src="docs/screenshots/hub-phone.webp" width="260" alt="The all-games page on a phone">

## How it is built

- **One Worker serves the site.** `src/worker.mjs` runs on Cloudflare Workers with static assets and serves every game at `play.adamwhite.work/<slug>/`. Vite bundles it; `.github/workflows/deploy.yml` deploys main after CI passes and checks each game's live `release.json`.
- **Experiments need no build.** Each game in `experiments/<slug>/` is plain HTML and ES modules (Haul and Crumbwar are the exception: their pages ship with their Worker in `workers/crumbwar/public/`). They share `experiments/kit/` (served at `/kit/`): input, sound, music, pause, saves, settings, translations, rooms for friends by code or link, lockstep for two phones, and small formula modules for difficulty curves, prices and game feel.
- **Rendering.** Canvas 2D and WebGL; Sky Kitchen uses Three.js. Exile is a Unity WebGL build and The Left Hand is a Godot 4 export.
- **Multiplayer on Durable Objects.** `workers/crumbwar` runs one Durable Object per room for Crumbwar and Haul, plus the Haul matchmaking and bot ladder. `workers/cinderhill` runs Cinderhill's friend rooms. `workers/lab-ai` holds the shared boards, two-phone rooms and turn-based friend tables that `kit/room.js` connects to.
- **Story games** in `games/<slug>/` are TypeScript and Vite projects that pin `@adam0white/human-framework` 4.17.0 from npm. `games.json` records each one's original repository and commit; those repositories are private archives now, and their history is imported here.

## Repository layout

| Path | What |
| --- | --- |
| `experiments/` | the main and small games, the all-games page (`all/`, served at `/`), the small-games page (`small/`) and the shared kit (`kit/`) |
| `games/` | the story games built on HF, each with its own README, tests and checks |
| `workers/` | separate Workers: multiplayer rooms (`crumbwar`, `cinderhill`, `lab-ai`) and supporting services; Haul and Crumbwar's pages are in `workers/crumbwar/public/` |
| `src/` | the Worker that serves the site |
| `scripts/` | build, deploy and repository checks (`*.test.mjs`) |
| `docs/` | design principles, process notes, [development and deployment](docs/development.md) |
| `archive/` | retired code, not built or served |

## Run it locally

You need Node 26.12.0 exactly (`.node-version`; `pnpm install` refuses other versions) and pnpm 12.16.1. With [fnm](https://github.com/Schniz/fnm):

```sh
fnm install && fnm use                      # reads .node-version
npm install -g pnpm@12.16.1                 # if pnpm is missing
pnpm install --frozen-lockfile
pnpm test                                   # repository checks: catalogues, registry, routes
python3 -m http.server -d experiments 8000  # any static server works
```

Then open `http://localhost:8000/all/` for the all-games page or `http://localhost:8000/lantern/` for a single game. Locally the all-games page is at `/all/`; the Worker serves it at `/` in production.

Haul and Crumbwar need their Worker, which runs their rooms and bots on local Durable Objects:

```sh
cd workers/crumbwar
npx wrangler dev --port 8799   # http://localhost:8799/haul/ and /crumbwar/
```

A story game runs on its own Vite dev server, and has its own check:

```sh
pnpm --filter ./games/rope dev
node scripts/prepare-game.mjs rope   # installs the browsers and tools that game's checks need
node scripts/check-game.mjs rope
```

`pnpm check` runs every game's checks in turn and takes about an hour. [docs/development.md](docs/development.md) covers cloud sessions, the full suite, deployment and recovery; [AGENTS.md](AGENTS.md) holds the working rules, written for people and AI coding agents. Report security problems as [SECURITY.md](SECURITY.md) describes.

## License

Code is [MIT](LICENSE). Imported games keep their attribution and third-party notices. `games/neighbours` contains a fork of Google DeepMind's [Concordia](https://github.com/google-deepmind/concordia), which stays under the Apache License 2.0 (`games/neighbours/LICENSE`); see `games/neighbours/LICENSING.md`.

Related: [Human Framework](https://github.com/adam0white/human-framework) ([live site](https://human.adamwhite.work)), the simulation library behind the story games.
