# The bite · job 3 · 0.1.0

Adam accepts the feel by playing. This folder supplies one job and an isolated demo. The coordinator owns the host, real browser checks and release.

## Acceptance before tuning

- Run the unchanged ../../contract.mjs bite and local check.mjs on pinned Node. Exercise the required 60 Hz inputs in learn, take, production and trick. A take lasts about 150 active seconds. A full production lasts 120–300 seconds.
- A hand that reacts in 600 ms with 10 px noise clears learn, scores at least 35 on a first take and improves on the suggested change. A hand reacting in 250 ms with 6 px noise scores 65–80. Careful scores at least 90. Still, repeating a gesture and pressing once a second fail. Test one absent action at a time, plus a memorised handle path against a changed set.
- The first drag, downward stroke and lift must all wait in the lesson. Verify the actual catch, final bite, immediate bank, doubled pot, loss, carried position, interruption, reload, damaged recording and the helper's drawn motion. Exercise both looks at the five requested sizes with command spies. A person still has to test comprehension, pixels, fingers, mouse and sound.

## Decisions and interface

- Follow the job brief where it differs from the 2026-12-11 plan sections 1, 3 and 4. The company plays to sixty in a travelling tent. Drag the jaw into the ring. Follow it down. Lift to close. The final bite lights up the pocket and reveals the sleeping moon behind the teeth. I chose one lift instead of a separate tilt control. The production risk comes from the same movement.
- I built the rules, art direction, rendering, demo and tests using GPT-6. A read-only reviewer checked the rules. All figures come from the host cast. The awning, platform, cut scraps, seam and cue marks are local scenery. No additional cast figure needs lifting. Look A uses paper and rods. B uses the cast's softened sprites, cooler cloth, light spill and a larger moon away from the cloth. Both use Canvas 2D. B does not require WebGL. Reduced motion keeps the aiming cues, removes idle wing motion and the star burst, and simplifies the close and tear.
- The lesson has three weights. On the first paper the bird waits for alignment, the downward cue waits for motion from the starting grip, and the filled ring waits for a lift. The next two run at lesson speed. Each new drop across modes waits for a grip. Catching the last of three increasing weights without losing any earns a trick band. Bands two and three start at 70% and 90% quality.
- A take has six phrases of five drops. The last is central and heavy. Standard at seed 12 takes 154.05 active seconds. Set and inheritance stay fixed on retry. The release time varies with the prior moon release, limited to ±24 ticks. Bird width changes the flight and the landing position. Both accept a prior v1 take through summary() or its summary directly. Missing inputs use zero release offset and ordinary spread.
- Use normalized canvas x and y. The grip starts at view().grip. Hold down to reach and follow the downward arrows. The ring starts following 27 ticks before contact. The moon arrives on the bird's thread at a fixed depth. Its trajectory ends at zero horizontal speed and the weight's vertical speed. Softness measures relative velocity over 8 and 18 ticks. A small sideways allowance absorbs finger noise. Placement uses both distances from the pocket. Close uses the lift error against the filled ring. A miss zeros all three for that paper. Use shared quality() only. Passing requires 21 of 30, the last bite and quality ≥35%. A scored miss is still replayable.
- Never close in the first 200 ms of carrying the moon. On set 1 the standard close allows 333–500 ms early depending on weight and 767 ms late. Set 40 cuts late allowance to 517 ms. With zero bias and hypothetical 180 ms normal timing error, kit hitChance gives 96.8–99.7% inside set 1's time interval alone. This excludes placement and softness. No human timing data informed that estimate.
- On a late lift, the demo suggests starting at the small star on the dial, 18 ticks before it fills. The tipped bot changes just that trigger. Delay and noise stay fixed. The 250 and 600 ms bots respond after 15 and 36 ticks to the visible cues. Noise is sinusoidal, with 6 or 10 CSS px peak error per axis on a 390 × 600 reference cloth. The expert anticipates the filled ring. The retry bot is the noisier first attempt required by the contract.
- In production a catch doubles a starting stake of 1. The first bank pays 2. Banking transfers the whole pot once. A tear, spill or miss pays zero and ends play. Full completion banks automatically. Geometric doubling stops at 19 catches (524,288), below the host limit of 1,000,000 in ../../sim.js. No production replaces a 30-drop take. The pot is visible while the next height, direction and weight are still. The travelling rod winds back up slowly. A fine line shows the pull when the grip gets ahead. A deep catch gives less time to rise on the next drop. Bank with step({key:'bank'}) only while view().bank is true.
- Set 1 uses a fixed board, direct flight, one descending star and a low stop. Set 10 slides the board under the rod, bows the flight, gives two descending stars and raises the stop. Set 40 reverses the board, bends back across the flight, adds three false scraps and shortens downward travel further. The loft narrows the stage. The square adds drift. kit/curve.js supplies the tolerance gradient and the geometric pot.
- The v1 path records x, y, grip, jaw x and jaw y at every active tick. Coordinates are integers in ten-thousandths of the cloth. Start, drop, catch and close anchor each paper. Lift events keep their signed offsets against close. Style reports mean reach in ticks before or after release, signed side bias and give in cloth heights. The smaller helper hand repeats the input through retime() and the new board physics. No score feeds the controls. unpack() regenerates all samples and scores before replay. Checkpoints regenerate the pot from inputs, discard pointer identity and regrip without closing. A helper never returns a replacement take.
- The host already discovers job 3 via ../index.js. Pass prior takes as inherit.moon and inherit.bird. Use the host's unlocked makeSound() object. A release rustles, a weight gives a pitched cue, the catch knocks and the last bite answers. The host owns lab('fox') and fox:run:v1. Keep the campaign and public lab out of the standalone demo. Use fox:bite:demo:v1 for the kit save and separate fox:bite:demo settings keys. The demo starts in Learn, defaults to paper, sound on, system motion and standard pace. Its mode menu exposes sets 1, 10 and 40 in production and replay. The last scored take, including a failed one, is retained for replay.
- The demo uses direct mouse aim and relative touch from the last grip. Hold Space or Enter, steer with arrows, release to close. Tab to Bank. The host should use a fine vertical step near contact. The demo uses 0.0034 per tick while view().cue is 'down' and 0.009 otherwise. A sustained generic 0.015 step is too fast for the light moon. The host can use instruction(view) and words.tips[result.tip] from text.js.

## Evidence · 2026-12-11

Run from the repository root with Node 26.12.0.

    node experiments/fox/contract.mjs bite
    node experiments/fox/jobs/bite/check.mjs
    node experiments/fox/jobs/bite/bots.mjs

The unmodified contract and job checks pass. check.mjs includes the bot table and demo-check.mjs. The tests cover all three wait points, real path validation, changed-set replay, the three isolated parts, a memorised input sequence, recovery and banking. The same delayed pull after a catch at y=0.66 succeeds and after y=0.795 tears the paper. A fast sideways sweep cannot earn softness. A first missed lift followed by 29 catches now reloads and replays. Losing focus during a close no longer strands it. Fake mouse and touch events run the whole lesson. Keyboard events clear the first paper, finish a failed take, retry and replay. Both looks issue finite drawing commands at all five requested sizes.

| Script, seed 12 | Take / 100 | Catches | Bank | Trick band |
| --- | ---: | ---: | ---: | ---: |
| careful | 98 | 30 | 524288 | 3 |
| sloppy | 20 | 18 | 0 | 0 |
| retry | 77 | 30 | 524288 | 2 |
| human250 | 79 | 30 | 524288 | 2 |
| slow600 | 42 | 28 | 0 | 1 |
| same hand, small star | 58 | 28 | 0 | 1 |
| still | 0 | 0 | 0 | 0 |
| repeat | 16 | 9 | 0 | 0 |
| primary | 0 | 0 | 0 | 0 |

Seeds 0–99 passed the delayed-hand score checks and slow lesson. A Node run via the host roster passed the actual careful Moon and Bird recordings into Bite. Moon released 6 ticks late and bird width was 0.6537. Bite took 157.05 seconds and scored 98. The coordinator still needs to play /fox/jobs/bite/demo.html at 320×568, 390×844, 414×725, 1280×720 and 1222×883. Check the jaw alignment, finger visibility, sound timing, both looks, host steering and campaign recording. No browser, device, human trial, network, phone suite, repository suite or deployment ran here.
