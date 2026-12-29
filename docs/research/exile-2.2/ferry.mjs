// node docs/research/exile-2.2/ferry.mjs
// Walk the road with ordinary inputs. Restore the same arrival before
// asking the stall to buy, filling the order or letting the clock run.
import assert from 'node:assert/strict';
import { conversation } from '../../../experiments/exile/frontier/story/treaty.js';
import { context } from '../../../experiments/exile/frontier/life.js';
import { move, settle, choose, replay } from '../../../experiments/exile/hf/playback.js';
import { exported, readJourney } from '../../../experiments/exile/frontier/record.js';
import { reopen, snapshot } from '../../../experiments/exile/hf/host.js';
import { command } from '../../../experiments/exile/frontier/simulation.js';
import { bearing, siteAt } from '../../../experiments/exile/frontier/valley.js';
import { itinerary } from '../../../experiments/exile/frontier/roadbook.js';
import { rememberedRoutes, localPrice } from '../../../experiments/exile/frontier/price-book.js';
import { commission, lotQuote, orderLoad } from '../../../experiments/exile/frontier/economy.js';
import { clockAt } from '../../../experiments/exile/frontier/mechanics.js';
import { level, xpAt } from '../../../experiments/exile/frontier/progress.js';

const site = 'crossing';
const cartRoute = process.argv.includes('--cart');
const direct = !cartRoute && process.argv.includes('--direct');
const session = settle({ seed: 1347552443, difficulty: 'hearth', lived: true });
const { w } = session, p = w.players.p1;
function walkTo(target) {
  while (siteAt(p) !== target) {
    assert(w.tick < 618, 'Missed the morning bid');
    const yaw = bearing(p, itinerary(w, p, target).step);
    move(session, 1, { yaw, x: Math.sin(yaw), z: -Math.cos(yaw), sprint: true });
  }
}
function act(world, action) {
  const r = command(world, p.id, action);
  assert(r.ok, r.message);
}

if (cartRoute) {
  const cart = conversation(w, p, 'mara', context(w, p), 'opening').choices.find(o => o.key === 'cart');
  const answer = await choose(session, { kind: 'choice', npc: 'mara', choice: cart.id });
  assert(answer.ok, answer.message);
}
const start = p.bag.coin;
assert.deepEqual([start, p.bag.wood, p.xp], cartRoute ? [18, 6, 8] : [15, 4, 0]);
assert.equal(xpAt(2, p), 25);
// A second discovery and answering Mara each earn 8 XP.
if (!direct && !cartRoute) {
  walkTo('hill');
  walkTo('camp');
}
walkTo(site);
const bid = localPrice(w, p, 'wood');
const notes = new Map([['wood', new Map([[site, bid]])]]);
walkTo('camp');
const [{ bill, to, revenue }] = rememberedRoutes(w, p, notes, 'wood');
assert.deepEqual([to, bill.amount, bill.price, revenue], [site, 2, 8, 10]);
const receipt = await choose(session, { ...bill, to, estimate: revenue });
assert(receipt.ok, receipt.message);
walkTo(site);
assert.deepEqual([p.bag.coin, p.xp], [start - 8, direct ? 10 : 18]);

const quote = world => lotQuote(world, world.players.p1, site, 'wood', 'sell', 2);
function finish(deliver) {
  const branch = reopen(snapshot(w));
  const buyer = branch.market[site], rider = branch.players.p1;
  const { coin, wood } = buyer, xp = rider.xp;
  const order = commission(branch, rider, site);
  act(branch, deliver ? { kind: 'order', id: order.id, load: orderLoad(rider, order) } : quote(branch));
  const saved = reopen(snapshot(branch)), restored = saved.players.p1;
  assert.deepEqual(saved.market[site], buyer);
  assert.deepEqual(restored, rider);
  const slip = restored.tradeSlip;
  assert.deepEqual([slip.sold, slip.finished, slip.ordered || 0], [2, 1, deliver ? 2 : 0]);
  assert.deepEqual([buyer.wood, restored.bag.wood], [wood + 2, p.bag.wood - 2]);
  assert.deepEqual([buyer.coin, restored.bag.coin], [coin - slip.earned, p.bag.coin + slip.earned]);
  assert.equal(commission(saved, restored, site).done, deliver);
  return [slip.earned, restored.bag.coin - start, restored.xp - xp, level(restored)];
}

const timber = () => w.market[site].wood;
const samples = { 618: ['10:28', 5, 220], 938: ['11:45', 6, 220], 1205: ['12:49', 6, 230] };
for (const at of Object.keys(samples).map(Number)) {
  while (w.tick < at) {
    const stock = timber(), fish = w.market[site].fish;
    const prior = w.residents.ivo.contribution;
    move(session, 1, {});
    if (timber() !== stock) {
      assert.deepEqual([w.tick, stock, timber(), w.market[site].fish - fish, prior, w.residents.ivo.contribution, fish],
        [938, 10, 9, 2, 0, 2, 19]);
      console.log(clockAt(w, w.tick), 'Ivo finished fishing. Timber 10 → 9, trout 19 → 21.');
    }
  }
  assert.deepEqual([clockAt(w, w.tick), localPrice(w, p, 'wood').sell, w.market[site].coin], samples[at]);
  if (at === 618) {
    const file = exported(w, session.record);
    const check = await replay(readJourney(file), async () => {});
    assert.deepEqual(check.w.players.p1, p);
    assert.deepEqual(check.w.market, w.market);
  }
  const stall = finish(false), order = finish(true);
  const proceeds = at === 618 ? 10 : 11;
  assert.deepEqual(stall, [proceeds, proceeds - 8, 2, 1]);
  assert.deepEqual(order, [16, 8, 11, direct ? 1 : 2]);
  assert.deepEqual([p.bag.wood - 2, p.bag.coin + order[0]], cartRoute ? [6, 26] : [4, 23]);
  assert.equal(p.tradeSlip.estimate, 10);
  const summary = ([earned, profit, xp, rank]) =>
    earned + ' crowns, profit ' + profit + ', XP ' + (p.xp + xp) + ', level ' + rank;
  console.log(clockAt(w, at), 'Stall', summary(stall), '· Order', summary(order));
}

// One counterfactual, isolated from every playable outcome. Restore
// just the missing log and recompute the price without making a sale.
const control = reopen(snapshot(w));
assert.equal(timber(), 9);
control.market[site].wood++;
assert.equal(quote(control).price, 10);
assert.equal(commission(control, control.players.p1, site).reward, 16);
assert.equal(quote(w).price, 11);
