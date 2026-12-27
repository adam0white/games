import { millWatch } from '../experiments/exile/frontier/sounder.js';
import { strict as assert } from 'node:assert';
import test from 'node:test';
import { addPlayer, createWorld, connect, command, restore, tick } from '../experiments/exile/frontier/simulation.js';
import { capacity, millDusk, millPlan, millPower, SLUICES } from '../experiments/exile/frontier/millrace.js';
import { PLACES } from '../experiments/exile/frontier/valley.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { downlink, receiver } from '../experiments/exile/frontier/stream.js';

const json=JSON.stringify;
function start(n=1){
  const w=createWorld({seed:87201,difficulty:'hearth'});
  while(n){
    const p=addPlayer(w,'p'+n);
    Object.assign(p,{x:47,z:-28});
    n--;
  }
  w.tech=['garden','waterwheel'];
  return w;
}
const order=(w,action,fields={})=>({kind:'mill',action,day:w.day,revision:w.race.revision,...fields});
function accept(w,id,a){
  const q=command(w,id,a);
  assert.equal(q.ok,true,q.message);
}
function reject(w,id,a){
  const before=json(w);
  assert.equal(command(w,id,a).ok,false);
  assert.equal(json(w),before);
}
function sleep(w){
  const before=w.day;
  for(const p of Object.values(w.players))if(p.online)accept(w,p.id,{kind:'rest'});
  assert.equal(w.day,before+1);
  const copy=restore(json(w));
  assert.equal(json(w),json(copy));
  return copy;
}

test('Pond, snow pack and soil account for every cubic metre over four calendar years',()=>{
  let w=start();
  const seasons=new Set(),gates=Object.keys(SLUICES),sky=new Set();
  let cold=0,thaw=0,scour=0,spill=0;
  for(let i=0;i<64;i++){
    // Cover the winter reservoir explicitly even when the seed has a mild year.
    if(w.season==='winter'&&i%4===1)w.weather='snow';
    if(w.season==='autumn'&&i%4<2)w.weather='storm';
    sky.add(w.weather);seasons.add(w.season);
    const mode=gates[Math.floor(i/2)%gates.length];
    if(mode!==w.race.mode)accept(w,'p1',order(w,'gate',{mode}));
    const save=json(w);
    const t=millPlan(w),r={...w.race};
    assert.equal(json(w),save);
    assert.equal(r.pond+r.snow+r.soil+t.incoming,t.pond+t.snow+t.soil+t.lost+t.outlet);
    assert.equal(t.wheel,80*(t.privateSacks+t.publicSacks));
    assert.equal(t.wood,Math.ceil(t.wheel/240));
    assert(t.pond>=0&&t.pond<=capacity(w));
    assert(t.soil>=0&&t.silt>=0);
    if(w.season==='winter'){assert.equal(t.harvest,0);assert.equal(t.irrigation,0);}
    cold+=Number(t.snow>r.snow);thaw+=t.thaw;scour+=t.scour;spill+=t.spill;
    // Isolate settlement with the quoted stock, then keep all travelling
    // traders active for sleep. They can buy fuel or sell bread before dusk.
    const fixed=structuredClone(w);
    millDusk(fixed);
    assert.deepEqual(fixed.race.last,t);
    w=sleep(w);
    const q=w.race.last;
    assert.equal(q.initial,r.pond+r.snow+r.soil);
    assert.equal(q.incoming,t.incoming);
    assert.equal(q.initial+q.incoming,w.race.pond+w.race.snow+w.race.soil+q.outlet+q.lost);
    assert.equal(q.outlet,q.wheel+q.spill+q.scour+32+Math.max(0,r.soil+Math.floor(
      ({rain:240,storm:420,mist:24}[fixed.weather]||0)/4)-(fixed.season==='winter'?8:fixed.season==='summer'?40:22)-180));
    for(const value of Object.values(w.market.mill))assert(value>=0);
  }
  assert.equal(seasons.size,4);
  assert(sky.has('snow')&&sky.has('storm'));
  assert(cold>0&&thaw>0&&scour>0&&spill>0);
});

test('Six households alternate by seat, through disconnect, a fresh restore and two days of limited fuel',()=>{
  let w=start(6);
  const privateView=downlink('p4'),read=receiver();
  const send=()=>read(JSON.parse(json(privateView.state(w))));
  send();
  for(const id of Object.keys(w.players))accept(w,id,order(w,'leave',{count:3}));
  connect(w,'p5',false);
  const view=send();
  assert.equal(view.race.queued,18);
  assert.deepEqual(view.players.p4.milling,{grain:3,bread:0});
  for(const id of Object.keys(w.players))if(id!=='p4')assert(!('milling' in view.players[id]));
  for(let day=1;day<=2;day++){
    w.market.mill.wood=1;
    w.race.pond=440;
    w=sleep(w);
    assert.equal(w.race.queued,18-3*day);
    assert.equal(w.race.last.wood,1);
    for(const [id,p] of Object.entries(w.players)){
      const served=Number(id[1])<=3*day;
      assert.deepEqual(p.milling,served?{grain:2,bread:2}:{grain:3,bread:0});
    }
    assert.deepEqual(send(),JSON.parse(json(project(w,'p4'))));
  }
  connect(w,'p5',true);
  const p=w.players.p5,prior=p.bag.bread;
  accept(w,'p5',order(w,'take'));
  assert.equal(p.bag.bread,prior+2);assert.equal(p.bag.grain,2);
  assert.equal(w.race.queued,10);
  reject(w,'p5',order(w,'take'));
  assert.deepEqual(restore(json(w)),w);
});

test('Previewing a gate spends nothing. A stale gate or batch cannot overwrite another order.',()=>{
  let w=start(2);
  const gate=order(w,'gate',{mode:'field'}),leave=order(w,'leave',{count:3});
  const before=json(w);
  assert(millPlan(w,'mill').wheel>millPlan(w,'field').wheel);
  assert(millPlan(w,'field').harvest>millPlan(w,'mill').harvest);
  assert.equal(json(w),before);
  accept(w,'p1',gate);
  reject(w,'p2',{...gate,mode:'mill'});
  reject(w,'p2',leave);
  for(const count of [-1,0,4,1.2,'3'])reject(w,'p1',order(w,'leave',{count}));
  accept(w,'p1',order(w,'leave',{count:3}));
  const saved=order(w,'take');
  w=sleep(w);
  reject(w,'p1',saved);
  reject(w,'p2',order(w,'take'));
  assert.equal(w.race.last.wheel,0);
  assert.equal(w.players.p1.milling.grain,3);
  accept(w,'p1',order(w,'take'));
  assert.equal(w.players.p1.bag.grain,3);
  const far=w.players.p1;
  Object.assign(far,{x:PLACES.camp.x,z:PLACES.camp.z});
  reject(w,far.id,order(w,'gate',{mode:'hold'}));
});

test('A cold oven stops the wheel. Stoking transfers one timber. A spoken gate choice changes the actual turn.',()=>{
  const w=start(),p=w.players.p1;
  w.market.mill.wood=0;
  const timber=p.bag.wood;
  accept(w,p.id,order(w,'leave',{count:1}));
  assert.equal(millPower(w).flow,0);
  accept(w,p.id,order(w,'fuel'));
  assert.equal(w.market.mill.wood,1);
  assert.equal(p.bag.wood,timber-1);
  const moving=millPower(w);
  assert(moving.flow>0&&moving.load>0);
  accept(w,p.id,order(w,'gate',{mode:'hold'}));
  assert.equal(millPower(w).flow,0);
  assert(millPlan(w).pond>w.race.pond);
  const off=start();off.tech=[];
  assert.equal(millPower(off),undefined);
  reject(off,'p1',order(off,'leave',{count:1}));
});

test('A regular dawn and a vote to sleep settle the same shift. Invalid escrow or balance cannot load.',()=>{
  const w=start();
  accept(w,'p1',order(w,'leave',{count:3}));
  for(let i=1;i<w.dayLength;i++)tick(w);
  assert.equal(w.dayTime,w.dayLength-1);
  const b=sleep(restore(json(w)));
  tick(w);
  assert.deepEqual(w.race,b.race);
  assert.deepEqual(w.players.p1.milling,b.players.p1.milling);
  const damage=[
    x=>{x.race.queued++;},
    x=>{x.race.last.incoming++;},
    x=>{x.players.p1.milling.bread++;},
    x=>{x.players.p1.milling.coin=1;},
    x=>{x.race.mode='upstream';},
    x=>{x.race.pond=-1;},
    x=>{x.race.turn=6;},
  ];
  for(const alter of damage){
    const copy=JSON.parse(json(b));alter(copy);
    assert.throws(()=>restore(json(copy)));
  }
});

test('Wind bells protect a sack on day four. The two lost loaves are explained on the next shift.',()=>{
  let first=start();
  first=sleep(sleep(first));
  accept(first,'p1',order(first,'gate',{mode:'mill'}));
  first=sleep(first);
  assert.equal(first.day,4);
  const saved=json(first);
  const compare=hang=>{
    const w=restore(saved),p=w.players.p1;
    const plot=millWatch(w).point;
    Object.assign(p,{x:plot.x,z:plot.z});
    if(hang)accept(w,p.id,{kind:'wild',id:'sow1',action:'hang'});
    for(let i=0;i<22;i++)tick(w);
    Object.assign(p,{x:47,z:-28});
    const quoted=millPlan(w);
    const d=sleep(w);
    const receipt=d.race.last;
    assert.equal(receipt.grazed,Number(!hang));
    assert(d.events.some(e=>e.actor==='sow1'&&e.t>=3*w.dayLength&&
      e.text.includes(hang?'turned the sow':'sow took a measure')));
    return {quoted,receipt};
  };
  const open=compare(false),bells=compare(true);
  assert.deepEqual(open.quoted,bells.quoted);
  assert.equal(bells.receipt.publicSacks,bells.quoted.publicSacks);
  assert.equal(open.receipt.publicSacks+1,bells.receipt.publicSacks);
  assert.equal(open.receipt.pond-bells.receipt.pond,80);
});
