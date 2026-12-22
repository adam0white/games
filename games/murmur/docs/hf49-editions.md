# Current Murmur rules

2026-12-21. New weeks use 0.16.0. Saved 0.15.0 weeks keep the 0.15.0 rules and text. A local 0.14.0 log still replays into 0.15.0, including at the second Saturday. The existing exception for 0.14.0 guests remains. See [the measurements](other-voice-0.16.md). When an interrupted migration leaves a stale packed copy, `openWeek` replays the log if it contains everything needed to continue. See the interruption test in `test/week-save.test.ts`.

The six plays in `test/edition-render.test.ts` compare the words readers see with the transcripts from e5953aab. Two of them (1000 against and 1007 quiet) also check the three Saturday fingerprints from ade826b2. The third state run (1019 first) has no transcript and stays in `test/edition.test.ts`. Run both files to check all 15 hashes. The Saturday fingerprints include the full HF history, so `test/edition-checkpoints.ts` opens the log without a packed copy.

The October call keeps each script under its own `murmur-call-<variant>-v2` key. The default at `?with=call` is `combined`. Append `&call=delivery` or `&call=collection` for the original scripts. The title opens the most recent call. See `test/call-resume.test.ts` for the original words at each step.

Decision, 2026-12-16: the owner reversed the cut below: "Keep Dilan's third week, we'll improve quality later." Edition 0.15.0 is three weeks long. The third week follows the new second week in the one story, with a tap strength of 0.6. Only lines that contradicted the second week were changed. The outcomes week stays out: it was a separate story for the same six days. A 0.14.0 week is played again from its inputs and goes on, because its two weeks play the same here.

Reversed on 2026-12-16. Decision, 2026-12-15: the story is two weeks long, as edition 0.14.0. The third week and the outcomes week (0.13.1 and 0.13.2) are removed. They repeated the first week's route with new labels, asked about the alarm every day, and nothing in them needed the first two weeks to have happened. The second week was rebuilt around one question, whether Ece can close the depot on Friday without Dilan. This replaces the campaign decision of 2026-10-29 below. The removed weeks are in git, last at commit b0ec71ae.

Trust, same edition: each evening she weighs the advice she took that day a second time (`weighed` in `src/sim/game-hf4.ts`). Good advice counts if she took it freely and the other voice had said something else. Bad advice counts however it was given. Someone who follows well is level with the other voice by the first Saturday.

Decision, 2026-12-15: the owner allowed every save to break. Dilan's week had one current edition: 0.13.0, with 0.13.1 for the third-week story and 0.13.2 for the outcomes week. (It was 0.12.0 to 0.12.2 until the weekdays of the first week were given different shapes the same day.) Editions 0.10.0 to 0.11.2 and their code are removed. 0.10.0 remains only as the name of the rules for people who travel between games. The entries below are history.

Decision, 2026-10-29: HF 4.x has one current rule set. The 0.10 handover, dinner, letter-reading and learned-morning rules apply to every fresh run. There is no rule opt-in. Older saves, imported notebooks and Murmur source chapters cannot continue. Keep their files and start a new week. The app does not replay HF3 saves.

Source projections use rules 0.10.0. Eligible people arrive through HF portable admission. Each ineligible person is skipped independently; their source head remains protected from checkpoint and fork writes. Complete current notebooks still validate their full native archives and replay. Loading does not claim latest heads. Files retain file origin.

The removed rules-397 copy, compatibility tests and fixtures only supported exact 0.9 continuation. The archival HF3 tests retain their original replay-hash pins. The current complete-state replay hash has its own fixed control; no difficulty, costs, trust or refusal tuning changed.

Campaign decision, 2026-10-29: fold the pre-existing three-week and separate-outcomes story routes into one always-on campaign. Their current 0.10.1/0.10.2 routes already use the same current rules. The chronological placement and combined pacing belong to the fiction acceptance pass, targeted 2026-11-03 with the owner. This fix removes the new-rules switch and preserves those existing story routes without changing their difficulty.
