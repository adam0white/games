import { battle, finish, hard, load, mission, option } from './scenes.js';

// Oda's thirteen guests keep the settlement decided by the room, even
// when another household reaches her barn much later.
const settled = {
  farm: {
    barn: 'Thirteen families on the hill now. I can hear Dena hammering from the barn.',
    roll: 'Mother has a door on the hill now.',
    bank: 'They’ve got dry ground, but if the ford goes again they’ll need somewhere to put their stock.',
  },
  quay: {
    barn: 'All thirteen down at Long Quay. Lev sent up his first crop. Two onions.',
    roll: 'Mother hangs her wash from the rail at Long Quay now.',
    bank: 'Their homes rise with the water at Long Quay. Their sheds and their gardens won’t.',
  },
  both: {
    barn: 'Seven up here, six by the quay. On ferry day you’d think they still all lived in my barn.',
    roll: 'Mother has a door on the hill. Takes the weekly ferry to see my aunt.',
    bank: 'Six homes on the river and seven on the hill. When the ferry stops we need room on the bank.',
  },
  road: {
    barn: 'All thirteen went south for work. I keep looking out when I hear a cart.',
    roll: 'Mother’s drawing a wage down south.',
    bank: 'Those families went south for work. I want dry ground ready if they come back in flood season.',
  },
};
const bind = (c, scene) => c.settlement ? { ...scene, settlement: c.settlement } : scene;

// Some travellers recognise a name on the map and go there first.
// Keep the invitation personal. Reading it neither starts nor settles a claim.
const beforeClaim = {
  ivo: 'I took you across this river in a wash tub once. Don’t tell your brother. He thinks he was the first.',
  nell: 'Every notch in that door is a family I owe bread to. I’ve run out of door.',
  tam: 'I know that face. Your father sat on that very anvil to warm himself. Once was enough.',
  sefa: 'Your brother stood right there when I wrote down the hour the king died. I kept my own copy.',
  varric: 'Remember hiding under this table while Father heard petitions? I signed your exile at it.',
  oda: 'Thirteen families in my barn, and now you. I can find a bed. It’s a roof for the lambs I’m short of.',
  ren: 'When the river rose, people put lamps in the upstairs windows. I could row right up to them.',
};

export function earlyVisit(s, c, npc) {
  if (s.generation !== 1) return '';
  const lost = id => c.deceased.includes(id) || s.memorial?.[id];
  if (!s.opening && beforeClaim[npc]) return beforeClaim[npc] + (lost('mara') ?
    ' Read the cart ledger at Greywood Camp. It lists what survived the flood.' :
    ' Ask Mara at Greywood Camp what she saved from the flood.');
  if (npc !== 'varric' || s.endings.crown) return '';
  const d = s.decisions;
  if (d.charge && !d.repair) return lost('oda') ?
    'The families wrote down their losses. Read the accounts on Lambing Hill. Then we can talk about a pardon.' :
    'You’ve heard my side. Ask Oda on Lambing Hill what I owe those families. I’ll keep the tea hot.';
  if (!d.testimony) {
    if (d.midnight && (d.midnight !== 'rescue' || d.patient)) return lost('sefa') ?
      'Set down the testimony in the toll book at Toll Fort. I want the whole town to be able to read it.' :
      'Bring me Safiye’s testimony from Toll Fort. The watch has orders to hear the crews.';
    if (d.file) return 'You’ll need a witness who saw Father alive after dusk. I can’t take your word for it, even in this room.';
    return lost('sefa') ? 'Safiye left the charge in the book at Toll Fort. Read it for yourself.' :
      'Safiye wrote down the charge at Toll Fort. Ask her what I swore to before you ask me to take it back.';
  }
  return '';
}

export function opening() {
  return mission('opening', 'rope', 'mara', 'Seven sacks',
    'Ask Mara by the fire what to keep from the wreck.',
    'Your brother Varric says you killed your father, the king. I saved my cart, seven sacks of barley and a case with your father’s seal. Pick one. The guild takes the rest.',
    [
      option('grain', 'Claim all seven sacks', 'Keep 4 barley to eat, sow or sell. Leave 3 for the camp stall.',
        'The guild takes the wheels and the case. You spread the barley on the cart bed. Mara turns it by hand until it dries.', { reward: { grain: 4 }, xp: 8 }),
      option('cart', 'Save Mara’s cart', 'Get 3 crowns and 2 timber. Free cart to camp from any town.',
        'The guild takes the load. You fix the broken wheel. Mara taps the seat beside her. “Going home? That’s yours.”', { reward: { coin: 3, wood: 2 }, xp: 8 }),
      option('case', 'Keep the sealed case', 'Take evidence to Safiye at Toll Fort.',
        'You lay the papers on the cart bed. One line in your father’s hand reads “Open the mill gate. Let the low fields take the water.”', { xp: 8 }),
    ]);
}

export function bread(s, c) {
  const d = s.decisions, a = load(c, 0), b = load(c, 2), n = 2 * b;
  const credit = s.opening === 'cart', town = settled[c.settlement];
  const story = (...args) => mission('bread', ...args);
  if (!d.measure) return story('measure', 'nell', 'The last sowing',
    credit ? 'Ask Nell at the mill about a free run on Mara’s cart.' : 'Help Nell divide the barley at the mill.',
    (s.opening === 'grain' ? 'Three sacks for Greywood. That helps. ' : 'Guild took all seven sacks, then. ') +
    'If I grind the seed, we eat. If I keep it dry, we sow. I’ve counted it six times. Still short.',
    [
      option('seed', 'Set aside seed', 'Find dry space on Lambing Hill.',
        'Nell ties a red thread around the seed. “Oda has a barn up there. Ask her first.”', { cost: { grain: a } }),
      option('pot', 'Stretch the flour with fish', 'Take the first pot to the marsh.',
        'Nell picks out the hard grains one by one. “Ren knows which doors won’t open for us.”', { cost: { fish: a } }),
      option('loan', 'Borrow from the carters', credit ? 'Mara owes you a journey.' : 'Pay later in coin, wood or work.',
        'Nell drops a little sack in your palm. “Mara wants a word before we open the rest.”', { reward: { grain: 1 } }),
    ]);

  if (!d.supper) {
    if (d.measure === 'seed') return bind(c, story('supper', 'oda', town ? 'The lambs come home' : 'The crowded barn',
      'Secure a dry loft with Oda. Bring timber or barley.',
      town ? town.barn + ' I’ve got my lambing pen back. How do we keep the lambs out of the seed?' :
        'We’ve thirteen families under that roof. You’ll have to put the grain above their heads or give them somewhere else to sleep.',
      [
        option('loft', 'Raise a loft', town ? 'Leave the pen below it.' : 'Keep the barn for the families.',
          town ? 'Oda hoists the last sack. A lamb tugs the rope until a few grains fall.' :
            'Oda tests each plank with her heel. Thirteen blankets fit below it.', { cost: { wood: b } }),
        option('field', 'Use the settlement stores', 'A field or granary has dry bins.',
          'Oda puts the sacks under cover. She slips you a little sack of early barley.', {
            disabled: c.built.field || c.built.granary ? '' : 'Raise a field or granary first.', reward: { grain: 2 } }),
        option('meal', town ? 'Bake for the shepherds' : 'Bake bread for the barn', 'Less seed. Everyone eats tonight.',
          town ? 'With the first sack gone, the rest fit on a shelf. Oda takes a hot loaf to each shepherd.' :
            'Under each blanket Oda tucks a heel of warm bread. Someone starts to sing.', { cost: { grain: a } }),
      ]));
    if (d.measure === 'pot') return story('supper', 'ren', 'One more bowl',
      'Bring fish or herbs to Ren for the first meal.',
      'Leave that bowl. There’s a woman under the stairs who won’t eat until everyone else has. What can we keep for her?',
      [
        option('hot', 'Keep the fire lit for her', 'Give her a hot meal in private.',
          'Ren sets a second chair by the fire. You hear them arguing about boats.', { cost: { wood: a, fish: 1 } }),
        option('herbs', 'Season a second pot', 'Feed the whole dock.',
          'The woman under the stairs asks for the ladle. Soon she is running the kitchen.', { cost: { herb: b } }),
        option('clinic', 'Send a round with the healer', 'Use a clinic or a practiced rescue route.',
          'Ren adds a meal to every stop. He leaves an empty bowl on each sill for tomorrow.', {
            disabled: c.built.clinic || c.stats.rescue > 0 ? '' : 'Build a clinic or make a rescue.' }),
      ]);
    return story('supper', 'mara', 'The freight bill',
      credit ? 'Call in the journey Mara owes you.' : 'Settle Nell’s freight bill with Mara. Bring wood or coin.',
      credit ? 'My cart would be in pieces without you. Tell me where to put the grain.' :
        'The guild wants its fee. I want a wheel. They can’t hear us here, so it’s your pick.',
      [
        ...(credit ? [option('owed', 'Ask for the promised lift', 'Send grain to the hill.',
          'Mara drives up the hill herself. She knows which way to lean on the bends.')] : []),
        option('wood', 'Fit a wheel to a grain cart', 'The guild takes the repair as payment.',
          'For the first time since the flood, you hear a loaded cart on the road.', { cost: { wood: b } }),
        option('paid', 'Pay the freight', 'The guild makes a second run.',
          'Mara gives you the receipt. There’s a thumbprint beside each of twelve doors.', { cost: { coin: n }, reward: { grain: 2 } }),
        option('route', 'Find a return load', 'Use two previous trades to vouch for the route.',
          'Wool out and barley back. With both loads paid for, the guild crosses off the fee.', {
            disabled: c.stats.trade >= 2 ? '' : 'Make two trades.' }),
      ]);
  }

  if (!d.count) return story('count', 'mara', 'The thirteenth door',
    'Compare the ration list with Mara’s route.',
    (town ? town.roll + ' But the roll goes by where she slept that night. In a cart.' :
      'Thirteen families. Twelve doors in the book. That’s my family missing. We live in a cart.') +
      ' No hearth, no door, no bread.',
    [
      option('names', 'Ask for a new roll', 'Take the list to the scribe. Keep a public record.',
        'Mara spells her mother’s name twice. “Don’t let them file us under livestock again.”'),
      option('marks', 'Give each family a token', 'Ask the smith to count mouths without publishing names.',
        'Mara works a brass button loose. “There. Make yours about this size.”'),
      ...(s.endings.river ? [option('boat', 'Use the new crossing rolls', 'The boat crews already count passengers.',
        'The crews swear they carried thirteen families. The keep accepts their tally.')] : []),
    ]);
  if (d.count === 'names' && !d.roll) return story('roll', 'sefa', 'Where the road ends',
    'Take Mara’s petition to Safiye at the fort.',
    'The old form wants a chimney count. If I put down zero, tomorrow some clerk will write “vacant”. What should I put instead?',
    [
      option('wheels', 'Write “two wheels”', 'Give the carters a legal address.',
        'Safiye sprinkles sand on the ink. The next name on the roll belongs to a boat.'),
      option('pages', 'Give them their own book', 'Buy a travel pass for every household.',
        'Safiye copies the list for the mill. The carters pay you for the binding.', { cost: { wood: a }, reward: { coin: 3 } }),
    ]);
  if (d.count === 'marks' && !d.roll) return story('roll', 'tam', 'The shape of a meal',
    'Take wood, stone or iron to Tam for ration tokens.',
    'A merchant can buy up a purse of brass. I’d mark one edge with the family’s own file. They match it to claim the bread.',
    [
      option('counter', 'Cut pairs of wooden tallies', 'Each half fits one household.',
        'You split thirteen sticks. No two breaks match.', { cost: { wood: b } }),
      option('stone', 'Carve a set of stones', 'Nobody can spend them as coins.',
        'Tam polishes a stone for Mara. He cuts two tiny wheels into it.', { cost: { stone: b } }),
      option('brass', 'Stamp metal tokens', 'Make spares for flood season.',
        'Tam stamps a wheel for the carters. He gives you the spare metal.', { cost: { iron: a }, reward: { coin: 3 } }),
    ]);
  const stocked = d.supper === 'field' || d.supper === 'loft' || c.built.granary || c.built.field;
  const trade = d.count === 'boat' || d.supper === 'route' || d.supper === 'paid' || s.endings.river;
  return story('breadLaw', 'nell', 'The price of flour',
    'Set the mill’s rule for the next harvest.',
    'Thirteen loaves on this board. A first for us. Now who keeps the key to my mill?',
    [
      finish('commons', 'Open the oven to everyone', 'Nell hangs the key by the door. There is bread at every fire.'),
      finish('seed', 'Put seed aside on every farm', 'Nell hands out seed in little twists of paper. Each carries a different name.', {
        cost: stocked ? {} : { grain: b } }),
      finish('scales', 'Make the traders weigh in public', 'A carter sets up the scale. Her mother takes the first turn as judge.', {
        cost: trade ? {} : { coin: n } }),
    ]);
}

export function river(s, c) {
  const d = s.decisions, a = load(c, 0), b = load(c, 2), town = settled[c.settlement];
  const story = (...args) => mission('river', ...args);
  if (!d.alarm) return story('alarm', 'ivo', 'A silent bell',
    'Ask Ivo how to warn the far bank.',
    (c.built.bridge ? 'The bridge is up. ' : 'The old plank bridge washed out. ') +
    (d.midnight ? 'Your father struck the bell with a gold ring. I’ve two bare hands. How do we warn the far bank?' :
      'A boat came loose in the flood and knocked the tongue out of our bell. Next time, how will the far bank know to run?'),
    [
      option('bell', 'Recast the bell tongue', 'Visit Tam with stone or iron.',
        d.midnight ? 'Ivo touches the three dents. “I’ll tell the smith to leave these.”' :
          'Ivo shows you the dent. There are three smaller dents below it, all the width of a ring.'),
      option('light', 'Set lamps along the bank', 'Work out a signal with Ren in the marsh.',
        'Ivo puts an empty lamp in your hand. “Ren can make one of these last all winter.”'),
      option('riders', 'Post runners on the hill', 'Ask Oda which paths stay dry.',
        'Ivo marks the waterline on your staff. “Tell Oda it came that high in a minute.”'),
    ]);
  if (!d.warning) {
    if (d.alarm === 'bell') return story('warning', 'tam', 'A new tongue',
      'Bring stone or iron to Tam. A forge can do the work.',
      'One peal for a boat. Two for livestock. Three for high water. I made the old tongue with a chip in it so you could hear it over the wind.',
      [
        option('iron', 'Cast the tongue in iron', 'The bell can carry up the hill.',
          'The sound reaches the sheep. Three peals warn of high water.', { cost: { iron: a } }),
        option('stone', 'Hang a stone hammer', 'Keep the smith’s iron for tools.',
          'Tam strikes three times for high water. It sounds like a pot dropped down a well.', { cost: { stone: b } }),
        option('forge', 'Shape the offcuts', 'Use the settlement forge or your own experience.',
          'You set a little chip in the edge. Three peals for high water.', {
            disabled: c.built.forge || c.stats.craft >= 2 ? '' : 'Build a forge or craft twice.' }),
      ]);
    if (d.alarm === 'light') return story('warning', 'ren', 'Lamps in the reeds',
      'Bring fish or wood to Ren for signal lamps.',
      'One lamp calls a boat. Two mean livestock. Three mean high water. My old teacher lit three once just to see who’d come.',
      [
        option('oil', 'Render oil for three lamps', 'Carry the warning downriver.',
          'One after another the landing lights up. Three lamps mean high water.', { cost: { fish: a } }),
        option('wood', 'Build a raised fire basket', 'Use small fires instead of oil.',
          'Ren covers each fire in turn. Three flames mean high water.', { cost: { wood: b } }),
        option('borrow', 'Train the dock hands', 'Borrow lamp oil from a working boat.',
          'The crews share their oil. Their rule is simple. Three lights for high water.', {
            disabled: c.built.boat || c.stats.fish >= 2 ? '' : 'Build a boat or fish twice.' }),
      ]);
    return story('warning', 'oda', 'A path above the water',
      'Help Oda lay a dry route. Bring grain or stone.',
      'One flag calls a boat. Two send the flock down. Three mean high water. How do I get a runner up there in time?',
      [
        option('relay', 'Feed a relay crew', 'The last runner waits on the hill.',
          'A runner takes a flag in each hand and a third under one arm. Three for high water.', { cost: { grain: a } }),
        option('path', 'Mark the high path', 'Make it easy to find in the rain.',
          'Oda ties three flags to the last stone. High water.', { cost: { stone: b } }),
        option('scout', 'Use a route you’ve walked', 'Draw it from memory.',
          'Oda sticks three little flags in your map. High water.', { disabled: c.stats.explore >= 5 ? '' : 'Explore five places.' }),
      ]);
  }

  if (!d.drill) return story('drill', 'ivo', 'The first drill',
    'Return to Ivo. Remember the high water signal.',
    'The marker’s under water. We’re practising, but the herders don’t know that. How many signals do I give?',
    [
      option('one', 'One', 'Call the far bank.', 'One boat arrives at the wrong landing. A dozen people are still waiting.'),
      option('two', 'Two', 'Call the far bank.', 'Sheep fill the road to the river. The herders want an explanation.'),
      option('three', 'Three', 'Call the far bank.', 'Everyone climbs. Near the top Ivo stops to catch his breath. “Just like your father did.”', { reward: { coin: 3 }, xp: 14 }),
      option('guide', 'Check the rule with Ivo', 'Let the boat crew lead the drill.',
        '“Three for high water.” Ivo calls the signal. The crew earns the practice fee.', { xp: 8 }),
    ]);
  if ((d.drill === 'one' || d.drill === 'two') && !d.secondDrill) {
    const sheep = d.drill === 'two';
    return story('secondDrill', sheep ? 'oda' : 'ren', sheep ? 'Sheep in the road' : 'The far landing',
      sheep ? 'Help Oda clear the road for a second drill.' : 'Help Ren fetch the people still at the dock.',
      sheep ? 'Two brings my sheep down to the water. Three sends all of us up. Get that right tomorrow, will you?' :
        'One calls a boat. Nobody leaves the dock until you give three. Lend a hand with these poles.',
      [
        option('work', 'Help with the return trip', 'Give the high water signal three times.',
          'The last family reaches dry ground. Everyone knows the signal now.', { xp: 2 }),
        option('shelter', 'Pay for repairs too', 'Put an extra shelter by the landing.',
          'The repair crew paint three stripes on the shelter door. High water.', { cost: { wood: a }, xp: 8 }),
      ]);
  }
  if (!d.land) return bind(c, story('land', 'oda', 'A line through the pasture',
    'Walk the high water line with Oda.',
    town ? town.bank + ' I’ve a dry field above the bend. What should we put there?' :
      'A warning won’t stop a flood. My best field sits high and dry. There’s room for thirteen houses there or a road. Which?',
    [
      option('plots', town ? 'Mark out a refuge on the hill' : 'Move the homes uphill', 'Leave the river its floodplain.',
        'Oda drives the first stake herself. “I’ll have to find another winter pasture.”', {
          cost: c.built.house || c.built.levee ? {} : { wood: b } }),
      option('road', 'Give the crews a high road', 'The ferry needs a dry approach.',
        'Oda marks the road with stones. Families below the line still need a way out.', {
          cost: c.built.bridge || c.built.tower ? {} : { stone: b } }),
      option('lease', 'Lease half the field', 'Keep a strip clear. You owe Oda a trip to the mill.',
        'Oda hands you a wool sample. “Get the mill to take this in place of rent.”'),
    ]));
  if (d.land === 'lease' && !d.lease) return story('lease', 'nell', 'Wool for rent',
    'Show Oda’s wool to Nell at the mill.',
    'Oda says I can fill half a cart with this. Trouble is, I need a whole cart to pay the fare.',
    [
      option('mix', 'Fill the other half with flour', 'The carters take a mixed load.',
        'The first mixed load leaves together. Nell and Oda split the rent.'),
      option('back', 'Arrange a back haul', 'Use your mill agreement or two earlier trades.',
        'The driver pays for wool on the return trip. Your share covers the hire.', {
          disabled: s.endings.bread || c.stats.trade >= 2 ? '' : 'Finish the mill agreement or trade twice.', reward: { coin: 4 } }),
    ]);
  if (hard(c) && !d.storm) return story('storm', 'ren', 'A second crest',
    'Bring herbs or wood to Ren. A boat can make the trip.',
    'Last night the river rose again. The ferry crew are off their feet. I can give them a place to sleep if someone else covers the dock.',
    [
      option('beds', 'Set up beds on the dock', 'Give the crew a dry watch.',
        'By dawn everyone has slept a little. Even Ren.', { cost: { wood: b } }),
      option('boat', 'Volunteer for a watch', 'Use a boat or your rescue experience.',
        'The water creeps up to the landing and stops. No signal tonight.', {
          disabled: c.built.boat || c.stats.rescue ? '' : 'Build a boat or make a rescue.' }),
      option('tea', 'Brew a pot for the crew', 'Give Ren time to take the watch.',
        'Ren drinks his cup on the landing. The flood has left an entire orchard against the pilings.', { cost: { herb: a } }),
    ]);
  return bind(c, story('riverLaw', 'ivo', 'Who pays for the crossing?',
    'Set the terms of passage with Ivo.',
    (d.land === 'plots' ? 'From the high plots you can see the whole bend now.' : 'We have a place to land now, even in a flood.') +
    ' And I’ve six crews asking me for work. What do I tell them?',
    [
      finish('ferries', 'Charge freight. Carry people free.', 'The wool merchants grumble for a week. The boats run every day.'),
      finish('spans', 'Train a road crew on each bank', 'The crews make a road wide enough for carts to pass.', {
        cost: c.built.bridge || d.land === 'road' ? {} : { stone: b } }),
      finish('reeds', town ? 'Pay crews to keep the refuge open' : 'Pay crews to move homes uphill', 'The crews stake out dry plots. Children fish where the road used to be.', {
        cost: d.land === 'plots' || c.built.levee ? {} : { wood: b } }),
    ]));
}

// Revision 10 files replay these exact journal entries and the horn cue.
// Keep their original wording on disk. Only the displayed copy changes.
const toll = {
  title: 'Outside the grille',
  waybill: 'Safiye passes a waybill through the grille. “This load left the keep before the rain. Ask the driver.”',
  petition: 'The watch captain reads the signatures. He unlocks the grille and gives Safiye her own key.',
  bond: 'Safiye walks out with her book. She stays at the fort to hear claims from the families.',
  pass: 'Safiye comes out holding a travel pass. “I’ll take my desk outside. Let them come to me.”',
};
// The words in a stored story are part of a verified journey. Refresh what
// people read in the conversation and journal without rewriting the record.
const displayed = new Map([
  ['Every boat on the water can see the way back. The healer tucks a little salve into your bag.',
    'Every boat on the water can see the way back. The healer tucks a little medicine into your bag.'],
  ['The guild takes the wheels and the case. You spread the barley on the cart bed. Mara turns it by hand until it dries.',
    'You keep four sacks of barley and leave three at the camp stall. Mara dries the grain on the cart bed. The guild takes the cart and the case.'],
  ['The guild takes the load. You fix the broken wheel. Mara taps the seat beside her. “Going home? That’s yours.”',
    'The guild takes the barley and the case. You mend the wheel. Mara taps the seat beside her. “Free rides back to camp from any town. You’ve earned it.”'],
  ['You lay the papers on the cart bed. One line in your father’s hand reads “Open the mill gate. Let the low fields take the water.”',
    'You unfold the letter on the cart bed. In your father’s hand, “Open the mill gate. Let the low fields take the water.” You keep his order as evidence. The guild takes the cart and the barley.'],
  ['“And you got the blame. I needed the grain to stay in the keep. I thought I had the whole winter to bring you home.”',
    '“They were at the granary with axes. I gave them your name. They went looking for you and left the grain alone. I told myself I’d bring you home before winter.”'],
  [toll.title, 'The toll gate'],
  [toll.waybill, 'Safiye slips a waybill under your cuff. “This load left the keep before the rain. Ask the driver.”'],
  [toll.petition, 'The watch captain reads the signatures. He strikes Safiye’s name off the guard list and waves her through.'],
  [toll.bond, 'Safiye walks through the gate, then turns back. “I’ve still got three families to hear.”'],
  [toll.pass, 'Safiye folds her pass into the toll book. “I’ll take my desk outside. Let them come to me.”'],
]);
// When a witness has died, the flood register quotes the complete old label.
const register = label => 'You enter “' + label + '” in the flood register. The seal goes beside your name.';
for (const [old, label] of [
  ['Move the homes uphill', 'Mark out house plots uphill'],
  ['Pay crews to move homes uphill', 'Pay crews to clear the high plots'],
]) {
  displayed.set(old, label);
  displayed.set(register(old), register(label));
}
const boat = 'Salves come downriver with the morning boat.';
export function storyText(text) {
  if (typeof text !== 'string') return text;
  if (displayed.has(text)) return displayed.get(text);
  // The successor’s name and the inquiry number vary between households.
  if (text.endsWith(boat)) return text.slice(0, -boat.length) + 'Medicine comes downriver with the morning boat.';
  return text.startsWith('Day ') ? text.replace(' · Salve #', ' · Medicine #') : text;
}

export function crown(s, c) {
  const d = s.decisions, a = load(c, 0), b = load(c, 2), sealed = s.opening === 'case';
  const story = (...args) => mission('crown', ...args);
  if (!d.file) return story('file', 'sefa', 'A charge in red ink',
    sealed ? 'Show Safiye the king’s order.' : 'Find Safiye on the road at Toll Fort.',
    'Varric swore you killed your father at the mill gate before dusk. I watched him sign the charge. They let me walk the yard. One step past the toll gate and they take my book.' +
    (sealed ? ' Is that the king’s case?' : ' Who ordered the gate opened?'),
    [
      ...(sealed ? [option('order', 'Show the king’s order', 'Go straight to the witness at Bell Ferry.',
        '“That’s his hand. He chose to flood the farms.” Safiye points to a second line. “Ring the bell at midnight.”', { xp: 15 })] : []),
      option('key', 'Find the other key', 'Question the smith at Cinder Mine.',
        'Safiye points to the bill for two keys in the old king’s name. “Ask Tam who took the second.”'),
      option('grain', 'Follow the grain shipment', 'Question Mara at camp.',
        toll.waybill),
    ]);
  if (d.file === 'key' && !d.proof) return story('proof', 'tam', 'Two keys',
    'Ask Tam who carried the second key.',
    'I told my wife I only made one. Then Varric came with the king’s order. “Open the mill gate. Let the low fields take the water.” I made him a spare.',
    [
      option('stamp', 'Take an impression of the key', 'Preserve the smith’s mark without naming him.',
        'Tam gives you the soft metal. “Find Ivo. He saw your father long after dusk.”', { cost: { iron: a } }),
      option('book', 'Take the bill to Bell Ferry', 'Put the king’s purchase on record.',
        'Tam adds a date. “Ivo asked me to mend the ferry bell that night. Go and ask him why.”'),
    ]);
  if (d.file === 'grain' && !d.proof) return story('proof', 'mara', 'The driver’s copy',
    'Ask Mara why the grain left the keep before the storm.',
    'Your father knew the gate would drown those farms. Those seven sacks were his first payment. Here’s my copy. I kept it in my shoe to cover a nail.',
    [
      option('scrap', 'Keep the scrap dry', 'Carry the king’s written order to Bell Ferry.',
        '“Open the mill gate. Let the low fields take the water.” Mara says Ivo saw your father there at midnight.'),
      option('press', 'Make a copy for the families', 'Give every family a claim for the damage.',
        'The carters copy out the order for all thirteen families. One name comes up again and again. Ivo.', {
          cost: s.endings.bread || d.count === 'names' ? {} : { wood: a } }),
    ]);
  if (!d.midnight) return story('midnight', 'ivo', 'The last crossing',
    'Find out who rang the ferry bell at midnight.',
    (d.alarm === 'bell' ? 'Remember the three little dents? Your father made them with his ring at midnight.' :
      'Your father rode in at midnight, shouting names. The tongue was already gone from the bell. He struck it three times with his ring.') +
      ' I rowed out. The bank gave way under him.',
    [
      option('ring', 'Take a rubbing of the dents', 'Show that the king was alive after dusk.',
        'Three little crowns in the bronze. Ivo writes the hour under them and signs it.'),
      option('crews', 'Ask the crews to stand witness', 'Bring the ferry crews to the hearing.',
        'Six crews sign the sheet. They name the thirteen families the king called out.', {
          disabled: s.endings.river || d.drill === 'three' || c.stats.rescue ? '' : 'Pass the ferry drill, finish Bell Ferry or make a rescue.' }),
      option('rescue', 'Ask who pulled him out', 'Visit the healer for a second account.',
        'Ivo twists the wet end of his sleeve. “Ren tried until morning.”'),
    ]);
  if (d.midnight === 'rescue' && !d.patient) return story('patient', 'ren', 'What the healer kept',
    'Recover the king’s ring from Reed Marsh.',
    'I found him under a willow. The ring was twisted flat on one side. I didn’t know where to send it. Varric said you were dead too.',
    [
      option('return', 'Take the ring to the hearing', 'Show Varric the damage.',
        'The flattened gold still holds a little bronze from the bell.', { xp: 12 }),
      option('grave', 'Leave the ring at the grave', 'Take a signed account instead.',
        'Ren signs his name beside Ivo’s. The two men agree on the hour.', { xp: 12 }),
    ]);
  if (!d.testimony) return story('testimony', 'sefa', toll.title,
    'Free Safiye with a public petition, supplies or an escort.',
    'He was alive at midnight. That breaks the charge. Now get me out of here. I won’t put the guards’ names in the book. They have families down there too.',
    [
      option('petition', 'Have the crews petition for her', 'Deliver the order under a public seal.',
        toll.petition, {
          disabled: d.midnight === 'crews' || d.midnight === 'rescue' || d.proof === 'press' || s.endings.bread || s.endings.river
            ? '' : 'Finish the mill or ferry agreement for signatures.' }),
      option('bond', 'Post the clerk’s bond', 'Leave the guard a surety in coin.',
        toll.bond, { cost: { coin: 2 * b } }),
      option('pass', 'Trade for a travel pass', 'Feed the watch while a magistrate hears her case.',
        toll.pass, {
          cost: hard(c) ? { grain: b, wood: a } : { grain: a } }),
      ...(battle(c) ? [option('escort', 'Offer an armed escort', 'The guards know your work on the road.',
        'The guard admits he saw you fight. “She can leave. Keep your people out of this yard.”', {
          disabled: c.stats.kills >= (hard(c) ? 3 : 1) ? '' : 'Win ' + (hard(c) ? 'three fights.' : 'a fight.') })] : []),
    ]);
  if (!d.charge) return story('charge', 'varric', 'Two cups',
    'Confront Varric at Stonemere Keep.',
    'I laid a place for you every night for a week. Then I stopped. The town would have drowned with the farms if I’d kept that gate shut. What does your witness say?',
    [
      option('hour', '“Father rang the bell at midnight.”', 'Challenge the hour in Varric’s accusation.',
        '“I know.” Varric pours the second cup. “If I’d told them whose order it was, they’d have pulled this keep apart.”', { xp: 16 }),
      option('order', '“He ordered it. You obeyed.”', 'Make Varric answer for the families.',
        '“And you got the blame. I needed the grain to stay in the keep. I thought I had the whole winter to bring you home.”', { xp: 12 }),
      ...(d.patient === 'return' ? [option('ring', 'Place the ring on the table', 'Let Varric turn it over.',
        'Varric tries the ring on. “He used to knock on my door with that. Three little taps.” He signs a confession.', { xp: 18 })] : []),
    ]);
  if (hard(c) && !d.repair) return story('repair', 'oda', 'The cost of a pardon',
    'Ask Oda what the families want before you settle with Varric.',
    'You can pardon him for what he did to you. What about us? My neighbours lost a year’s crop.',
    [
      option('charter', 'Sign the mill or river charter', 'Include the thirteen families in its benefits.',
        'Oda checks all thirteen names and puts her mark beside them.', {
          disabled: s.endings.river || s.endings.bread ? '' : 'Finish the mill or ferry agreement.' }),
      option('boards', 'Provide the first roof timbers', 'Deliver lumber or point to a built house.',
        'Oda puts a mark on your plan. “Leave room for a wheelchair here.”', { cost: c.built.house ? {} : { wood: b } }),
      option('grain', 'Buy seed for the first planting', 'Guarantee a harvest before the hearing.',
        'Oda opens the sack and counts out thirteen portions.', { cost: { grain: b } }),
    ]);
  return story('crownLaw', 'varric', 'The price of a name',
    'Decide who answers for the flood at Stonemere Keep.',
    'The charge is struck. Your name is clear. Shall I tell the town what our father did? They saved this keep from the water. They might burn it themselves.',
    [
      finish('assembly', 'Give the families a public hearing', 'Safiye reads the order aloud. Mara asks who will pay for the first house. Varric raises his hand.'),
      finish('compact', 'Keep him on the throne for reparations', 'Varric turns the tolls over to the families. The two of you finish your tea in silence.', {
        reward: { coin: 4 } }),
      finish('reign', 'Accept a crown the town can recall', 'Varric takes off the crown. You swear your oath on the steps, where the whole town can hear.', {
        cost: d.charge === 'ring' || d.midnight === 'crews' || c.built.tower ? {} : { coin: 2 * b } }),
    ]);
}
