# Exile · The Medieval Hunt

## Alder Valley 2.2.0 · 2026-12-29

**Returning to a valley?** Keep your household. Carts, ferry crossings and tows now take game time. Try **Trade → Play a shift** at a solo stall. You can change who eats first without spending your supplies.

Choose **New household** or **Host a party** for personal practice, building in stages, Dispatch ledger and assembly deliveries. In these valleys a trader can try a stall again after a price change. Earlier households keep one-step building and task pledges.

- In new households and parties, Human Framework tracks [each traveller’s practice](hf/KERNEL.md#traveller-practice). Travel, work and meals affect the person you play. **Skills** shows time spent, the benefit you have earned and what to practise next. **Hearth** and **Long winter** teach safe crossings in place of combat.
- Check the fare and arrival time before leaving. You can get off a cart on safe ground. Friends share one clock. If you leave, your ride pauses. Everyone still online must agree to sleep. An empty valley waits.
- Mark a load to track cart fares. If you’re about to cook the last fish you meant to sell, **Craft** warns you first. Recipes show possible equipment stats. **Familiarity** improves one pattern.
- After a fall, **Return to camp** calls a cart in one second. Wait up to nine seconds for a friend to help you for free.
- In **Town**, leave a job unfinished and return to the parts you fitted. In a party, someone else can fit the next part. If a friend calls a rest vote indoors, **Find bed** shows where to go.
- After Counterweights, bring 3 timber, 2 iron and 1 rope to Greywood Camp’s granary to invent **Dispatch ledger**. A travelling workshop can bring one dated bid from its last stall. The price can change before you arrive.
- Ask a trader where they’re going before you [join a lesson](../../docs/research/exile-2.2/senna.md).
- An assembly promise names the goods, the deadline and the people waiting. A pledge leaves the supplies in your pack until you deliver. Follow **The Borrowed Coat** across three generations. A household that earns a custom can take one into a fresh solo valley with **New Game+**.
- At Greywood, Mara tells you what you keep and what the guild takes. The Journal lists the goods Ren needs for each job. Later it shows who will cover a bill and when you can use a public building for free. Open **Journal → History** to see which stalls missed breakfast each year. The ferry rescue and the cart defense show what the camp can lose before you start.
- After the first charter, **Household progress** in the Journal tracks your charters, patterns, research, sketches and flags. **Use pattern** opens the recipe with your household’s costs, even when you lack an ingredient.
- **Map → Places** lists unfinished buildings. Check what you need before leaving town. If someone is already fitting a part, the map shows the work in progress.
- Your horse nickers when you feed it. The dog answers your greeting. The new portraits give each speaker a different mouth shape. Watch Tam’s lips round under his moustache.
- A party remembers each traveller’s price notes in this browser. Before you switch valleys, save the link under **Party → Copy invite**. If the connection fails, Exile waits for a final try. **Cancel retry** returns you to the party menu.
- **Households** marks earlier rules. Keep an old game beside a new one. An export of a New Game+ household includes its earlier journey so an import can verify the inheritance.

## Alder Valley 2.1.1 · 2026-12-29

- An action for an unknown speaker now stops before it can change a visit, job or conversation. Choose the person again. Existing households and party invitations still work.
- Relationship updates use the valley’s cast. Party updates only change fields that belong to the world or the traveller.

## Alder Valley 2.1.0 · 2026-12-29

- [Mara’s errand](README.md#tutorial) introduces six shortcuts one at a time. Walk to the fire, call your horse and ride to Oda. Buy four or five sacks. Watch what changes at the end of the shift. Ride home or choose **Deliver now**. Replay any chapter without touching a save.
- Read a reply’s commitment before you choose. Check stock and costs before accepting work. Craft shows what you have and what you’ll make. Completing work reopens the menu you used.
- Your [price notes](TRADE.md) start blank. **Pack → Prices paid** remembers the cost of purchases. **Catch wagon** runs alongside the driver. Read the terms and choose whether to send one item.
- Q and Shift+Q select nearby actions. E carries one out. The road arrow disappears on arrival. A returning horse can find a way around a corner. You can greet the dog.
- Practise Guard and Strike at your pace, then at full speed. See the [damage and reward checks](FEEL.md#reading-a-fight) for falls, the Pack receipt and attacks outside the camera.
- A damaged export can recover its history from verified actions. Review repairs before replacing a household. Keep a copy of your original export.

## Alder Valley 2.0.1 · 2026-12-28

- **Follow road** and **Buy & mark** steer through bends while the traveller holds forward. R or **Face** resumes guidance. **Direct** sets a bearing. A mounted traveller following a road stops before a deep crossing.
- On the road a passing maker can call out about a load, a lesson or a morning spent gathering. Stop nearby to talk. The same maker calls at most once a day during a ride. You choose whether to buy or join the walk.
- The live map shows walls, animal silhouettes, cliffs, water depth and the stair to the survey bell. After ringing the bell, follow the turns back to the fire. The 3D cameras lift over the rails. A sleeping speaker rests on the map.
- Food and warmth have numbers and warnings. A fall shows its cause and the cart fare. The first solo morning allows up to 24 seconds to read the next task after Mara and again on a safe arrival. Moving or acting resumes time. Iron oath and parties keep their ordinary clock.
- **Journal → History** can show a letter from a neighbour who spoke to you yesterday. A visit opens their Personal conversation. The invitation expires when you answer or at the next dawn. Empty worlds stay paused.
- In third person, lock a nearby foe with Tab or **Foe**. The camera moves to the side for a melee fight, keeping the attacker in view past your shoulder.
- Party rest requests expire at dawn. A late vote cannot put the group through another night.
- **Options** shows the running build and renderer. M, N, B, I, V and T switch journal pages. On the map, Q cycles through nearby people and places. Enter turns to face the selection.

## Alder Valley 2.0 · 2026-12-28

Every non-player human on the map uses the [HF 5.1.3 actor host](hf/KERNEL.md).
The count is 21 in peaceful play, 27 on the road and up to 36 during a raid.
The six seats share those people. Each run tracks needs, experience, skills,
work and rest. Exile owns the terrain, scripted dialogue, markets, combat and
household history. A player controls their own traveller. Succession changes
who that household sees at a post. Offstage relatives and reported households
do not have separate bodies.

Start with Mara or open **How to play**. Its four short practice lessons use
real food, prices and work. After the first choice, Help can show a route
to the next stop without booking a cart. In the journal, **News** covers recent changes, local
opportunities and one field note each day. **History** shows public works,
the fate of the thirteen families and three years of kitchen shortages,
storm days and wagon returns. The night map compares routes, bids and stock. The pack
has a list and an icon view. The journal keeps navigation at the side on desktop
and along the bottom on narrow screens. Level and crowns stay visible across pages.
The family page waits for a charter or a longhouse before offering a successor.
Naming one and handing over the household are separate actions.

### Display

The separate `exile-unity/Alder` project uses Unity 6000.7.1f1 with Web Build Support. Three.js presents the first playable
frame and builds the scene and poses throughout play. The local [bridge](frontier/unity/bridge.js)
gives the Universal Render Pipeline the latest camera, geometry, poses, lights and
materials. It receives no resident histories, controls or seat tickets.

High adds SMAA and ambient occlusion. Auto skips the 5.97 MB Unity player on Light, slow displays, constrained connections and devices that report too little CPU or memory.
If Unity fails, Three.js keeps the scene. If 3D stays slow, the live map offers **Try light 3D** in Options.
For comparisons use `?renderer=three`, `?renderer=unity` or `?atlas=1`.
A renderer change never opens a second game. See the [browser checks](../../workers/exile/README.md#local-checks).

### At Greywood

The main page opens in Greywood Camp. Mara hauled a cart, seven sacks of seed and a sealed case out of the flood. The guild allows one claim. The player can leave the camp, raise a household or follow the three campaigns in any order. The last sowing concerns seed and winter food. Bell Ferry decides whose land floods. The king’s mark returns to the dispute between the exile and Varric. Each charter changes what the household can do. An adult successor can take charge of the next generation. A player can finish without courting anybody.

Adam chose River light on 2026-12-27 after the three lighting passes. North wind and Copper sky remain in Options. Third person is the default. Press C to cycle views, M to survey the valley, N for the journal and E to interact. Q cycles nearby actions. Drag to look, use the wheel to zoom and press Y for mouse look. On touch screens, use the left stick, drag on the open right side and tap the current action. The Field guide has the full controls.

Hearth and Long winter both remove fighting. In Hearth you can recover by the fire. In Long winter you need to carry food and watch the temperature. The road and Iron oath add hostile encounters. Duels require both players to accept and either can withdraw. Sleep is optional for players. Everyone online must agree to skip to morning or start a timed challenge.

Adam chose **Broken bridge** for the Pocket Picnic card on 2026-12-27. The blue rider turns toward the mill. The [alternate capture](../all/recipes.mjs) keeps River ride available. He chose **Tree** as the first view of skills and inventions so players can see the prerequisites and the full cost.

If the browser cannot start WebGL 2, the same household opens on a moving map. Drag to turn and press C to change scale. The map uses the simulation’s terrain, roads and water heights. It draws the traveller and the person speaking from the same meshes on the CPU. Both views use the same controls and save format. One visitor can use the map while another travels in third person in the same party. To choose the map on a device that supports 3D, open `/exile/?atlas=1`.

### Beyond the three charters

After your first charter, ask the carter at Greywood about [The split tally](frontier/story/README.md#the-split-tally). Copy one mark from each of two witnesses and return to camp to settle the account. The evidence comes from actual trades, damaged stock and wagon deliveries.

[Thirteen Keys](frontier/story/README.md#thirteen-keys) gives thirteen displaced families four days to find homes. Supplies, labour and the vote can raise buildings at Lambing Hill, at Long Quay or at both. A fourth ending sends the families south for paid work. The world and the council continue after the crown changes hands.

*The Last Sounding* starts at Long Quay. Take the packet to South Roads, read the customs roll and visit five stations in any order. Wind, sail trim, tide, current, shoals and a crew’s oars move the boat. A new skipper must accept the helm. An absent skipper leaves a stationary boat and the remaining crew can sail on. The island shops buy cargo and pay for delivery. Successors keep unfinished crossings and can change the agreement after another survey.

Help a friend with an errand to open [The Long Table](frontier/story/README.md#the-long-table). Your successor can renegotiate the partnership. After a household transfer and a coastal agreement, in either order, look in the household chest for [The Fifteenth Bowl](frontier/story/README.md#the-fifteenth-bowl). A cook needs your help to recover withheld wages.

The cast has independent work, pressure, refusal and recovery. In a shortage a resident can walk up and ask for provisions. The decision uses HF 5 experience and plan comparison, without reading the player's bag. A refusal costs no relationship points. Only unrelated adults can court and both sides must consent. Family letters, commissions, old judgements, possessions and public works connect the generations.

A season lasts four game days. Tides, floods, cold, hunger, fire, crops, boar raids, jay caches and the wagon all advance while the world is active. The storm can stop the wagon at the ford. A crew can rig a rope or get its goods back. Three timed challenges cover a flood rescue, a mounted relay and a fight for the cart. Block a thrown torch while carrying a shield, or repair the damage with timber. Captains signal a second swing. Parrying the first stops the second.

Use H to whistle and G to mount nearby. The horse approaches on foot. Set route highlights a surveyed route on the map, with a warning for high water. Direct points at the destination. R faces the marker and resumes a marked road. Cinder Deep, Eastwatch and the survey at Needle Gate each give a household one orb. A fitting changes the physical piece. Selling it passes its benefit, wear, origin and four most recent bills of sale to another player.

The new exterior, interiors, ships, characters, animals and motion live in `frontier/`. The original Unity campaign appears only in [Notes → Experiments](../party/notes/index.html) at `convoy.html`. Its assets, controls and records are separate. The purchase total for this rebuild is $0.

### The traveller and the field album

Adam chose **Outfit** for character creation and **Medium** for conversations on 2026-12-27. Turn a traveller by dragging or using the arrows. **Face** and **Outfit** change the view. Neither view changes the character’s starting bearing. In **Options → Conversation**, Close follows the speaker’s face and Medium leaves more of the scene in view. On a short screen the choice count jumps to the replies.

In **Face**, use Likeness to try twelve underlying sets of proportions. You can adjust the shape, eye colour, lids, brows, nose, mouth, jaw and marks separately. A brow cut can coexist with a cleft chin. **Reset** affects only the face controls. **Undo** restores the previous face until the next edit. Return to Outfit to choose hair, skin and clothing. A new guest keeps the face from the fitting room. Returning to the same party in the same browser restores the existing traveller. An apprentice keeps the selected features with a new set of underlying proportions.

Adam chose **Natural** on 2026-12-27. The first eight residents have [individual proportions and landmarks](frontier/art/likeness.js). Mara has a break in the brow, Tam has a broad nose and Ivo has a line across one cheek. Successors take their own features from their identities. Journal and household portraits use the same posed geometry as the world. Open the eye button during a conversation to change the distance for that exchange.

Speakers look toward the listener. Pauses, rounded vowels and closures follow the written English line. This is an approximation from spelling. No voice model receives the text. Reduced motion holds the pose. In the fitting room it keeps both eyes open. Cached portraits use the same still pose. At Medium on tall phones, the camera keeps a taller speaker’s crown in frame. A banner, bystander or passing cart can disappear briefly if it would cover the face. Leaving the exchange restores the scene. The [speech checks](../../scripts/exile-speech.test.mjs) exercise the gaze, pauses, reduced motion and reset.

The original character meshes include a [face and muzzle made in Blender](../../scripts/exile-blender-face.py). The script regenerates the checked-in surfaces and accepts `--check`. Exile builds and poses the rest of the scene in its own Three.js modules. A hoof sounds when the rig plants that foot. The gait, bridge, water, camera angle and distance affect the sound. Choose Directional or Centred under Nearby sounds.

In the fitting room and in paused solo conversations, Auto can use up to 880,000 pixels for a high-density phone portrait. The normal moving view resumes its lower budget on exit. The [exposure check](../../workers/exile/check-portraits.mjs) reads the actual lit face. It compares the same six complexions in River light, North wind and Copper sky. On the live map, the software painter interpolates colour and normals from the same posed head.

Mara lowers her mouth and raises the inner brow when she warns you about the accusation, even if you are friends. The selected story topic or reply sets the expression. The mouth can round, widen and open independently. Reduced motion holds the expression still. The [art checks](../../scripts/exile-art.test.mjs) also send rays through the posed eyelids and a guild trader’s mouth. The first coarse mesh bled lip pigment most of the way to the chin. Traders now have a fitted lip contour that moves with the jaw.

Press **O** or use **Field album**. Frame the view with the arrow keys or drag. Change the zoom or camera before taking a picture. Solo time stops. A party keeps moving. **Keep** stores a JPEG and a thumbnail in this browser. The 24 places are shared by the households on this device. Remove a picture to make room. Nothing goes to a room, play record or save export. The image can include other travellers in view.

Photograph a named place in four seasons to make **A year in one place**. A visit by a different household counts. The print uses the newest picture of each season. Download saves a JPEG even if the browser cannot share files. The [storage checks](../../scripts/exile-album.test.mjs) exercise parallel writes to the last free place. WebKit rejected image Blobs in the IndexedDB transaction on this Mac. The album now converts the images to buffers before the transaction starts.

### Trade and neighbours

The [market notes](TRADE.md) describe marginal prices, local demand, the first
nine 90-day trials and the separate question of who will share supplies.
At a stall open **Trade → Trade routes** to compare margins and incoming loads. Bids can move before you arrive. **News** shows your earnings or returned freight.
A regular helper may collect a single spare unit from a neighbour’s yard
when the neighbour will not take on another full shift.

When a stall runs short, a workshop owner may gather barley from an
available patch and eat some before selling the rest. The local market
shares its stock with residents. Buy the last spare meal and someone
may have to find another supper. Once you settle a charter, build the
granary or hear of a shortage, **Market** accepts food for the road
kitchens. **Journal → News** keeps yesterday’s missed request after a refill.
At a stall, **View kitchens** opens the current stock. Only **Give 1**
spends food. A failed journey earns nothing.

**History** lists confirmed losses. Read a [written account](frontier/story/README.md#when-a-witness-is-unavailable)
at the desk if a campaign witness has died. A closed post cannot take
orders or make a personal promise. A household can file a completed
assembly case at home and keep a nomination both parents already made.
A player who returns to a room sees any returned goods and released
agreements in their own journal.

### Skills, inventions and the mill

Open **Skills** for personal talents or **Inventions** for work everyone shares.
Level 22 grants the last of 21 points. A returning traveller above that
level keeps all XP and skills. The level display stops at 22. The prompts
stop when you spend the last point.
Both pages remember Tree or List. Select a destination on the tree to see the
remaining prerequisites, next cost and total. **Track supplies** points to an
unharvested source or a woolly sheep. New travellers can also use an available
recipe, local stock, a dated reading or a dispatch. **Check the stall** suggests
a regular supplier whose stock you haven't seen. When a companion finishes the
next step the bearing updates. Spending still takes a command.

Learning Waterwheel opens a spring at Barley Mill. The miller keeps four
sacks for the house. The rest can go through the wheel when the pond has
enough water and the ovens have fuel. **Settlement → Mill sluice** previews
each gate. The mill accepts a change on site. A stale order fails before
taking stock. At dawn a six-seat queue serves one sack per traveller before
taking a second, including orders already left by absent owners. Collect
your bread and any remaining barley at the mill. Only the total queue is
public. The capacity and order of service are game rules.

[The water account](frontier/millrace.js) balances pond, snow, thaw, rain,
paddocks, evaporation, use by the crop and outflow in whole cubic metres.
The values describe a game watershed. The [checks](../../scripts/exile-mill.test.mjs)
cover four years of game weather including forced storms and snow, a one-day
comparison of sleep with ordinary time, damaged saves and a private order
across a disconnect. In the day-four comparison protecting the plot with
wind bells saved one barley, baked two more loaves and left 80 m³ less in
the pond. The sow ate before the kitchen opened. A forecast can change
when stock changes during the day.

### Challenges at Greywood

Everyone at the fire must opt in. Rescue grain at Bell Ferry, ride to seven
signal fires or guard a cart through three waves. The cart needs a road
with fighting. The first win of each kind per day pays each contributor.
Faster rescues (22 seconds) and relays (55 seconds) earn family pennants.
Hold the cart without a scratch for the third. Repairs keep the cart in
play but do not erase a hit. Only a better rescue adds more grain that day.
The first loss of each kind that risks grain costs up to three sacks.

[The December 27 trial controls](FEEL.md#challenges-at-greywood) compare riding, running and the cost of a tower.

### Saves and authority

The browser keeps three solo households with their HF histories. Move one with **Household files → Export file**. The account page links back to export because a full save can exceed the sync limit. See [recovery and transfers](../../workers/exile/README.md#solo-households).

One SQLite Durable Object owns each private party. The host creates a ten-character invitation. The URL fragment carries that invitation. A host-only HTTP cookie restores the seat. The server admits actions and movement, advances a shared simulation and sends each player a projection. Parties share works, markets, trial outcomes and inventions. Each traveller keeps a journal, skills, relationships and a pack. The last occupied world persists for 30 days after the last visit. See [the room runbook](../../workers/exile/README.md). Room storage is separate from the optional game lab recording.

### Reproducing the checks

Run these commands from the games root. The browser check uses the local same-origin host in front of the static files and Worker. The [HF module instructions](hf/NOTES.md) pin the package and compiler.

- `node lab/scripts/suite-lock.ts -- node --test scripts/exile-*.test.mjs` covers save recovery, inventory, caravan receipts, consent, peaceful winters, the three campaigns, family succession, rig motion and indoor routes.
- `node lab/scripts/suite-lock.ts -- node --test workers/exile/test/` runs a workerd restart, six seats and competing payments. Set `EXILE_ROAD=1 EXILE_SAIL=1` to include three nights on the road and the at-sea restart.
- `PLAYWRIGHT=$PWD/lab node workers/exile/check-browser.mjs` joins through the UI in two browser contexts on the [local server](../../workers/exile/README.md#local-checks).
- `PLAYWRIGHT=$PWD/lab node experiments/kit/check/phone.mjs exile chromium` checks the touch layout. Substitute `webkit` for the second engine.
- `PLAYWRIGHT=$PWD/lab node workers/exile/check-rider.mjs chromium http://127.0.0.1:4564` checks mobile controls, the survey descent, a fall and the first letter. Use the same arguments with `check-atlas-art.mjs` for terrain and animal checks. Both support WebKit.
- The [desktop and save transfer checks](../../workers/exile/README.md#local-checks) exercise real controls, downloads and imports in fresh browser contexts.

## Original campaign · convoy.html

On 2026-12-28 Adam asked us to remove all in-game links to [Convoy 0.9.5](CONVOY.md). The one archive link is in public Notes → Experiments, as requested later that day. The direct address remains playable with `noindex`. The Unity save stays in this browser. The target for removing the hosted campaign is **2027-03-28**. Check whether Adam wants it kept before removal. Keep the source repository, Git history and saves intact. Its source is in the private Unity project. A farm or tower command made while a crew is busy shows its progress and remaining time. The audio mixer reserves two voices for the horn and the victory signal. On the touch layout the More games link now leaves the play area when a run starts.
