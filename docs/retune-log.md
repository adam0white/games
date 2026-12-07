# Retune log

One entry per pass, newest first. The procedure and the minimum-sample rule are in [retune.md](retune.md). Counts only:
no player ids, screen sizes or anything a player typed.

## 2026-12-07 (window 2026-11-24 to 2026-12-07, previous 2026-11-10 to 2026-11-23)

First pass. `node scripts/retune-report.mjs --all --to=2026-12-07`, exit 0. About 1 minute on a warm cache (4,939 index
rows since 2026-11-15, all records cached). The cold download of about 4,300 records took about 40 minutes. Rows without
runSource only, so the owner and testers are in these numbers, and no game has a confirmed stranger yet.

**Result: no change in any game.** No game meets the rule (10 fresh first sessions from 5 devices, no device over 30%).

### lantern: frozen, no change

- 244 runs in 30 sessions; 23 ids, which merge to 20 browsers and 11 device signatures. Browser A holds 60% of runs and
  B 16%. In the previous window A held 98%.
- 15 fresh first sessions from 9 devices. One group holds 33% of them (5 sessions): runs from 2026-11-24 and 25 that
  carry no device information, which the rule counts as a single device. Three more came from phones reporting pixel
  ratio 1, counted as one "emulated" device. They started within six minutes of each other on 2026-12-01 and look like
  untagged automation. One more fresh first session, on the owner's known phone, was left out.
- Where they end: the "endless night 0" end on a bank or a rock (6), night 1 on a bank or a rock (5), night 1 at dawn
  (1). 9 of 15 lasted under 30 s, and 9 of 15 played one run and left. First press after 1.5 s (median), first play event
  after 7.3 s.
- Change: none. The game is frozen for the stranger playtest (`retune-frozen.json`). It would also have failed the
  device-share cap. The playtest's own reading replaces this one.

### ant-promotion: no change, sample too small

- 26 runs in 12 sessions; 10 ids, 10 browsers, 7 device signatures. Browsers A and B hold 27% of runs each.
- 4 fresh first sessions from 4 devices. Two ended in their first run at level 1 within 30 s with no final record (the
  page was closed or hidden). One went to the menu at level 1. One died at level 7. 3 of 4 played one run and left.
  First press after 0.9 s, first play event after 11.7 s (the previous window had 21.8 s).
- Confusion lead, not tunable at this n: 31 piled-up taps on a button, all on the skill button. Some were pressed while
  it still showed a cooldown ("1 s"). Two of 12 sessions opened Learn or rules.
- Change: none. For enough sample, 6 more fresh first sessions and at least one more device are needed (10 from 5 or
  more, none holding more than 3). Balance is not settled per NOTES, and it is difficulty, which this procedure may not
  tune. `bots.mjs 10 12` was not run, because nothing changed.

### Clearest drop-off points in the other recorded games (not changed; every one is below the rule)

1. **kitchen**: 6 of 6 fresh first sessions (4 devices; one holds 50%) ended in a run with no final record (the page
   was closed or hidden mid-day). Lengths ranged from 30 s to over 15 min, and "Play" was the last button twice.
2. **exile**: 4 of 4 fresh first sessions (3 devices) played one run and left; 2 of them within 30 s, and 3 of 4 runs
   had no final record.
3. **cinderhill**: 3 of 3 fresh first sessions (2 devices) played one run and left; 2 of them within 2 min, with no
   final record.

What would make these readable: strangers. Every game above has at most 6 fresh first sessions in 14 days, and the
devices are mostly the owner's, testers' and test browsers'.
