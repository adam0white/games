import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, connect, createWorld, restStatus, restore, sheltered, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ, clockText, suffer } from '../experiments/exile/frontier/mechanics.js';
import { BUILDINGS, PLACES, blocked } from '../experiments/exile/frontier/valley.js';
import { interactions } from '../experiments/exile/frontier/life.js';
import { warningText } from '../experiments/exile/frontier/field-notices.js';
import { packPage } from '../experiments/exile/frontier/inventory.js';
import { relief } from '../experiments/exile/frontier/provisions.js';
import { applyMotion, motion, project } from '../experiments/exile/frontier/protocol.js';

// Independent points on the exterior wall. The renderer puts each door in
// the middle of the +Z face before rotating the building.
function at(site,front=.35,side=0){
  const b=BUILDINGS.find(b=>b.kind==='inn'&&b.site===site),z=b.depth/2+front;
  const c=Math.cos(b.angle),s=Math.sin(b.angle);
  return {x:b.x+side*c+z*s,z:b.z-side*s+z*c};
}
function winter(site='mill'){
  const w=createWorld({seed:2328110221,difficulty:'winter'}),p=addPlayer(w,'p1');
  w.tick=w.dayTime=4340;
  Object.assign(p,at(site),{warmth:0,health:98.4,hitAt:w.tick});
  const act=a=>command(w,p.id,a);
  const warm=()=>act({kind:'warm',id:site});
  const seconds=n=>{for(let i=0;i<n*HZ;i++)tick(w);};
  return {w,p,act,warm,seconds};
}

test('All three inn fronts admit a traveller pressed against the door, never through a wall',()=>{
  for(const id of ['mill','keep','harbour']){
    const {w,p,warm,act}=winter(id);
    assert(!blocked(w,p.x,p.z,.34));
    assert(sheltered(w,p));
    assert.equal(interactions(w,p)[0]?.kind,'warm');
    assert(!act({kind:'warm',id:id==='mill'?'keep':'mill'}).ok);
    for(const point of [at(id,2.4),at(id,.4,1.6),at(id,-6.5),PLACES[id]]){
      Object.assign(p,{x:point.x,z:point.z});
      assert(!warm().ok);
      assert(!interactions(w,p).some(a=>a.kind==='warm'));
    }
    Object.assign(p,at(id,2.2,-1.4));
    assert(warm().ok);
  }
});

test('A millimetre-rounded view can still offer a seat to a guest pressed against the wall',()=>{
  const {w,p,warm}=winter('keep');
  Object.assign(p,at('keep',.34001));
  const view=structuredClone(project(w,p.id));
  applyMotion(view,motion(w,p.id));
  const peer=view.players.p1;
  assert(!blocked(w,p.x,p.z,.34));
  assert(blocked(w,peer.x,peer.z,.34));
  assert(interactions(view,peer).some(a=>a.kind==='warm'));
  assert(warm().ok);
  const invalid=winter('keep');
  Object.assign(invalid.p,at('keep',.15));
  assert(!invalid.warm().ok);
});

test('Warming requires an explicit action. It dries wet clothes without food, healing or a time skip',()=>{
  const {w,p,seconds,act,warm}=winter();
  assert.equal(clockText(w),'01:21');
  // An expired Longhouse animation can still be the last action on a
  // historical journey. Neither that nor an ordinary visit shelters anyone.
  Object.assign(p,{motion:'sit',since:0,until:36});
  seconds(2);
  assert.equal(p.warmth,0);
  assert(Math.abs(p.health-95.2)<1e-8);
  assert(!act({kind:'rest'}).ok);
  w.weather='storm';p.wetness=1;
  const {health,hunger}=p,now=w.tick;
  assert(warm().ok);
  assert.equal(w.tick,now);
  assert.equal(p.warmth,0);
  assert(!warm().ok);
  assert(!act({kind:'rest'}).ok);
  seconds(7);
  assert.equal(p.warmth,28);
  assert.equal(p.wetness,0);
  assert.equal(p.health,health);
  assert(Math.abs(p.hunger-(hunger-7*1.42*.135))<1e-8);
  assert.equal(p.motion,'warm');
  assert.equal(restore(JSON.stringify(w)).players.p1.motion,'warm');
  assert.match(warningText({w,p}),/Warming at the inn/);
  assert(interactions(w,p).some(a=>a.page==='camp'));
});

test('Movement, fresh harm, other actions and disconnects end shelter. Active threats prevent it',()=>{
  for(const input of [{x:1},{z:1},{block:true},{aim:true}]){
    const {w,p,warm}=winter();
    assert(warm().ok);
    tick(w,{p1:input});
    assert.notEqual(p.motion,'warm');
  }
  const {w,p,warm,act}=winter();
  for(const field of [{mounted:true},{swimming:true},{block:true},{duel:'p2'},{until:w.tick+1}]){
    const before=structuredClone(p);
    Object.assign(p,field);
    assert(!warm().ok);
    Object.assign(p,before);
  }
  w.trial={};assert(!warm().ok);w.trial=null;
  w.enemies.push({health:100,id:'wolf',x:p.x,z:p.z+1});
  assert(!warm().ok);w.enemies.pop();
  assert(warm().ok);
  suffer(w,p,1,'hunger');
  assert.notEqual(p.motion,'warm');
  assert(warm().ok);
  assert(act({kind:'craft',id:'meal'}).ok);
  assert.notEqual(p.motion,'warm');
  assert(warm().ok);
  connect(w,p.id,false);connect(w,p.id,true);
  assert.notEqual(p.motion,'warm');
});

test('A warming traveller can wait safely during a vote. Only a unanimous party gets dawn',()=>{
  const {w,p,warm,act,seconds}=winter(),q=addPlayer(w,'p2');
  assert(warm().ok);
  seconds(3);
  assert(act({kind:'rest'}).ok);
  assert.equal(restStatus(w,p).total,2);
  seconds(1);
  assert.equal(p.warmth,16);
  const peer=project(w,q.id).players.p1;
  assert.equal(peer.motion,'warm');
  assert(!('bag' in peer));
  assert(act({kind:'rest',cancel:true}).ok);
  assert.equal(restStatus(w,p),null);
  assert.equal(w.day,1);
  assert(act({kind:'rest'}).ok);
  const food=p.hunger;
  assert(command(w,q.id,{kind:'rest'}).ok);
  assert.equal(w.day,2);
  assert.equal(clockText(w),'08:00');
  assert.equal(p.hunger,food-18);
  assert.equal(p.warmth,100);
  assert.notEqual(p.motion,'warm');
});

test('Cold pack quotes a real batch then a separate serving. Signed work and marked loads remain intact',()=>{
  const {w,p,act}=winter();
  const pack=(category='all',practice=null)=>packPage({w,p,panel:{category},practice});
  const quote=()=>pack().match(/<button [^>]*data-value="([^"]+)"[^>]*class="warmMeal"/)?.[1];
  const send=value=>act(JSON.parse(value.replaceAll('&quot;','"')));
  assert.match(warningText({w,p}),/Cook fish stew/);
  assert.match(pack(),/Cook 2 fish stews.*1 trout · 1 barley · 1 yarrow/);
  // The last barley and yarrow belong in the pot. The detail offers neither as a shortcut.
  const trout=pack().split('<article class="packItem"')[1];
  assert.match(trout,/Trout/);
  assert.doesNotMatch(trout,/data-do="act"/);
  assert.doesNotMatch(pack('work'),/warmMeal/);
  assert.doesNotMatch(pack('all',{opened:new Set()}),/warmMeal/);
  const cook=quote(),before={...p.bag};
  for(const key of ['grain','fish','herb']){
    p.pact={held:20,name:'Nell',key,units:1,site:'camp'};
    assert(!quote());
    assert(!send(cook).ok);
    p.pact=null;
    p.tradeSlip={key,to:'hill',amount:1,sold:0};
    assert(!quote());
    assert(!send(cook).ok);
    delete p.tradeSlip;
    assert.deepEqual(p.bag,before);
  }
  assert(send(cook).ok);
  assert.deepEqual(p.bag,{...before,grain:0,fish:0,herb:0,meal:2});
  assert.equal(p.warmth,0);
  assert.equal(relief(p,'food'),'bread');
  assert.match(pack(),/Eat fish stew.*Warmth \+50/);
  const serving=quote();
  p.tradeSlip={key:'meal',to:'hill',amount:2,sold:0};
  assert(!send(serving).ok);
  assert.equal(p.bag.meal,2);
  delete p.tradeSlip;
  assert(send(serving).ok);
  assert.deepEqual(p.bag,{...before,grain:0,fish:0,herb:0,meal:1});
  assert.equal(p.warmth,50);
  assert.equal(p.hunger,100);
  assert(!quote());
});

test('A cold traveller sees the same serving on the shortcut and in the Pack detail',()=>{
  const {w,p,act}=winter();
  Object.assign(p,{hunger:34,warmth:25});
  Object.assign(p.bag,{grain:3,bread:1,meal:1});
  const pack=(item,category)=>packPage({w,p,panel:{item,category}});
  const detail=html=>html.slice(html.indexOf('<article class="packItem"'));
  const action=html=>JSON.parse(html.match(/data-do="act" data-value="([^"]+)"/)[1].replaceAll('&quot;','"'));
  const before={...p.bag},cold=pack();
  assert.match(warningText({w,p}),/Pack → Fish stew/);
  assert.match(detail(cold),/Fish stew .*Food 34 → 100 · Warmth 25 → 75/);
  assert.match(detail(cold),/Eat 1 fish stew/);
  const eat=action(detail(cold));
  assert.deepEqual(eat,action(cold));
  assert.match(detail(pack('grain')),/Eat 1 barley/);
  assert.equal(action(detail(pack('bread'))).key,'bread');
  assert.doesNotMatch(pack(undefined,'work'),/Fish stew/);
  assert.deepEqual(p.bag,before);

  // A load or job accepted while the detail is open must still be safe.
  p.tradeSlip={key:'meal',to:'hill',amount:1,sold:0};
  assert.equal(act(eat).ok,false);
  delete p.tradeSlip;
  p.pact={held:20,name:'Nell',key:'meal',units:1,site:'camp'};
  assert.equal(act(eat).ok,false);
  p.pact=null;
  p.warmth=34;
  assert.equal(act(eat).ok,false);
  assert.equal(action(detail(pack())).key,'grain');
  assert.deepEqual(p.bag,before);
  p.warmth=25;
  assert.ok(act(eat).ok);
  assert.deepEqual(p.bag,{...before,meal:0});
  assert.deepEqual([p.hunger,p.warmth],[100,75]);
});
