# Convoy · the original Exile campaign

The [Alder Valley notes](NOTES.md) cover the new game. The notes below preserve Convoy’s separate controls, test history and store hold.

## Original campaign · convoy.html

On 2026-12-28, the hosted campaign moved out of the game menus. Its only catalogue entry is in the earlier editions in public Notes → Experiments. [Removal date and scope](NOTES.md#original-campaign--convoyhtml) apply to the hosted copy.

A third-person prototype made in Unity, to decide whether the idea is worth more work. The heir is framed by his brother for their father's death. He does not take the old throne back. He founds his own kingdom in a forest camp, holds it against one raid, then marches on his brother's keep.

- Made for a computer first: keyboard and mouse. A phone or tablet held sideways gets touch controls drawn by the game: a stick under the left thumb, Strike, Roll and Rally under the right, drag elsewhere to look round. `?touch=1` shows them on a computer.
- `Build/` is a Unity WebGL player build (Unity 6000.6.10f1, built-in render pipeline). It is build output, not source. The source is a Unity project kept outside this repo, on the owner's machine at `~/code/lab/exile-unity` and in the private repo `adam0white/exile-unity`. To change the game, change that project, run `Build.WebGL` and copy `Builds/webgl/Build/` here.
- Figures, buildings, walls, trees and rocks are free CC0 models by Kay Lousberg (KayKit Adventurers and Medieval Hexagon packs, from github.com/KayKit-Game-Assets). Cost: $0. Sounds, effects and the rest are made in code at run time.
- Controls: WASD move, Shift sprint, Space roll, left button or J strike (three in a row ends in a heavy blow), K or Alt block (raise it just before a blow lands to parry), Tab lock on, C changes the camera (follow, mouse look, fixed), F rally, 1 to 5 build.
- The loop: found the kingdom with the Great Hall, hold the fire against the raid, arm followers at a barracks (5), free the witness at the toll fort on the north road, beat the brother, then choose to kill or banish him.
- The original campaign starts fresh. See Play records below for the later recording changes.
- Test switches in the address: `?autoplay=1` (a bot plays). From 0.9 the gameplay switches below work only with `autoplay=1` or `debug=1`: `speed=3`, `raid=60` (seconds until the raid), `god=1`, `debug=1`, `wood=40` (start with stores), `touch=1`, `cam=follow|mouse|fixed`.

For the original campaign, the Unity checks drive keyboard and emulated touch input in Chromium. These checks do not establish physical phone performance.

## 0.9.5 · Crew and sound · 2026-12-27

If the crew is busy, try placing another farm or tower. The reply names the job, shows sacks delivered and bounds the remaining wait in seconds. Fourteen sound sources serve general effects. Two separate sources keep the horn and victory cues audible. **More games** leaves the playing surface when the campaign starts. It used to intercept a touch near Block and Roll in a landscape phone layout.

The original campaign has its own WebGL files, build `6ba86068e1074c22b9f3d48241f15c7e`. The main Exile page uses a separate renderer. A WebGL failure here offers a link to the live map in Alder Valley. It starts a separate household.

## 0.9.4: harvest camera, edges, quality of life (2026-12-03)

Fixes from the owner's play: trees no longer vanish as you harvest them. The camera moves in past a neighbouring tree instead, and the tree you are cutting stays solid. A fallen lancer's horse lies on the ground. The map edges are faceted rock, and the camera stays out of it. The menu pages no longer repeat. Look sensitivity and the camera mode are in Options. Rendering uses about 35% fewer draw calls. Opening, rank and campaign outcomes match 0.9.3 on the tested seeds. Wild animals and outlaws close by now block healing and fast travel, the barracks cap counts barracks trainees, and sword hits need the target within reach in height. Not yet tested on a real phone.

## 0.9.3: characters, motion and effects (2026-12-01)

Skinned characters with walk, ride, swing, block, hit and death motion; riders sit an animated saddle and bodies come to rest on clear ground. Blade trails, contact sparks, embers, hearth smoke and hoof dust. Damage numbers ride on the struck character. A stationary fight frames over a shoulder and fades props that block it. Menu > Options > Picture: Classic (default) or Painted, Effects Full or Light (for phones), and an experimental Woodcut look, off by default; the choices are kept and recorded. On phones Block and Roll share the bottom row. No balance or rule changes. Download grew by about 0.4 MB. Built from exile-unity PR 26.

## 0.9.2 (2026-12-01)

Polish past the opening: mounted raid prompts name the dismount control and the king's spin warning tells riders to leave the red ring; the toll fort says to defeat the guards, then free the witness; the toll tower no longer lets the camera inside it; follower notices no longer cover the Keep gate flag; revival keeps running behind Help, Enter accepts the throne when a follower beats the king while the hero is down, and revival or travel cancels an interrupted climb; shorter reign, court and ending text. The in-game version reads 0.9.2. Built from exile-unity commit 0a5d7e6 (PR 25): 640 scripted checks pass over 83 steps; opening balance unchanged.

## 0.9 polish update (2026-12-01)

Fixes after a re-review of 0.9: HF links use the ordinary save again; the decree warning appears only when a decree is affordable, otherwise it points to a petition; a drag begun in Menu no longer moves the hero; Z and X use potions; tower and cave notices name the right control; the summit tower no longer lets the camera inside it; touch and right-mouse look follow the sensitivity setting; shorter instructions throughout. Built from exile-unity commit eb4e171 (PR 24): 603 scripted checks pass over 81 steps; opening balance unchanged. The in-game version still reads 0.9.0.

## 0.9: the Warlord's duel, council decrees, travel (2026-12-01)

Built on 0.8. Warlord difficulty now asks for skill: paired captains, a commander who parries at a stamina cost and then swings back (roll to his side), and torch raiders (roll into a thrown torch to catch it). After the crown, each season brings a priced decree against abstaining, a confidence meter, deposition after neglected decrees and an abstention forecast. Travel has world-anchored bearings; G mounts near the horse and L whistles for it. Fixes: address switches that change play now need `autoplay=1` or `debug=1`, and coins from the address no longer stay in the saved profile; a thumb resting on the stick moves again after a menu closes; Block holds within a small margin around the button; every on-screen glyph renders. Built from exile-unity commit f18c238 (merged in PR 22): 576 scripted checks pass on the packaged WebGL and macOS builds over 79 steps; a bot that reacts like a person wins the opening 5 of 5 per road and input; Warlord expert bot reigns 6 of 10. Not yet checked: a real phone.

## 0.8: closing fixes and a visible trade (2026-11-29)

Built on 0.7. The shipment receipt now names what the other building would have given ("A farm would grow food for camp." after a tower, and the tower line after a farm), so the farm-or-tower trade is visible; the balance is unchanged (the advised order wins 10 of 10 bot runs, the other 5 of 10). Fixes from four closing reviews (look, depth, code, a cold first-time player): a lost shipment no longer stays pinned as the objective after the raid; a fall at the keep before founding no longer overrides the build objective; jagged shapes removed from the opening sky; phone hit effects no longer hide the fighters; pickup reach, horse controls, direction hints and camera cutaways corrected. Source commit 66739e8 (exile-unity PR 19): 443 scripted checks pass on the packaged WebGL and macOS builds, and a bot that reacts like a person wins the opening 5 of 5 on both roads with keys and with touch. Not yet checked: a real phone, and whether new players notice the trade.

## 0.7: the carter at the fire (2026-11-29)

Play now opens at the fire with no title screen. A carter's wagon has stalled on the road and raiders are visible coming; the player picks one building (a farm feeds more carriers, a watchtower covers the near road), carries sacks, and blocks the rider captain's lance. Saving all seven sacks with the fire alight wins the opening; the normal raid, fort, keep and reign follow. The source project has a scripted check (`tools/check.sh`, about 270 pass lines, including a bot that reacts like a person through real keys and touch) and seeded headless runs. A cold first-time player won the opening 6 of 6 on this build. Not yet checked on a real phone: touch Block while the movement finger is down.

## The Banished layer (2026-11-25)

Built from the second owner's two design sheets: title menu (Play, Shop, Customize, Credits, Sounds and options), XP and five stats (P), stamina, strangers with six choices (V), three rulers, a horse (G), wolves and hogs, coins and a coins-only shop, items, equip and travel menu (M). The hero wakes by the fire after falling; the game is lost only when the fire dies. Nothing takes payment. Not built: bow, PvP, Mountains region, orbs, real animal models (the horse and animals are boxes made in code).

Extra test flags: `coins=N`, `at=x,z`, `test=strangers`, `test=fall`.

## Play records

The page records play for the game lab under the slug `exile` (`kit/lab.js`). The Unity build calls
`window.exileEvent(name, json)`. The `page.js` module turns `start` into `rec.start`, `end` into `rec.end` and
everything else into `rec.event`. A start outside autoplay also writes local play evidence with no run or win added.
`scripts/root-return.test.mjs` checks the callback and result. The notice and its switch sit in the bottom left corner
while the build loads, on the title screen and after an ending.

- What is sent: a start record, a snapshot every 20 s, one event per choice and an end record. The list is in the
  exile-unity README under "Play records". No GPU name, screen size or other device detail.
- A run the player walks away from is still sent when the tab is hidden; it has no outcome and reads as `left`.
- `autoplay=1` records nothing unless the address also has `labRunSource=agent`, which marks the run as an agent's.

### Reading a mixed inbox

Run `node experiments/exile/telemetry.mjs .exile-records --html=report.html --csv=report.csv` from the games root.
The report reads the local `linked/` folder. Adding `--fetch=7` downloads the last seven days through Wrangler with
the lab’s Cloudflare login. The reader uses the same [Lab fetcher](../../scripts/lab-mine.mjs)
as the other games. A missing daily index is reported separately. An incomplete
download stops the refresh and leaves the previous reports intact. Fix the
connection and retry the same command. Keep the inbox and both exports private.
Use `--agents` to include agent and autoplay
runs. A missing source label means unattributed activity.
The separate `notes` column says `known` if any part of that run carried
`env.known: true`. The browser had a private Notes marker. This does not
identify a person or establish current access. A blank cannot establish a
first visit. The report keeps this flag local to each run, even if another
run has the same player ID. Tutorial totals still combine both groups.

Both editions use the slug `exile`. The report uses the kit version in `build.a` and falls back to the start,
summary and events for older exports. Convoy 0.x keeps its campaign stages, map, falls, choices and combat metrics.
For Alder Valley 1.0.0, the counters in [main.js](frontier/main.js) describe the household at the end of a run or
at its last recorded milestone. A resumed household can already have charters and wins. The two event columns
count milestones in the current run. Blank cells mean unavailable data.

Alder Valley 2.3 also compares the traveller’s totals on entry and exit.
The final summary adds harvests, catches, completed works, crafting batches,
patterns learned and teaching walks started. Each recipe counts once,
including gear. Orb fittings count only in household crafts. Harvests
include successful catches, each counted once per cast. A walk
can end in a later visit. Works count each completed building rank and
each Marsh Bell stage. Only the builder who fits the last part of a rank
gets that credit. The report leaves the whole group blank for earlier,
incomplete or truncated runs, or when a counter moves backwards. These
counts add no names, inventory contents, destinations or extra requests.

Filter the CSV by `edition` and `record`. Each `run` row joins the available parts. Each `between-runs` row holds
one event, so settings and load failures remain visible even when nobody started a run. Check with synthetic
records using `node --test scripts/exile-telemetry.test.mjs`.

## Resumed (2026-11-26)

Build 0.6 is live: regions (Greyspine, cave, Darkwood), barred gate, `hf=1|2` villager arms, and `look=a|b|c|d` /
`fx=a|b|c` variants for the owner's pick. The source repository's README "Resumed" section has the details and results.

## On hold (2026-11-25)

The owner put Exile on hold on 2026-11-25. The page stays up on build 0.4. The source repository's `main` holds an
undeployed build 0.5 (difficulty levels, and a reign after the crown); its README has an "On hold" section with the
second owner's full list and the steps to resume. `telemetry.mjs` already reads the 0.5 events.

## Tester t1's notes after the hold (2026-11-25, notes #262 and #263)

Both came in shortly before the hold was written down. Nothing was built: the game is on hold and its source is outside this repository.

- **#263** answers #258: the small line under the title on the design sheet is "The medieval hunt". The second half of #258, what that line means for the game, is still unanswered. It was not asked again while the game is on hold.
- **#262** answers #257 (which part of the sheets to make deeper first) with a wider list, not one of the choices.

### Left as a proposal (2026-11-25, note #262)

For whoever resumes Exile. In the tester's order, in my words:

1. More regions: a forest region; a tower and an ancient, unexplored tower; caves; mountains the hero can climb.
2. Looks: a better horse; better animations; better strike effects and death effects; buildings still look bad, though better than before; the characters look bad. The tester asks for real 3D models, made in a tool such as Blender, in place of the code-made boxes and the stock figures.
3. The game should not end when the king is beaten. After the crown the hero should have to invest in politics so the new kingdom survives. Build 0.5's reign after the crown, which is undeployed, is a start on this.
4. People's needs: the hero should tend to them, and people should come to the hero with requests.
5. Difficulty: far too easy. Build 0.5's difficulty levels, also undeployed, are a start.
6. "Add anything else that would make it better": an open licence for the lab's own ideas.

## 2026-12-01: "too hard or confusing" (tester t1, notes #300, #301)

- **#300, answering #290 (Exile 0.9 and holding Block while moving):** "Too hard or confusing (I'll say where)". The tester did not say where. The lab asked back where it was (2026-12-01).
- **#301:** "did not play on mobile". So the Block question (does the shield stay up while the left thumb moves) is still unanswered on a phone.

Nothing changed in Exile in this run.

## 2026-12-05: "Wrong game" (tester t1, note #309, answering #303)

Asked where Exile was too hard or confusing, the tester answered "Wrong game". So the "Too hard or confusing (I'll say where)" answer of 2026-12-01 (#300) was not about Exile; there is no known Exile difficulty problem from it. The lab asked back which game it was (2026-12-05). The Block question (#290) on a phone is still unanswered. Nothing changed in Exile.
