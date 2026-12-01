# Know Each Other: notes

Served at /pair/. A first playable slice, 2026-11-30. Design and pass lines: DESIGN.md.

## Files

- game.js: the rules, no page (draw, phases, score, streak, cheat-sheet picks, notes format). Runs in Node.
- words.js: every string in English and Turkish, and the bank of 43 questions (26 that feed the cheat sheet, 17 just
  for fun), each with four options, an icon and, for sheet questions, idea lines in both languages.
- art.js: 90 drawn icons, inline SVG, one pen style.
- main.js, style.css, index.html: the page. No inline script, so the strict `_headers` policy holds.
- check.mjs: the Node pass lines, each with a known-bad rule that must break it
  (`node experiments/pair/check.mjs`, then `--mutate=alwayshit|samesubject|nomix|leak|unversioned|giftword`, each must exit 1).

## Decisions

- Pass-and-play only. Two phones by link (kit/room.js) is not built.
- No free-text "other" answer: it cannot be scored and adds a typed path.
- A game in progress is not saved; prefs (`pair:prefs`, sound, games played, names) and notes (`pair:notes:v1`) are.
- Notes store option ids, not words, so a kept sheet follows the language.
- The lab's input trace names buttons by their words and records tap positions (kit/lab.js). So answer cards are
  `div role="radio"` in a radiogroup, labelled "Answer 1..4" (described by their words for screen readers), shuffled
  each time with `Math.random` (never sent), and names appear only in headings and paragraphs. lab('pair') gets
  `rec.start(settings, lang)` and `rec.end('finished', { score, of, best, seconds })` or `rec.end('left', { at, of })`.
  No `rec.event`.
- The "Your notes" link shows on the menu only when notes exist. On a shared phone either player can open it; the notes
  card says so.
- The hint points at Ready on the first hand-over (the first thing a new player must tap after Play).

## Open

- Two phones by link (kit/room.js).
- Whether the lab may record that a cheat sheet was opened or kept (not an answer, but outside what the privacy line says).
- Turkish written by the builder, not read by a native speaker.
- Time per game is an estimate from taps and reading time (check.mjs line 9), not measured with players.
