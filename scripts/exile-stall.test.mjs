import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh,learning,openValley,reopen,snapshot,forSeat } from '../experiments/exile/hf/host.js';
import { prime } from '../experiments/exile/hf/kernel.js';
import { sight,lastStall } from '../experiments/exile/hf/stall.js';
import { DAY,ORIGIN } from '../experiments/exile/hf/ensemble-cast.js';
import { addPlayer,command,tick } from '../experiments/exile/frontier/simulation.js';
import { residentSpot,lotQuote,restockQuote } from '../experiments/exile/frontier/economy.js';
import { conversation } from '../experiments/exile/frontier/story/treaty.js';
import { context,interactions } from '../experiments/exile/frontier/life.js';
import { shifts } from '../experiments/exile/frontier/shifts.js';
import { downlink,receiver } from '../experiments/exile/frontier/stream.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { chooseMarker } from '../experiments/exile/frontier/wayfinding.js';

const wire=value=>JSON.parse(JSON.stringify(value));
const see=(w,id='p1')=>forSeat(w,id);
const positions=(w,p,id)=>{
  const {x,z}=residentSpot(w,id);
  Object.assign(p,{x,z});
};
const civilian=save=>JSON.parse(save.extra.civilians.copy.body).current;
const witnesses=save=>Object.values(civilian(save).people).flatMap(p=>
  p.memory.episodes.filter(e=>e.kind==='handover').map(e=>p.id+' saw '+e.actorId)).sort();
const act=(w,a)=>{const r=command(w,'p1',a);assert(r.ok,r.message);};
const ask=(w,npc,key,topic)=>{
  const v=see(w),p=v.players.p1;
  const choice=conversation(v,p,npc,context(v,p),topic).choices.find(c=>c.key===key);
  act(w,{kind:'choice',npc,choice:choice.id});
};
function morning(edition=fresh){
  const w=openValley({...edition,difficulty:'hearth',seed:258}),p=addPlayer(w,'p1');
  assert(prime(w));
  ask(w,'mara','cart','opening');
  positions(w,p,'oda');
  ask(w,'oda','farm','treaty');
  act(w,lotQuote(w,p,'hill','salve','sell',1));
  act(w,lotQuote(w,p,'hill','grain','buy',5));
  while(w.tick<251)tick(w);
  assert.equal(w.market.hill.grain,9);
  return w;
}
function settle(w){
  while(w.tick<504)tick(w);
  const before=snapshot(w);
  assert.deepEqual(witnesses(before),[]);
  const retry=reopen(wire(before));
  tick(w);tick(retry);
  const after=snapshot(w);
  assert(JSON.stringify(snapshot(retry))===JSON.stringify(after));
  return after;
}
function renderer(t){
  const original=globalThis.document;
  const host={dataset:{},querySelectorAll:()=>[],querySelector:k=>k==='.scroll'?{scrollTop:0}:null};
  globalThis.document={getElementById:()=>host};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  return (w,panel)=>{
    renderPanel({w,p:w.players.p1,panel,room:{}},true);
    return host.innerHTML;
  };
}

test('One barley changes whose sibling can answer. Reload and ask again without consuming the story or gaining anything.',t=>{
  const draw=renderer(t);
  const w=morning(),more=reopen(wire(snapshot(w)));
  const v=see(more);
  act(more,restockQuote(v,v.players.p1,'hill',shifts(v,'hill','grain')));
  for(const [world,sold] of [[w,false],[more,true]]){
    const after=settle(world);
    assert.deepEqual(witnesses(after),sold?['dena saw lev','lev saw dena']:['dena saw lev']);
    const m=world.market.hill;
    assert.deepEqual([m.grain,m.rope,m.bread,world.players.p1.bag.coin],sold?[6,7,5,23]:[7,4,5,21]);
    const guest=reopen(wire(after)),p=guest.players.p1;
    positions(guest,p,'dena');
    assert(!see(guest).ensemble.dena.stall);
    // Isolate the next date for the panel. Never advance or restore this
    // staged day. The route probe exercises the full night separately.
    guest.day=2;
    for(const npc of ['dena','lev']){
      positions(guest,p,npc);
      const scene=see(guest),me=scene.players.p1;
      assert(interactions(scene,me).some(q=>q.kind==='talk'&&q.npc===npc));
      const panel={page:'talk',npc},heading=draw(scene,panel);
      assert.match(heading,/Thirteen Keys/);
      assert.doesNotMatch(heading,/I saw my|I watched my/);
      if(npc==='lev'&&!sold){
        assert(!scene.ensemble.lev.stall);
        assert.doesNotMatch(heading,/data-value="workday"/);
        continue;
      }
      assert.deepEqual(scene.ensemble[npc].stall,{day:1,site:'hill'});
      assert.match(heading,/data-value="workday"/);
      panel.topic='workday';
      const first=draw(scene,panel);
      assert.match(first,npc==='dena'?/my brother Lev bring two flatbreads/:/my sister Dena leave three coils of rope/);
      assert.match(first,/Lambing Hill stall/);
      assert.match(first,/yesterday/i);
      assert.match(first,/data-do="pin" data-value="road-hill"/);
      assert.doesNotMatch(first,/data-do="act"|data-value="market"/);
      assert(chooseMarker({w:scene,p:me},'road-hill').point);
      const untouched=JSON.stringify(guest);
      assert.equal(draw(see(guest),panel),first);
      assert.equal(JSON.stringify(guest),untouched);
      const key=panelStateKey(scene,me,'talk',panel);
      delete scene.ensemble[npc].stall;
      assert.notEqual(panelStateKey(scene,me,'talk',panel),key);
      assert.match(draw(scene,panel),/Conversation ended/);
    }
    guest.day=3;
    for(const npc of ['dena','lev']){
      positions(guest,p,npc);
      assert(!see(guest).ensemble[npc].stall);
    }
  }
});

test('Only a neighbour hears it. Check the stall here or mark the old town from another town.',t=>{
  const draw=renderer(t),w=reopen(settle(morning()));
  for(let i=2;i<=6;i++)addPlayer(w,'p'+i);
  w.day=2;
  const link=downlink('p1',forSeat),receive=receiver();
  const next=()=>receive(wire(link.state(w)));
  const p=w.players.p1;
  assert(!next().ensemble.dena.stall);
  positions(w,p,'dena');
  // A traveller reaches the counter on an ordinary movement frame.
  // The other five seats should stay on their cheap movement packets.
  const guest=downlink('p2',forSeat);
  guest.state(w);
  const near=receive(wire(link.frame(w)));
  assert.equal(guest.frame(w).type,'frame');
  assert.equal(link.frame(w).type,'frame');
  assert.deepEqual(near.ensemble.dena.stall,{site:'hill',day:1});
  assert.doesNotMatch(JSON.stringify(near),/delivered two flatbreads|delivered three ropes|kinPremises|shared:end:|"relationships"|"episodes"/);
  for(let i=2;i<=6;i++)assert(!see(w,'p'+i).ensemble.dena.stall);
  const panel={page:'talk',npc:'dena',topic:'workday'};
  assert.match(draw(near,panel),/Mark Lambing Hill/);
  for(const [k,value] of [['online',false],['sleepUntil',w.tick+1],['health',0],['x',p.x+6]]){
    const old=p[k];
    p[k]=value;
    const far=receive(wire(link.frame(w)));
    assert(!far.ensemble.dena.stall,k);
    assert.match(draw(far,{...panel}),/Conversation ended/);
    p[k]=old;
    assert(receive(wire(link.frame(w))).ensemble.dena.stall);
    assert.equal(guest.frame(w).type,'frame');
  }
  w.treaty=null;
  positions(w,p,'dena');
  w.market.hill.bread=0;
  const same=draw(next(),{...panel});
  assert.match(same,/data-do="compare" data-value="bread"/);
  assert.doesNotMatch(same,/data-do="pin"|data-do="act"/);
  w.day=3;
  assert.match(draw(next(),{...panel}),/Conversation ended/);
});

test('2.3 keeps the original civilian roster and sees no stall story',()=>{
  const after=settle(morning(learning));
  assert.deepEqual(witnesses(after),[]);
  assert.deepEqual(civilian(after).lifecycle.kinPremises,[]);
  const w=reopen(after);
  w.day=2;
  positions(w,w.players.p1,'dena');
  assert(!see(w).ensemble.dena.stall);
});

test('Only a completed recipe and an overlapping, awake, local witness admit an observation',()=>{
  const w=openValley({...fresh,difficulty:'hearth',seed:258});
  const active=(action,activityId)=>({action,site:'hill',day:1,start:28857601,duration:7200000,activityId});
  const sample={old:{at:36057601,rows:{dena:{active:active('splice','a')},lev:{active:active('bake','b')}}},
    p:{person:'dena',activityId:'a',stage:'finish',disposition:'completed',outcome:{activityId:'a',actionId:'splice',
      status:'completed',start:28857601,end:36057601,evidenceId:'receipt'}},state:{alive:true}};
  const observe=({old,p,state})=>sight(w,old,p,()=>state);
  const good=observe(sample);
  assert.equal(good.person,'lev');
  assert.deepEqual(good.percepts[0].provenance,['receipt']);
  const negatives={
    cleared:x=>x.old.rows.lev.active=null,interrupted:x=>x.p.stage='interrupt',
    failure:x=>x.p.disposition='failed',stale:x=>x.p.outcome.activityId='other',
    shifted:x=>x.p.outcome.end++,stopped:x=>x.old.rows.lev.active.duration--,
    late:x=>x.old.rows.lev.active.start=x.old.at,elsewhere:x=>x.old.rows.lev.active.site='mill',
    resting:x=>x.old.rows.lev.unavailable=true,asleep:x=>x.state.asleep=true,
    down:x=>x.state.downed=true,dead:x=>x.state.alive=false,unrelated:x=>x.p.person='soren',
    evidence:x=>delete x.p.outcome.evidenceId,staleDay:x=>x.old.rows.lev.active.day++,
  };
  for(const [reason,change] of Object.entries(negatives)){
    const test=structuredClone(sample);
    change(test);
    assert(!observe(test),reason);
  }
  w.day=2;w.treaty={start:1};
  sample.old.rows.dena.active.day=sample.old.rows.lev.active.day=2;
  assert(!observe(sample),'The shift list alone cannot grant sight across two towns.');
});

test('A current tie and a retained episode from the right valley day are both needed',()=>{
  const event={kind:'handover',actorId:'lev',placeId:'hill',summary:'Lev delivered two flatbreads.',at:ORIGIN};
  const actor={id:'dena',social:{relationships:[{otherId:'lev',roles:['sibling']}]},memory:{episodes:[event]}};
  assert.equal(lastStall(actor,1),'hill');
  for(const change of [{at:ORIGIN-1},{at:ORIGIN+DAY},{kind:'meal'},{actorId:'soren'},{placeId:'mill'},{summary:'Lev ate.'}]){
    assert(!lastStall({...actor,memory:{episodes:[{...event,...change}]}},1));
  }
  assert(!lastStall({...actor,memory:{episodes:[]}},1));
  assert(!lastStall({...actor,social:{relationships:[]}},1));
});
