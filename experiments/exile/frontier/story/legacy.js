import { fnv1a } from '../../../kit/seed.js';
import { formatGoods } from '../progress.js';
import { commissions, commission, applyCommission, validCommission } from './commissions.js';
import { atHill, fromHome } from './mill-note.js';
import { crossingSignal } from './ducks.js';
import { tableOffer, tableDeed } from './table.js';
import { CAMPAIGNS, ENDINGS, finish, hard, load, mission, option } from './scenes.js';

// The next household inherits the consequences of all three charters. Nobody is
// asked to solve the founder’s murder case twice. Each era brings a new pressure.
const eras = [
  {
    commission: 'ditch',
    bread: ['The still wheel', 'The mill wheel stalled during a dry spell. Some farms are still waiting for flour.'],
    river: ['A town in the mud', 'When the river was low, people found the roofs of an old village. The crews still need a safe crossing.'],
    crown: ['Two deeds to one field', 'Thirteen families want their old farms back. Other people built homes there when the water fell.'],
    mill: 'The dry spell left the mill short of water. Farmers have been grinding grain by hand.',
    cargo: 'Three crews need help with barges caught on a mudbank. They have little drinking water left.',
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
    bread: ['Ice on the paddles', 'A frost split the mill wheel’s paddles. Grain is waiting, and the miller cannot grind it.'],
    river: ['The white road', 'A loaded cart fell through the river ice during a freeze. The crossing crews still need a safe route.'],
    crown: ['A winter lease', 'A late thaw kept the winter tenants in their rooms after their lease ended. The summer tenants arrived and found no space.'],
    mill: 'The wheel still needs repair after the frost. Farmers have been grinding grain by hand.',
    cargo: 'Three families were crossing with their carts when the river rose. The ferryman tied the carts together so none would be swept away.',
    record: 'The leases refer to the thaw, and the two families disagree on the date it happened.',
  },
  {
    commission: 'salt',
    bread: ['A white crust', 'The sea came over the bank at high water. The barley on the low farms is white with salt.'],
    river: ['Water at both ends', 'During high tide the river ran backwards. One crew had to row hard to reach the landing.'],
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
    cargo: 'A horse cart is stranded below the slide. Someone answered the rescue bell from the ledge.',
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
    bread: ['Nobody at the fair', 'The last harvest brought more grain than the fair could sell. Three buyers came for a hundred loads.'],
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
  const scene = (...args) => {
    const q = applyCommission(s, c, r, { ...mission(id, ...args), label });
    if (id === 'river') crossingSignal(s, c, q);
    // Quote only this step, after public works and any concession. A full
    // pack is never a prerequisite for seeing what a choice will cost.
    const prices = new Set(q.choices.filter(o => !o.disabled).map(o => formatGoods(o.cost)));
    const optional = prices.delete('');
    if (prices.size && q.stage !== 'evidence') q.objective += (optional ? ' Optional · ' : ' Bring ') +
      [...prices].join(' or ') + '.';
    return q;
  };
  const field = commission(s, c, id, r, scene);
  if (field) return field;
  const material = fnv1a([s.seed, s.generation, id]) % 2 ? 'stone' : 'wood';
  if (id === 'bread') {
    if (!d.mill) return scene('mill', 'nell', label, 'Help the miller get flour to the valley.', memory + problem,
      [
        option('stones', 'Make a hand mill for every farm', 'Ask the smith to shape the stones.',
          'The miller gives you a stone no larger than your hand. “That size. Even the little farms need one.”'),
        option('pool', 'Open the reserve',
          fromHome(s) && !c.record && !c.deceased.includes('oda') && !s.memorial?.oda ?
            'Take ' + s.legacy.from + '’s note to the hill kitchen.' : 'Set up a shared kitchen on the hill.',
          'The miller rolls a barrel into the yard. “Find a dry place to cook.”', {
            cost: old === 'commons' || c.built.granary ? {} : { grain: a } }),
      ]);
    if (!d.hands) return d.mill === 'stones'
      ? scene('hands', 'tam', 'The stone yard', 'Ask the smith to make hand mills.', k.mill + ' Who’ll teach a whole valley to dress its own stones?',
        [
          option('school', 'Train the first crew', 'Help train a crew to teach the farms.',
            'The first set turns out gritty flour. By the third set everyone is asking for bread.', {
              cost: old === 'seed' || c.stats.craft >= 4 || c.built.forge ? {} : { iron: a } }),
          option('yard', 'Hire the stone yard', 'Have the quarry cut them all at once.',
            'Forty stones in a line. Each bears the maker’s mark.', { cost: { stone: b } }),
        ])
      : scene('hands', 'oda', 'Thirty places', 'Help the hill kitchen.',
        k.mill + ' There are seats for thirty here. I counted forty coming up the road.',
        [
          option('benches', 'Extend the benches', 'Make room for a single sitting.',
            'Everyone squeezes in. The cooks eat with the guests.', { cost: { wood: a } }),
          option('shifts', 'Feed two sittings', 'Keep the pots hot longer.',
            'The first sitting stacks the bowls for the second.', { cost: { grain: a } }),
          ...atHill(s, c),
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
      'We’ve found a way to feed the valley. The crews want an agreement for the next harvest. What should it cover?',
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
    const reed = d.fleet === 'reed' || d.fleet === 'duckBoat';
    if (!d.pass) return scene('pass', reed ? 'ren' : 'oda', 'Too much weight',
      'Help rescue the crews.', k.cargo + ' Take the cargo first and they’ll lose the light. Take the crews and someone has to pay for the load.',
      [
        option('crew', 'Take the crews first', 'Bring the crews to safety. The drivers bear the cost of the cargo.',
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
        option('clerk', 'An independent clerk', 'Give a clerk authority to stop an unsafe crossing.',
          'The smith hires the first keeper and puts the weights in the open.', { cost: old === 'spans' ? {} : { coin: b } }),
      ]);
    return scene('riverLaw', 'ivo', 'A year of safe passage', 'Renew the crossing charter.',
      'The crews have a safer way across. Which work should we take on next?',
      [
        finish('ferries', 'Put the fleet on a public route', 'The ferryman draws a timetable on the landing wall.'),
        finish('spans', 'Build a permanent road crew', 'The workers mark the high path in white.', { cost: d.fleet === 'high' ? {} : { stone: a } }),
        finish('reeds', 'Clear the old floodplain', 'The crews carry the first timbers uphill.', { cost: reed ? {} : { wood: a } }),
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
    'Find a way for both claimants to stay.', k.record + ' Both families are asking for a decision.',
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
    'Help the families appeal.',
    'More families have come to appeal. I can host a hearing if we can feed them or heat the hall.',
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
      finish('reign', 'Swear the watch oath before the assembly', 'You take the oath. The clerk sets a date for the next vote.', {
        cost: old === 'reign' || c.built.tower || d.tenure === 'table' ? {} : { coin: b * 2 } }),
    ]);
}
