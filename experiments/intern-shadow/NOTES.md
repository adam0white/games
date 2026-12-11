# The Fox Ate the Moon · 0.3.2

Cancelling a perch drag resumes the take at the frame where it was grabbed. Settings follows system Motion changes until the player chooses a value.

## Round 4 · 0.3.1

A third first-time player at 414×725 missed four of six paw grabs. The paw now waits in place. Every draggable uses the nearest grip within 48 CSS pixels. Pass and Catch each show a 1.2-second closing ring followed by a 1.1-second release window at normal speed. The audition marks the destination with a bright star and shows a dotted guide until the first drag of each prop. Tapping a locked control shakes it and flashes the missing duet cues. Reduced motion uses a highlight for the shake.

The Node bot pinned both cues on its first attempts in 720/720 trials across four taught flights, both crossing directions, timing offsets through ±400 ms and independent position offsets through ±0.12 on each axis. A Node probe exercised the pointer and locked-control handlers at a 414-pixel stage width. Hand feel on a phone awaits play.

## Round 3 · 0.3.0

The second first-time player finished 0.2.0 in 8.5 minutes at 414×725. Pass retries took 1.5 minutes. Adam accepts this round by playing it.

The lit part of the taught flight shows both transfer windows. The dotted Pass ring leads Mina into the exchange. The third miss slows the rehearsal to two-thirds speed until the pass succeeds. This assistance lives in memory for the current visit. The caller sets Take on the producer’s new sheet. The producer sets Pass and Catch. Tickets pause while a cue needs work. The duet and audience cut run in 2.7 seconds each and accept a stage tap to skip.

| Node bot | Result |
| --- | --- |
| Pass on first release | 313/360. Worst crossing 78%. Four taught curves, both directions, five timing errors through ±250 ms, and independent x/y offsets through ±0.1. The bot locks its aim at the visible ghost when the pulse starts. |
| Signing through Bow | 11 meaningful stage touches in 65.7 s. The least in any consecutive 60 s was 10. The careful bot allows 4.8 s per placement, watches the producer handoff and the cut, and counts only newly pinned cues or repaired faults. |

`node experiments/intern-shadow/check.mjs` covers ordered input, misses, speed, cue markers, ticket holds, skip outcomes and old saves. The Pass, producer gate and locked Catch checks each failed against 0.2.0 before implementation. `node experiments/intern-shadow/bots.mjs` reproduces the table. The recording notice occupies the same slot on first play and reload. The header holds toasts. The phone strip scrolls. The desktop panel shows the cue sheet and house. Phone pixels, sound and first-time human pacing await play.

## Round 2 · 0.2.0

A first-time player’s 414×725 playthrough of 0.1.0 took 16 minutes, including eight minutes waiting.

Signing one duet opens the finale. Each completed glove entrance admits four people. Each completed signed duet admits eight. The foreground and closed-page calculations count the same performance boundaries. The seats are cumulative admissions. The signature and seat totals survive a 0.1.0 reload.

The player takes a swinging prop, passes it between two moving grips and taps the receiving glove as Mina flies through its hoop. Each completed cue locks. Reopen edits one selected cue. Two skippable 2.8-second rod passes name the Duet director and Producer. Both helpers keep performing under the stage.

| Node operator, seed 173 | End | Inputs | First tries |
| --- | ---: | ---: | ---: |
| Careful | 148.6 s | 49 | 19/20 |
| Sloppy | 179.1 s | 59 | 12/20 |
| Fast | 43.8 s | 36 | 18/19 |

The careful operator repaired nine distinct stage faults in 32.8 seconds after the checkpoint. It budgets 3.2 seconds per finale placement and 0.8 seconds per desk action. Its longest forced interval was 5.4 seconds. The longest closed catch window was 3.213 seconds. Swift Mina needs zero extra wing adjustments or one sail adjustment. Lofted Mina needs two or one, respectively. Each cost requires a successful projected cut.

Six new regression checks failed first on 0.1.0. Node passed 28 checks and 16 bot rows. Read-only Node pointer walkthroughs reached the bow with both masks at four cloth sizes. The coordinator owns rendered layout, sound, recording, network and phone acceptance. All local imports resolved. The missing implicit favicon was inferred from the static host.

```sh
node experiments/intern-shadow/check.mjs
node experiments/intern-shadow/bots.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

Open `/intern-shadow/` at 320×568, 390×844, 414×725 and 1280×720. Reload mid-cut and repeat a Backstage tap. Check the revised grips, notice, arrivals, title changes and sound. The shared phone runner reached its HTTP listener and the sandbox denied the localhost bind. On the coordinator host run `npm run check:lane` and `node experiments/kit/check/phone.mjs`.

<details>
<summary>0.1.0 builder notes and historical pass lines</summary>

## The Fox Ate the Moon · 0.1.0

Adam accepts this direction by playing the glove handoff and the finale on his phone. The coordinator owns live integration. One builder owns all ten files.

## Pass lines written before measurement

| Probe | Pass line |
| --- | --- |
| House lights only | Starting the simulation and taking no stage action yields zero takes, seats and handoffs. |
| Obvious control | Pressing the actual primary control every second never reaches the end. |
| Sloppy operator | Run the same public actions at about 60% first-attempt spatial accuracy. Report recovery and time. |
| Careful operator | About 95% first-attempt spatial accuracy. From start through the explicit checkpoint and audience cut, 360–540 simulated seconds. Report inputs, playback and assumptions. |
| After handoff | Fewer than 8 consecutive seconds with no consequential rehearsal, booking, checkpoint or editing input available, including cut playback. |
| Teaching | Same seed, two actual takes. Both must pass on changed scenery. Their public flight positions and the least expensive finale fix must differ. Print both. |
| Production choices | Wing and sail each require fewer edits for one taught bird. A wrong wing cue drops the moon, a late sail strands the ferry. Both can be repaired. Earlier and later edits each help from an observable mistiming. |
| Learning fidelity | Preserve local deviations between pinned marks, pauses and approach on moved scenery. Three flight shapes clear twelve alternate sets each after any necessary mark adjustment. A low take must be able to clip, then pass after correction. |
| House credit | Equal elapsed time and an unchanged bill yield identical seats and fractional credit in one offline settlement or many foreground steps. No unattended role promotion. |
| Coordinator | Validate touch, sound, solo motion, rod/prop alignment and no play scroll on 320×568, 390×844, 414×725 and 1280×720. Browser and human timing remain unmeasured here. |

## Results in Node 26.12.0

| Operator or probe | Observed | Verdict |
| --- | --- | --- |
| Do nothing | One simulated day after starting. Still the bird operator with zero takes and zero seats. | Pass |
| Press the primary control | 900 one-second presses from the title stayed at the first flight. Another 180 from a trained checkpoint failed to produce a finished cut. | Pass |
| Careful | 23/24 accurate first attempts, 24/25 including retries, 108 inputs, six distinct signed bills. Handoff at 98.3 s, checkpoint at 313.6 s, end at 371.8 s. The finale occupied 58.2 s. | Pass |
| Sloppy | 11/18 accurate first attempts, 18/29 including retries, 128 inputs, four signed bills, end at 418.8 s. Failed placements were recoverable. | Pass |
| Fast comparison | 36/38 accurate attempts. A script skipping comparisons and signed projections finished in 178.2 s. It staged eleven bills. | Observed |
| Longest gap after handoff | 6.4 s. The measurement counts the whole audience projection as unavailable. On the rehearsal desk it probes two actual placements with different consequences. | Pass |
| Same producer checkpoint, seed 173 | Swift bird halfway across its flight at (0.580, 0.263), lofted bird at (0.266, 0.263). Wing/sail costs were 0/1 cue moves for swift and 2/1 for loft. Both options can premiere. | Pass |
| Earlier or later | An early release precedes the claw. A late release misses it. Either direction can also repair a ferry cue, depending on whether the sail leaves the moon too early or misses the boat. | Pass |
| Learning and recovery | 3 flight shapes × 12 rearranged booths. A low flight failed, then passed with a raised mark or a new demonstration. An inter-landmark wiggle survived refitting. A dwell changed the crossing time. | Pass |
| Attendance | One closed-page settlement and many live steps gave equal seats, fractional credit and company time. They preserved the same booking and trained flight. | Pass |

The 14 rule tests and all 14 bot rows passed. The careful operator budgets 0.8 s per command, 1.1 s per inspected duet beat, 2.4 s per grip placement and 3.3 s per recorded flight. It compares stored takes at four beats, watches each distinct signed show once, and diagnoses the imperfect finale from audience cuts. Projections occupy 166.4 s of its 371.8 s. First attempts and recovery attempts have separate deterministic error schedules. The table reports both first-try and overall spatial accuracy in the rehearsal and duet. The fast comparison scales handling and inspection time to 23%, skips optional reviews and uses the same admission clock. These timings describe those scripts. Human pacing awaits the phone play.

A Node harness exercised the page's pointer and button handlers from the title through the end with DOM, canvas, storage, audio and recorder doubles. It observed start, teaching, audition, both handoffs, checkpoint, the individual late decisions and end. A separate drawing-command exercise traversed 600 frames at four logical cloth sizes with 569,732 finite drawing calls. These are wiring checks. Pixels, sound output, real storage, live recording, browser layout and a person's experience still need a browser.

## Builder decisions

- Use one fixed opening seed for the trial comparison. The booth generator also accepts other seeds. Keep the six exhibition props in a fixed order, with new booth geometry for repeat bookings.
- Stage two glove jobs with a forgiving release radius. Keep two successful takes for comparison. A failed retake preserves the chosen take. The five-stop strip inspects the selected recording. The player decides when rehearsal is finished.
- Resample each drag to 121 equal-time positions. Keep its duration. Between perch, roof and glove, blend only landmark displacement into each position. Use the local flight tangent for wing articulation. Use the departure tempo and pauses in the entrance and finale. The five-beat duet fits the movement to the caller's score.
- Rig the changed roof and glove by dragging one fixture to its socket at a time. Let the operator project the intermediate set. Make roof contact a swept-segment check. A failed solo leaves the editable landmark, take and set in place.
- Give Mina custody of the complete glove job after her unaided solo. Signing the first key duet gives the caller custody of the paired job. A separate backlit strip keeps the glove entrance working alongside the most recently signed duet. The six prop jobs alternate offering and receiving. Later jobs add a middle cue.
- Admit one seat per 12 seconds for Mina's booth and the same increment for each signed bill. One signed duet plus 54 seats opens the producer checkpoint. The house continues to fill after that. Extra bookings accelerate admissions. Fractional seats survive reload. An interrupted projection returns to its rehearsal desk.
- Stage five finale beats. The lamp changes the fox's scale and penumbra. Mask selection changes the physical crossing and jaw-open interval. The operator physically covers the rod, edits release or sail-return time in single teeth, then places the sky hook at this bird's release point. The audience cut takes 6.4 seconds and can be interrupted. Sal raises her own hand at the bow.
- Keep the return flight on the cloth, including long endpoint holds. A viable cue transfers the moon at the actual claw crossing. The wing masks the rod with a narrower pickup. The sail widens pickup and must return after the transfer in time for the ferry.
- Default to amber, soft synthesized plucks and the device motion preference. Offer ivory, silence and a reduced-motion setting. Keep essential movement legible with stepped miniature poses. Use a local canvas, jointed silhouettes, native 44 px buttons and a single captured pointer. Keep English copy in one table and use the kit's recording notice and switch.
- Save under `intern-shadow:run:v1`. Persist completed gestures and roles. An interrupted drag discards the unfinished gesture. Use the required kit for recording, settings, audio, storage and play-surface zoom. The trial itself makes no asset or game-service requests.
- The primary Codex builder wrote the entire trial. Two read-only reviewers checked learning fidelity and cold-player access. They independently reproduced the long-hold hook defect. Both rechecked the fix, and the reachability test now requires an actual finished cut with both masks.

## Tried and dropped

The first measured slice finished at 328.2 s and one pair of flights tied on mask cost. The final cut now asks the player to cover the rod and hang the moon. Geometry determines when Mina can reach each mask. Comparing two saved flights and rigging the new booth give the operator more to do before promotion. The final gate of 54 seats let the careful script reach the checkpoint on its sixth distinct booking.

Source review also found an intact moon painted over a successful bite, a projection that jumped past the bird's actual crossing, a glove that stayed on Sal during a retake, and an offstage hook for a valid fast departure. The cut now occludes the swallow, follows the timed flight through the physical transfer, restores the glove on a new drag and fits the return to reachable sky. Appearance awaits a rendered check.

## Coordinator handoff

From the repository root, reproduce the rules, the bot table and header identity.

```sh
node experiments/intern-shadow/check.mjs
node experiments/intern-shadow/bots.mjs
cmp experiments/intern/_headers experiments/intern-shadow/_headers
```

Serve the static trial and kit with this command. Open the local trial in a test browser.

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

The local address is `http://127.0.0.1:4173/intern-shadow/`. Check 320×568, 390×844 and 414×725 with touch, then 1280×720 with a mouse. Verify the cloth occupies at least half the viewport, every actionable target has at least 44 CSS pixels of hit area, and the controls fit without page scrolling. Rehearse a low flight and a lofted one. Watch the collision, retake, changed roof, solo, second booth and the opposite mask costs. Inspect the swallow, prop transfer, sail, moon hook, sound, reduced motion and audience reaction. Reload after a handoff and return from a hidden tab. Stop the local server after testing.

The coordinator owns catalogue and recording registration. After integration run the repository checks.

```sh
npm run check:lane
node experiments/kit/check/phone.mjs
```

The general phone suite covers its registered cases. The four viewport checks above exercise this trial. Verify the staged site's recording with consent enabled and read back the version, settings, both handoffs, checkpoint, decision kinds and end. No browser, human play, live recorder, commit, PR or deployment was verified in the builder sandbox.

</details>
