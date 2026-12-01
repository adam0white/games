# Body Defence: first slice design (2026-11-30)

Source: the owner's own idea, catalogued in `docs/ideas/pkm-scan-2026-11-30.md` as B1 (Body Defence), B2 (small to
big) and G7 (unbuilt mechanics), and the owner's 2024 prototype (read for intent only; it ended on an unfixed error and
none of its code is used). His plan: a ladder of levels from molecule to biosphere, started in the middle; you win a
level by automating it, finding an optimum or beating a set difficulty, and how well you did carries up the ladder.
His own design for the tissue level: pools where immune cells shelter and sally out, one slow collector cell that
follows the pointer and carries protein drops home (it replaced fiddly click targets), cells that die when they bind
a pathogen, upgradable pools with a visible range.

His standing taste (same catalogue): thoughtful, not twitchy; deep inside, simple outside; no win by bored clicking;
show, don't name; slow, embodied actions over instant ones; rules and visuals agree (an enemy that loses health looks
smaller); no scroll on a phone; key numbers always visible; more speed.

## Tone and care

Biology that is plausible and drawn kindly: round cells, soft colours, no blood, no gore, no fear. No health advice
and no medical claims. Cells and pathogens are not named on the play screen; they are shown. Words such as
"macrophage" appear only in an optional "what you saw" line after the run.

## The slice: one rung, the gut lining

One level, eight waves, one clear win, about 5 to 10 minutes.

**The field** (portrait, one screen, no scroll). Top: the gut's open side, where pathogens arrive through two gaps in
the lining. Two paths wind down through the tissue to a vessel along the bottom; they pass close at the middle. Beside
the paths: eight **niches** (fixed spots, big targets) where a pool can be opened, and four **tissue cells** that feed
you protein while healthy. Near the bottom centre: **home**, where protein is stored.

**Protein.** The only currency. Drops appear where a pathogen is cleared and, slowly, beside each healthy tissue cell.
A drop shrinks as it fades (30 s). Drops count only when carried home.

**The collector.** One slow cell that drifts after your finger (touch or hold anywhere that is not a niche). It picks
up drops it touches, carries up to three (you see them on it), and unloads at home. It is the only way protein comes
in. Where to send it, and when, is the main moment-to-moment choice: the front pays more and is far away.
Round 2: the spot you set is a resting spot. The collector goes home on its own when it carries three, and picks up
drops within 40 units of its resting spot by itself, so a player re-aims every few seconds instead of every half second.

**Pools.** Tap a niche to open a pool of one of three kinds; tap a pool to grow it (twice). Each pool shows its range
as a ring that widens when it grows (round 2: bright for the chosen pool, faint for the others only while a niche is chosen).
- *Eaters* (macrophage-like): one or two big slow cells that sally out, hold a pathogen and digest it (it shrinks in
  their grip), then return. They never die. They also clean infected tissue cells. Slow, sure, few.
- *Rushers* (neutrophil-like): small fast cells that dash at the nearest pathogen and die when they bind it, in one
  burst. The pool slowly grows new ones. Strong against crowds of bacteria, weak against the big fungus.
- *Marker cells* (B-cell-like): stay in the pool and send out antibody puffs that stick to pathogens: a marked
  pathogen moves at half speed and takes half again as much damage. Puffs clear free virus particles outright.
  Round 2: only puffs can catch a free virus particle (eaters and rushers cannot), so markers have a job no other
  kind does.

**Pathogens.**
- *Bacteria*: rods that walk the path. The workhorse.
- *Viruses*: tiny fast particles. One that passes a healthy tissue cell slips inside and hides, where nothing can
  reach it. The cell swells and turns, stops making protein, and every few seconds lets out a new particle onto the
  path. This is **node infection** (G7): the cell stays taken until an eater cleans it.
- *Fungus* (from wave 7): one big slow blob. Rushers barely scratch it; it needs eaters and markers together (G7's
  boss that needs several cell types). Round 2: an eater that holds it is dragged along at half speed instead of
  stopping it (health 220, was 300; costs 3 on reaching the vessel, was 5).

**Cytokine signal** (G7), from wave 3. Tap a pool, then hold its signal button (it fills over 0.7 s; letting go early
cancels). For 12 s every pool near it runs hot: cells move and act faster, rushers regrow faster, and the swelling
holds pathogens back. The cost is **inflammation**:
while a zone burns, your own tissue loses health, and the collector wades through it at half speed. One signal per
pool every 20 s. A hot zone at the right moment turns a wave; a hot zone always is a slow burn of your own body.

**Memory** (G7). Each kind of pathogen cleared in this run teaches your cells: damage against that kind rises
(1 + 0.6 × kills / (kills + 8), so about 1.3× after 8 and 1.45× after 24). Shown, not named: a pathogen your cells
know wears a bright outline, and three small marks in the top bar fill as memory builds.

**Tissue health.** One number, 22 at the start (30 in the first draft; lowered in tuning, see NOTES.md), shown in the top bar and as the lining's colour. A pathogen that
reaches the vessel costs 1 (fungus 3). Inflammation costs while it burns. At 0 the run is lost.

**Teaching by showing.** On the first screen a bacterium already waits at the gap, the niches pulse, and you hold
enough protein for one pool. The first wave comes after 15 s whether you act or not. Wave 1 is five bacteria on one path
only, at 0.4 health and 3.4 s apart (round 2), so a first pool of any kind holds it alone; wave 3 sends viruses down the other path past a tissue cell so the hiding is seen; wave 7's fungus walks past
rushers that bounce off. The first-time hand points at a niche; there is no text wall.

**The end.** Win: all eight waves cleared with tissue left. The result card shows what you kept (tissue %, cells
spent, protein gathered, inflammation caused, which pathogens your cells learned, time), a "what you saw" line that
names the cells, and the ladder (molecule … biosphere) with this rung lit and the next rung, the organ, drawn locked
and labelled "not built yet". Nothing behind the lock is invented. Loss: the same card with the wave reached.

**Choices stick.** Leaving saves the run where it is (`defence:run:v1`); coming back continues. Starting over is a
separate menu button.

## Words, look, kit

English and Turkish through `kit/i18n.js`. Drawn on a canvas in code (`art.js`). Sound and motion for every action
through `kit/audio.js` and `kit/fx.js`. Settings through `kit/settings.js`: hints on/off, speed 1× or 1.4× (he asked
for more speed; 1× is the recorded default). First-time hand through `kit/hint.js`. Lab records through
`lab('defence')` and `kit/home.js`. Difficulty scalars (pathogen health and speed per wave) read one gradient from
`kit/curve.js`; memory uses `share` from `kit/econ.js`; the collector's drift uses `follow` from `kit/feel.js`.

## Pass lines (written before tuning)

Bots in Node drive `sim.js` with a player's inputs only (open, grow, signal, aim the collector), at most one decision a
second, and pay the collector's travel time. Every bot except do-nothing uses the same competent collector.
Seeds 1 to N: bots.mjs takes N (40 for the table in NOTES.md), check.mjs defaults to 30.

1. **Do nothing loses**: the idle bot loses every seed.
1b. **Relaxed steering** (round 2): the sensible plan re-aiming the collector only every 2.5 s wins at least 80%.
2. **Random placement loses most seeds**: random kind, random niche, random timing (same collector): wins at most 30%.
3. **A sensible mixed plan wins**: wins at least 90%.
4. **Depth**: each single-kind bot (same niches and spending as the mixed plan, one kind only) wins at least 30
   points fewer than the mixed plan, and keeps at least 15 points less tissue on average.
4b. **Every kind has a job** (round 2): the sensible plan with any one kind swapped for another (six swaps, plus
   markers to rushers without signalling) keeps at least 5 points less tissue and wins no more.
5. **Binding death matters** (round 2 form): deathless rushers would add at least 15 points of tissue to the sensible
   plan. With `--mutate=nobind` this line fails. (The first form, "line 4 fails with deathless rushers", stopped
   being true once only markers catch viruses: rushers alone lose either way.)
6. **Inflammation is a real cost**: a bot that signals whenever it can keeps at least 5 points less tissue than the
   sensible plan, which signals only for a crowd or the fungus. With `--mutate=noinflame` this line fails.
   Added in tuning: the sensible plan also keeps at least 5 points more tissue than the same plan never signalling,
   so the signal is a choice and not only a trap.
7. **Memory pays**: the sensible plan keeps at least 3 points more tissue with memory than without, on the same
   seeds. With `--mutate=nomemory` this line fails.
8. **Node infection bites and can be answered**: a plan without eaters (round 2: eaters swapped for rushers, which lasts the whole run) spends at least twice the infected-cell
   seconds of the mixed plan; a hidden virus is never hit.
9. **The collector matters**: the mixed plan with an idle collector wins at most 10%.
10. **Run length**: the sensible plan's run lasts 5 to 10 minutes at 1× (an estimate from sim ticks; a person also
    spends time choosing, which the bot does not).
11. **First choice inside 20 s**: a pool is affordable at second 0 and the first wave starts at second 15 (by
    construction in the sim; the browser check reads the time of the first build).
12. **Gradient**: `gradient.problems()` is empty out to wave 8 at both speeds.
13. **Save**: versioned key `defence:run:v1`; a run saved mid-wave and restored finishes exactly like one that was
    never saved; an unversioned or other-version save is refused.
14. **Layout**: no scroll and no overlap at 320x568, 390x844, 768x1024 and 1280x720, in Chromium and in Playwright
    WebKit with iPhone emulation, English and Turkish.
15. **Feedback**: every action (open, grow, signal, refused tap, pick-up, unload, wave, win, loss, menu buttons) is
    answered with a sound and a motion (the `fx` log in the page state shows each).
