import assert from 'node:assert/strict';
import test from 'node:test';
import {addPlayer,command,connect,createWorld,restore,tick} from '../experiments/exile/frontier/simulation.js';
import { openValley, reopen, snapshot } from '../experiments/exile/hf/host.js';
import { cartTicket } from '../experiments/exile/frontier/cart.js';
import { clockText } from '../experiments/exile/frontier/mechanics.js';
import { passageTime } from '../experiments/exile/frontier/journey.js';
import {project} from '../experiments/exile/frontier/protocol.js';
import {renderPanel,syncPanelReadings} from '../experiments/exile/frontier/panels.js';
import {PLACES,siteAt} from '../experiments/exile/frontier/valley.js';
import {atSea} from '../experiments/exile/frontier/tidewater.js';

test('Six seats share one crossing time. A tow releases the helm. Only the missing traveller pauses',t=>{
  let w=createWorld({seed:42,difficulty:'hearth'});
  const actors=Array.from({length:6},(_,i)=>addPlayer(w,'p'+(i+1)));
  const {x,z}=PLACES.harbour;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:q=>q==='.scroll'?{scrollTop:0}:null};
  const old=globalThis.document;
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  const shown=(id,page,kind,eta)=>{
    const v=structuredClone(project(w,id));
    const app={w:v,p:v.players[id],room:{code:'2222222222'},settings:{get:()=>'tree'},panel:{page}};
    renderPanel(app,true);
    const button=[...host.innerHTML.matchAll(/<button[^>]+data-do="act" data-value="([^"]+)"([^>]*)>(.*?)<\/button>/g)]
     .map(([,value,attrs,text])=>({action:JSON.parse(value.replaceAll('&quot;','"')),attrs,text})).find(b=>b.action.kind===kind);
    assert(button,kind);assert(!button.attrs.includes('disabled'));
    assert.equal(button.action.ticks,125);
    assert(button.text.includes('data-arrival="125">'+eta+'</span>'),button.text);
    if(w.tick===0){
      const node={dataset:{arrival:'125'},textContent:'08:30'};
      v.tick=v.dayTime=25;
      syncPanelReadings(app,{querySelector:()=>null,querySelectorAll:()=>[node]});
      assert.equal(node.textContent,'08:36');
    }
    return button.action;
  };
  for(const p of actors){
    Object.assign(p,{x,z});
    assert(command(w,p.id,shown(p.id,'ferry','passage','08:30')).ok);
    assert.equal(w.tick,0);
    assert.equal(p.stats.landings,0);
    assert.equal(p.xp,0);
  }
  const stride={x:1,z:-1,sprint:true};
  const inputs=Object.fromEntries(actors.map(p=>[p.id,stride]));
  for(let i=0;i<75;i++)tick(w,inputs);
  assert.equal(clockText(w),'08:18');
  connect(w,'p6',false);
  w=restore(JSON.stringify(w));
  for(let i=0;i<49;i++)tick(w,inputs);
  assert(Object.values(w.players).every(p=>p.x===x&&p.z===z));
  tick(w,inputs);
  const {p1,p2,p3,p4,p5,p6}=w.players;
  assert.equal(clockText(w),'08:30');
  for(const p of [p1,p2,p3,p4,p5]){
    assert(atSea(p.x));
    assert.equal(p.stats.landings,1);
    assert.equal(p.xp,12);
    assert.equal(project(w,p.id).tick,125);
  }
  assert(!atSea(p6.x));
  assert.equal(p6.xp,0);
  connect(w,p6.id,true);
  assert.equal(p6.until-w.tick,50);
  assert(command(w,p1.id,{kind:'sail',id:'roads'}).ok);
  for(const p of [p2,p3])assert(command(w,p.id,{kind:'join',id:p1.id}).ok);
  assert(command(w,p1.id,shown('p1','crew','tow','09:00')).ok);
  assert(command(w,p5.id,shown('p5','quay','packet','09:00')).ok);
  assert(!command(w,p4.id,{kind:'join',id:p1.id}).ok);
  const original=[p1.x,p1.z];
  for(let i=0;i<49;i++)tick(w,inputs);
  assert.deepEqual([p1.x,p1.z],original);
  assert.notDeepEqual([p2.x,p2.z],original);
  assert.equal(p3.aboard,'p2');assert(!atSea(p6.x));
  tick(w,inputs);assert(atSea(p6.x));
  connect(w,p1.id,false);
  w=restore(JSON.stringify(w));
  for(let i=0;i<75;i++)tick(w);
  assert.equal(siteAt(w.players.p5),'harbour');
  assert.equal(w.players.p1.aboard,'p1');
  connect(w,'p1',true);
  for(let i=0;i<74;i++)tick(w,inputs);
  assert.equal(w.players.p1.aboard,'p1');
  tick(w,inputs);
  assert.deepEqual(Object.keys(w.ships),['p2']);
  assert.equal(w.players.p1.aboard,null);
  assert.equal(w.players.p1.stats.landings,1);
  assert.equal(w.players.p1.xp,12);
  restore(JSON.stringify(w));
});

test('The trip spans the dawn at 08:00. A rest vote cannot skip a live passenger',()=>{
  const w=createWorld({seed:42,difficulty:'hearth'});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  Object.assign(a,{x:PLACES.harbour.x,z:PLACES.harbour.z});
  // Start a hundred ticks before dawn. The world includes all 125 ticks
  // of the crossing, even those that occur in the following workday.
  w.tick=w.dayTime=5900;
  assert.equal(clockText(w),'07:36');
  assert.equal(passageTime(w,125),'Day 2 · 08:06');
  const t={kind:'passage',ticks:125};
  for(const q of [{kind:'passage'},{kind:'passage',archived:true},{...t,ticks:0},{...t,ticks:124},{...t,ticks:126}]){
    const before=JSON.stringify(w);
    assert.equal(command(w,a.id,q).ok,false);
    assert.equal(JSON.stringify(w),before);
  }
  assert(command(w,a.id,t).ok);
  assert(command(w,b.id,{kind:'rest'}).ok);
  assert(!command(w,a.id,{kind:'rest'}).ok);
  assert.equal(w.tick,5900);
  for(let i=0;i<125;i++){
    assert.equal(w.tick,5900+i);
    assert(!atSea(a.x));
    assert.equal(a.stats.landings,0);
    tick(w);
  }
  assert.equal(w.tick,6025);
  assert.equal(w.day,2);
  assert.equal(clockText(w),'08:06');
  assert.equal(a.stats.landings,1);
  assert(atSea(a.x));
  assert.equal(siteAt(b),'camp');
  assert.equal(w.events.filter(e=>e.kind==='travel'&&e.actor===a.id&&e.t===6025).length,1);
});

for(const lived of [false,true])test('A saved '+(lived?'new':'earlier')+' valley protects its ferry until landing',()=>{
  let w=openValley({seed:258,difficulty:'hearth',lived});
  const a=addPlayer(w,'p1'),b=addPlayer(w,'p2');
  Object.assign(a,{x:PLACES.harbour.x,z:PLACES.harbour.z});
  const resting=lived?'alder-host/1+travellers':'alder-host/1';
  assert.equal(snapshot(w).format,resting);
  const t={kind:'passage',ticks:125};
  assert(!command(w,a.id,{kind:'passage'}).ok);
  assert(command(w,a.id,t).ok);
  const {x,z}=b;
  for(let i=0;i<20;i++)tick(w,{p2:{x:1,z:0}});
  assert(b.x!==x||b.z!==z);
  const saved=snapshot(w);
  assert.equal(saved.format,lived?resting:'alder-host/1+transit');
  assert.throws(()=>reopen({...saved,format:'alder-host/1'}),/traveller records/);
  w=reopen(saved);
  const p=w.players.p1;
  assert.equal(w.tick,20);
  assert.equal(p.until-w.tick,105);
  assert.equal(p.motion,'ferry');
  while(w.tick<125){
    assert(!atSea(p.x));
    tick(w);
  }
  assert.equal(clockText(w),'08:30');
  assert(atSea(p.x));
  assert.equal(p.stats.landings,1);
  const landed=snapshot(w);
  assert.equal(landed.format,resting);
  assert.equal(reopen(landed).players.p1.stats.landings,1);
});

test('The last tick of each trip belongs to the passenger. Queued training resumes on foot',()=>{
  const w=openValley({seed:258,difficulty:'hearth',lived:true});
  const p=addPlayer(w,'p1');
  p.visited.push('harbour');
  const act=a=>{
    const r=command(w,p.id,a);
    assert.ok(r.ok,r.message);
  };
  const bench=()=>snapshot(w).travellers.p1.h.study.bench;
  act({kind:'craft',id:'bread'});
  assert.equal(bench(),36);
  function trip(action){
    const start=w.tick;
    act(action);
    for(let i=0;i<action.ticks;i++)tick(w);
    assert.equal(w.tick,start+action.ticks);
    assert.equal(p.until,w.tick);
    assert.equal(bench(),36,action.kind+' spent practice time');
    assert.deepEqual(p.training.skills,{});
  }
  trip(cartTicket(w,p,'harbour'));
  trip({kind:'passage',ticks:125});
  act({kind:'sail',id:'roads'});
  trip({kind:'tow',id:'roads',ticks:125});
  trip({kind:'packet',id:'roads',ticks:125});
  assert.equal(siteAt(p),'harbour');
  tick(w);
  assert.equal(bench(),35);
});
