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
    'Your brother Varric says you killed your father, the king. Now he wears the crown. I pulled three things from the flood. My cart, seven sacks of barley and a case with the king’s seal. We can keep one. The guild takes the rest.',
    [
      option('grain', 'Split the seven sacks', 'Keep 4 barley to eat, sow or sell. Give 3 to the camp stall.',
        'The guild takes the wheels and the case. You spread the barley on the cart bed. Mara turns it by hand until it dries.', {
          lead: 'You dry the barley on the cart bed. The guild takes the cart and the case.', refers: 'nell',
          speech: 'Four sacks for you. Three for the stall. If you want to plant some, ask Nell at the mill.', reward: { grain: 4 }, xp: 8 }),
      option('cart', 'Save Mara’s cart', 'Get 3 crowns and 2 timber. Ride free to camp on cart routes you’ve found.',
        'The guild takes the load. You fix the broken wheel. Mara taps the seat beside her. “Going home? That’s yours.”', {
          lead: 'The guild takes the barley and the case. You mend the wheel. Mara taps the seat beside her.', refers: 'nell',
          speech: 'You saved my cart. See that seat? You ride home for free. Nell might have work for us at the mill.', reward: { coin: 3, wood: 2 }, xp: 8 }),
      option('case', 'Keep the sealed case', 'Show your father’s papers as evidence to Safiye at Toll Fort.',
        'You lay the papers on the cart bed. One line in your father’s hand reads “Open the mill gate. Let the low fields take the water.”', {
          refers: 'sefa', speech: 'That’s your father’s hand. Keep it dry. Show it to Safiye at Toll Fort.', xp: 8 }),
    ]);
}

export function bread(s, c) {
  const d = s.decisions, a = load(c, 0), b = load(c, 2), n = 2 * b;
  const credit = s.opening === 'cart', town = settled[c.settlement];
  const story = (...args) => mission('bread', ...args);
  if (!d.measure) return story('measure', 'nell', 'The last sowing',
    credit ? 'Ask Nell how to use the barley. If she needs a cart, delivery is free.' : 'Help Nell divide the barley between food and seed at the mill.',
    (s.opening === 'grain' ? 'Three sacks for Greywood. That helps. ' : 'Guild took all seven sacks, then. ') +
    'I’ve counted the sacks for the families six times. We can grind the barley for food or save it to plant. There isn’t enough for both. Can you help?',
    [
      option('seed', 'Set aside seed', 'Give barley for seed. Ask Oda for dry storage on Lambing Hill.',
        'Nell ties a red thread around the seed. “Oda has a barn up there. Ask her first.”', { cost: { grain: a } }),
      option('pot', 'Stretch the flour with fish', 'Add trout to the meal. Ask Ren who needs it most.',
        'Nell picks out the hard grains one by one. “Ren knows which doors won’t open for us.”', { cost: { fish: a } }),
      option('loan', 'Borrow from the carters', credit ? 'Keep 1 barley. Ask Mara to deliver the rest for free.' :
        `Keep 1 barley now. At camp, pay ${n} crowns or use ${b} timber for delivery. Skip the fee after two trades.`,
        'Nell drops a little sack in your palm. “Mara wants a word before we open the rest.”', { reward: { grain: 1 } }),
    ]);

  if (!d.supper) {
    const stores = c.built.field || c.built.granary;
    if (d.measure === 'seed') return bind(c, story('supper', 'oda', town ? 'The lambs come home' : 'The crowded barn',
      `Bring Oda ${b} timber for a loft or ${a} barley for bread.` +
        (stores ? ' You can also store the seed for free.' : ''),
      town ? town.barn + ' I’ve got my lambing pen back. How do we keep the lambs out of the seed?' :
        'Thirteen families sleep in my barn. Nell’s seed won’t all fit on the high shelf. We could build a loft. Or bake some of it tonight.',
      [
        option('loft', 'Raise a loft', town ? 'Store the seed above the lambing pen.' : 'Store the seed above the families’ sleeping space.',
          town ? 'Oda hoists the last sack. A lamb tugs the rope until a few grains fall.' :
            'Oda tests each plank with her heel. Thirteen blankets fit below it.', { cost: { wood: b } }),
        option('field', 'Use the settlement stores', 'Use a field or granary already built. Receive 2 barley.',
          'Oda puts the sacks under cover. She slips you a little sack of early barley.', {
            disabled: stores ? '' : 'Raise a field or granary first.', reward: { grain: 2 } }),
        option('meal', town ? 'Bake for the shepherds' : 'Bake bread for the barn',
          town ? 'Use barley to feed the shepherds tonight. Less remains for seed.' : 'Use barley to feed the families tonight. Less remains for seed.',
          town ? 'With the first sack gone, the rest fit on a shelf. Oda takes a hot loaf to each shepherd.' :
            'Under each blanket Oda tucks a heel of warm bread. Someone starts to sing.', { cost: { grain: a } }),
      ]));
    const healer = c.built.clinic || c.stats.rescue > 0;
    if (d.measure === 'pot') return story('supper', 'ren', 'One more bowl',
      `Bring Ren ${b} yarrow for the pot, or 1 trout plus ${a} timber.` +
        (healer ? ' The healer can deliver meals for free.' : ''),
      'Leave that bowl. There’s a woman under the stairs who won’t eat until everyone else has. What can we keep for her?',
      [
        option('hot', 'Keep the fire lit for her', 'Give her a hot meal away from the crowd.',
          'Ren sets a second chair by the fire. You hear them arguing about boats.', { cost: { wood: a, fish: 1 } }),
        option('herbs', 'Season a second pot', 'Share a seasoned pot with everyone at the dock.',
          'The woman under the stairs asks for the ladle. Soon she is running the kitchen.', { cost: { herb: b } }),
        option('clinic', 'Send a round with the healer', 'Use a clinic or a completed rescue to bring meals round.',
          'Ren adds a meal to every stop. He leaves an empty bowl on each sill for tomorrow.', {
            disabled: healer ? '' : 'Build a clinic or make a rescue.' }),
      ]);
    const backhaul = c.stats.trade >= 2;
    return story('supper', 'mara', 'The freight bill',
      credit ? 'Ask Mara to deliver Nell’s barley to Lambing Hill for free.' :
        `Settle Nell’s bill with Mara for ${b} timber or ${n} crowns.` +
        (backhaul ? ' A return load can cover the fee.' : ''),
      credit ? 'You mended my wheel. I can take Nell’s barley up the hill for free.' :
        'The guild wants a fee to carry Nell’s grain. You can pay them, mend a wheel for them, or arrange a return load. What suits you?',
      [
        ...(credit ? [option('owed', 'Ask for the promised lift', 'The carters take the barley to Lambing Hill. You still ride home free.',
          'Mara drives up the hill herself. She knows which way to lean on the bends.')] : []),
        option('wood', 'Fit a wheel to a grain cart', 'The guild takes the repair as payment.',
          'For the first time since the flood, you hear a loaded cart on the road.', { cost: { wood: b } }),
        option('paid', 'Pay the freight', 'The guild makes a second run. You receive 2 barley.',
          'Mara gives you the receipt. There’s a thumbprint beside each of twelve doors.', { cost: { coin: n }, reward: { grain: 2 } }),
        option('route', 'Find a return load', 'The guild waives the fee if you have made two trades.',
          'Wool out and barley back. With both loads paid for, the guild crosses off the fee.', {
            disabled: backhaul ? '' : 'Make two trades.' }),
      ]);
  }

  if (!d.count) return story('count', 'mara', 'The thirteenth door',
    'Compare the ration list with Mara’s route.',
    (town ? town.roll + ' The ration roll counts where each family slept on the night of the flood. Mother slept in our cart, so our family is missing.' :
      'There are thirteen families on my route and only twelve doors in the ration book. My family is missing because we live in a cart.') +
      ' The clerk counts hearths, so we get no bread. How can we be counted?',
    [
      option('names', 'Ask for a new roll', 'Ask Safiye to put the families’ names on a public ration roll.',
        'Mara spells her mother’s name twice. “Don’t let them file us under livestock again.”'),
      option('marks', 'Give each family a token', 'Ask Tam to make tokens without publishing the families’ names.',
        'Mara works a brass button loose. “There. Make yours about this size.”'),
      ...(s.endings.river ? [option('boat', 'Use the new crossing rolls', 'Ask the boat crews to confirm the number of families.',
        'The crews swear they carried thirteen families. The keep accepts their tally.')] : []),
    ]);
  if (d.count === 'names' && !d.roll) return story('roll', 'sefa', 'Where the road ends',
    'Take Mara’s petition to Safiye at the fort.',
    'The ration form asks for a chimney count. If I write zero for the carters, a clerk may mark their home vacant. What should I write instead?',
    [
      option('wheels', 'Write “two wheels”', 'Give the carters a legal address.',
        'Safiye sprinkles sand on the ink. The next name on the roll belongs to a boat.'),
      option('pages', 'Give them their own book', 'Bind a travel pass book for the families. Receive 3 crowns.',
        'Safiye copies the list for the mill. The carters pay you for the binding.', { cost: { wood: a }, reward: { coin: 3 } }),
    ]);
  if (d.count === 'marks' && !d.roll) return story('roll', 'tam', 'The shape of a meal',
    `Bring Tam ${b} timber, ${b} stone or ${a} iron for ration tokens.`,
    'We can give each family a token that matches a mark at the mill. The miller checks the match when they collect bread. Shall we use wood, stone or metal?',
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
    'We’ve made thirteen loaves. Now we need a rule for the mill and the next harvest. What should we promise the families?',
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
    (d.midnight ? 'Your father struck the bell with his ring when the tongue broke. We need a way to warn the far bank before the next flood.' :
      'A boat came loose in the flood and knocked the tongue out of our bell. Next time, how will the far bank know to run?'),
    [
      option('bell', 'Recast the bell tongue', 'Ask Tam to repair the bell at Cinder Mine.',
        d.midnight ? 'Ivo touches the three dents. “I’ll tell the smith to leave these.”' :
          'Ivo shows you the dent. There are three smaller dents below it, all the width of a ring.'),
      option('light', 'Set lamps along the bank', 'Ask Ren to arrange signal lamps at Reed Marsh.',
        'Ivo puts an empty lamp in your hand. “Ren can make one of these last all winter.”'),
      option('riders', 'Post runners on the hill', 'Ask Oda to mark a dry route on Lambing Hill.',
        'Ivo marks the waterline on your staff. “Tell Oda it came that high in a minute.”'),
    ]);
  if (!d.warning) {
    const offcuts = c.built.forge || c.stats.craft >= 2;
    if (d.alarm === 'bell') return story('warning', 'tam', 'A new tongue',
      `Bring Tam ${a} iron or ${b} stone for the bell.` +
        (offcuts ? ' You can also use offcuts for free.' : ''),
      'One peal for a boat. Two for livestock. Three for high water. I made the old tongue with a chip in it so you could hear it over the wind.',
      [
        option('iron', 'Cast the tongue in iron', 'The bell can carry up the hill.',
          'The sound reaches the sheep. Three peals warn of high water.', { cost: { iron: a } }),
        option('stone', 'Hang a stone hammer', 'Keep the smith’s iron for tools.',
          'Tam strikes three times for high water. It sounds like a pot dropped down a well.', { cost: { stone: b } }),
        option('forge', 'Shape the offcuts', 'Use the settlement forge or your own experience.',
          'You set a little chip in the edge. Three peals for high water.', {
            disabled: offcuts ? '' : 'Build a forge or craft twice.' }),
      ]);
    const borrow = c.built.boat || c.stats.fish >= 2;
    if (d.alarm === 'light') return story('warning', 'ren', 'Lamps in the reeds',
      `Bring Ren ${a} trout or ${b} timber for signal lamps.` +
        (borrow ? ' You can borrow oil for free.' : ''),
      'One lamp calls a boat. Two mean livestock. Three mean high water. My old teacher lit three once just to see who’d come.',
      [
        option('oil', 'Render oil for three lamps', 'Carry the warning downriver.',
          'One after another the landing lights up. Three lamps mean high water.', { cost: { fish: a } }),
        option('wood', 'Build a raised fire basket', 'Use small fires instead of oil.',
          'Ren covers each fire in turn. Three flames mean high water.', { cost: { wood: b } }),
        option('borrow', 'Train the dock hands', 'Borrow lamp oil from a working boat.',
          'The crews share their oil. Their rule is simple. Three lights for high water.', {
            disabled: borrow ? '' : 'Build a boat or fish twice.' }),
      ]);
    const scout = c.stats.explore >= 5;
    return story('warning', 'oda', 'A path above the water',
      `Bring Oda ${a} barley or ${b} stone for the high path.` +
        (scout ? ' You can also draw the route from memory.' : ''),
      'One flag calls a boat. Two send the flock down. Three mean high water. How do I get a runner up there in time?',
      [
        option('relay', 'Feed a relay crew', 'The last runner waits on the hill.',
          'A runner takes a flag in each hand and a third under one arm. Three for high water.', { cost: { grain: a } }),
        option('path', 'Mark the high path', 'Make it easy to find in the rain.',
          'Oda ties three flags to the last stone. High water.', { cost: { stone: b } }),
        option('scout', 'Use a route you’ve walked', 'Draw it from memory.',
          'Oda sticks three little flags in your map. High water.', { disabled: scout ? '' : 'Explore five places.' }),
      ]);
  }

  if (!d.drill) return story('drill', 'ivo', 'The first drill',
    'Return to Ivo. Remember the high water signal.',
    'The marker’s under water. We’re practising, but the herders don’t know that. How many signals do I give?',
    [
      option('one', 'One', 'Give one signal for high water.', 'One boat arrives at the wrong landing. A dozen people are still waiting.'),
      option('two', 'Two', 'Give two signals for high water.', 'Sheep fill the road to the river. The herders want an explanation.'),
      option('three', 'Three', 'Give three signals for high water.', 'Everyone climbs. Near the top Ivo stops to catch his breath. “Just like your father did.”', { reward: { coin: 3 }, xp: 14 }),
      option('guide', 'Check the rule with Ivo', 'Let the crew lead. They keep the practice fee.',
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
      option('plots', town ? 'Mark out a refuge on the hill' : 'Move the homes uphill',
        town ? 'Mark out a refuge above the flood.' : 'Mark out house plots above the flood.',
        'Oda drives the first stake herself. “I’ll have to find another winter pasture.”', {
          cost: c.built.house || c.built.levee ? {} : { wood: b } }),
      option('road', 'Give the crews a high road', 'Reserve the high ground for a dry approach to the ferry.',
        'Oda marks the road with stones. Families below the line still need a way out.', {
          cost: c.built.bridge || c.built.tower ? {} : { stone: b } }),
      option('lease', 'Lease half the field', 'Take Oda’s wool to Nell to arrange payment for the lease.',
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
  const watch = c.built.boat || c.stats.rescue;
  if (hard(c) && !d.storm) return story('storm', 'ren', 'A second crest',
    `Bring Ren ${a} yarrow or ${b} timber for the crew.` +
      (watch ? ' You can stand watch instead.' : ''),
    'Last night the river rose again. The ferry crew are off their feet. I can give them a place to sleep if someone else covers the dock.',
    [
      option('beds', 'Set up beds on the dock', 'Give the crew a dry watch.',
        'By dawn everyone has slept a little. Even Ren.', { cost: { wood: b } }),
      option('boat', 'Volunteer for a watch', 'Use a boat or your rescue experience.',
        'The water creeps up to the landing and stops. No signal tonight.', {
          disabled: watch ? '' : 'Build a boat or make a rescue.' }),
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
  ['The team makes three trips. By dusk the last cart is on dry ground.',
    'The team makes three trips. By dusk everyone is safe and the last load is on dry ground.'],
  ['Every boat on the water can see the way back. The healer tucks a little salve into your bag.',
    'Every boat on the water can see the way back. The healer tucks a little medicine into your bag.'],
  ['The guild takes the wheels and the case. You spread the barley on the cart bed. Mara turns it by hand until it dries.',
    'You keep four sacks of barley and leave three at the camp stall. Mara dries the grain on the cart bed. The guild takes the cart and the case.'],
  ['The guild takes the load. You fix the broken wheel. Mara taps the seat beside her. “Going home? That’s yours.”',
    'The guild takes the barley and the case. You mend the wheel. Mara taps the seat beside her. “You ride free back to camp. Every time.”'],
  ['You lay the papers on the cart bed. One line in your father’s hand reads “Open the mill gate. Let the low fields take the water.”',
    'You unfold the letter on the cart bed. Your father wrote, “Open the mill gate. Let the low fields take the water.” You keep his order as evidence. The guild takes the cart and the barley.'],
  ['“And you got the blame. I needed the grain to stay in the keep. I thought I had the whole winter to bring you home.”',
    '“They were at the granary with axes. I gave them your name. They went looking for you and left the grain alone. I told myself I’d bring you home before winter.”'],
  ['Nell ties a red thread around the seed. “Oda has a barn up there. Ask her first.”',
    'You set barley aside for seed. Nell ties a red thread around it. “Oda has a barn on Lambing Hill. Ask her about storage.”'],
  ['Nell picks out the hard grains one by one. “Ren knows which doors won’t open for us.”',
    'Nell adds your trout to the pot. “Ren knows who needs food. Take the first pot to him at Reed Marsh.”'],
  ['Ask for the promised lift', 'Ask for free delivery'],
  ['You enter “Ask for the promised lift” in the grain roll. The seal goes beside your name.',
    'You enter “Ask for free delivery” in the grain roll. The seal goes beside your name.'],
  ['Borrow from the carters', 'Order barley by cart'],
  ['You enter “Borrow from the carters” in the grain roll. The seal goes beside your name.',
    'You enter “Order barley by cart” in the grain roll. The seal goes beside your name.'],
  ['Oda puts the sacks under cover. She slips you a little sack of early barley.',
    'Oda puts the seed under cover. She gives you two sacks of early barley.'],
  ['Nell drops a little sack in your palm. “Mara wants a word before we open the rest.”',
    'Nell hands you one sack of barley. “That one’s yours. Ask at camp about sending the rest up the hill.”'],
  ['Mara drives up the hill herself. She knows which way to lean on the bends.',
    'Mara loads the barley and carries it up the hill. She waves you on ahead at the first bend.'],
  ['For the first time since the flood, you hear a loaded cart on the road.',
    'The guild accepts your repair as payment. Mara sets off with Nell’s grain.'],
  ['Mara gives you the receipt. There’s a thumbprint beside each of twelve doors.',
    'You pay the freight and receive two barley. Mara gives you a receipt. There’s a thumbprint beside each of twelve doors.'],
  ['Wool out and barley back. With both loads paid for, the guild crosses off the fee.',
    'You arrange wool for the outward trip and barley for the return. The guild uses both loads to cover its fee.'],
  ['I did. Had to tell him to stand three times before he got up.',
    'I’ll take his money. If anyone needs the seat, I’ll ask him to stand.'],
  ['Tried that once. My mother gave him my seat.',
    'I’ll keep the seat open. Mother wants to make a cushion for it anyway.'],
  ['She does have that look about her. Dismount and stand still by the cottage. She’ll inspect your sleeves.',
    'She has that look about her. The magistrate it is. I’ll tie the blue wool a little tighter before she loses it.'],
  ['You’ll hear me shout it at all hours. Stand still by the cottage and she’ll come for your sleeve. Horses scare her.',
    'You’ll hear me shout your name at all hours. I hope you answer when I mean you.'],
  // The first account can be signed at dawn, even if one sibling died
  // before the vote closed. Keep the old words in verified journeys.
  ['Lev gave me a door with a lock on it. First evening I just sat inside and listened to the rain stay out.',
    'I turned the key in my own workshop door. Then I turned it back. I’ve waited a long time to hear that little click.'],
  ['Yesterday the lambs got into the barley. I was halfway through shouting before I realised I had a field to shout about.',
    'The lambs got into the barley. I was halfway through shouting before I realised I had a field to shout about.'],
  ['My old bench came up in the net. I cut it into thirteen doorsteps. Lev says I should have made fourteen and kept one.',
    'My old bench came up in the net. I cut it into thirteen doorsteps. I could almost hear Lev telling me to keep one for myself.'],
  ['The first green shoot came up this morning. My sister knelt on the cold boards to get a better look. She stayed till breakfast.',
    'Dena used to say I’d never set foot on a boat. Here I am on my knees on the boards, looking at one green shoot.'],
  ['Every seventh morning I put a new edge on Lev’s sickle. He doesn’t need it done that often. I like to see him.',
    'I’ve put up a hook for sickles. Lev used to bring his in sharp as a razor. That meant put the kettle on.'],
  ['I row down with a tool that needs fixing. Dena signs it in and puts a second cup on the table. We’ve got very careful about mending things.',
    'We’ve got a ferry for the tools now. I used to take my sickle to Dena every week. There was always a second cup.'],
  ['The families take paid work downriver. Dena and Lev return with the carts.',
    'The families take paid work downriver. The carts return to Greywood.'],
  ['The southern yard pays a fair wage. I asked for a bench by the door. When Lev comes through with the team I can hear the bells.',
    'The southern yard pays a fair wage. I asked for a bench by the door. Lev taught me to tell the teams apart by their bells.'],
  ['Offer to carry a reply', 'Offer to seal the reply'],
  ['He writes you into the rota. He’ll come to the assembly if you need help.',
    'The healer finds someone to cover the rounds. “I can help at the assembly when you need me.”'],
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
  // An old route receipt names a person who may have died before the visit.
  if (text.endsWith(' can take a look at the marks.')) return 'You mark your next stop in the road book.';
  if (text.endsWith(boat)) return text.slice(0, -boat.length) + 'Medicine comes downriver with the morning boat.';
  return text.startsWith('Day ') ? text.replace(' · Salve #', ' · Medicine #') : text;
}

export function crown(s, c) {
  const d = s.decisions, a = load(c, 0), b = load(c, 2), sealed = s.opening === 'case';
  const story = (...args) => mission('crown', ...args);
  if (!d.file) return story('file', 'sefa', 'A charge in red ink',
    sealed ? 'Show Safiye the king’s order.' : 'Find Safiye on the road at Toll Fort.',
    'Varric swore you killed your father at the mill gate before dusk. I saw him sign. If I leave, the guards will take my book. Look here. A bill for two keys and a grain shipment record.' +
    (sealed ? ' Is that the king’s case?' : ' Who ordered the gate opened?'),
    [
      ...(sealed ? [option('order', 'Show the king’s order', 'Show Safiye the order, then ask Ivo at Bell Ferry about the ferry bell.',
        '“That’s his hand. He chose to flood the farms.” Safiye points to a second line. “Ring the bell at midnight.”', { xp: 15 })] : []),
      option('key', 'Find the other key', 'Ask Tam at Cinder Mine who took the second key.',
        'Safiye points to the bill for two keys in the old king’s name. “Ask Tam who took the second.”'),
      option('grain', 'Follow the grain shipment', 'Ask Mara at Greywood Camp about the grain shipment.',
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
      option('rescue', 'Ask who pulled him out', 'Ren’s testimony can free Safiye without a bond.',
        'Ivo twists the wet end of his sleeve. “Ren tried until morning.”'),
    ]);
  if (d.midnight === 'rescue' && !d.patient) return story('patient', 'ren', 'What the healer kept',
    'Ask Ren at Reed Marsh what he kept from that night.',
    'I found him under a willow. The ring was twisted flat on one side. I didn’t know where to send it. Varric said you were dead too.',
    [
      option('return', 'Take the ring to the hearing', 'Show Varric the damage.',
        'The flattened gold still holds a little bronze from the bell.', { xp: 12 }),
      option('grave', 'Leave the ring at the grave', 'Take a signed account instead.',
        'Ren signs his name beside Ivo’s. The two men agree on the hour.', { xp: 12 }),
    ]);
  const petition = d.midnight === 'crews' || d.midnight === 'rescue' ||
    d.proof === 'press' || s.endings.bread || s.endings.river;
  const escort = c.stats.kills >= (hard(c) ? 3 : 1);
  if (!d.testimony) return story('testimony', 'sefa', toll.title,
    'Free Safiye with ' +
      (petition ? 'a petition, ' : '') +
      (battle(c) && escort ? 'an escort, ' : '') +
      `${2 * b} crowns or a pass (${hard(c) ? `${b} barley and ${a} timber` : `${a} barley`}).`,
    'He was alive at midnight. That breaks the charge. Now get me out of here. I won’t put the guards’ names in the book. They have families down there too.',
    [
      option('petition', 'Have the crews petition for her', 'Ask for a public petition so Safiye can leave the fort.',
        toll.petition, {
          disabled: petition ? '' : 'Finish the mill or ferry agreement for signatures.' }),
      option('bond', 'Post the clerk’s bond', 'Pay a bond so Safiye can leave the fort.',
        toll.bond, { cost: { coin: 2 * b } }),
      option('pass', 'Trade for a travel pass', 'Give supplies in exchange for a travel pass for Safiye.',
        toll.pass, {
          cost: hard(c) ? { grain: b, wood: a } : { grain: a } }),
      ...(battle(c) ? [option('escort', 'Offer an armed escort', 'Offer protection so Safiye can leave. The guards know your work on the road.',
        'The guard admits he saw you fight. “She can leave. Keep your people out of this yard.”', {
          disabled: escort ? '' : 'Win ' + (hard(c) ? 'three fights.' : 'a fight.') })] : []),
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
  const charter = s.endings.river || s.endings.bread;
  if (hard(c) && !d.repair) return story('repair', 'oda', 'The cost of a pardon',
    `Help the families. Bring Oda ${b} barley` + (c.built.house ? ' or show her the house.' : ` or ${b} timber.`) +
      (charter ? ' Your charter also counts.' : ''),
    'You can pardon him for what he did to you. What about us? My neighbours lost a year’s crop.',
    [
      option('charter', 'Sign the mill or river charter', 'Include the thirteen families in its benefits.',
        'Oda checks all thirteen names and puts her mark beside them.', {
          disabled: charter ? '' : 'Finish the mill or ferry agreement.' }),
      option('boards', 'Provide the first roof timbers', 'Deliver lumber or point to a built house.',
        'Oda puts a mark on your plan. “Leave room for a wheelchair here.”', { cost: c.built.house ? {} : { wood: b } }),
      option('grain', 'Buy seed for the first planting', 'Give seed to the families for their first planting.',
        'Oda opens the sack and counts out thirteen portions.', { cost: { grain: b } }),
    ]);
  return story('crownLaw', 'varric', 'The price of a name',
    'Decide who answers for the flood at Stonemere Keep.',
    'The charge is struck. Your name is clear. Our father ordered the flood to save this town, and the families lost their homes. Shall I tell everyone what he did? The crowd may burn the keep when they hear.',
    [
      finish('assembly', 'Give the families a public hearing', 'Safiye reads the order aloud. Mara asks who will pay for the first house. Varric raises his hand.'),
      finish('compact', 'Keep him on the throne for reparations', 'Varric turns the tolls over to the families. The two of you finish your tea in silence.', {
        reward: { coin: 4 } }),
      finish('reign', 'Take the crown and answer to the assembly', 'Varric takes off the crown. You swear your oath on the steps, where the whole town can hear.', {
        cost: d.charge === 'ring' || d.midnight === 'crews' || c.built.tower ? {} : { coin: 2 * b } }),
    ]);
}
