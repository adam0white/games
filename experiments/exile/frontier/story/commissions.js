// A successor can take the direct route through all three charters. One
// charter also offers a field commission. Observation is counted from the
// offer, so someone else's purchase of an old listing cannot do the work.
import { person } from './people.js';
import { formatGoods } from '../progress.js';
import { ENDINGS, hard, load, option } from './scenes.js';

const routes = { bread: ['mill', 'hands'], river: ['fleet', 'pass'], crown: ['deeds', 'tenure'] };
const verbs = { harvest: 'Gather', craft: 'Craft', trade: 'Trade in person', fish: 'Fish' };

export const commissions = {
  ditch: {
    campaign: 'bread', name: 'The miller’s ditch', offer: 'Find the old watercourse',
    contact: 'ren', visit: 'Water is seeping out under my doorstep. We think an old channel runs beneath it. Can you find where the water comes from?',
    action: 'fish', proof: 'Show where the lines drift', result: 'The float moves upstream. The old course runs right under the road.',
    material: 'wood', hire: 'Send out a sounding raft', hired: 'A loose board comes up under the mill race. The channel is still there.',
    fallback: 'The healer gives you two maps. Both are old. Neither shows what the last flood did to the ditch.',
    judge: 'oda', hearing: 'There’s enough water to turn the little wheel or soak the seed beds. I can give you one hour before we have to dig.',
    a: ['Send the water to the beds', 'A line of farmers follows the water downhill, closing each furrow with a boot. The mill works by hand.', 'seed'],
    b: ['Turn the wheel for a public bake', 'The first sack is weighed on the step. The farmers carry water in milk churns.', 'scales'],
  },
  smoke: {
    campaign: 'river', name: 'The last wet acre', offer: 'Follow the fire line',
    contact: 'mara', visit: 'My cart stopped here. The fire came right up to the axle and went out. What held it?',
    action: 'harvest', proof: 'Bring a cutting from the bank', result: 'The soil under the grass is wet to the touch. The same strip runs for a mile.',
    material: 'stone', hire: 'Pay the ditch crew in paving stone', hired: 'The crew lifts a drain cover. There’s running water on the other side.',
    fallback: 'A black line on the axle records where the flames stopped. The carter cannot prove what stopped them.',
    judge: 'ren', hearing: 'A wet strip along the river could stop another fire. The carters want a paved firebreak wide enough to turn a team on.',
    a: ['Keep the meadow wet', 'A heron lands where the road was meant to go. The carters add a mile to the run.', 'reeds'],
    b: ['Pave a turning place', 'The next water cart turns in one sweep. A line of reeds is buried under the road.', 'spans'],
  },
  frost: {
    campaign: 'crown', name: 'Two keys to one room', offer: 'Try both keys in the lock',
    contact: 'tam', visit: 'The same room was let twice. One key fits on a warm day, one on a cold day. It’s the door frame I want to see.',
    action: 'craft', proof: 'Make a gauge for the gap', result: 'The door has two sets of hinge holes. Somebody fitted a second lock when the water was up.',
    material: 'iron', hire: 'Order a working copy of both locks', hired: 'The keys are a season apart. There’s a date on each old lock plate.',
    fallback: 'You wrap the two keys in a rag. Without a date the families have equal claims.',
    judge: 'mara', hearing: 'The winter tenant brought her bed. The summer tenant brought a loom as big as the bed. I have one dry cart.',
    a: ['Move the loom into the hall', 'The hall opens at dawn for the weaver. She pays her rent in cloth.', 'assembly'],
    b: ['Put the keep in charge of the second rent', 'The keeper signs for two dry rooms. The next hearing will examine the bill.', 'reign'],
  },
  salt: {
    campaign: 'bread', name: 'The salt on the stalk', offer: 'Test the mill’s second source',
    contact: 'sefa', visit: 'An inland cart came through with dry grain. The driver says the flour is already sold. I’d like to know what it cost.',
    action: 'trade', proof: 'Match a fresh market receipt', result: 'The sale was for straw. The clerk circles the word the driver left out.',
    material: 'coin', hire: 'Pay a clerk to copy the toll roll', hired: 'Three entries for the same cart. Only one names a buyer. That entry is for straw.',
    fallback: 'The clerk lends you the top sheet. It names a cart and a driver, but no buyer.',
    judge: 'ivo', hearing: 'The inland crews will sell us the grain for seed. They’ll give us the meal if we take the straw as well.',
    a: ['Buy whole grain for a second sowing', 'The farmers lay the kernels out to dry on their own coats. There is no extra bread today.', 'seed'],
    b: ['Take both loads for the oven', 'The straw goes into the first bake. The low farms will have to buy seed next year.', 'commons'],
  },
  scree: {
    campaign: 'river', name: 'Below the slide', offer: 'Lower a line into the cut',
    contact: 'tam', visit: 'A handcart dropped out of sight. I heard it land twice. We need to know whether that first ledge will hold.',
    action: 'craft', proof: 'Rig a dead weight', result: 'The stone bag comes back whole. There’s room on the ledge for a handrail and a narrow track.',
    material: 'rope', hire: 'Hire a quarry team with spare line', hired: 'The quarry workers lower a lamp. It stands level on a lip of good rock.',
    fallback: 'The smith marks the echo on a sketch. The next crew will have to feel for a foothold.',
    judge: 'oda', hearing: 'We can use the ledge to get to the boats below the slide, or make a path for pack animals above it. The teams are ready.',
    a: ['Cut steps to a new landing', 'The first boat carries the handcart home. The uphill road goes quiet.', 'ferries'],
    b: ['Notch a track round the slope', 'The pack ponies go first. The boat crew keep a line out in case they slip.', 'spans'],
  },
  wages: {
    campaign: 'crown', name: 'Paid in slate', offer: 'Find out what a slate token buys',
    contact: 'nell', visit: 'The quarry pays its hands in little pieces of slate. A woman brought me six for a loaf. I have no idea what they’re worth.',
    action: 'trade', proof: 'Compare a traveller’s price', result: 'Six buy a whole loaf at the gate and half a loaf at the quarry shop.',
    material: 'grain', hire: 'Bake a measure for each stall', hired: 'The loaves weigh the same. The price of one is twice the price of the other.',
    fallback: 'The miller wraps a token in brown paper. A worker has scratched twelve little marks round the edge.',
    judge: 'varric', hearing: 'The shop will take the tokens back tonight. Tomorrow the quarry has another shift to pay. Who promises the next wage?',
    a: ['Guarantee the exchange from the tolls', 'The clerk posts a rate at both doors. A purse of tolls stays behind the counter.', 'compact'],
    b: ['Ask a worker from each shift to set the rate', 'The night shift sends a cutter in a coat white with dust. She takes the first vote.', 'assembly'],
  },
  fair: {
    campaign: 'bread', name: 'A barn full of invitations', offer: 'Find the missing fair',
    contact: 'ivo', visit: 'I had empty boats on market day. The grain boats went on without unloading. There must have been a better price upriver.',
    action: 'fish', proof: 'Check the drift below the moorings', result: 'A string of fair ribbons comes out of the water. Each carries the wrong date.',
    material: 'wool', hire: 'Order a fresh set of fair ribbons', hired: 'The dyer shows you the old pattern. The date is a week out.',
    fallback: 'The ferryman finds a damp scrap of ribbon. The last figure on the date has run.',
    judge: 'sefa', hearing: 'Half the valley came last week. The other half is coming tomorrow. Some of the grain will spoil before the next market.',
    a: ['Set one date and let traders sell early', 'The book stays open for a week. A trader sells a full cartload by lantern light.', 'scales'],
    b: ['Bake it now and hold a supper', 'On the new market day the first thing people smell is a dozen fires. Little grain is left to sell.', 'commons'],
  },
};

function count(c, job) {
  const n = c.stats[job] || 0;
  return job === 'trade' ? Math.max(0, n - (c.stats.passiveTrade || 0)) : n;
}
const target = c => hard(c) ? 2 : 1;
const goal = (c, r) => verbs[r.action] + (target(c) === 1 ? ' once' : ' twice');

const hireCost = (c, r) => ({ [r.material]: load(c, 0) });
const hirePrice = (c, r) => formatGoods(hireCost(c, r));

function commissionOffer(s, c, r) {
  const contact = person(s, r.contact).name;
  return option('commission', r.offer, r.name + ' · ' + goal(c, r) + ' after accepting, pay ' + hirePrice(c, r) + ' to ' + contact + ', or carry the account without evidence.',
    contact + ' can help. ' + goal(c, r) + ' for evidence or go directly with a message.', {
      apply: a => { a.decisions.workStart = count(c, r.action); },
    });
}

export function commission(s, c, id, r, scene) {
  const d = s.decisions;
  const [first, second] = routes[r.campaign];
  if (id !== r.campaign || d[first] !== 'commission' || d.settlement) return null;
  if (!d.evidence) {
    const done = Math.min(target(c), Math.max(0, count(c, r.action) - d.workStart));
    const progress = verbs[r.action] + ' ' + done + '/' + target(c);
    return scene('evidence', r.contact, r.name, progress + '. See ' + person(s, r.contact).name + ' with proof, pay ' + hirePrice(c, r) + ' for help or carry the message free.',
      r.visit + ' ' + progress + ' since you accepted.', [
        option('own', r.proof, 'Earn a concession on one charter. You will choose which after this.', r.result, {
          xp: 12, disabled: done === target(c) ? '' : goal(c, r) + ' after taking the commission.' }),
        option('hire', r.hire, 'Earn a concession on one charter. You will choose which after this.', r.hired, { cost: hireCost(c, r) }),
        option('word', 'Carry the account as it stands', 'No concession without evidence.', r.fallback, { xp: 3 }),
      ]);
  }
  const proved = d.evidence !== 'word';
  const choice = (key, [label, message, ending]) => option(key, label,
    proved ? 'If you choose “' + ENDINGS[ending].title + '” later, the crew covers its cost or pays 3 crowns if it is free.' : 'No concession.', message, { apply: a => {
      a.decisions[second] = 'commission';
      if (proved) a.decisions.grant = ending;
    } });
  return scene('settlement', r.judge, r.name, 'Hear both claims with ' + person(s, r.judge).name + '.',
    (proved ? 'They accept the evidence. ' : 'They take your word for it. ') + r.hearing,
    [choice('a', r.a), choice('b', r.b)]);
}

export function applyCommission(s, c, r, q) {
  if (q.id !== r.campaign) return q;
  if (q.stage === routes[q.id][0]) q.choices.push(commissionOffer(s, c, r));
  const grant = s.decisions.grant;
  if (grant) {
    const award = q.choices.find(o => o.ending === grant);
    if (award) {
      if (Object.keys(award.cost || {}).length) {
        award.detail += ' · the crew covers the cost';
        award.cost = {};
      } else {
        award.detail += ' · a wage from the crew';
        award.reward = { coin: 3 };
      }
    }
  }
  return q;
}

export function validCommission(d, r, ctx) {
  const active = Object.values(routes).filter(([first]) => d[first] === 'commission');
  if (!active.length) return ['workStart', 'evidence', 'settlement', 'grant'].every(k => d[k] === undefined);
  if (!r || active.length !== 1 || active[0] !== routes[r.campaign] ||
      !Number.isSafeInteger(d.workStart) || d.workStart < 0) return false;
  const second = active[0][1];
  if (d.evidence !== undefined && !['own','hire','word'].includes(d.evidence)) return false;
  if (ctx && count(ctx,r.action) - d.workStart < (d.evidence === 'own' ? target(ctx) : 0)) return false;
  if (d.settlement === undefined) return d[second] === undefined && d.grant === undefined;
  if (!d.evidence || !['a','b'].includes(d.settlement) || d[second] !== 'commission') return false;
  return d.grant === (d.evidence === 'word' ? undefined : r[d.settlement][2]);
}
