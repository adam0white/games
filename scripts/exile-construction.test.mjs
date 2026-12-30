import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPlayer, command, connect, createWorld, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { BUILDINGS, PLACES, blocked } from '../experiments/exile/frontier/valley.js';
import { buildQuote, WORKS, TECH } from '../experiments/exile/frontier/progress.js';
import { forSeat, openValley, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { settle, move, choose, replay } from '../experiments/exile/hf/playback.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';

const start=(count=1)=>{
  const w=openValley({seed:31,difficulty:'hearth',lived:true});
  for(let i=1;i<=count;i++)addPlayer(w,'p'+i);
  return w;
};
const advance=(w,n)=>{for(let i=0;i<n;i++)tick(w);};
const order=(id,material,amount,rank=0)=>({kind:'build',id,rank,material,amount});
const stone=order('house','stone',2),wood=order('house','wood',6);
const go=(w,p,a)=>{
  const r=command(w,p.id,a);
  assert.ok(r.ok,r.message);
  return p.until-w.tick;
};
const house=BUILDINGS.find(b=>b.build==='house');
const at=(p,q)=>Object.assign(p,{x:q.x,z:q.z});

test('a foundation only appears at the last stroke and the longhouse opens after both jobs',()=>{
  const w=start(),p=w.players.p1;
  p.bag.wood=6;
  const n=go(w,p,stone);
  assert.ok(n>=40,'a real job takes at least two seconds');
  advance(w,n-1);
  assert.equal(w.built.house,0);
  assert.equal(p.bag.stone,2);
  assert.equal(p.xp,0);
  assert.equal(blocked(w,house.x,house.z),false);
  advance(w,1);
  assert.equal(p.bag.stone,0);
  assert.equal(p.bag.wood,6);
  assert.equal(blocked(w,house.x,house.z),true);
  assert.equal(w.built.house,0);
  assert.equal(w.annals,undefined);
  assert.deepEqual(buildQuote(w,p,'house').cost,{wood:6});
  assert.equal(command(w,p.id,stone).ok,false);
  advance(w,go(w,p,wood));
  assert.equal(w.built.house,1);
  assert.equal(p.bag.wood,0);
  assert.equal(p.xp,16);
  assert.equal(p.stats.build,1);
  assert.deepEqual(w.annals,[[1,'house',1]]);
  assert.equal(command(w,p.id,wood).ok,false);
});

test('six seats can split jobs in parallel, with no remote or duplicate grants',()=>{
  const w=start(6),{p1,p2,p3,p4,p5,p6}=w.players;
  for(const p of Object.values(w.players))Object.assign(p.bag,{wood:9,stone:9});
  at(p3,PLACES.mill);
  assert.equal(command(w,p3.id,wood).ok,false);
  const before=panelStateKey(w,p6,'camp');
  const first=go(w,p1,stone);
  assert.notEqual(panelStateKey(w,p6,'camp'),before);
  assert.equal(command(w,p6.id,stone).ok,false);
  const last=go(w,p2,wood);
  go(w,p4,order('field','wood',3));
  go(w,p5,order('field','grain',2));
  const seen=forSeat(w,p6.id).players.p1;
  assert.deepEqual(seen.work,{build:'house',material:'stone'});
  assert.equal(seen.bag,undefined);
  assert.equal(seen.training,undefined);
  assert.equal(w.built.house,0);
  advance(w,first);
  assert.deepEqual([p1.bag.stone,p2.bag.wood,w.built.house],[7,9,0]);
  assert.equal(command(w,p6.id,stone).ok,false);
  advance(w,last-first);
  assert.deepEqual([p1.bag.wood,p2.bag.wood,p2.bag.stone,w.built.house],[9,3,9,1]);
  assert.equal(w.built.field,1);
  assert.equal(w.sites,undefined);
  assert.equal(w.annals.length,2);
  assert.deepEqual([p1.xp,p2.xp,p6.xp],[8,8,0]);
  const logs=snapshot(w).travellers;
  assert.equal(logs.p1.h.work.works,first);
  assert.equal(logs.p2.h.work.works,last);
  assert.equal(logs.p6.h.work.works,undefined);
  advance(w,125-last);
  assert.ok(p1.training.skills.works.minutes>0&&p2.training.skills.works.minutes>0);
  assert.equal(p6.training.skills.works,undefined);
  assert.equal(reopen(snapshot(w)).built.house,1);
});

test('cancellation, disconnect and an occupied site keep supplies, time credit and rights consistent',()=>{
  const w=start(2),{p1,p2}=w.players;
  go(w,p1,stone);
  advance(w,11);
  go(w,p1,{kind:'cancel'});
  go(w,p1,stone);
  connect(w,p1.id,false);
  connect(w,p1.id,true);
  const wait=go(w,p1,stone);
  at(p2,house);
  advance(w,wait);
  assert.equal(p1.bag.stone,2);
  assert.equal(w.sites,undefined);
  assert.equal(snapshot(w).travellers.p1.h.work.works,undefined);
  assert.equal(command(w,p1.id,stone).ok,false);
  connect(w,p2.id,false);
  at(p2.horse,house);
  at(w.herds[0].home,house);
  advance(w,go(w,p1,stone));
  connect(w,p2.id,true);
  for(const q of [p2,p2.horse,w.herds[0].home])assert.equal(blocked(w,q.x,q.z),false);
  assert.equal(p1.bag.stone,0);
});

test('stale offers and supplies promised to a carrier cannot be spent',()=>{
  const w=start(),p=w.players.p1;
  for(const a of [{kind:'build',id:'house',rank:0},order('house','wood',2),order('house','stone',1),
      order('house','stone',2,1),order('house','key',10),order('forge','wood',4)]){
    assert.equal(command(w,p.id,a).ok,false);
  }
  p.tradeSlip={key:'stone',amount:1,sold:0,to:'mill'};
  assert.equal(command(w,p.id,stone).ok,false);
  delete p.tradeSlip;
  p.skills.push('artisan');
  assert.equal(command(w,p.id,stone).ok,false);
  advance(w,go(w,p,order('house','stone',1)));
  assert.equal(p.bag.stone,1);
  assert.deepEqual(buildQuote(w,p,'house').cost,{wood:5});
});

test('paired snapshots and deterministic replay preserve an unfinished solo job',async()=>{
  const s=settle({seed:31,lived:true,difficulty:'hearth'}),pause=async()=>{};
  const a=order('field','grain',2),b=order('field','wood',3);
  assert.ok((await choose(s,a,pause)).ok);
  move(s,16,{});
  const w=reopen(snapshot(s.w)),p=w.players.p1;
  assert.deepEqual(p.work,s.w.players.p1.work);
  const mid=await replay(JSON.parse(JSON.stringify(s)),pause);
  assert.deepEqual(mid.w.players.p1.work,p.work);
  const left=p.until-w.tick;
  advance(w,left);
  move(s,left,{});
  assert.deepEqual(w.sites,s.w.sites);
  assert.equal(reopen(snapshot(w)).players.p1.bag.grain,1);
  assert.ok((await choose(s,b,pause)).ok);
  move(s,60,{});
  const restored=await replay(JSON.parse(JSON.stringify(s)),pause);
  assert.equal(restored.w.built.field,1);
  assert.deepEqual(restored.w.annals,[[1,'field',1]]);
});

test('bad sites, concurrent duplicate jobs, false durations and fabricated receipts fail restore',()=>{
  const w=start(2),{p1}=w.players;
  const rejects=changes=>{
    const bad=structuredClone(w);
    changes(bad,bad.players.p1);
    assert.throws(()=>restore(JSON.stringify(bad)),/could not be loaded/);
  };
  advance(w,go(w,p1,stone));
  p1.bag.wood=6;
  go(w,p1,wood);
  assert.ok(restore(JSON.stringify(w)));
  rejects(v=>v.sites.house.rank++);
  rejects(v=>v.sites.house.done.wood=6);
  rejects(v=>v.sites.house.done.stone=0);
  rejects(v=>v.sites.house.done.stone=4);
  rejects(v=>v.sites.house.done={});
  rejects(v=>v.sites.house.extra=1);
  rejects(v=>v.sites.bridge={rank:0,done:{grain:1}});
  rejects((v,p)=>p.until=v.tick+1);
  rejects((v,p)=>p.work.amount--);
  rejects((v,p)=>p.work.key=1);
  rejects((v,p)=>p.online=false);
  rejects((v,p)=>Object.assign(v.players.p2,{work:p.work,motion:p.motion,until:p.until,since:p.since}));
});

test('earlier solo and resident households still settle a whole building immediately',()=>{
  for(const w of [createWorld(),openValley({seed:31})]){
    const p=addPlayer(w,'p1');
    assert.equal(go(w,p,{kind:'build',id:'field',rank:0}),23);
    assert.equal(w.built.field,1);
    assert.equal(w.sites,undefined);
    assert.equal(p.work,null);
    assert.equal(buildQuote(w,p,'house').jobs,undefined);
    assert.equal(JSON.stringify(restore(JSON.stringify(w))),JSON.stringify(w));
  }
});

test('the bridge gap is real until both jobs finish and the occupied span remains safe',()=>{
  const w=start(2),{p1,p2}=w.players;
  at(p1,PLACES.crossing);
  Object.assign(p1.bag,{wood:8,stone:3});
  advance(w,go(w,p1,order('bridge','stone',3)));
  assert.equal(w.built.bridge,0);
  const a=order('bridge','wood',8),duration=go(w,p1,a);
  at(p2,{x:0,z:0});
  advance(w,duration);
  assert.equal(p1.bag.wood,8);
  assert.equal(w.built.bridge,0);
  at(p2,PLACES.camp);
  advance(w,go(w,p1,a));
  assert.equal(p1.bag.wood,0);
  assert.equal(w.built.bridge,1);
  assert.equal(w.sites,undefined);
  assert.equal(command(w,p1.id,{...a,rank:1}).ok,false);
});

test('the first rank operates through an upgrade and only the last receipt improves it',()=>{
  const w=start(),p=w.players.p1;
  Object.assign(p.bag,{stone:20,wood:30});
  advance(w,go(w,p,wood));
  advance(w,go(w,p,stone));
  const more=order('house','wood',10,1),base=order('house','stone',4,1);
  assert.equal(command(w,p.id,more).ok,false);
  // Hold the calendar at the next working day without simulating a full night.
  w.day++;
  assert.deepEqual(buildQuote(w,p,'house').cost,{wood:10,stone:4});
  advance(w,go(w,p,more));
  assert.equal(w.built.house,1);
  assert.equal(command(w,p.id,wood).ok,false);
  advance(w,go(w,p,base));
  assert.deepEqual([p.bag.wood,p.bag.stone,w.built.house],[14,14,2]);
  assert.deepEqual(w.annals,[[1,'house',1],[2,'house',2]]);
  w.day++;
  assert.equal(buildQuote(w,p,'house').lock,'Learn Counterweights');
  assert.equal(command(w,p.id,order('house','stone',5,2)).ok,false);
  w.tech.push('hoist');
  advance(w,go(w,p,order('house','stone',5,2)));
  advance(w,go(w,p,order('house','wood',13,2)));
  assert.equal(w.built.house,3);
  assert.equal(buildQuote(w,p,'house').lock,'Complete');
  assert.equal(p.stats.build,3);
  assert.equal(p.xp,48);
});

test('all nine projects preserve quoted totals, respect prerequisites and scale with the maker',()=>{
  const w=start(),p=w.players.p1;
  assert.equal(Object.keys(WORKS).length,9);
  for(const [id,spec] of Object.entries(WORKS)){
    const q=buildQuote(w,p,id);
    assert.deepEqual(Object.fromEntries(q.jobs.map(j=>[j.material,j.amount])),spec.cost);
    assert.equal(q.lock,spec.tech?'Learn '+TECH[spec.tech].name:'');
  }
  const time=buildQuote(w,p,'house').jobs.find(j=>j.material==='stone').seconds;
  p.training.skills.works={ability:900,minutes:320};
  const ticks=go(w,p,stone);
  assert.ok(ticks<time*20);
  assert.equal(ticks,buildQuote(w,p,'house').jobs.find(j=>j.material==='stone').seconds*20);
});

test('a change of direction interrupts work before the last stroke, with no practice or debit',()=>{
  const w=start(),p=w.players.p1;
  const n=go(w,p,stone);
  advance(w,n-1);
  tick(w,{p1:{x:-1}});
  assert.equal(p.work,null);
  assert.equal(w.sites,undefined);
  assert.equal(p.bag.stone,2);
  assert.equal(p.xp,0);
  assert.equal(snapshot(w).travellers.p1.h.work.works,undefined);
  advance(w,go(w,p,stone));
  assert.equal(p.bag.stone,0);
});

test('Town shows active, fitted and completed parts over real state deltas',async t=>{
  const {renderPanel}=await import('../experiments/exile/frontier/panels.js');
  const {downlink,receiver}=await import('../experiments/exile/frontier/stream.js');
  const w=start(2),{p1,p2}=w.players;
  const link=downlink(p2.id,forSeat),receive=receiver();
  const prior=globalThis.document,node={dataset:{},querySelectorAll:()=>[],querySelector:()=>null};
  globalThis.document={getElementById:()=>node};
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
  function town(detail='house'){
    const view=receive(JSON.parse(JSON.stringify(link.state(w))));
    renderPanel({w:view,p:view.players.p2,panel:{page:'camp',detail},room:{}});
    return node.innerHTML;
  }
  const board=town('');
  assert.match(board,/data-do="siteWork" data-value="house"/);
  assert.doesNotMatch(board,/<details|data-project=|Lay footings/);
  const field=town('field').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  assert.match(field,/2 barley for bins \+ 1 to sow.*Fill seed bins.*2 barley · Have 3/);
  const before=town();
  assert.equal((before.match(/data-project=/g)||[]).length,1);
  assert.match(before,/Shared project.*Your supplies/);
  assert.match(before,/progress aria-label="Parts fitted" max="2" value="0"/);
  assert.match(before,/6 timber · Have 4 · Need 2 more/);
  assert.match(before,/Lay footings · 2\.5 s/);
  const action=before.match(/data-value="([^"]*house[^"]*stone[^"]*)"/);
  assert.deepEqual(JSON.parse(action[1].replaceAll('&quot;','"')),stone);
  p2.tradeSlip={key:'stone',amount:1,sold:0,to:'mill'};
  const blocked=town();
  assert.match(blocked,/data-value="[^"]*house[^"]*stone[^"]*"[^>]*disabled[^>]*>Lay footings.*2 stone · Have 2 · 1 reserved · Need 1 more/);
  delete p2.tradeSlip;
  const n=go(w,p1,stone);
  assert.match(town(),/Rowan · 3 s left/);
  at(p2,PLACES.mill);
  assert.match(town('away'),/Longhouse<small>Building/);
  assert.match(town(),/Away · Greywood Camp.*In progress · Lay footings/);
  assert.doesNotMatch(town(),/data-do="act"|workParts/);
  advance(w,n);
  assert.match(town('away'),/Longhouse<small>1\/2 fitted/);
  assert.match(town(),/progress aria-label="Parts fitted" max="2" value="1"/);
  at(p2,PLACES.camp);
  const partial=town();
  assert.match(partial,/2 stone fitted/);
  assert.doesNotMatch(partial,/Rowan · [0-9] s left/);
  p2.bag.wood=6;
  advance(w,go(w,p2,wood));
  const complete=town();
  assert.match(complete,/Longhouse · Rank 1/);
  assert.match(complete,/Upgrade after dawn/);
  assert.match(complete,/10 Timber · Have 0/);
});
