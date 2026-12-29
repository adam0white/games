import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, command, createWorld, tick } from '../experiments/exile/frontier/simulation.js';
import { HZ } from '../experiments/exile/frontier/mechanics.js';
import { spawnFoe } from '../experiments/exile/frontier/combat.js';
import { project } from '../experiments/exile/frontier/protocol.js';
import { trackable } from '../experiments/exile/frontier/sight.js';
import { fallen, presentFoe, spoils } from '../experiments/exile/frontier/aftermath.js';

for(const [kind,amounts,text] of [
  ['wolf',{wool:1},'Grey wolf defeated · 1 wool added to Pack'],
  ['raider',{coin:5,iron:1},'Toll raider defeated · 5 crowns · 1 iron added to Pack'],
  ['archer',{arrow:6,coin:5},'Bowman defeated · 6 arrows · 5 crowns added to Pack'],
  ['captain',{glass:1,iron:2,coin:12},'Banner captain defeated · 1 river glass · 2 iron · 12 crowns added to Pack'],
]){
  test('The '+kind+' stays down, cannot be targeted and awards the right pack exactly once',()=>{
    const w=createWorld({seed:87201,difficulty:'road'}),p=addPlayer(w,'p1'),friend=addPlayer(w,'p2');
    w.enemies=[];
    const foe=spawnFoe(w,kind,p.x,p.z-1.4);
    Object.assign(foe,{health:1,cooldown:9999});
    const before={...p.bag},other={...friend.bag},begin=w.seq;
    assert.ok(command(w,p.id,{kind:'strike',yaw:0}).ok);
    while(w.tick<p.attack?.at)tick(w);
    assert.equal(foe.health,0);
    assert.equal(fallen(w,foe,false),0);
    assert.equal(fallen(w,foe,true),1);
    assert.equal(trackable(w,p,foe,0),false);
    assert.equal(foe.returnAt,w.tick+w.dayLength);
    const credited={...before};
    for(const [k,v] of Object.entries(amounts))credited[k]=(credited[k]||0)+v;
    const self=project(w,p.id),peer=project(w,friend.id);
    assert.equal(spoils(self.events,p.id,begin),text);
    assert.equal(spoils(self.events,p.id,self.seq),'');
    assert.equal(spoils(self.events,friend.id,begin),'');
    assert.equal(spoils(peer.events,p.id,begin),'');
    assert(!Object.hasOwn(peer.events.find(e=>e.kind==='victory'),'loot'));
    for(let i=0;i<HZ*6;i++)tick(w);
    assert(presentFoe(w,foe));
    assert.equal(fallen(w,foe,false),1);
    assert.equal(presentFoe({...w,deceased:[foe.id]},foe),false);
    assert.equal(p.stats.kills,1);
    assert.deepEqual(p.bag,credited);
    assert.deepEqual(friend.bag,other);
    // At the time of return, the camp must be clear before the foe recovers.
    foe.returnAt=w.tick;tick(w);
    assert.equal(foe.health,0);
    p.x+=30;friend.x+=30;
    tick(w);
    assert.equal(foe.health,foe.max);
    assert.equal(fallen(w,foe,false),0);
    assert.deepEqual(p.bag,credited);
  });
}

test('A burst of public wins, private drops and a bout gives one personal receipt',()=>{
  const recent=[
    {kind:'victory',actor:'p1',text:'Old',loot:{coin:9}},
    {kind:'victory',actor:'p1',text:'A won the bout.'},
    {kind:'victory',actor:'p1',text:'Grey wolf defeated.',loot:{wool:1}},
    {kind:'victory',actor:'p2',text:'Toll raider defeated.'},
    {kind:'victory',actor:'p1',text:'Grey wolf defeated.',loot:{wool:1}},
    {kind:'victory',actor:'',text:'Last wave.'}
  ].map((e,seq)=>({...e,seq}));
  assert.equal(spoils(recent,'p1',0),'2 foes defeated · 2 wool added to Pack');
  assert.equal(spoils(recent,'p1',4),'');
  assert.equal(spoils(recent,'p2',0),'');
});
