# Two Advisors: notes

Built 2026-11-30 on branch exp/advisors from DESIGN.md. Address: /advisors/. Listed in experiments/experiments/catalog.js (EXPERIMENTS), not in the small games.

## Files

- sim.js: the season, pure and seeded. 16 situations, 12 days, delayed consequences (news and asks), the blur, the heart, the garden, the ending, the versioned save.
- words.js: English and Turkish (same keys; check.mjs compares them).
- art.js: canvas drawing in a dusk palette: scenes for every situation, the two lights, the lantern, the village, the garden pieces.
- index.html: the page. Tap a side or drag the card. News cards: tap anywhere. The season saves after every act under SAVE_KEY and resumes on Continue; there is no restart inside a season.
- bots.mjs: five bots and a table. `node experiments/advisors/bots.mjs [seasons]`.
- check.mjs: pass lines 3, 4, 5 and 7 with known-bad cases. `node experiments/advisors/check.mjs`; `--mutate=noblur|orphan|unversioned` must exit 1.

## Bots, 600 seasons each

| Bot | Endings | Blur on day 6 | Blur at end | Trees | Walls | Gates | Coins | Folk | Heart at end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| always-right | orchard 100% | 0.00 | 0.00 | 12.0 | 0.0 | 0.0 | 6.9 | 27.5 | light 100% |
| always-left | court 100% | 1.00 | 1.00 | 0.0 | 5.3 | 0.0 | 12.7 | 15.9 | heavy 100% |
| random | tangle 99%, halfwalled 1% | 0.30 | 0.43 | 6.1 | 2.6 | 1.7 | 7.4 | 23.5 | mixed |
| alternate | tangle 100% | 0.08 | 0.10 | 7.0 | 2.0 | 1.2 | 7.9 | 23.0 | uneasy, heavy |
| repent | mended 100% | 1.00 | 0.00 | 6.0 | 1.7 | 2.8 | 4.1 | 23.2 | calm, light |

Random never reached orchard or court in 5000 seasons (check.mjs). The analytic odds are about 2^-16 per side.

## Pass lines

1. First choice within 20 s: not measured with a first-timer. A Playwright run with scripted clicks took 2.4 to 3.7 s from page load to first pick, which only shows that nothing blocks the first choice.
2. Season 5 to 10 minutes: not measured. In the browser sweep a season was 20 to 22 cards: about 17 decisions plus news and asks. The input guards allow a fast tapper to finish in well under a minute. The 5 to 10 minutes assumes 15 to 30 s of reading per card, which nobody has measured.
3. Bots' endings differ: confirmed by check.mjs and bots.mjs.
4. Blur: confirmed. Always-left is at 1.0 on day 6 and always-right stays at 0. With blurStep 0, the check fails (`--mutate=noblur` exits 1).
5. Delayed consequences: confirmed. Every course schedules a later event. For every bot, at least half of the day 1–8 decisions get an event that arrives. Every arriving card names its source day, and the cause sits in the log. A forged consequence throws (`--mutate=orphan` exits 1).
6. No scroll or overlap at 320x568, 390x844, 768x1024 and 1280x720: scrollWidth and scrollHeight equal the viewport at all four sizes. Screenshots of the menu, a day, a blurred day and the garden were reviewed by eye. A browser sweep ran all five bot policies on two seeds each, at 320x568 and 1280x720, in English and Turkish. It covered 40 seasons and four of the five endings (halfwalled is rare and was not drawn). It found no page errors and the frame loop kept running. Text never fell back to the 12px minimum size, and nothing scrolled. Known: the garden title panel sits over the top of the garden until it fades to 55% after 7 s.
7. Save: SAVE_KEY 'advisors:season:v1'. The page names no key of its own. A save from the middle of a season round-trips exactly. An unversioned or tampered save is refused (`--mutate=unversioned` exits 1).

## Not verified, open

- The lab slug 'advisors' is not in human-framework apps/site/src/lab/games.ts (LAB_PROTOTYPES). scripts/lab-slugs.test.mjs fails online until it is added there and deployed. CI will fail on this test.
- No human has played it. Sound was not heard (headless). Real iPhone Safari is untested.
- The Turkish text was written by the builder and has not been read by a native speaker.
