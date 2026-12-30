import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, tick } from '../experiments/exile/frontier/simulation.js';
import { openValley, forSeat } from '../experiments/exile/hf/host.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { mapReading, overland } from '../experiments/exile/frontier/overland.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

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
