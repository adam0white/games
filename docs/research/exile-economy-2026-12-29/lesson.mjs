// Start with the synthetic control on dawn 17 or 81. Use repeat.mjs to recreate
// the historical runtime. This test never writes the input or a player save.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, prefix, mode] = process.argv.slice(2);
assert(process.argv.length === 4 || (process.argv.length === 5 && mode));
// Keep 'lesson' and the five historical forks reproducible. Only
// 'follow' gives Merryn the current location of the travelling workshop.
const follow = mode === '--follow', arm = follow ? null : mode;
const study = import.meta.dirname;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = readFileSync(resolve(study, 'modules.sha256'), 'utf8');
assert.equal(sha(manifest), '0a04559dbc8364f2476de08907c9d32361f2cd3f7861e57ee18c3f19920b73cb');
for (const line of manifest.trimEnd().split('\n')) {
  const [digest, file] = line.split('  ');
  assert.equal(sha(readFileSync(resolve(root, file))), digest, file);
}
const load = path => import(pathToFileURL(resolve(root, path)));
const game = path => load('experiments/exile/' + path + '.js');
const { resumeControl } = await load('scripts/exile-market-copy.mjs');
const { reopen, snapshot, forSeat } = await game('hf/host');
const { command, tick } = await game('frontier/simulation');
const { distance, siteAt, PLACES } = await game('frontier/valley');
const { itinerary, roadStep } = await game('frontier/roadbook');
const { schedule, carrierSpot } = await game('frontier/wayfarers');
const { gone } = await game('frontier/absence');
const { busy } = await game('frontier/mechanics');
const { lotQuote } = await game('frontier/economy');
const settings = {seed:20261229, seats:6, difficulty:'road', mode:'tick', opening:'prime', weatherFronts:true};
const { saved, previous } = resumeControl(prefix + '.gz', prefix + '.ndjson', settings);
const first = previous === '178759d676eaa6bd75cf97b08c6ec2c6cfc0c343e0b06cb178e90ba629dc34da';
if (!first) assert.equal(previous, '2b093bc0ceddb176acd83e85ebfc78a44c049d476d666076e5977a3f44299e02');
let w = reopen(saved), p = w.players.p2, buyer = w.players.p1;
let c = w.carriers.find(row => row.trade === 'joiner');
const teacher = schedule(w,c,p).who;
assert.deepEqual([w.day,w.tick,p.title,buyer.title,teacher.name,c.site,c.trips],
  first ? [17,96000,'Merryn','Rowan','Cora','camp',11] : [81,480000,'Merryn','Rowan','Cora','mine',61]);
for (const seat of Object.values(w.players)) {
  assert.deepEqual(seat.patterns,{});
  assert(!seat.gear.some(piece => piece.type === 'hingeAxe'));
}
const log = (event, data={}) => console.log(JSON.stringify({event, day:w.day, tick:w.tick, ...data}));
const fork = arm && (await import('./forks.mjs')).observe(arm,w,c,log);
if (follow) log('following',{trade:c.trade});
const act = (seat, action) => {
  const result = command(w, seat.id, action);
  log('command',{seat:seat.title, action, result, coin:seat.bag.coin, site:siteAt(seat)});
  return result.ok;
};
const iron = lotQuote(w,p,'camp','iron','buy',1);
log('start',{previous, teacher:teacher.name, site:c.site, purse:p.bag.coin, iron});
assert.equal(iron?.price, first ? 12 : 14);
if (!fork || fork.buy) {
  assert(act(p,iron));
  assert.equal(p.bag.iron,1);
}
if (!fork || fork.pursue) assert(act(p,{kind:'mount'}));
const end = (fork ? 96 : 128)*w.dayLength;
let death, earned, lastTrip, tripMax, completed, returnDay;
let rode = 0, walked = 0, falls = p.stats.falls, lessons = 0;
const aim = point => {
  const d = distance(p,point);
  if (d < .05) return;
  return {x:(point.x-p.x)/d, z:(point.z-p.z)/d, sprint:d>3 && p.stamina>18};
};
function steer(site,point) {
  const d = distance(p,point);
  if (d < 1.6) return;
  if (d <= 23 || siteAt(p) === site) return aim(roadStep(w,p,point));
  return aim(itinerary(w,p,site)?.step ?? point);
}
function control() {
  if (p.health <= 0 || busy(w,p)) return;
  if (earned && siteAt(p) === 'camp') {
    if (p.mounted) act(p,{kind:'mount'});
    if (!returnDay) {
      returnDay=w.day;
      log('returned',{rode,walked,falls:p.stats.falls-falls,coin:p.bag.coin});
    }
    return;
  }
  if (p.health < 50 && p.bag.salve) {
    if (act(p,{kind:'use',key:'salve'})) return;
  }
  if (p.hunger < 26 && (p.bag.bread || p.bag.grain)) {
    if (act(p,{kind:'use',key:p.bag.bread?'bread':'grain'})) return;
  }
  if (earned) return steer('camp',PLACES.camp);
  const q = schedule(w,c,p);
  const trip = follow ? c.trips : c.trip;
  if (c.trip && trip !== lastTrip) {
    lastTrip=trip;
    log('trip',{from:c.site,to:q.next,remaining:q.meters,status:q.status,gap:distance(p,q.at)});
  }
  if (q.close && p.mounted) act(p,{kind:'mount'});
  if (q.close && q.canLearn && !q.late && act(p,{kind:'road',action:'learn',id:c.trade,day:w.day})) {
    lessons++;
    tripMax=0;
    log('lesson-start',{to:q.next,remaining:q.meters,required:p.trek.needed,gap:distance(p,q.at)});
  }
  if (p.trek) tripMax=Math.max(tripMax,distance(p,q.at));
  const destination = q.at.meters > q.meters ? q.next : c.site;
  return steer(destination,q.at);
}
function exchange() {
  // Only the authority assigns an item ID or an offer ID. Ask the cost of our iron.
  assert(gone(w,teacher.id) && earned && !buyer.patterns.joiner);
  assert(act(p,{kind:'craft',id:'hingeAxe'}));
  const id=p.worn.hand, piece=p.gear.find(g=>g.id===id);
  assert.deepEqual([piece.type,piece.teacher,piece.maker],['hingeAxe',teacher.name,p.title]);
  assert(act(p,{kind:'equip',id}));
  assert(act(p,{kind:'list',id,amount:iron.price}));
  const offer=w.offers.find(o=>o.owner===p.id && o.piece?.id===id);
  const coins=[p.bag.coin,buyer.bag.coin];
  assert(act(buyer,{kind:'accept',id:offer.id}));
  assert.deepEqual([p.bag.coin,buyer.bag.coin],[coins[0]+iron.price,coins[1]-iron.price]);
  assert(act(buyer,{kind:'equip',id}));
  assert(!act(buyer,{kind:'craft',id:'hingeAxe'}));
  assert(!act(buyer,{kind:'road',action:'learn',id:c.trade,day:w.day}));
  const copy=snapshot(w), restored=reopen(copy);
  const holder=restored.players[buyer.id], made=restored.players[p.id];
  const axe=holder.gear.find(g=>g.id===holder.worn.hand);
  assert.equal(axe.id,id);
  assert.equal(axe.teacher,teacher.name);
  assert.equal(axe.maker,p.title);
  assert.equal(axe.bills.length,1);
  assert.equal(axe.bills[0].coin,iron.price);
  assert(!holder.patterns.joiner && !made.gear.some(g=>g.id===id));
  assert.deepEqual(made.patterns.joiner,earned);
  assert(gone(restored,teacher.id));
  log('sold-and-reopened',{axe,holder:holder.title,earned,death,returnDay,lessons,falls:p.stats.falls-falls,
    coins:[made.bag.coin,holder.bag.coin],world:sha(copy.world)});
  if (!follow) assert(first,'The late lesson changed.');
  completed=true;
}
const dawn = () => log('dawn',{site:siteAt(p),food:p.hunger,hp:p.health,teacher:schedule(w,c,p).status,falls:p.stats.falls-falls});
while (w.tick < end) {
  if (w.dayTime===0) dawn();
  const input=(!fork || (fork.pursue && (!death || earned))) ? control() : undefined;
  if (!fork && returnDay && death && p.health>0 && !busy(w,p)) {
    exchange();
    break;
  }
  const before={x:p.x,z:p.z}, riding=p.mounted, lesson=p.trek;
  tick(w,input?{[p.id]:input}:{});
  if (follow) c=w.carriers.find(row=>row.trade==='joiner');
  if (input) {
    const d=distance(before,p);
    if (riding) rode+=d;
    else walked+=d;
  }
  if (lesson && !p.trek) {
    earned=p.patterns.joiner;
    log(earned?'earned':'lesson-ended',{earned,required:lesson.needed,walked:lesson.walked,maximumGap:tripMax});
  }
  if (!death && gone(w,teacher.id)) {
    assert(forSeat(w,buyer.id).deceased.includes(teacher.id));
    death={day:w.day,tick:w.tick};
    log('death-confirmed',{teacher:teacher.name,earned:!!earned});
    if (!fork && !earned) break;
  }
  if (fork) {
    // Preserve the historical controller, including its original reference
    // for steering. Observe the actual joiner independently at every tick.
    fork.tick(w,!!death,current => ({to:current.trip.to,depart:current.trip.depart,
      meters:carrierSpot(w,current).meters,hp:p.health,busy:!!busy(w,p)}));
    if (w.dayTime===0) {
      const copy=fork.checkpoint(w,snapshot(w));
      if (copy) {
        w=reopen(copy);
        p=w.players.p2;
        buyer=w.players.p1;
        c=w.carriers.find(row => row.trade === 'joiner');
        fork.verify(w,c);
      }
    }
  }
}
if (fork) {
  dawn();
  log('finished',{arm,lessons,earned:!!p.patterns.joiner,rode,walked,closed:gone(w,teacher.id)});
} else if (!completed) {
  const reason=!earned&&death?'teacher died before lesson':
    !earned?'no successful lesson':!death?'teacher alive at horizon':'sale not reached';
  log('stop',{reason,lessons,earned,death,returnDay,site:siteAt(p),rode,walked,gap:distance(p,schedule(w,c,p).at)});
  // A missed lesson is a result. Reject a drift from the recorded late case.
  if (!first && !follow) {
    assert.deepEqual([reason,lessons,death],['teacher died before lesson',0,{day:104,tick:619791}]);
    assert(!p.patterns.joiner && !buyer.patterns.joiner);
  }
}
