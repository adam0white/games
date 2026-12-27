import { fnv1a } from '../../../kit/seed.js';
import { commissions, commission, applyCommission, validCommission } from './commissions.js';
import { tableOffer, tableDeed } from './table.js';
import { CAMPAIGNS, ENDINGS, finish, hard, load, mission, option } from './scenes.js';

// The next household inherits the consequences of all three charters. Nobody is
// asked to solve the founder’s murder case twice. Each era brings a new pressure.
const eras = [
  {
    commission: 'ditch',
    bread: ['The still wheel', 'The river is so low a cat slept in the wheel last night. Nobody has flour.'],
    river: ['A town in the mud', 'The river has pulled back. You can walk on the roofs of the old village.'],
    crown: ['Two deeds to one field', 'Thirteen families want their old farms back. Other people built homes there when the water fell.'],
    mill: 'The millrace is dry. Half a valley is turning stones by hand.',
    cargo: 'Three loaded barges sit on a mudbank. The crews are down to a jug of water a day.',
    record: 'The land deeds came out of the silt in a jar. Both sets bear a royal seal.',
  },
  {
    commission: 'smoke',
    bread: ['The mill fire', 'The mill roof burned. We carried out the grain in our shirts. The wheel still runs.'],
    river: ['The last wet meadow', 'Embers jumped the river last night. The marsh stopped them a field from camp.'],
    crown: ['The burnt roll', 'The keep lost a roomful of papers. Now two families claim the same pasture.'],
    mill: 'Every stone smells of smoke. The bakery is taking orders on the front step.',
    cargo: 'The fire crews used the last three carts. Everything else has to go by water.',
    record: 'The clerk copied the deed before the fire. A tenant has another copy with a different name.',
  },
  {
    commission: 'frost',
    bread: ['Ice on the paddles', 'The frost split a paddle and froze the rest to the wheel. The first sledge of grain is due.'],
    river: ['The white road', 'A merchant drove a loaded cart across the ice last night. This morning a wheel went through.'],
    crown: ['A winter lease', 'The thaw is late. The winter tenants can’t leave. The summer tenants are camping on the steps.'],
    mill: 'The wheel is a block of ice. A farmer is selling flour by the spoon.',
    cargo: 'Three families are waiting on thin ice. The old ferryman tied their carts together.',
    record: 'Both leases start on the day of the thaw. Each bank has a different idea of when that is.',
  },
  {
    commission: 'salt',
    bread: ['A white crust', 'The sea came over the bank at high water. The barley on the low farms is white with salt.'],
    river: ['Water at both ends', 'The tide has turned the river round. A crew went down before lunch and came back without turning a boat.'],
    crown: ['The moving boundary', 'The deeds say the fields end at fresh water. The fresh water has moved half a mile.'],
    mill: 'The miller will take only dry sacks from inland. Two boats are already waiting to unload.',
    cargo: 'A cargo of fresh water for the low farms has gone aground on a new bank.',
    record: 'The surveyor has brought a bottle from each side of the line. Neither family can taste the difference.',
  },
  {
    commission: 'scree',
    bread: ['The buried road', 'The hillside came down in the rain. The flour carts are on the wrong side of it.'],
    river: ['A road in the river', 'The rock face split before dawn. There’s a new hill between the boats and the town.'],
    crown: ['The land underneath', 'A wall of fallen rock has joined two farms. Both owners claim the spring that appeared below the stones.'],
    mill: 'There’s flour in the yard for one day. The next load is waiting for a way through the stone.',
    cargo: 'There’s a horse cart on a ledge below the slide. We can hear somebody answering the bell.',
    record: 'One farmer owned the old hill. The other owns the field that lies under it now.',
  },
  {
    commission: 'wages',
    bread: ['Bread on credit', 'Half the mill’s receipts are little grey quarry tokens. The grain boats will only take coin.'],
    river: ['The heavy boats', 'The quarry has booked every boat to carry slate for the roofs. The night workers walked home on the bank.'],
    crown: ['The quarry wage', 'The quarry owner wants to pay rent in slate. The people who cut the stone can’t buy a meal with it.'],
    mill: 'Without grain the wheel is quiet. The workers have offered to pay for the first sack themselves.',
    cargo: 'A barge lies low under a load of slate. A crew has been waiting for help since the middle of the night.',
    record: 'The quarry owns the house. The cutter who roofed it has a receipt for seven years of rent.',
  },
  {
    commission: 'fair',
    bread: ['Nobody at the fair', 'A good harvest for the first time in years. Bins full to the roof. At the fair we had three buyers for a hundred loads.'],
    river: ['The midnight fair', 'A floating fair has taken up the landing. A crew is trying to get a herd of cattle across in the dark.'],
    crown: ['A stall for life', 'Two people have papers for the same market stall. One inherited it. One made every board and peg.'],
    mill: 'The wheel has a queue all the way down the road. We need another place to grind or cook the grain.',
    cargo: 'A stall has slipped its moorings with half the fair still aboard.',
    record: 'One deed names the ground. The other names a wooden building and the stall inside it.',
  },
];
const era = s => eras[(s.generation - 2) % eras.length];
export function validFieldwork(s, stats) {
  return validCommission(s.decisions, s.generation > 1 ? commissions[era(s).commission] : null,
    stats && { difficulty:s.difficulty, stats });
}

export function campaigns(s) {
  if (s.generation === 1) return CAMPAIGNS;
  return CAMPAIGNS.map(({ id }) => ({ id, title: era(s)[id][0], hook: era(s)[id][1] }));
}

export function legacyMission(id, s, c) {
  const d = s.decisions, old = s.legacy.endings[id], k = era(s);
  const a = load(c, 0), b = load(c, 2);
  const [label, problem] = k[id];
  const memory = 'We still live by “' + ENDINGS[old].title + '”. ';
  const r = commissions[k.commission];
  const scene = (...args) => applyCommission(s, c, r, { ...mission(id, ...args), label });
  const field = commission(s, c, id, r, scene);
  if (field) return field;
  const material = fnv1a([s.seed, s.generation, id]) % 2 ? 'stone' : 'wood';
  if (id === 'bread') {
    if (!d.mill) return scene('mill', 'nell', label, 'Help the miller get flour to the valley.', memory + problem,
      [
        option('stones', 'Make a hand mill for every farm', 'Ask the smith to shape the stones.',
          'The miller gives you a stone no larger than your hand. “That size. Even the little farms need one.”'),
        option('pool', 'Open the reserve', 'Set up a shared kitchen on the hill.',
          'The miller rolls a barrel into the yard. “Find a dry place to cook.”', {
            cost: old === 'commons' || c.built.granary ? {} : { grain: a } }),
      ]);
    if (!d.hands) return d.mill === 'stones'
      ? scene('hands', 'tam', 'The stone yard', 'Bring stone or iron to the smith.', k.mill + ' Who’ll teach a whole valley to dress its own stones?',
        [
          option('school', 'Train the first crew', 'Lend them your tools.',
            'The first set turns out gritty flour. By the third set everyone is asking for bread.', {
              cost: old === 'seed' || c.stats.craft >= 4 || c.built.forge ? {} : { iron: a } }),
          option('yard', 'Hire the stone yard', 'Have the quarry cut them all at once.',
            'Forty stones in a line. Each bears the maker’s mark.', { cost: { stone: b } }),
        ])
      : scene('hands', 'oda', 'Thirty places', 'Bring supplies for the kitchen on the hill.',
        k.mill + ' There are seats for thirty here. I counted forty coming up the road.',
        [
          option('benches', 'Extend the benches', 'Make room for a single sitting.',
            'Everyone squeezes in. The cooks eat with the guests.', { cost: { wood: a } }),
          option('shifts', 'Feed two sittings', 'Keep the pots hot longer.',
            'The first sitting stacks the bowls for the second.', { cost: { grain: a } }),
        ]);
    if (!d.price) return scene('price', 'mara', 'A cart with two owners',
      'Negotiate the price of moving the grain.',
      'A merchant has half the cart. The hill needs all of it. I’ll lose my route if I leave that load behind.',
      [
        option('return', 'Fill the return trip with wool', 'The merchant keeps half the cart.',
          'The carter chalks up a night run. The wool will pay for it.', {
            disabled: old === 'scales' || c.stats.trade || s.endings.river ? '' : 'Trade once or settle the crossing.' }),
        option('late', 'Walk the second load back', 'Give up the driver’s fee.',
          'You take the lighter bags. One by one people come out of their homes to help.'),
        option('pay', 'Buy out the merchant’s share', 'Keep the route for next time.',
          'The carter hands you a brass token for the next journey.', { cost: { coin: b + 2 } }),
      ]);
    return scene('breadLaw', 'nell', 'What do we keep?', 'Renew the mill charter.',
      'We made it through. Now the crews want to do this every year. What stays?',
      [
        finish('commons', 'Fund a village oven', 'The cooks draw up a rota and put the first dozen loaves aside.'),
        finish('seed', 'Keep grain on the farms', 'The carriers leave a little seed at every stop.', { cost: d.mill === 'stones' ? {} : { grain: a } }),
        finish('scales', 'Publish the mill weights', 'The guild signs the price list and weighs its first sack in public.', {
          cost: d.price === 'return' || d.price === 'pay' ? {} : { coin: b } }),
      ]);
  }
  if (id === 'river') {
    if (!d.fleet) return scene('fleet', 'ivo', label, 'Meet the crossing crews at Bell Ferry.', memory + problem,
      [
        option('reed', 'Find a passage through the reeds', 'Take sounding poles to the healer.',
          'The ferryman marks a channel behind the old willow. “Test every yard.”'),
        option('high', 'Reopen the road above the flood', 'Take the old map to the hill.',
          'The ferryman unrolls a map. The road ends halfway up the hill.'),
      ]);
    if (!d.pass) return scene('pass', d.fleet === 'reed' ? 'ren' : 'oda', 'Too much weight',
      'Bring ' + material + ' or supplies for a rescue.', k.cargo + ' Take the cargo first and they’ll lose the light. Take the crews and someone has to pay for the load.',
      [
        option('crew', 'Take the crews first', 'Return for the cargo tomorrow.',
          'Everyone gets home. The drivers split the cost of the lost cargo.', { cost: old === 'ferries' || c.built.boat ? {} : { grain: a } }),
        option('cargo', 'Mark a safe route and split the load', 'Save both with spare materials.',
          'By the last trip the light is gone. Lamps along your route bring the crew home.', { cost: { [material]: b } }),
        option('help', 'Use a trained rescue team', 'Rely on your crews.',
          'The team makes three trips. By dusk the last cart is on dry ground.', {
            disabled: c.stats.rescue >= 2 || c.built.levee || old === 'reeds' ? '' : 'Make two rescues or raise a levee.' }),
      ]);
    if (!d.safety) return scene('safety', 'tam', 'The weight of a cart',
      'Ask the smith to make a new load gauge.',
      'I can build a gauge that fits a cart. I can’t make a carter use it. Who gets to stop a crossing?',
      [
        option('crew', 'The crossing crew', 'Let a worker call a halt.',
          'The smith stamps a red line on the gauge and gives each crew a copy.'),
        option('clerk', 'An independent clerk', 'The fort pays for the gauge.',
          'The smith hires the first keeper and puts the weights in the open.', { cost: old === 'spans' ? {} : { coin: b } }),
      ]);
    return scene('riverLaw', 'ivo', 'A year of safe passage', 'Renew the crossing charter.',
      'One season without a lost crew. Which work should we take on next?',
      [
        finish('ferries', 'Put the fleet on a public route', 'The ferryman draws a timetable on the landing wall.'),
        finish('spans', 'Build a permanent road crew', 'The workers mark the high path in white.', { cost: d.fleet === 'high' ? {} : { stone: a } }),
        finish('reeds', 'Clear the old floodplain', 'The crews carry the first timbers uphill.', { cost: d.fleet === 'reed' ? {} : { wood: a } }),
      ]);
  }
  if (!d.deeds) return scene('deeds', 'sefa', label, 'Hear the new claims at the toll fort.', memory + problem,
    [
      option('family', 'Listen to the tenants', 'Ask the carter who lived there first.',
        'The clerk slides a stack of receipts across the table. “Some of these are older than me.”'),
      option('law', 'Look for the original deed', 'Take the copies to the keep.',
        'The clerk folds both documents together. “Keep them that way. I want the steward to see both.”'),
    ]);
  if (d.tenure === 'ask') return tableDeed(s, c, scene);
  if (!d.tenure) return scene('tenure', d.deeds === 'family' ? 'mara' : 'varric', 'The two signatures',
    'Find a way for both claimants to stay.', k.record + ' Both families are outside with their goods.',
    [
      option('lease', 'Split the lease by season', 'Pay for the first move.',
        'The families swap keys. One keeps the barn until the new roof is on.', {
          cost: old === 'compact' || c.built.house || s.endings.bread ? {} : { wood: b } }),
      option('plot', 'Mark out a second plot', 'Use the boundary markers.',
        'The surveyor splits the field down the middle. Both kitchens have a garden.', { cost: { stone: a } }),
      option('vote', 'Ask the assembly to arbitrate', 'Leave the deeds in public view.',
        'The assembly writes one lease for two families. The old seals sit beside each other.', {
          disabled: old === 'assembly' || s.endings.river ? '' : 'Renew the crossing charter to call a hearing.' }),
      ...tableOffer(s),
    ]);
  if (hard(c) && !d.appeal) return scene('appeal', 'oda', 'Another knock',
    'Take grain or wood to the families appealing the decision.',
    'If you settle one claim, ten more turn up at your door. I can host the hearing. You’ll have to feed them.',
    [
      option('food', 'Feed the assembly', 'Put the kitchen to work.',
        'Nine claims go home settled. The last two families agree to talk again in spring.', { cost: { grain: b } }),
      option('fire', 'Heat the hall', 'The families bring their own food.',
        'The fire burns through the night. By morning everyone has a place to stay.', { cost: { wood: b } }),
    ]);
  return scene('crownLaw', 'varric', 'The next name', 'Settle who hears the next claim.',
    (d.tenure === 'table' ? 'The tenants have covered the watch fee. ' : '') +
    'Your household has done this once before. Do we keep the old law or write a new one?',
    [
      finish('assembly', 'Seat a speaker from each family', 'The first hearing takes place outside. Everyone can see the signatures.'),
      finish('compact', 'Set up a fund for disputed land', 'The steward sets aside a share of the tolls for moving costs.'),
      finish('reign', 'Serve at the people’s pleasure', 'You take the oath. The clerk sets a date for the next vote.', {
        cost: old === 'reign' || c.built.tower || d.tenure === 'table' ? {} : { coin: b * 2 } }),
    ]);
}
