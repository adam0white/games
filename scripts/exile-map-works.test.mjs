import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { fresh, openValley, forSeat, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { renderPanel, syncPanelReadings } from '../experiments/exile/frontier/panels.js';
import { today, frame } from '../experiments/exile/frontier/folio.js';
import { worldHistory } from '../experiments/exile/frontier/valley-news.js';

const start=()=>{
  const w=openValley({seed:31,difficulty:'hearth',lived:true});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  a.bag.wood=6;
  Object.assign(b,{x:PLACES.mill.x,z:PLACES.mill.z});
  tick(w); // Finish the first visit to the mill before recording a stationary view.
  return {w,a,b};
};
function fit(w,p,material,amount){
  const r=command(w,p.id,{kind:'build',id:'house',rank:0,material,amount});
  assert.ok(r.ok,r.message);
}
function finish(w,p){
  const end=p.until;
  for(let i=w.tick;i<end;i++)tick(w);
}
function view(world,seat,selected='camp',layer='places'){
  const w=forSeat(world,seat.id),p=w.players[seat.id];
  const before=JSON.stringify(w),panel={page:'map',selected,layer};
  const html=overland({w,p,panel},mapReading(w,p,panel));
  assert.ok(before===JSON.stringify(w),'reading a map must not change the world');
  const card=html.match(/<article [^>]*data-work="house"[^>]*>([\s\S]*?)<\/article>/)?.[1]||'';
  return {html,card,key:panelStateKey(w,p,'map',panel)};
}
function town(world,seat){
  const w=forSeat(world,seat.id),p=w.players[seat.id],old=globalThis.document;
  const host={dataset:{},querySelector:()=>null,querySelectorAll:()=>[]};
  globalThis.document={getElementById:()=>host};
  try{renderPanel({w,p,panel:{page:'camp',detail:'house'}});}
  finally{if(old)globalThis.document=old;else delete globalThis.document;}
  return host.innerHTML.match(/<article [^>]*data-project="house"[^>]*>([\s\S]*?)<\/article>/)?.[1]||'';
}
test('Places points to unfinished work, quotes the viewer and opens the local Town card',()=>{
  const {w,a,b}=start();
  assert.doesNotMatch(view(w,b).html,/data-work=/);
  fit(w,a,'stone',2);finish(w,a);
  assert.match(view(w,b,'mill').html,/data-do="place" data-value="camp"[^>]*>.*Longhouse.*Greywood Camp/);
  const {card,html,key}=view(w,b);
  assert.match(html,/data-do="pin" data-value="road-camp"/);
  assert.match(card,/Longhouse · 1\/2 fitted/);
  assert.match(card,/6 Timber · Need 2 more/);
  assert.doesNotMatch(card,/Stone|data-do="siteWork"|data-do="act"/);
  b.skills.push('artisan');
  assert.notEqual(view(w,b).key,key);
  assert.match(view(w,b).card,/5 Timber · Need 1 more/);
  b.bag.wood=5;
  assert.match(view(w,b).card,/5 Timber · Ready/);
  const ready=view(w,b).key;
  b.tradeSlip={key:'wood',amount:2,sold:0,to:'fort'};
  assert.notEqual(view(w,b).key,ready);
  assert.match(view(w,b).card,/5 Timber · Need 2 more · 2 reserved/);
  assert.match(view(w,a).card,/data-do="siteWork" data-value="house"/);
  assert.doesNotMatch(view(w,b,'camp','trade').html,/data-work=|Longhouse/);
});
test('a companion fitting or cancelling a part immediately changes the remote quote',()=>{
  const {w,a,b}=start();
  const idle=view(w,b);
  fit(w,a,'stone',2);
  const running=view(w,b);
  assert.notEqual(running.key,idle.key);
  assert.match(running.card,/In progress · Lay footings/);
  assert.doesNotMatch(running.card,/Stone/);
  tick(w);
  assert.equal(view(w,b).key,running.key,'no redraw per tick');
  finish(w,a);
  const left=view(w,b);
  assert.notEqual(left.key,running.key);
  assert.match(left.card,/6 Timber/);
  fit(w,a,'wood',6);
  const working=view(w,b);
  assert.notEqual(working.key,left.key);
  for(const card of [working.card,town(w,b)]){
    assert.match(card,/In progress · Raise rafters/);
    assert.doesNotMatch(card,/6 Timber|s solo/);
  }
  assert.equal(command(w,a.id,{kind:'cancel'}).ok,true);
  assert.equal(view(w,b).card,left.card);
  assert.match(town(w,b),/6 Timber/);
  fit(w,a,'wood',6);finish(w,a);
  assert.equal(w.built.house,1);
  assert.equal(view(w,b).card,'');
  b.story.opening='cart';
  const camp=view(w,b).html;
  assert.match(camp,/Cook or rest in the longhouse/);
  assert.doesNotMatch(camp,/Store supplies indoors/);
  assert.notEqual(view(w,b).key,working.key);
  assert.doesNotMatch(view(w,b,'mill').html,/data-do="place" data-value="camp"/);
});
test('a three-part site lists the unclaimed bundle while a second part is being fitted',()=>{
  const {w,a,b}=start();
  const c=addPlayer(w,'p3');
  const forge=material=>({kind:'build',id:'forge',rank:0,material,amount:material==='wood'?4:5});
  w.tech.push('kiln');
  a.bag.stone=5;
  b.bag.iron=1;
  assert.ok(command(w,a.id,forge('stone')).ok);
  finish(w,a);
  assert.ok(command(w,c.id,forge('wood')).ok);
  const {html}=view(w,b);
  const forgeCard=html.match(/data-work="forge"[^>]*>([\s\S]*?)<\/article>/)?.[1]||'';
  assert.match(forgeCard,/Smithy · 1\/3 fitted/);
  assert.match(forgeCard,/In progress · Frame shed/);
  assert.match(forgeCard,/2 Iron · Need 1 more/);
  assert.doesNotMatch(forgeCard,/Timber|Stone/);
  assert.ok(command(w,c.id,{kind:'cancel'}).ok);
  assert.match(view(w,b).html,/4 Timber · Ready/);
});

test('A half-built field survives a return. The shortcut replaces only the skill reminder.',()=>{
  const w=openValley({seed:31,difficulty:'hearth',...fresh});
  const a=addPlayer(w,'p1');
  assert.ok(command(w,a.id,{kind:'choice',npc:'mara',choice:'0.mara.rope.cart'}).ok);
  a.xp=32;
  a.hunger=20;
  const before=today({w,p:a});
  assert.doesNotMatch(before,/data-do="siteWork"|workSummary/);
  assert.match(before,/skill point/);
  assert.ok(command(w,a.id,{kind:'build',id:'field',rank:0,material:'wood',amount:3}).ok);
  finish(w,a);
  const copy=reopen(snapshot(w)),v=forSeat(copy,a.id),p=v.players[a.id],prior=JSON.stringify(v);
  const lead=today({w:v,p});
  assert.match(lead,/data-do="siteWork" data-value="field".*Town · 1\/2 fitted.*Barley field/);
  assert.match(lead,/The last sowing.*Your last meal is wearing off/);
  assert.doesNotMatch(lead,/skill point|data-do="act"/);
  assert.equal(lead.match(/class="feature"/g).length,3);
  assert.equal(p.stats.build,0);
  const record=worldHistory(v,p);
  assert.match(record,/Shared work in progress.*Barley field.*Greywood Camp · 1\/2 fitted/);
  assert.doesNotMatch(record,/No public works yet/);
  assert.equal(JSON.stringify(v),prior);
  assert.doesNotMatch(today({w:v,p,pin:'road-crossing'}),/workSummary/);
});

test('A pinned route, a building and a deadline share Today. Both party clocks follow midnight.',()=>{
  const w=openValley({seed:31,difficulty:'hearth',dayLength:12000,...fresh});
  const p=addPlayer(w,'p1');
  assert.ok(command(w,p.id,{kind:'choice',npc:'mara',choice:'0.mara.rope.cart'}).ok);
  assert.ok(command(w,p.id,{kind:'build',id:'field',rank:0,material:'wood',amount:3}).ok);
  finish(w,p);
  const v=forSeat(w,p.id),actor=v.players[p.id];
  const app={w:v,p:actor,room:{},touch:true,panel:{page:'pause'},pin:'task-1-bread'};
  v.day=2;
  v.ferryPromise={day:2,step:'give'};
  actor.pact={npc:'mara',site:'camp',name:'Mara',held:10,wage:10,key:'grain',units:2,due:4,serial:1};
  const html=()=>frame(app,'Today',today(app));
  assert.match(html(),/The last sowing.*Nell.*Town · 1\/2 fitted.*Before dawn · Day 3.*The loose plank/i);
  assert.match(html(),/time data-clock>/);
  assert.match(html(),/liveClock.*data-party-clock/);
  const scene={},status={};
  const host={querySelector:s=>({'time[data-clock]':scene,'time[data-party-clock]':status})[s]};
  for(const [n,now] of [[7999,'23:59'],[8000,'00:00'],[8009,'00:01']]){
    v.dayTime=n;v.tick=v.dayLength+n;
    syncPanelReadings(app,host);
    assert.deepEqual([scene.textContent,status.textContent],[now,now]);
  }
  app.room=null;
  assert.doesNotMatch(html(),/data-party-clock/);
});

test('Shared construction is visible when away. A companion can claim, cancel and finish it.',()=>{
  const {w,a,b}=start();
  const read=()=>{
    const v=forSeat(w,b.id),p=v.players[b.id];
    return {today:today({w:v,p}),record:worldHistory(v,p),
      pause:panelStateKey(v,p,'pause'),history:panelStateKey(v,p,'history')};
  };
  const idle=read();
  fit(w,a,'stone',2);
  const started=read();
  assert.notEqual(started.history,idle.history);
  assert.match(started.record,/Longhouse.*Greywood Camp · 0\/2 fitted/);
  assert.doesNotMatch(started.today,/data-do="siteWork"/);
  finish(w,a);
  Object.assign(b,{x:PLACES.camp.x,z:PLACES.camp.z});
  const half=read();
  assert.match(half.today,/Town · 1\/2 fitted.*Longhouse/);
  fit(w,a,'wood',6);
  const other=read();
  assert.notEqual(other.pause,half.pause);
  assert.ok(command(w,a.id,{kind:'cancel'}).ok);
  assert.match(read().today,/Town · 1\/2 fitted.*Longhouse/);
  fit(w,a,'wood',6);finish(w,a);
  const built=read();
  assert.equal(b.stats.build,0);
  assert.equal(a.stats.build,1);
  assert.doesNotMatch(built.today,/data-do="siteWork"/);
  assert.doesNotMatch(built.record,/Shared work in progress/);
  assert.match(built.record,/1 work .*Longhouse/);
  assert.notEqual(built.history,half.history);
  assert.notEqual(built.pause,half.pause);
});

test('Choose a local project with spare materials before one with a reserved load',()=>{
  const {w,a}=start();
  a.bag.wood=9;
  fit(w,a,'stone',2);finish(w,a);
  assert.ok(command(w,a.id,{kind:'build',id:'field',rank:0,material:'wood',amount:3}).ok);
  finish(w,a);
  const read=()=>{
    const v=forSeat(w,a.id),p=v.players[a.id];
    return {lead:today({w:v,p}),key:panelStateKey(v,p,'pause')};
  };
  const ready=read();
  assert.match(ready.lead,/data-do="siteWork" data-value="house"/);
  a.tradeSlip={key:'wood',amount:1,sold:0,to:'fort'};
  const held=read();
  assert.notEqual(ready.key,held.key);
  assert.match(held.lead,/data-do="siteWork" data-value="field"/);
  assert.doesNotMatch(held.lead,/data-value="house"/);
  a.skills.push('artisan');
  const artisan=read();
  assert.notEqual(artisan.key,held.key);
  assert.match(artisan.lead,/data-do="siteWork" data-value="house"/);
});

test('History separates a completed building from work on its next rank',()=>{
  const {w,a,b}=start();
  Object.assign(a.bag,{wood:16,stone:6});
  fit(w,a,'stone',2);finish(w,a);
  fit(w,a,'wood',6);finish(w,a);
  // The prior edition still permits only one completed rank each day.
  w.day++;
  assert.ok(command(w,a.id,{kind:'build',id:'house',rank:1,material:'stone',amount:4}).ok);
  finish(w,a);
  const here=forSeat(w,a.id),away=forSeat(w,b.id);
  assert.match(today({w:here,p:here.players.p1}),/Longhouse · Upgrade to rank 2/);
  assert.match(worldHistory(away),/1 work finished.*Longhouse.*Shared work in progress.*Upgrade to rank 2.*1\/2 fitted/);
  assert.equal(a.stats.build,1);assert.equal(w.built.house,1);
});
