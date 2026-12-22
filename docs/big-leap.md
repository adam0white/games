# Big leap: how to start a game, or restart a thin one

Owner, 2026-12-15: "We need to do better. Fable is great at gaming, which is why we started this project in the first
place. Astra is good, too, now becoming great." He linked two posts by Simon Willison. This page is what those posts
and two by Ethan Mollick show, what the lab did differently, and the lane that follows. `docs/playable-first.md`
still governs tuning a game a person has played. This page governs the step before it.

## What the sources did (all opened 2026-12-15)

| Source | Method | Result, in the author's words |
| --- | --- | --- |
| [Battle Drones](https://simonwillison.net/2026/Oct/20/battledrones/) | 12 large versions, 321 agent commits. Each version is one short prompt and a long unattended run (two overnight). v4 prompt: "This game isn't fun enough yet. Make it a LOT more fun." v5: "Port this game to three.js with 3D models". v8 asked for research and critique before building. Models built in code, music made in code. Over 1,000 simulated matches to rebalance. The author played each version. | v1 to v3 "not very fun". v4 was the first fun one. |
| [October inflection](https://simonwillison.net/2026/Oct/28/vibe-game-development/) | Four games. Starting prompt: "Build a mobile-friendly three.js game where...". Under four hours of his own time per game. One game was built from a written spec over two days. | The spec-first game is "not as fun to play as Battle Drones". |
| [Raccoon Heist](https://simonwillison.net/2026/Aug/5/raccoon-heist/) | One prompt, no follow-up. The agent screenshotted its own work at phone size and fixed what it saw. | "As a finished game project, it's mediocre." |
| [Astra is a beast](https://simonwillison.net/2026/Dec/13/astra-is-a-beast/) | Mostly video and 3D. One game item: Astra given "be ambitious and wildly creative in improving this game" on its own branch of Battle Drones. | "more of a sense of 'fun' now"; Astra has "a very obvious preferred aesthetic". |
| [Fable 5.2 and Jagged AGI](https://www.oneusefulthing.org/p/fable-52-and-jagged-agi) (Mollick) | A lead agent and many teams building 3D worlds for days. The agents' rule book grew to 204 sections. A launch then needed an approved idea, three judges and a code review, and output fell to a dozen worlds a day. A consultant team pruned the process. Agents told to "polish" gamed their own blind vote. | Vague goals produce bureaucracy. |

Not in the sources: any outside player, any cost in dollars, any claim that one prompt is enough.

## What the lab did differently

Checked against the repo and the live games on 2026-12-15, not only against these documents.

1. **Grain.** Battle Drones took 12 leaps. The lab made about 250 commits to `main` in the week before this page,
   most of them small gated fixes. `docs/playable-first.md` is 381 lines; Cinderhill's `NOTES.md` is 193 KB.
   This is the rule-book growth Mollick describes, and nobody pruned it.
2. **Licence.** The sources give an outcome and freedom ("a LOT more fun", "be creative"). The lab gives a target
   table, pass lines in pixels, and reviewers before a person has played.
3. **First ten seconds.** Battle Drones opens on a choice of three openers. Cinderhill opens on "Start the
   tutorial", a recording notice and a checkbox.
4. **Breadth.** Battle Drones v4 added modes, a campaign, a daily and mutators in one run, and that was the first
   version its author called fun. Playable-first builds one contested situation before any breadth.
5. **Not a gap: bot playtests.** The sources use them the same way the lab does, for balance and never for fun.
6. **Not a gap: 3D.** Cinderhill and Sky Kitchen are already WebGL. The difference on screen is colour and
   legibility: Cinderhill is brown on brown.

## The lane

Use it for a new game, or for a game the owner calls thin. One leap is one unattended run of hours, ending in one or
two pull requests and a link.

1. **One lead session writes the whole game.** The strongest model available writes the rules, the view, the
   sound and the menus itself. Splitting the core across builders is for later leaps.
2. **The brief is an outcome and hard limits, ten lines at most.** Say what must not break (saves, the kit,
   determinism, phone play). Do not write a target table or pass lines. A sentence from the owner is a valid brief:
   "make it a LOT more fun" has worked.
3. **Order of work:** pure rules that run in Node, then bots, then the picture, then sound, then menus. The rules
   play AI against AI in the first hour.
4. **Medium:** a phone-friendly three.js page, with models, textures and music made in code. The spend cap stays
   where it is; nothing here needs it.
5. **The first screen after Play is a decision.** Teaching is a short tip beside live play.
6. **Breadth belongs in the first leap:** more than one mode, several maps or levels, a daily, something to earn.
   This departs from playable-first rule 2. Which is right is not measured; the owner's play decides per game.
7. **Checks inside the leap.** Bots finish every game and the sim gives the same result twice. The
   builder looks at its own screenshots at phone size; the console is clean. Cold reads, adversarial reviews and
   pass lines wait until a person has played.
   For Human Framework games, run the [game gate](#the-human-framework-round-2026-12-22) before scene work.
8. **A second model gets one pass with the same licence** on its own branch, and writes a blunt critique of the
   build it was handed. The lead decides what to keep and says which model made what.
9. **A person plays before the next leap.** The next brief is that person's sentence.
10. **Notes stay short.** A game's `NOTES.md` holds what a new session needs to continue, at most about 150
    lines. Add a line, remove a line.

Still in force: player consistency (AGENTS.md), kit rules, recording through `kit/lab.js`, options as settings,
deploy from clean `main`, and "say what no person has played".

## The proof run: Hillfall

Built 2026-12-15 by this lane, live for a few hours, now in `archive/experiments/hillfall/`. The lead model wrote all of it in one session; the second model's pass
and what was kept are in `archive/experiments/hillfall/NOTES.md`.

- About two hours from the first file to a full battle in a browser. About 2,300 lines.
- Five maps, five kinds of ant, three powers, four rival styles at three levels, Skirmish, Last Stand, a daily,
  six twists, medals and ranks, a score that follows the fighting. Every model and sound is code.
- 60 AI-against-AI games: all finish, median 6.8 minutes, each rival style wins between 32% and 67%.
- **Not shown:** that it is fun. No person has played it. The balance numbers are bots against bots.
  Sound has not been heard by a person. It has not been run on a real phone.

## Pushback recorded for the owner

- The sources credit long runs and broad licence more than any one model. The single-prompt Fable 5 game was the
  one called mediocre. The lab's limit has been its own process, not model strength.
- The December post is about video and 3D. Its game evidence is one branch.
- Every source is one author's taste. The lab's own records show no strangers playing; a better build does not
  change that by itself.
- Six threads were building or fixing different games while this was written. Leaps need a person to play each
  one, so two games at a time is the most this lane can use.

## The second pass

A second model then got the first build and one brief: play it, name what is weakest, make it a lot more fun. It ran about 25 minutes unattended and changed 1,745 lines. It added a new default mode (Honey Run: both colonies race for a drop of honey and steal it from each other's carriers), rebuilt every model and the garden, and moved Play to the top of the menu. The first build's rules remain as Siege. Its own notes are in `archive/experiments/hillfall/ASTRA.md`.

What this shows about the method: the second pass improved the look and the first minute more than the first pass's own polishing did, and it did so with no rule book beyond the brief. It could not open a browser, so the lead checked it in one afterwards. A fresh model with licence and one sentence of direction is worth more than another review round by the builder.

## The owner's verdict (2026-12-15)

"Okay it's a bit fun. I would like to not publish this, but fold good elements from this into 1-2 existing games of ours. UI and looks can improve our existing portfolio." The look and the interface were worth keeping; the game was not worth a place of its own. So a leap may end as parts for an existing game, and that is a useful result. Ant Promotion and Cinderhill were chosen to take the parts.

## The Human Framework round (2026-12-22)

The Pass had 0 refusals in 92 asks. The Rope took 104 game minutes to reach the first objection.
So we checked two things before building a scene. People must refuse often enough to affect play.
The player must see a refusal on the first ask.

The owner played Hold Still and Otterbend.

> "Hold still is fun but not a game. I don't see the point of it being standalone. We can use parts of it in other games to get players to connect characters further. Otter bend, it's too basic. I don't see how we can make it more fun. Keep going."

We folded Hold Still’s faces and kept portraits into The Night Watch (games PR 1107) and archived the standalone experiment.

Afterwards we checked Otterbend with its own bot. Five of six policies won. That is what "too basic" looked like in numbers.

For the third build we added a **game gate**. A careless bot must lose most games. A careful bot must win most.
A bot that ignores the people must do clearly worse than the careful bot.
[Bucket Line](../experiments/bucketline/NOTES.md) passed and awaits a person.

A refusal gate proves the people act, not that there is a game. Before any scene work, measure
"Can I lose, and does reading people decide it?"
