# Retune log

One entry per pass, newest first. The procedure and the minimum-sample rule are in [retune.md](retune.md). Counts only:
no player ids, screen sizes or anything a player typed.

## 2026-12-29 (window 2026-12-16 to 2026-12-29, previous 2026-12-02 to 2026-12-15)

Started from the cloud report. `games-retune` `status.json`: ok, started 09:23 UTC on its schedule, 30 s, 18,245 index
rows since 2026-11-15, 87 records downloaded, 15 games, 0 with enough sample. No local rebuild. The Mac had 41 GB free at
the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. No game still in the table gained or lost a fresh first session
or a device since 2026-12-27. Nothing changed, so the phone check, the browser check and `bots.mjs` did not run, and
there is no live page to confirm.

**The table fell from 39 games to 15 because the window moved, not because records were lost.** It lists only games with
a run in the window (or with enough sample). 2026-12-14 and 2026-12-15 left the window. The day digests for those two
days hold runs of all 24 games that dropped out. Their fresh first sessions still count and come back into the table when
someone plays them again.

### lantern: frozen, no change

- 9 runs in 4 sessions (196 in 11 in the previous window); 4 browsers (top 56% of runs), 4 device signatures. 6 of 9 runs
  are by known visitors.
- 19 fresh first sessions from 12 devices in the whole sample; one device holds 32%, over the 30% limit. The most common
  end is endless night 0 on the bank (4 of 19); 12 of 19 played one run and left, and 12 of 19 lasted under 30 s.
- 16 of the 19 carry no build label; 2 are on pt1.3 and 1 on pt1.6.
- Confusion: 9 piled-up taps (102 in the previous window); no session was over within 10 s.
- Pacing: first press after 1.5 s, first play event after 7.3 s (fresh first sessions).
- Change: none. Frozen for the stranger playtest. The sample also fails the rule, on the device share only.

### ant-promotion: no change, sample too small

- 3 runs in 1 session (35 in 6 in the previous window); 1 browser, 1 device signature, not a known visitor.
- 6 fresh first sessions from 5 devices in the whole sample (top 33%); 1 more by a known visitor or on a known team device
  left out. None started in this window. The most common end is level 1, unfinished (2 of 6); 4 of 6 played one run and
  left, and 3 of 6 lasted under 30 s.
- All six are from before the menu changed (PRs 764 and 939), so they do not describe today's opening. The 2026-12-22
  entry says what to do about that when the count reaches 10.
- Confusion: 0 piled-up taps (62 in the previous window); the one session opened help, the rules or a lesson.
- Pacing: median gap between presses 0.9 s (1.2 s in the previous window); too few play events for a gap.
- Change: none. Enough sample would be 10 fresh first sessions on the current opening from 5 or more devices, with no
  device over 30%. Balance is outside this procedure.

### fox: no change, sample too small

- 55 runs in 4 sessions (161 in 14 in the previous window); 2 browsers (top 96%), 2 device signatures. 53 of 55 runs are
  by a known visitor.
- 3 fresh first sessions from 3 devices (top 33%), on three different builds. 2 of 3 played one run and left.
- Confusion: 4 piled-up taps and 34 presses with no click after; 2 of 4 sessions opened help. One browser holds 96% of
  runs, so these describe one player at most.
- Settings: no setting is off its default in this window.
- Pacing: first play event after 30.3 s (fresh first sessions).
- Change: none. Enough sample would be 7 more fresh first sessions and 2 more devices, with no device over 30%.

### Other games (all below the rule; not changed)

- **kitchen**: 1 run, by a known visitor; 5 fresh first sessions from 4 devices (top 40%), all with no final record.
- **exile**: 8 runs, 7 by a known visitor; 3 fresh first sessions from 3 devices. Report only: a retune pass does not
  change this game.
- **grapevine**: 2 runs, both by known visitors; 3 fresh first sessions from 2 devices.
- **fixit**: 3, from 2 devices. The game was archived on 2026-12-26 (PR 1263), so it needs no more sample.
- **small** (the small games' home): 1 fresh first session.
- **substitute** (26 runs), **bucketline** (11), **shadow** (8), **threecrowns** (3), **holdstill** (2), **nighttrain** and
  **otterbend** (1 each): no fresh first session. Every run is by a known visitor.

Each live game here needs 10 fresh first sessions from 5 or more devices, with no device over 30%.

The story games table shows 52 sessions in 7 games and 1 known visitor (117 in 9 games on 2026-12-27; the same two days
left the window). The caution in the 2026-12-17 entry still applies: it says nothing about outside players.

The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing in this report needs a
new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-07-02 (0.0 MB) of 16728 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-27 (window 2026-12-14 to 2026-12-27, previous 2026-11-30 to 2026-12-13)

Started from the cloud report. `games-retune` `status.json`: ok, started 09:23 UTC on its schedule, 27 s, 18,119 index
rows since 2026-11-15, 246 records downloaded, 39 games, 0 with enough sample. No local rebuild. The Mac had 44 GB free at
the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule, and no game's count of fresh first sessions or devices moved
since 2026-12-25. The summary table differs in two run counts: fox has 23 fewer runs in the window because the window
moved on, and grapevine has 1 more. Nothing changed, so the phone check, the browser check and `bots.mjs` did not run, and
there is no live page to confirm.

### lantern: frozen, no change

- 11 runs in 6 sessions (202 in 16 in the previous window); 5 browsers (top 45% of runs), 5 device signatures. 7 of 11
  runs are by known visitors.
- 19 fresh first sessions from 12 devices in the whole sample; one device holds 32%, over the 30% limit. The most common
  end is endless night 0 on the bank (4 of 19); 12 of 19 played one run and left, and 12 of 19 lasted under 30 s.
- 16 of the 19 carry no build label; 2 are on pt1.3 and 1 on pt1.6.
- Confusion: 9 piled-up taps (102 in the previous window); 1 of 6 sessions was over within 10 s.
- Pacing: first press after 1.5 s, first play event after 7.3 s (fresh first sessions).
- Change: none. Frozen for the stranger playtest. The sample also fails the rule, on the device share only.

### ant-promotion: no change, sample too small

- 12 runs in 2 sessions (27 in 6 in the previous window); 2 browsers (top 75%), 2 device signatures. 9 of 12 runs are by
  a known visitor.
- 6 fresh first sessions from 5 devices in the whole sample (top 33%); 1 more by a known visitor or on a known team device
  left out. None started in this window. The most common end is level 1, unfinished (2 of 6); 4 of 6 played one run and
  left, and 3 of 6 lasted under 30 s.
- All six are from before the menu changed (PRs 764 and 939), so they do not describe today's opening. The 2026-12-22
  entry says what to do about that when the count reaches 10.
- Confusion: 12 piled-up taps (50 in the previous window); both sessions opened help, the rules or a lesson.
- Pacing: median gap between play events 22.8 s (37.5 s in the previous window).
- Change: none. Enough sample would be 10 fresh first sessions on the current opening from 5 or more devices, with no
  device over 30%. Balance is outside this procedure.

### fox: no change, sample too small

- 193 runs in 11 sessions (23 in 7 in the previous window); 4 browsers (top 60% and 38%), 3 device signatures. 116 of 193
  runs are by a known visitor.
- 3 fresh first sessions from 3 devices (top 33%), on three different builds. 2 of 3 played one run and left.
- Confusion: 245 piled-up taps and 308 presses with no click after; 5 of 11 sessions opened help. Two browsers hold 98%
  of runs, so these describe two players at most.
- Settings: no setting is off its default in this window.
- Pacing: first play event after 30.3 s (fresh first sessions).
- Change: none. Enough sample would be 7 more fresh first sessions and 2 more devices, with no device over 30%.

### Other games (all below the rule; not changed)

- **kitchen**: 2 runs, both by known visitors; 5 fresh first sessions from 4 devices (top 40%), all with no final record.
- **ducklings** and **borrowed**: 4 fresh first sessions each, from 2 devices.
- **alibi**, **grapevine**, **harvest**, **duel** and **exile**: 3 each, from 2 or 3 devices.
- **fixit**: 3, from 2 devices. The game was archived on 2026-12-26 (PR 1263), so it needs no more sample.
- **vine**, **sling**, **cinderhill**, **crumbwar** and **night-rubbing**: 2 each, from 2 devices. **night-splitlight**:
  2 from 1 device.
- 13 more games: 1 each. The most played are **night-saltplate** (26 runs) and **wild-pour** (20).
- **substitute** (26 runs), **bucketline** (11), **shadow** (8), **threecrowns**, **holdstill**, **hillfall**,
  **nighttrain** and **otterbend**: no fresh first session. All **substitute**, **bucketline** and **shadow** runs are
  by a known visitor.

Each live game here needs 10 fresh first sessions from 5 or more devices, with no device over 30%.

The story games table is the same as on 2026-12-25: 117 sessions in 9 games and 1 known visitor. The caution in the
2026-12-17 entry still applies: it says nothing about outside players.

The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing in this report needs a
new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-30 (0.0 MB) of 16728 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-25 (window 2026-12-12 to 2026-12-25, previous 2026-11-28 to 2026-12-11)

Started from the cloud report. `games-retune` `status.json`: ok, started 09:23 UTC on its schedule, 46 s, 18,098 index
rows since 2026-11-15, 247 records downloaded, 39 games, 0 with enough sample. No local rebuild. The Mac had 60 GB free at
the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. Since 2026-12-23, lantern, fox and the small games'
home (`small`) gained one fresh first session each. cinderhill is back in the table because it had a run in this window;
its 2 fresh first sessions are from the week starting 2026-11-23. Nothing changed, so the phone check, the browser check and `bots.mjs` did not run, and there is no live
page to confirm.

**Five counts fell by one: kitchen, alibi, duel, exile and crumbwar.** No records were lost. In each game one session moved
from "fresh" to "left out as a known visitor". One mark covers all of a browser's earlier play, so this fits a browser that
was first marked after 2026-12-23. Whether it is the same browser in all five was not checked.

### lantern: frozen, no change

- 11 runs in 6 sessions (215 in 20 in the previous window); 5 browsers (top 45% of runs), 5 device signatures. 7 of 11
  runs are by a known visitor.
- 19 fresh first sessions from 12 devices in the whole sample; one device holds 32%, over the 30% limit. The most common
  end is endless night 0 on the bank (4 of 19); 12 of 19 played one run and left, and 12 of 19 lasted under 30 s.
- 16 of the 19 carry no build label; 2 are on pt1.3 and 1 on pt1.6. When the freeze lifts, compare the
  opening of the current build with those before tuning on them.
- Confusion: 9 piled-up taps (113 in the previous window); 1 of 6 sessions was over within 10 s.
- Pacing: first press after 1.5 s, first play event after 7.3 s (fresh first sessions).
- Change: none. Frozen for the stranger playtest. The sample also fails the rule, on the device share only.

### ant-promotion: no change, sample too small

- 12 runs in 2 sessions (31 in 9 in the previous window); 2 browsers (top 75%), 2 device signatures. 9 of 12 runs are by
  a known visitor.
- 6 fresh first sessions from 5 devices in the whole sample (top 33%); 1 more by a known visitor or on a known team device
  left out. None started in this window. The most common end is level 1, unfinished (2 of 6); 4 of 6 played one run and
  left, and 3 of 6 lasted under 30 s.
- All six are from before the menu changed (PRs 764 and 939), so they do not describe today's opening. The 2026-12-22
  entry says what to do about that when the count reaches 10.
- Confusion: 12 piled-up taps (78 in the previous window); both sessions opened help, the rules or a lesson.
- Pacing: median gap between play events 22.8 s (37.5 s in the previous window).
- Change: none. Enough sample would be 10 fresh first sessions on the current opening from 5 or more devices, with no
  device over 30%. Balance is outside this procedure.

### fox: no change, sample too small

- 216 runs in 18 sessions; 5 browsers (top 54% and 44%), 4 device signatures. 116 of 216 runs are by a known visitor.
- 3 fresh first sessions from 3 devices (top 33%), on three different builds. 2 of 3 played one run and left.
- Confusion: 265 piled-up taps and 494 presses with no click after; 9 of 18 sessions opened help. Two browsers hold 98%
  of runs, so these describe two players at most.
- Settings: `windows` was set to hard, off its default, in both browsers that changed it. Too few to move a default.
- Pacing: first play event after 30.3 s.
- Change: none. Enough sample would be 7 more fresh first sessions and 2 more devices, with no device over 30%.

### Other games (all below the rule; not changed)

- **kitchen**: 2 runs, both by known visitors; 5 fresh first sessions from 4 devices (top 40%), all with no final record.
- **ducklings** and **borrowed**: 4 fresh first sessions each, from 2 devices.
- **alibi**, **fixit**, **grapevine**, **harvest**, **duel** and **exile**: 3 each, from 2 or 3 devices.
- **vine**, **sling**, **cinderhill**, **crumbwar** and **night-rubbing**: 2 each, from 2 devices. **night-splitlight**:
  2 from 1 device.
- 13 more games: 1 each. The most played are **night-saltplate** (26 runs) and **wild-pour** (20).
- **substitute** (26 runs), **bucketline** (11), **shadow** (8), **threecrowns**, **holdstill**, **hillfall**,
  **nighttrain** and **otterbend**: no fresh first session. All **substitute**, **bucketline** and **shadow** runs are
  by a known visitor.

Each of these needs 10 fresh first sessions from 5 or more devices, with no device over 30%.

The story games table shows 117 sessions in 9 games, almost one browser per session, and 1 known visitor (95 sessions on
2026-12-23). The caution in the 2026-12-17 entry still applies: it says nothing about outside players.

The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing in this report needs a
new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-28 (0.0 MB) of 16728 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-23 (window 2026-12-10 to 2026-12-23, previous 2026-11-26 to 2026-12-09)

Started from the cloud report. `games-retune` `status.json`: ok, started 09:23 UTC on its schedule, 18 s, 17,039 index
rows since 2026-11-15, 4 records downloaded, 37 games, 0 with enough sample. No local rebuild. The Mac had 40 GB free at
the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. This pass comes one day after the last one. The summary table
differs from the 2026-12-22 one in a single number: fox has 2 more runs. No game gained a fresh first session.
Nothing changed, so the phone check, the browser check and `bots.mjs` did not run, and there is no live page to confirm.

### lantern: frozen, no change

- 10 runs in 5 sessions (212 in 21 in the previous window); 4 browsers (top 50% of runs), 4 device signatures. 2 of 10
  runs are by a known visitor.
- 18 fresh first sessions from 11 devices in the whole sample; one device holds 33%, over the 30% limit. The most common
  end is endless night 0 on the bank (4 of 18); 11 of 18 played one run and left, and 11 of 18 lasted under 30 s.
- Confusion: 0 piled-up taps (121 in the previous window); 1 of 5 sessions was over within 10 s.
- Pacing: first press after 1.4 s, first play event after 7.3 s (fresh first sessions).
- Change: none. Frozen for the stranger playtest. The sample also fails the rule, on the device share only.

### ant-promotion: no change, sample too small

- 13 runs in 3 sessions (31 in 9 in the previous window); 3 browsers (top 69%), 3 device signatures. 9 of 13 runs are by
  a known visitor.
- 6 fresh first sessions from 5 devices in the whole sample (top 33%); 1 more by a known visitor or on a known team device
  left out. None started in this window. The most common end is level 1, unfinished (2 of 6); 4 of 6 played one run and
  left, and 3 of 6 lasted under 30 s.
- All six are from before the menu changed (PRs 764 and 939), so they do not describe today's opening. The 2026-12-22
  entry says what to do about that when the count reaches 10.
- Confusion: 12 piled-up taps (78 in the previous window); all 3 sessions opened help, the rules or a lesson.
- Pacing: median gap between play events 32.6 s (37.5 s in the previous window).
- Change: none. Enough sample would be 10 fresh first sessions on the current opening from 5 or more devices, with no
  device over 30%. Balance is outside this procedure.

### fox: no change, sample too small

- 214 runs in 17 sessions; 4 browsers (top 54% and 44%), 4 device signatures. 116 of 214 runs are by a known visitor.
- 2 fresh first sessions from 2 devices (top 50%), the same two as on 2026-12-22. Both played one run and left.
- Confusion: 265 piled-up taps and 494 presses with no click after; 9 of 17 sessions opened help. Two browsers hold 98%
  of runs, so these describe two players at most.
- Settings: `windows` was set to hard, off its default, in both browsers that changed it. Too few to move a default.
- Pacing: first play event after 30.3 s.
- Change: none. Enough sample would be 8 more fresh first sessions and 3 more devices, with no device over 30%.

### Other games (all below the rule; not changed)

- **kitchen**: 4 runs, 6 fresh first sessions from 4 devices (top 50%), all with no final record.
- **alibi**, **ducklings**, **borrowed**, **duel** and **exile**: 4 fresh first sessions each, from 2 or 3 devices.
- **fixit**, **grapevine**, **harvest** and **crumbwar**: 3 each, from 2 devices.
- **vine**, **sling** and **night-rubbing**: 2 each, from 2 devices. **night-splitlight**: 2 from 1 device.
- 16 more games: 1 each. The most played are **night-saltplate** (26 runs) and **wild-pour** (20).
- **defence**, **fox-late**, **fox-moon** and **hillfall**: no fresh first session.

Each of these needs 10 fresh first sessions from 5 or more devices, with no device over 30%.

The story games table shows 95 sessions in 9 games, almost one browser per session, and 1 known visitor (90 sessions on
2026-12-22). The caution in the 2026-12-17 entry still applies: it says nothing about outside players.

The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing in this report needs a
new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-26 (0.0 MB) of 16728 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-22 (window 2026-12-09 to 2026-12-22, previous 2026-11-25 to 2026-12-08)

Run started by hand on an even day, so there was no cloud report for today. `games-retune` `status.json` was from its
last scheduled day, 2026-12-21: ok, no error, 23 s, 16,897 index rows, 37 games, 0 with enough sample. The report was built
on the Mac: `node scripts/retune-report.mjs --all --days=14`, exit 0, 30 min, 16,964 index rows since 2026-11-15,
401 records downloaded. The Mac had 51 GB free at the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. This is the first log entry since the sample adds up over all
recorded play instead of 14 days, so the fresh first session counts are higher than on 2026-12-19 with no rise in play.
Nothing changed, so the phone check, the browser check and `bots.mjs` did not run, and there is no live page to confirm.

### lantern: frozen, no change

- 10 runs in 5 sessions (212 in 21 in the previous window); 4 browsers (top 50% of runs), 4 device signatures. 2 of 10
  runs are by a known visitor.
- 18 fresh first sessions from 11 devices in the whole sample; one device holds 33%, over the 30% limit. The most common
  end is endless night 0 on the bank (4 of 18); 11 of 18 played one run and left, and 11 of 18 lasted under 30 s.
- Confusion: 0 piled-up taps (121 in the previous window); 1 of 5 sessions was over within 10 s.
- Pacing: first press after 1.4 s, first play event after 7.3 s (fresh first sessions).
- Change: none. Frozen for the stranger playtest. The sample also fails the rule, on the device share only.

### ant-promotion: no change, sample too small

- 13 runs in 3 sessions (35 in 10 in the previous window); 3 browsers (top 69%), 3 device signatures. 9 of 13 runs are by
  a known visitor.
- 6 fresh first sessions from 5 devices in the whole sample (top 33%); 1 more by a known visitor or on a known team device
  left out. None started in this window. The most common end is level 1, unfinished (2 of 6); 4 of 6 played one run and
  left, and 3 of 6 lasted under 30 s.
- **These six do not describe today's opening.** All are from the weeks starting 2026-11-23 and 2026-11-30. The menu was
  regrouped on 2026-12-05 (PR 764), and a title scene and a simpler menu followed on 2026-12-15 (PR 939). When the count
  reaches 10, leave these out before tuning the first minute, or set `sampleFrom` to 2026-12-16. It is not set in this
  pass: the sample fails the rule either way.
- Confusion: 12 piled-up taps (78 in the previous window); all 3 sessions opened Learn or the rules.
- Pacing: median gap between play events 32.6 s (37.5 s in the previous window).
- Change: none. Enough sample would be 10 fresh first sessions on the current opening from 5 or more devices, with no
  device over 30%. Balance is outside this procedure.

### fox: no change, sample too small

- 212 runs in 17 sessions; 4 browsers (top 55% and 44%), 4 device signatures. 116 of 212 runs are by a known visitor.
- 2 fresh first sessions from 2 devices (top 50%), the same two as on 2026-12-19. Both played one run and left.
- Confusion: 260 piled-up taps and 445 presses with no click after; 9 of 17 sessions opened help. Two browsers hold 99%
  of runs, so these describe two players at most.
- Settings: `windows` was set to hard, off its default, in both browsers that changed it. Too few to move a default.
- Pacing: first play event after 30.3 s.
- Change: none. Enough sample would be 8 more fresh first sessions and 3 more devices, with no device over 30%.

### Other games (all below the rule; not changed)

- **kitchen**: 4 runs, 6 fresh first sessions from 4 devices (top 50%), all from the week starting 2026-11-23 and all
  with no final record.
- **alibi**, **ducklings**, **borrowed**, **duel** and **exile**: 4 fresh first sessions each, from 2 or 3 devices.
- **fixit**, **grapevine**, **harvest** and **crumbwar**: 3 each, from 2 devices.
- **vine**, **sling** and **night-rubbing**: 2 each, from 2 devices. **night-splitlight**: 2 from 1 device.
- 16 more games: 1 each. The most played are **night-saltplate** (26 runs) and **wild-pour** (20).
- **defence**, **fox-late**, **fox-moon** and **hillfall**: no fresh first session.

Each of these needs 10 fresh first sessions from 5 or more devices, with no device over 30%.

The story games table shows 90 sessions in 9 games, almost one browser per session, and 1 known visitor (85 sessions on
2026-12-19). The caution in the 2026-12-17 entry still applies: it says nothing about outside players.

The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing in this report needs a
new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-25 (0.0 MB) of 16728 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-19 (window 2026-12-06 to 2026-12-19, previous 2026-11-22 to 2026-12-05)

Started from the cloud report. `games-retune` `status.json`: ok, started 09:23 UTC on its schedule, 154 s, 16,888 index
rows since 2026-11-15, 1,682 runs downloaded, 37 games, 0 with enough sample. No local rebuild. The Mac had 17 GB free
at the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. The largest sample in any game is 2 fresh first sessions from
2 devices, the same as on 2026-12-17. Nothing changed, so the phone check, the browser check and `bots.mjs` did not run,
and there is no live page to confirm.

### lantern: frozen, no change

- 54 runs in 6 sessions; 4 browsers (top 91% of runs), 4 device signatures. 2 of 54 runs are by a known visitor.
- 2 fresh first sessions from 2 devices (top 50%), down from 16 from 9 devices in the previous window. Both ended on
  night 1, one in the dark and one with no final record; 1 of 2 played one run and left.
- Confusion: 35 piled-up taps (86 in the previous window) and 16 restarts within 2 min after a run under 15 s (167);
  1 of 6 sessions was over within 10 s. One browser holds 91% of runs, so these describe one player.
- Pacing: first press after 1.2 s (1.5 s in the previous window).
- Change: none. Frozen for the stranger playtest. The sample also fails the rule.

### ant-promotion: no change, sample too small

- 26 runs in 4 sessions; 4 browsers (top 50%), 3 device signatures. 9 of 26 runs are by a known visitor.
- 0 fresh first sessions (6 from 5 devices in the previous window); 1 by a known visitor or on a known team device left
  out. So there is no drop-off point to report.
- Confusion: 59 piled-up taps (31 in the previous window), not traced again since the 2026-12-07 pass; all 4 sessions
  opened Learn or the rules.
- Pacing: median gap between play events 37.5 s (28.3 s in the previous window).
- Change: none. Enough sample would be 10 fresh first sessions from 5 or more devices, with no device over 30%. Balance
  is outside this procedure.

### fox: no change, sample too small

- 214 runs in 17 sessions; 4 browsers (top 54% and 44%), 4 device signatures. 116 of 214 runs are by a known visitor.
  That is one run more than on 2026-12-17.
- 2 fresh first sessions from 2 devices (top 50%). Both played one run and left; one ended with "leave" and one had no
  final record.
- Confusion: 265 piled-up taps and 494 presses with no click after; 9 of 17 sessions opened help. Two browsers hold 98%
  of runs, so these describe two players at most.
- Settings: `windows` was set to hard, off its default, in both browsers that changed it. Too few to move a default.
- Pacing: first play event after 30.3 s.
- Change: none. Enough sample would be 8 more fresh first sessions and 3 more devices, with no device over 30%.

### Other games (all below the rule; not changed)

- **night-splitlight**: 14 runs, 2 fresh first sessions from 1 device.
- 26 more games: 1 fresh first session each. The most played are **night-saltplate** (26 runs), **wild-pour** (20) and
  **alibi** (14).
- 7 more games, **kitchen** (4 runs) and **defence** (2) among them: no fresh first session.

Each of these needs 10 fresh first sessions from 5 or more devices.

The story games table shows 85 sessions in 9 games, almost one browser per session, and 1 known visitor (83 sessions on
2026-12-17). The caution in the 2026-12-17 entry still applies: most of them look like test browsers without the agent
label, so the table says nothing about outside players.

The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing in this report needs a
new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-22 (0.0 MB) of 9559 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-17 (window 2026-12-04 to 2026-12-17, previous 2026-11-20 to 2026-12-03)

Started from the cloud report. `games-retune` `status.json`: ok, started 09:23 UTC on its schedule, 109 s, 16,662 index
rows since 2026-11-15, 1,951 runs downloaded, 37 games, 0 with enough sample. No local rebuild. The Mac had 29 GB free
at the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. The largest sample in any game is 2 fresh first sessions from
2 devices. Nothing changed, so the phone check, the browser check and `bots.mjs` did not run, and there is no live page
to confirm.

### lantern: frozen, no change

- 182 runs in 10 sessions; 5 browsers (top 97% of runs), 5 device signatures.
- 2 fresh first sessions from 2 devices (top 50%). Both ended on night 1, one at dawn and one with no final record; 1 of
  2 played one run and left.
- Confusion: 128 restarts within 2 min after a run under 15 s (69 in the previous window); 1 of 10 sessions was over
  within 10 s. With 97% of runs in one browser, these describe one player.
- Pacing: first press after 1.0 s (1.5 s in the previous window).
- Change: none. Frozen for the stranger playtest. The sample also fails the rule.

### ant-promotion: no change, sample too small

- 35 runs in 6 sessions; 5 browsers (top 37%), 4 device signatures. 9 of 35 runs are by a known visitor.
- 1 fresh first session from 1 device; 1 more by a known visitor or on a known team device left out. It ended at level 1
  with no final record, after 5 to 15 min.
- Confusion: 62 piled-up taps (28 in the previous window); the 2026-12-07 pass traced earlier ones to the skill button
  during its cooldown. These were not traced again. 4 of 6 sessions opened Learn or the rules.
- Pacing: median gap between play events 37.4 s (23.7 s in the previous window).
- Change: none. Enough sample would be 9 more fresh first sessions and 4 more devices, with no device over 30% (10 from
  5 or more). Balance is outside this procedure.

### fox: no change, sample too small

- 213 runs in 17 sessions; 4 browsers (top 54% and 45%), 4 device signatures. 115 of 213 runs are by a known visitor.
- 2 fresh first sessions from 2 devices (top 50%). Both played one run and left; one ended with "leave" and one had no
  final record.
- Confusion: 265 piled-up taps and 493 presses with no click after; 9 of 17 sessions opened help. Two browsers hold 99%
  of runs, so these describe two players at most.
- Settings: `windows` was set to hard, off its default, in both browsers that changed it. Too few to move a default.
- Pacing: first play event after 30.3 s.
- Change: none. Enough sample would be 8 more fresh first sessions and 3 more devices, with no device over 30%.

### Other games (all below the rule; not changed)

- **night-splitlight**: 14 runs, 2 fresh first sessions from 1 device.
- 26 more games: 1 fresh first session each. The most played are **night-saltplate** (26 runs), **wild-pour** (20) and
  **alibi** (14).
- 7 games, **kitchen** (10 runs) and **defence** (5) among them: no fresh first session.

Each of these needs 10 fresh first sessions from 5 or more devices.

### Story games table: do not read it as outside players

This is the first pass with the story games table. It shows 83 sessions in 9 games, almost one browser per session (rope
25 sessions from 24 browsers, murmur 21 from 21), and no known visitor. The index rows for 2026-12-14 to 2026-12-16 hold
the same 83 sessions: 69 have at most five records inside one minute, and 43 have a single record. Many come in bursts,
with the same two games opened in the same minute under new ids. That looks like test browsers without the agent label.
This is inferred from timing and record counts; no record was opened and the source was not traced. Until those runs
carry the label, the table's browser counts say nothing about outside players.

The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing in this report needs a
new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-20 (0.0 MB) of 9559 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-15 (window 2026-12-02 to 2026-12-15, previous 2026-11-18 to 2026-12-01)

First pass that starts from the cloud report. `games-retune` `status.json`: ok, started 11:32 UTC, 40 s, 16,043 index
rows since 2026-11-15, 1,678 runs downloaded, 39 games, 0 with enough sample. The scheduled 09:23 UTC run was killed at
the 15-minute limit; this report is from the one-off run after the fix (PR 956). No local rebuild. The Mac had 31 GB free
at the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. The largest sample in any game is 2 fresh first sessions, and
no game has more than 2 devices. Nothing changed, so the phone check, the browser check and `bots.mjs` did not run, and
there is no live page to confirm.

Three notes on reading this report:

- **Index rows went from 5,778 to 16,043 in two days. That is not a rise in play.** The index for 2026-12-15 alone held
  10,015 rows when this pass read it (later than the report did): 6,519 are saves, 3,800 are tagged as agent runs, and
  most belong to the story games. The four days before held 76 to 361 rows each.
- The report was made before known visitors were marked (PRs 962 and 968, merged after 13:00 UTC). The next cloud report
  leaves those browsers out and adds the story games table, so its counts can fall with no change in play.
- **Correction** to the 2026-12-11 and 2026-12-13 entries: they said that today's pass would be the first whose two
  windows both postdate the press event (recorder, about 2026-11-30). It is not. Today's previous window starts on
  2026-11-18, and its "button presses with no click after" count is 0 in all 39 games. So the
  event is absent through 2026-12-01, and the first such pass is 2026-12-29, when the previous window starts on
  2026-12-02.

### lantern: frozen, no change

- 195 runs in 10 sessions; 5 browsers (top 90% of runs), 5 device signatures.
- 2 fresh first sessions from 2 devices (top 50%), down from 8 on 2026-12-13. 1 of 2 played one run and left. Both ended
  on night 1, one at dawn and one with no final record.
- Confusion: 128 restarts within 2 min after a run under 15 s (69 in the previous window); 1 of 10 sessions was over
  within 10 s.
- Pacing: first press after 1.0 s; first play event: no value this window.
- Change: none. Frozen for the stranger playtest. The sample also fails the rule.

### ant-promotion: no change, sample too small

- 26 runs in 5 sessions; 4 browsers (top 50%), 4 device signatures.
- 1 fresh first session from 1 device; 1 more on a known team device left out. It ended at level 1 with no final record,
  after 5 to 15 min.
- Confusion: 50 piled-up taps (28 in the previous window), the same count as on 2026-12-13; the 2026-12-07 pass traced
  them to the skill button during its cooldown. 3 of 5 sessions opened Learn or the rules.
- Pacing: median gap between play events 37.5 s (23.7 s in the previous window).
- Change: none. Enough sample would be 9 more fresh first sessions and 4 more devices, with no device over 30% (10 from
  5 or more). The skill-button taps stay a lead for the first pass with enough sample. Balance is outside this procedure.

### fox: no change, sample too small

- 98 runs in 12 sessions; 3 browsers (top 97%), 4 device signatures.
- 2 fresh first sessions from 2 devices (top 50%). Both played one run and left; one ended with "leave" and one
  had no final record.
- Confusion: 238 piled-up taps and 390 presses with no click after; 6 of 12 sessions opened help. With 97% of runs in one
  browser, these describe one player.
- Pacing: first play event after 30.3 s.
- Change: none. Enough sample would be 8 more fresh first sessions and 3 more devices, with no device over 30%. The taps
  are a lead to trace then.

### Other games (all below the rule; not changed)

- **night-splitlight**: 14 runs, 2 fresh first sessions from 1 device.
- 26 more games: 1 fresh first session each. The most played are **vine** (46 runs), **night-saltplate** (26) and
  **wild-pour** (24).
- 9 games, **kitchen** (9 runs) and **defence** (8) among them: no fresh first session.

Each of these needs 10 fresh first sessions from 5 or more devices. The stranger playtest (Route A) is still what would
make a game readable. No bead filed: nothing in this report needs a new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-18 (0.0 MB) of 9559 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-13 (window 2026-11-30 to 2026-12-13, previous 2026-11-16 to 2026-11-29)

`node scripts/retune-report.mjs --all --days=14`, exit 0, 47 s (5,778 index rows since 2026-11-15, 185 records
downloaded now). The human-framework checkout on the Mac still has no `node_modules`, so the run used
`LAB_WRANGLER="fnm exec --using=26.12.0 -- npx --yes wrangler"`, as on 2026-12-09 and 2026-12-11. The Mac had 32 GB
free at the start. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. The largest unfrozen sample is 2 fresh first sessions from
2 devices (ant-promotion). Nothing changed, so the phone check, the browser check and `bots.mjs` did not run, and there
is no live page to confirm.

The previous window still ends before about 2026-11-30, when the press event behind "button presses with no click
after" reached the recorder (lab-fsf). Its 0 in the previous column is still not a baseline. The pass on 2026-12-15
is the first whose two windows both postdate it.

### lantern: frozen, no change

- 202 runs in 16 sessions; 11 browsers (top 87% of runs), 9 device signatures.
- 8 fresh first sessions from 6 devices (top 38%). 6 of 8 played one run and left, and 5 of 8 lasted under 30 s. They
  ended on "endless night 0" on a rock (3) or a bank (2), and on night 1 (3).
- Confusion: 128 restarts within 2 min after a run under 15 s (69 in the previous window); 5 of 16 sessions were over
  within 10 s.
- Pacing: first play event after 3.2 s.
- Change: none. Frozen for the stranger playtest. The sample also fails the rule (8 sessions, top device 38%).

### ant-promotion: no change, sample too small

- 27 runs in 6 sessions; 5 browsers (top 48%), 5 device signatures.
- 2 fresh first sessions from 2 devices (top 50%); 1 more on a known team device left out. Both ended at level 1 with
  no final record; 1 of 2 played one run and left.
- Confusion: 50 piled-up taps (28 in the previous window); the 2026-12-07 pass traced them to the skill button during
  its cooldown. 3 of 6 sessions opened Learn or the rules.
- Pacing: median gap between play events 37.5 s (23.7 s in the previous window); first play event in a fresh first
  session: no value this window.
- Change: none. Enough sample would be 8 more fresh first sessions and 3 more devices, with no device over 30% (10
  from 5 or more). The skill-button taps stay a lead for the first pass with enough sample. Balance is outside this
  procedure.

### Other games (all below the rule; not changed)

- **fox**: 20 runs, 1 fresh first session.
- **intern**, **intern-lamp**, **intern-shadow**, **intern-water**: 8, 3, 2 and 2 runs, 1 fresh first session each.
- **vine** (36 runs), **pair** (10), **kitchen** (9), **defence** (8) and 15 more games: no fresh first session.

Fresh first sessions keep falling as the window moves past the first days of December (ant-promotion 4 to 2, kitchen
2 to 0). The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing in this
report needs a new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-16 (0.0 MB) of 9559 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-11 (window 2026-11-28 to 2026-12-11, previous 2026-11-14 to 2026-11-27)

`node scripts/retune-report.mjs --all --days=14`, exit 0, 28 s (5,590 index rows since 2026-11-15, 85 records
downloaded now). As on 2026-12-09, the human-framework checkout on the Mac still has no `node_modules`, so the run used
`LAB_WRANGLER="fnm exec --using=26.12.0 -- npx --yes wrangler"`. The Mac had 14 GB free at the start, below the 15 GB
line. No earlier retune worktree was left to remove.

**Result: no change in any game.** No game meets the rule. The largest unfrozen sample is 4 fresh first sessions from
4 devices (ant-promotion). No game other than the frozen lantern has more than 2. Nothing changed, so the phone check,
the browser check and `bots.mjs` did not run, and there is no live page to confirm.

Every game's "button presses with no click after" count is 0 in the previous window. That is most likely because the
press event the counter reads was added to the recorder on about 2026-11-30 (lab-fsf), not because players changed.
This is unconfirmed. Do not read the jump as a rise until both windows postdate that date (from the pass on 2026-12-15).

### lantern: frozen, no change

- 215 runs in 20 sessions; 14 browsers (top 82% of runs), 11 device signatures.
- 9 fresh first sessions from 7 devices (top 33%); 1 more on a known team device left out. 6 of 9 played one run and
  left, and 5 of 9 lasted under 30 s. They ended on "endless night 0" on a rock (3) or a bank (2), and on night 1 or
  duet night 1 (4).
- Confusion: 130 restarts within 2 min after a run under 15 s (67 in the previous window); 6 of 20 sessions were over
  within 10 s.
- Pacing: first play event after 3.2 s.
- Change: none. Frozen for the stranger playtest. The sample also fails the rule (9 sessions, top device 33%).

### ant-promotion: no change, sample too small

- 31 runs in 9 sessions; 8 browsers (top 42%), 7 device signatures.
- 4 fresh first sessions from 4 devices (top 25%); 1 more on a known team device left out. 3 of 4 played one run and
  left. They ended at level 1 with no final record (2), at level 1 by going to the menu (1), and by dying at level 7 (1).
- Confusion: 78 piled-up taps (0 in the previous window), the same count as on 2026-12-09; the 2026-12-07 pass traced
  them to the skill button during its cooldown. 4 of 9 sessions opened Learn or the rules.
- Pacing: first play event after 11.7 s.
- Change: none. Enough sample would be 6 more fresh first sessions and 1 more device, with no device over 30% (10 from
  5 or more). The skill-button taps stay a lead for the first pass with enough sample. Balance is outside this procedure.

### Other games (all below the rule; not changed)

- **kitchen**: 25 runs, 2 fresh first sessions from 2 devices (top 50%), both ended in a run with no final record. 11
  piled-up taps; 3 runs quit within 10 s. 3 browsers changed settings; pace was off its default for 2 and five other
  settings for 1 each. That is too few to move a default.
- **alibi**: 21 runs, 2 fresh first sessions from 2 devices.
- **exile**: 4 runs, 1 fresh first session. Out of scope for this pass in any case.
- 23 more games: 1 fresh first session or none each.

Fresh first sessions fell from the previous pass (kitchen 6 to 2, cinderhill 3 to 1) as the window moved past the
first days of December. The stranger playtest (Route A) is still what would make a game readable. No bead filed: nothing
in this report needs a new owner decision.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-14 (0.0 MB) of 9372 under ~/lab-mine; oldest
record day 2026-10-19". Nothing to apply.

## 2026-12-09 (window 2026-11-26 to 2026-12-09, previous 2026-11-12 to 2026-11-25)

`node scripts/retune-report.mjs --all --days=14`, exit 0, 2 min 46 s (5,401 index rows since 2026-11-15, 278 records
downloaded now). The first try stopped with "Wrangler is not signed in". Wrangler was signed in. The cause was that the
human-framework checkout on the Mac had no `node_modules`, so the default command `pnpm exec wrangler` refused to run
("Run pnpm install"). The run used `LAB_WRANGLER="fnm exec --using=26.12.0 -- npx --yes wrangler"` instead, which left
that checkout unchanged. The next pass can do the same, or run `pnpm install` there first. The cloud run made its first
report on its own schedule today (09:23 UTC, `status.json` ok, 5,401 rows, 32 games, 0 with enough sample), and its
numbers match this report. The Mac's free disk was 8.2 GB at the start, below the 15 GB line. No earlier retune worktree
was left to remove.

**Result: no change in any game.** No game meets the rule. The largest sample is 6 fresh first sessions (kitchen), and
no game has 5 devices.

### lantern: frozen, no change

- 212 runs in 21 sessions; 14 browsers (top 81% of runs), 10 device signatures.
- 9 fresh first sessions from 7 devices (top 33%); 1 more on a known team device left out. 6 of 9 played one run and
  left, and 5 of 9 lasted under 30 s. They ended on "endless night 0" on a rock (3) or a bank (2), and on night 1 (4).
- Confusion: 129 restarts within 2 min after a run under 15 s; 8 of 21 sessions were over within 10 s.
- Pacing: first play event after 3.2 s (12.8 s in the previous window).
- Change: none. Frozen for the stranger playtest. The sample also fails the rule (9 sessions, top device 33%).

### ant-promotion: no change, sample too small

- 31 runs in 9 sessions; 9 browsers (top 42%), 6 device signatures.
- 4 fresh first sessions from 4 devices (top 25%); 1 more on a known team device left out. 3 of 4 played one run and
  left. They ended at level 1 with no final record (2), at level 1 by going to the menu (1), and by dying at level 7 (1).
- Confusion: 78 piled-up taps and 312 presses with no click after (0 and 0 in the previous window). 3 of 9 sessions
  opened Learn or the rules. The 2026-12-07 pass found the piled-up taps all on the skill button during its cooldown.
- Pacing: first play event after 11.7 s.
- Change: none. Enough sample would be 6 more fresh first sessions and 1 more device, with no device over 30% (10 from
  5 or more). Balance is still "not settled" and is outside this procedure. `bots.mjs 10 12` was not run, because nothing
  changed.

### Other games (all below the rule; not changed)

- **kitchen**: 62 runs, 6 fresh first sessions from 4 devices (top 50%). All 6 ended in a run with no final record, and
  4 lasted over 5 min. 28 piled-up taps; 6 runs quit within 10 s.
- **cinderhill**: 30 runs, 3 fresh first sessions from 2 devices (top 67%). All 3 played one run and left.
- **exile**: 13 runs, 3 fresh first sessions from 2 devices (top 67%). All 3 played one run and left. Out of scope for
  this pass in any case.
- 27 more games: 2 fresh first sessions or fewer each, from 2 devices or fewer.

What would make these readable is still strangers: about 10 fresh first sessions from 5 devices per game in 14 days.
That is the job of the stranger playtest (Route A), not of this pass.

Cache prune: "would delete 0 raw record file(s) dated before 2026-06-12 of 9284; oldest record day 2026-10-19".
Nothing to apply.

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
