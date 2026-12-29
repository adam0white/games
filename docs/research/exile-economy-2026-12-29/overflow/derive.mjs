// Optional audit of the original synthetic files. Emit only derived market and census counts.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const hashes = {
  'start/complete.journey.json':'86512a2704d917d38211d49a51d76b5f36dd3b6636fcaee4c16dfa9364ea73c5',
  'h1-0.ndjson':'359d6d39d6f5ebdc754045df11fecf4580023f4ddb7d79616a123d10f59df0a0',
  'h1-1.ndjson':'2ea281a1649817a6c5a11d16c5c1f74580ef82d175d6a665c0aa9156512e3a1e',
  'h6-0.ndjson':'10c99b2e99b5612b52c7d617cf3422fb1970bb1562eb4302e64d8e004e2b2000',
  'h6-1.ndjson':'c78d97f012a453b2a80aaee1de5244c0767e97475dab0434db919db377c12c65'
};
const sum = (rows,fn) => rows.reduce((n,row) => n + fn(row),0);
const sites = ['camp','crossing','fort','harbour','hill','keep','marsh','mill','mine'];
const meals = ['bread','fish','grain','meal'];

export function derive(directory) {
  function read(name) {
    const bytes = readFileSync(join(directory,name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),hashes[name],name);
    return bytes.toString();
  }
  const start = JSON.parse(read('start/complete.journey.json'));
  const w = JSON.parse(start.body), {moves} = JSON.parse(start.steps);
  const actions = moves.filter(row => row[0] === 0);
  assert.equal(moves.length,103);
  assert.equal(actions.length,37);
  assert(actions.every(row => row[2] === true));
  assert.deepEqual([w.version,w.seed,w.difficulty,w.lived,w.day,w.tick,w.dayLength,w.dayTime],
    [10,1,'hearth',1,3,12226,6000,226]);
  assert.deepEqual([w.built.granary,w.stores.grain,w.tech],[3,0,['weaving','rigging','hoist','ledger']]);
  const opening = sum(Object.values(w.market),m => m.coin) + sum(w.carriers,c => c.coin) + w.players.p1.bag.coin;
  const ledger = [];
  for (const seats of [1,6]) {
    const control = [];
    for (const trial of [0,1]) {
      const [header,...rows] = read('h'+seats+'-'+trial+'.ndjson').trimEnd().split('\n').map(JSON.parse);
      assert.deepEqual([header.begin,header.tick,header.seats,header.trial,rows.length],[3,12226,seats,!!trial,64]);
      if (trial) assert.deepEqual(header.lives,control[0].lives);
      if (trial) assert.equal(header.hash,control[0].hash);
      else control.push(header,...rows);
      let reserve = 0, kitchen = 0, crowns = opening + 15*(seats-1);
      for (const [i,row] of rows.entries()) {
        const {day,lives,market:m,grain:g} = row;
        const ref = control[i+1];
        assert.deepEqual([day,m.day,m.weather,m.season],[i+3,i+3,ref.market.weather,ref.market.season]);
        assert.match(row.hash,/^[0-9a-f]{64}$/);
        if (trial) assert.equal(row.hash === ref.hash,day+1 < 18);
        const groups = [lives.posts,lives.workshops,lives.civilians,lives.travellers];
        assert.deepEqual(groups.map(g => g.total),[8,6,7,seats]);
        assert(groups.every(g => g.alive === g.total && !g.downed));
        const residents = groups.slice(0,3);
        assert(residents.every(g => Math.abs(g.leadMinutes) <= .96));
        assert.deepEqual([g.initial,g.dose,g.take],[reserve,5,seats===6 ? 5 : 0]);
        reserve = Math.min(16,reserve+6)-g.take;
        assert.equal(g.remaining,reserve);
        kitchen += g.given;
        const pot = lives.kitchens;
        assert.equal(pot?.fromGranary ?? 0,kitchen);
        if (pot) assert.equal(pot.served + pot.stock,pot.fromStalls + kitchen + pot.gifts);
        assert.equal(g.spare,g.initial+6-reserve-g.take-g.given);
        assert(g.spare >= 0 && g.given >= 0);
        assert.equal(g.shelf,trial ? Math.max(0,Math.min(2,g.spare,8-g.measure)) : 0);
        assert.equal(g.g+g.onWagon,g.measure+g.shelf);
        assert.equal(g.boundary,0);
        assert.equal(!!g.local,g.g > 0);
        crowns += m.gain-m.wages;
        assert.deepEqual([m.gap,m.crowns],[0,crowns]);
        assert.deepEqual(Object.keys(m.shelves).sort(),sites);
        assert.deepEqual(m.missed,Array.from(new Set(m.missed)));
        assert(m.missed.every(site => sites.includes(site)));
        const trades = Object.values(m.trades);
        const receipts = row.jobs.map(j => j.receipt).filter(r => r?.day === day);
        const stops = receipts.filter(r => r.units > 0);
        const orders = stops.filter(r => r.hire?.from === 'camp' && r.key === 'grain');
        assert.deepEqual(orders,row.deliveries);
        const net = sum(trades,t => t.net);
        assert.deepEqual([trades.length,net,receipts.length,stops.length],[6,m.net,m.journeys,m.paid]);
        const food = site => sum(stops,r => r.site === site && meals.includes(r.key) ? r.units : 0);
        const {smith,bowyer} = m.trades;
        ledger.push({
          seats,trial,dawn:day+1,misses:m.missed.join('+'),reserve,claim:g.take,kitchen:g.given,
          surplus:g.spare,shelf:g.shelf,stock:g.g,buy:g.local?.buy ?? 0,bid:g.local?.sell ?? 0,
          orders:orders.length,units:sum(orders,r => r.units),trips:receipts.length,stops:stops.length,net,
          hungry:sum(residents,g => g.hungry),urgent:sum(residents,g => g.critical),
          workshopHungry:lives.workshops.hungry,workshopUrgent:lives.workshops.critical,
          smithNet:smith.net,smithKeep:smith.site === 'keep' && meals.includes(smith.key) ? smith.units : 0,
          keepFood:food('keep'),marshFood:food('marsh'),
          bowyerMine:bowyer.site === 'mine' && bowyer.job === 'kitchen' && bowyer.key === 'grain' ? bowyer.units : 0,
          campMine:sum(orders,r => r.site === 'mine' ? r.units : 0)
        });
      }
    }
  }
  return [Object.keys(ledger[0]),...ledger.map(Object.values)].map(cells => cells.join(',')+'\n').join('');
}
